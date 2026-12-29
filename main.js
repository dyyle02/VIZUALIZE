const { app, BrowserWindow, ipcMain, shell, session, webFrameMain, desktopCapturer, screen, net, clipboard, Menu } = require('electron');

// every lookup (YouTube search, covers, lyrics, translation, ad lists) goes through Chrome's network stack,
// which copes with the computer sleeping and with Windows proxy settings; Node's own fetch can get stuck
// on dead connections after sleep and fail everything ("fetch failed"). A failed request is tried once more.
const nodeFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  // nothing may hang: each try gives up after 10 seconds
  const go = () => {
    const ctl = new AbortController();
    setTimeout(() => ctl.abort(), 10000); // also cuts off a reply that stalls halfway
    const o = { ...(opts || {}), signal: ctl.signal };
    return app.isReady() && net && net.fetch ? net.fetch(url, o) : nodeFetch(url, o);
  };
  try {
    return await go();
  } catch (e) {
    await new Promise((r) => setTimeout(r, 800));
    try { return await go(); } catch { return nodeFetch(url, { ...(opts || {}), signal: AbortSignal.timeout(10000) }); }
  }
};
const path = require('path');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');
const yt = require('./youtube');
const extras = require('./extras');
const macMedia = require('./mac-media');

let win = null;
let server = null;
let port = 0;
let watcher = null;
let quitting = false;
let sessions = [];
let inkTimer = null;
let lastSig = '';
const covers = new Map(); // album covers straight from the music app, by artist|title

app.setName('VIZUALIZE');
if (!app.requestSingleInstanceLock()) app.quit();
(() => {
  try {
    const now = app.getPath('userData');
    const old = path.join(app.getPath('appData'), 'STORM.VIZ', 'storm-settings.json');
    const dest = path.join(now, 'storm-settings.json');
    if (!fs.existsSync(dest) && fs.existsSync(old)) { fs.mkdirSync(now, { recursive: true }); fs.copyFileSync(old, dest); }
  } catch { /* first run */ }
})();

// ---------- log (vizualize-log.txt in the app's data folder) ----------
// kept next to VIZUALIZE.exe when packaged, so it's easy to find (and share) from the app folder
const besideApp = () => app.isPackaged && process.platform !== 'darwin';
const logFile = () => (besideApp() ? path.join(path.dirname(process.execPath), 'vizualize-log.txt') : path.join(app.getPath('userData'), 'vizualize-log.txt'));
function log(msg) {
  try {
    fs.mkdirSync(path.dirname(logFile()), { recursive: true });
    fs.appendFileSync(logFile(), new Date().toISOString() + '  ' + msg + '\n');
  } catch { /* ignore */ }
}
yt.setLogger(log);
extras.setLogger(log);

// ---------- settings (apps to listen to + layout from Edit) ----------
const settingsFile = () => path.join(app.getPath('userData'), 'storm-settings.json');
let settings = { apps: ['spotify'], layout: null };
function loadSettings() {
  try { settings = { ...settings, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch { /* first run */ }
  // the layouts file next to VIZUALIZE.exe wins when it's as new as the settings or newer, so a layouts file
  // dropped into the app folder (a saved or shared one) is picked up when the app opens
  try {
    if (!besideApp()) return;
    const lf = path.join(path.dirname(process.execPath), 'vizualize-layout.json');
    if (!fs.existsSync(lf)) return;
    let sm = 0;
    try { sm = fs.statSync(settingsFile()).mtimeMs; } catch { /* no settings yet */ }
    if (fs.statSync(lf).mtimeMs + 1000 < sm) return;
    const l = JSON.parse(fs.readFileSync(lf, 'utf8'));
    if (l && Array.isArray(l.presets)) settings.layout = l;
  } catch { /* a broken file is ignored */ }
}
function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2));
    // a copy of the layouts next to VIZUALIZE.exe, so they're easy to find and share
    if (besideApp()) fs.writeFileSync(path.join(path.dirname(process.execPath), 'vizualize-layout.json'), JSON.stringify(settings.layout, null, 2));
  } catch (e) { console.error(e); }
}

// ---------- tiny local web server (YouTube embeds need a real http page) ----------
function startServer() {
  const root = path.join(__dirname, 'renderer');
  const types = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png',
  };
  return new Promise((resolve) => {
    server = http.createServer((req, res) => {
      let p;
      try { p = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); } catch { p = '/'; }
      if (p === '/') p = '/index.html';
      const file = path.join(root, p);
      if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => { port = server.address().port; resolve(); });
  });
}

// ---------- which apps are playing ----------
function appKey(id) {
  const s = (id || '').toLowerCase();
  if (s.includes('spotify')) return 'spotify';
  if (s.includes('chrome')) return 'chrome';
  if (s.includes('msedge') || s.includes('microsoftedge')) return 'edge';
  if (s.includes('firefox')) return 'firefox';
  if (s.includes('applemusic') || s.includes('itunes')) return 'applemusic';
  if (s.includes('tidal')) return 'tidal';
  if (s.includes('deezer')) return 'deezer';
  if (s.includes('soundcloud')) return 'soundcloud';
  if (s.includes('zunemusic') || s.includes('media player')) return 'mediaplayer';
  if (s.includes('opera')) return 'opera';
  if (s.includes('brave')) return 'brave';
  if (s.includes('vlc')) return 'vlc';
  return s.split('!').pop().replace(/\.exe$/, '').replace(/[^a-z0-9]+/g, '') || 'unknown';
}
const APP_NAMES = {
  spotify: 'Spotify', chrome: 'Google Chrome', edge: 'Microsoft Edge', firefox: 'Firefox', applemusic: 'Apple Music',
  tidal: 'TIDAL', deezer: 'Deezer', soundcloud: 'SoundCloud', mediaplayer: 'Media Player', opera: 'Opera', brave: 'Brave', vlc: 'VLC',
};
const appName = (key) => APP_NAMES[key] || key.charAt(0).toUpperCase() + key.slice(1);

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function publishMedia() {
  const list = sessions.map((s) => ({ ...s, key: appKey(s.app) }));
  // nothing picked in "Listen to" means: follow whatever is playing
  const allowed = settings.apps.length ? settings.apps : list.map((s) => s.key);
  const chosen = list.filter((s) => allowed.includes(s.key) && s.title && s.artist);
  const sig = list.map((s) => s.key + (s.playing ? '+' : '-')).join(',') + ' | following: ' + (chosen.find((s) => s.playing) || chosen[0] || { key: 'nothing' }).key;
  if (sig !== lastSig) { lastSig = sig; log('media apps: ' + (sig || 'none')); }
  // follow whichever chosen app is playing; otherwise one that is paused
  const current = chosen.find((s) => s.playing) || chosen[0] || null;
  const seen = new Map();
  for (const s of list) {
    const prev = seen.get(s.key);
    if (!prev || (!prev.playing && s.playing)) seen.set(s.key, s);
  }
  for (const key of settings.apps) if (!seen.has(key)) seen.set(key, { key, title: '', artist: '', playing: false, missing: true });
  const apps = [...seen.values()].map((s) => ({
    key: s.key, name: appName(s.key), on: settings.apps.includes(s.key),
    nowPlaying: s.title ? `${s.title}${s.artist ? ' · ' + s.artist : ''}` : '', playing: !!s.playing, missing: !!s.missing,
  }));
  send('media', { current, apps });
}

// a new list of what each app is playing (from now-playing.ps1 on Windows, mac-media.js on a Mac)
function takeSessions(raw) {
  sessions = Array.isArray(raw) ? raw : raw ? [raw] : [];
  for (const s of sessions) {
    if (s.thumb) {
      covers.set((s.artist + '|' + s.title).toLowerCase(), s.thumb);
      delete s.thumb;
      send('cover', { key: (s.artist + ' — ' + s.title).toLowerCase(), art: covers.get((s.artist + '|' + s.title).toLowerCase()) });
    }
  }
  publishMedia();
}

function startWatcher() {
  if (quitting) return;
  if (process.platform === 'darwin') { macMedia.start(takeSessions); return; }
  if (process.platform !== 'win32') return;
  const src = fs.readFileSync(path.join(__dirname, 'now-playing.ps1'), 'utf8');
  const target = path.join(app.getPath('userData'), 'now-playing.ps1');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, '﻿' + src, 'utf8');

  watcher = spawn('powershell.exe',
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', target],
    { windowsHide: true });

  let buf = '';
  watcher.stdout.setEncoding('utf8');
  watcher.stdout.on('data', (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).replace(/^﻿/, '').trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      try {
        takeSessions(JSON.parse(line).sessions);
      } catch { /* partial line */ }
    }
  });
  watcher.stderr.on('data', (d) => console.error('[now-playing]', String(d)));
  watcher.on('error', (e) => console.error('[now-playing] failed to start', e));
  watcher.on('exit', () => {
    watcher = null;
    if (!quitting) setTimeout(startWatcher, 3000);
  });
}

// ---------- black or white UI: how bright is the picture? ----------
function startInk() {
  stopInk();
  inkTimer = setInterval(async () => {
    if (!win || win.isDestroyed() || win.isMinimized()) return;
    try {
      const img = await win.webContents.capturePage();
      const small = img.resize({ width: 32, height: 18, quality: 'good' });
      const bmp = small.toBitmap(); // BGRA
      let sum = 0;
      const n = bmp.length / 4;
      for (let i = 0; i < bmp.length; i += 4) {
        sum += (0.0722 * bmp[i] + 0.7152 * bmp[i + 1] + 0.2126 * bmp[i + 2]) / 255;
      }
      send('brightness', sum / n);
    } catch { /* window busy */ }
  }, 600);
}
function stopInk() {
  if (inkTimer) clearInterval(inkTimer);
  inkTimer = null;
}

// ---------- window ----------
async function createWindow() {
  await startServer();
  try { fs.writeFileSync(logFile(), 'VIZUALIZE log\n'); } catch { /* ignore */ }
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['*://*.youtube.com/*', '*://*.youtube-nocookie.com/*', '*://*.googlevideo.com/*', '*://*.ytimg.com/*'] },
    (details, cb) => {
      const h = details.requestHeaders;
      if (!h.Referer && !h.referer) h.Referer = 'https://www.youtube.com/';
      cb({ requestHeaders: h });
    });
  // the sound visualizer listens to what the computer is playing (system audio loopback)
  session.defaultSession.setDisplayMediaRequestHandler((_req, cb) => {
    desktopCapturer.getSources({ types: ['screen'] })
      .then((s) => cb(s.length ? { video: s[0], audio: 'loopback' } : {}))
      .catch(() => cb({}));
  });
  // the window opens where it was last (on whichever screen), as long as that screen is still connected
  const saved = settings.win && settings.win.bounds;
  const onScreen = saved && screen.getAllDisplays().some((d) => {
    const a = d.workArea;
    return saved.x < a.x + a.width - 40 && saved.x + saved.width > a.x + 40 && saved.y < a.y + a.height - 40 && saved.y + 20 > a.y;
  });
  win = new BrowserWindow({
    width: onScreen ? saved.width : 1280,
    height: onScreen ? saved.height : 720,
    ...(onScreen ? { x: saved.x, y: saved.y } : {}),
    minWidth: 320,
    minHeight: 180,
    frame: false,
    backgroundColor: '#000000',
    title: 'VIZUALIZE',
    icon: path.join(__dirname, 'renderer', 'icon.ico'),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false,
      webviewTag: true,
    },
  });
  // the hidden YouTube page: never let it open windows or navigate away from YouTube
  // the hidden YouTube page gets the ad remover, and ad servers are blocked outright
  win.webContents.on('will-attach-webview', (_e, prefs) => {
    prefs.preload = path.join(__dirname, 'yt-preload.js');
    prefs.contextIsolation = false;
    prefs.nodeIntegration = false;
  });
  // no ad blocking (it stopped videos loading); thumbnails and channel pictures are never shown, so skipping them
  // just makes the hidden page load faster. Ads that play are covered and skipped by the visual page
  // also: videos played here never go into the YouTube account's watch history (when signed in with Premium),
  // since the reports YouTube uses to build the history are never sent
  session.fromPartition('persist:youtube').webRequest.onBeforeRequest({ urls: [
    '*://i.ytimg.com/*', '*://yt3.ggpht.com/*',
    '*://www.youtube.com/api/stats/watchtime*', '*://www.youtube.com/api/stats/playback*',
    '*://s.youtube.com/api/stats/watchtime*', '*://s.youtube.com/api/stats/playback*',
  ] }, (_d, cb) => cb({ cancel: true }));
  win.webContents.on('did-attach-webview', (_e, guest) => {
    guest.setAudioMuted(true);
    guest.setWindowOpenHandler(() => ({ action: 'deny' }));
    guest.on('will-navigate', (ev, url) => { if (!/^https:\/\/(www\.|m\.)?youtube\.com\//.test(url)) ev.preventDefault(); });
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  // hide YouTube's own player overlays (title bar, logo, "more videos", end cards) inside the embed
  const HIDE_YT = `(() => {
    if (document.getElementById('storm-clean')) return;
    const s = document.createElement('style');
    s.id = 'storm-clean';
    s.textContent = '.ytp-chrome-top,.ytp-chrome-bottom,.ytp-gradient-top,.ytp-gradient-bottom,.ytp-watermark,.ytp-youtube-button,.ytp-pause-overlay,.ytp-pause-overlay-container,.ytp-show-cards-title,.ytp-ce-element,.ytp-cards-teaser,.ytp-cards-button,.ytp-endscreen-content,.ytp-videowall-still,.ytp-paid-content-overlay,.ytp-title,.ytp-impression-link,.ytp-spinner,.ytp-contextmenu,.iv-branding,.annotation,.branding-img,.ytp-overflow-button,.ytp-share-button,.ytp-watch-later-button,.ytp-large-play-button{display:none!important;opacity:0!important}';
    (document.head || document.documentElement).appendChild(s);
  })()`;
  win.webContents.on('did-frame-finish-load', (_e, isMain, processId, routingId) => {
    if (isMain) return;
    try {
      const f = webFrameMain.fromId(processId, routingId);
      if (f && /youtube(-nocookie)?\.com\/embed/.test(f.url)) f.executeJavaScript(HIDE_YT).catch(() => {});
    } catch { /* frame gone */ }
  });
  win.once('ready-to-show', () => {
    // full screen or maximized like it was last (after Ctrl+R, or the last time the app was closed), on the same screen
    const w = (process.argv.find((a) => a.startsWith('--resume-win=')) || '').slice('--resume-win='.length);
    let mode = onScreen ? settings.win.mode : null;
    try {
      const [m, x, y, ww, hh] = w.split(',');
      if (m) {
        mode = m;
        if (+ww > 0) win.setBounds({ x: +x, y: +y, width: +ww, height: +hh });
      }
    } catch { /* first open */ }
    if (mode === 'full') win.setFullScreen(true);
    else if (mode === 'max') win.maximize();
    win.show();
  });
  // remember where the window is (its screen, place and size, and whether it's maximized or full screen)
  let winTimer = null;
  const keepWin = () => {
    clearTimeout(winTimer);
    winTimer = setTimeout(() => {
      if (!win || win.isDestroyed() || win.isMinimized()) return;
      settings.win = { bounds: win.getNormalBounds(), mode: win.isFullScreen() ? 'full' : win.isMaximized() ? 'max' : 'win' };
      saveSettings();
    }, 500);
  };
  ['move', 'resize', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen'].forEach((ev) => win.on(ev, keepWin));
  win.on('enter-full-screen', () => send('fullscreen', true));
  win.on('leave-full-screen', () => { send('fullscreen', false); if (pullOut) pullOut(); });
  // dragging the window to the top of the screen (Windows snap) goes full screen, over the taskbar
  win.on('maximize', () => { win.unmaximize(); win.setFullScreen(true); });
  await win.loadURL(`http://127.0.0.1:${port}/`);
}

ipcMain.handle('settings', () => settings);
// Ctrl+R (Dylan's own copy): close and reopen the app, back on the page it was on. Only works when a file called
// vizualize-restart.on sits next to VIZUALIZE.exe (or when running from the source folder)
const restartOn = () => { try { return !app.isPackaged || fs.existsSync(path.join(path.dirname(process.execPath), 'vizualize-restart.on')); } catch { return false; } };
const resumeTo = (process.argv.find((a) => a.startsWith('--resume=')) || '').slice('--resume='.length);
ipcMain.handle('restart-info', () => ({ on: restartOn(), resume: resumeTo }));
ipcMain.handle('restart', (_e, page) => {
  if (!restartOn()) return;
  const args = process.argv.slice(1).filter((a) => !a.startsWith('--resume'));
  args.push('--resume=' + (['start', 'stage', 'edit'].includes(page) ? page : 'start'));
  const b = win.getNormalBounds();
  args.push('--resume-win=' + (win.isFullScreen() ? 'full' : win.isMaximized() ? 'max' : 'win') + ',' + [b.x, b.y, b.width, b.height].join(','));
  log('restarting (Ctrl+R) back to ' + page);
  app.relaunch({ args });
  app.exit(0);
});
// the YouTube page's preload asks for uBlock's scriptlets for its address, and runs them before YouTube's scripts
// (the ad blocker is gone; these stay so older pages asking for it get nothing)
ipcMain.on('adblock-scripts', (e) => { e.returnValue = []; });
ipcMain.handle('adblock-relax', () => {});
ipcMain.handle('set-apps', (_e, apps) => { settings.apps = apps; saveSettings(); publishMedia(); return settings.apps; });
// copying and pasting presets as text (Settings on the starting page)
ipcMain.handle('copy-text', (_e, t) => { clipboard.writeText(String(t || '')); return true; });
ipcMain.handle('paste-text', () => clipboard.readText());
ipcMain.handle('set-layout', (_e, layout) => { settings.layout = layout; saveSettings(); return true; });
ipcMain.handle('find-visuals', async (_e, track) => { try { return await yt.findVisuals(track); } catch (e) { console.error(e); return []; } });
ipcMain.handle('song-meta', async (_e, track) => {
  const meta = await extras.songMeta(track);
  const own = covers.get((track.artist + '|' + track.title).toLowerCase());
  if (own && !meta.art) meta.art = own; // the music app's own cover only when nothing was found online
  return meta;
});
ipcMain.handle('lyrics', (_e, track) => extras.lyrics(track));
ipcMain.handle('translate', (_e, texts) => extras.translate(Array.isArray(texts) ? texts.map(String) : []));
ipcMain.handle('ink', (_e, on) => { if (on) startInk(); else stopInk(); });
ipcMain.handle('log', (_e, msg) => log('[screen] ' + msg));
// is the mouse over the window? (the drag handle doesn't send mouse events, so the page can't tell on its own)
ipcMain.handle('cursor-in', () => {
  if (!win || win.isDestroyed()) return false;
  const c = screen.getCursorScreenPoint(), b = win.getBounds();
  return c.x >= b.x && c.x < b.x + b.width && c.y >= b.y && c.y < b.y + b.height;
});
// holding the top bar while full screen: drop back to a window under the mouse and keep following it until let go
let pullOut = null;
let followTimer = null;
ipcMain.handle('pull-out', () => {
  if (!win || !win.isFullScreen()) return;
  pullOut = () => {
    pullOut = null;
    const [w] = win.getSize();
    const c = screen.getCursorScreenPoint();
    const grabX = Math.round(w / 2);
    win.setPosition(c.x - grabX, Math.max(0, c.y - 10));
    clearInterval(followTimer);
    followTimer = setInterval(() => {
      if (!win || win.isDestroyed()) return clearInterval(followTimer);
      const p = screen.getCursorScreenPoint();
      win.setPosition(p.x - grabX, Math.max(0, p.y - 10));
    }, 16);
  };
  win.setFullScreen(false);
});
ipcMain.handle('pull-end', () => { clearInterval(followTimer); followTimer = null; pullOut = null; });
// dragging from anywhere on the visual page moves the window: it follows the mouse until the button is let go
let moveTimer = null;
let snapped = null; // the window's size before it was snapped to half or a quarter of the screen
ipcMain.handle('move-start', () => {
  if (!win || win.isDestroyed() || win.isFullScreen()) return;
  let b = win.getBounds();
  const c = screen.getCursorScreenPoint();
  // a snapped window goes back to its own size as you drag it away, staying under the mouse
  if (snapped) {
    const fx = (c.x - b.x) / b.width;
    b = { x: Math.round(c.x - fx * snapped.width), y: c.y - 10, width: snapped.width, height: snapped.height };
    snapped = null;
    win.setBounds(b);
  }
  const ox = c.x - b.x, oy = c.y - b.y;
  clearInterval(moveTimer);
  moveTimer = setInterval(() => {
    if (!win || win.isDestroyed()) return clearInterval(moveTimer);
    const p = screen.getCursorScreenPoint();
    // keep the size exactly (moving alone can creep the size on scaled displays)
    win.setBounds({ x: p.x - ox, y: p.y - oy, width: b.width, height: b.height });
  }, 10);
});
// letting go at the edge of the screen snaps like Windows: top = full screen, left / right = half,
// a corner = a quarter
ipcMain.handle('move-end', () => {
  const was = !!moveTimer;
  clearInterval(moveTimer); moveTimer = null;
  if (!was || !win || win.isDestroyed()) return;
  const c = screen.getCursorScreenPoint();
  const d = screen.getDisplayNearestPoint(c);
  const B = d.bounds, A = d.workArea, E = 3, CORNER = 40;
  const atL = c.x <= B.x + E, atR = c.x >= B.x + B.width - 1 - E, atT = c.y <= B.y + E;
  const nearT = c.y <= B.y + CORNER, nearB = c.y >= B.y + B.height - 1 - CORNER;
  if (atT && !atL && !atR) { win.setFullScreen(true); return; }
  if (!atL && !atR) return;
  const own = win.getBounds();
  const hw = Math.round(A.width / 2), hh = Math.round(A.height / 2);
  const x = atL ? A.x : A.x + A.width - hw;
  let r;
  if (nearT) r = { x, y: A.y, width: hw, height: hh };
  else if (nearB) r = { x, y: A.y + A.height - hh, width: hw, height: hh };
  else r = { x, y: A.y, width: hw, height: A.height };
  snapped = { width: own.width, height: own.height };
  win.setBounds(r);
});
// pausing on the visual page pauses the music app too; one helper stays running so it happens right away
let mediaCtl = null;
function startMediaCtl() {
  if (process.platform !== 'win32' || mediaCtl || quitting) return;
  try {
    const src = fs.readFileSync(path.join(__dirname, 'media-control.ps1'), 'utf8');
    const target = path.join(app.getPath('userData'), 'media-control.ps1');
    fs.writeFileSync(target, '\ufeff' + src, 'utf8');
    mediaCtl = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', target], { windowsHide: true });
    mediaCtl.on('exit', () => { mediaCtl = null; });
    mediaCtl.on('error', () => { mediaCtl = null; });
  } catch { mediaCtl = null; }
}
ipcMain.handle('media', (_e, action, appId) => {
  if (process.platform === 'darwin') return macMedia.control(action, appId);
  startMediaCtl();
  if (!mediaCtl) return false;
  try { mediaCtl.stdin.write((['play', 'next', 'previous'].includes(action) ? action : 'pause') + ' ' + (appId || '') + '\n'); } catch { return false; }
  return true;
});
// ---------- YouTube account (optional) ----------
// signing in with a YouTube Premium account means no ads. It happens on Google's own sign-in page, in a window
// that shares the hidden YouTube page's storage; VIZUALIZE never sees or stores the password
const ytSession = () => session.fromPartition('persist:youtube');
const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
async function ytSignedIn() {
  try {
    const c = await ytSession().cookies.get({ domain: '.youtube.com' });
    return c.some((k) => k.name === 'LOGIN_INFO' || k.name === 'SAPISID' || k.name === '__Secure-3PAPISID');
  } catch { return false; }
}
ipcMain.handle('youtube-status', () => ytSignedIn());
ipcMain.handle('youtube-signout', async () => {
  try { await ytSession().clearStorageData({ storages: ['cookies', 'localstorage', 'indexdb'] }); } catch { /* ignore */ }
  log('signed out of YouTube');
  return false;
});
let signinWin = null;
ipcMain.handle('youtube-signin', () => new Promise((resolve) => {
  if (signinWin && !signinWin.isDestroyed()) { signinWin.focus(); return resolve(false); }
  signinWin = new BrowserWindow({
    width: 480, height: 720, title: 'Sign in to YouTube', autoHideMenuBar: true, parent: win || undefined,
    webPreferences: { partition: 'persist:youtube', contextIsolation: true, nodeIntegration: false },
  });
  signinWin.webContents.setUserAgent(CHROME_UA);
  signinWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const done = async () => {
    const ok = await ytSignedIn();
    if (ok) { log('signed in to YouTube'); if (signinWin && !signinWin.isDestroyed()) signinWin.close(); }
    return ok;
  };
  // back on YouTube after signing in: finished
  signinWin.webContents.on('did-navigate', async (_e, url) => { if (/^https:\/\/www\.youtube\.com\//.test(url)) await done(); });
  signinWin.on('closed', async () => { signinWin = null; resolve(await ytSignedIn()); });
  signinWin.loadURL('https://accounts.google.com/ServiceLogin?service=youtube&continue=' + encodeURIComponent('https://www.youtube.com/'));
}));

ipcMain.handle('win', (_e, action) => {
  if (!win) return null;
  if (action === 'quit') app.quit();
  else if (action === 'minimize') win.minimize();
  // maximize fills the whole screen, over the Windows taskbar / Mac menu bar and dock
  else if (action === 'maximize-toggle') win.setFullScreen(!win.isFullScreen());
  else if (action === 'fullscreen-on') win.setFullScreen(true);
  else if (action === 'fullscreen-off') win.setFullScreen(false);
  else if (action === 'fullscreen-toggle') win.setFullScreen(!win.isFullScreen());
  else if (action === 'stick') win.setAlwaysOnTop(true, 'floating');
  else if (action === 'unstick') win.setAlwaysOnTop(false);
  return { fullscreen: win.isFullScreen(), onTop: win.isAlwaysOnTop() };
});

app.on('second-instance', () => {
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
});

app.whenReady().then(async () => {
  loadSettings();
  await createWindow();
  startWatcher();
  startMediaCtl();
});

// a Mac needs a menu bar menu for Cmd+Q, Cmd+H and copy/paste; it leaves out Reload, so Cmd+R doesn't reset the app
if (process.platform === 'darwin') {
  app.whenReady().then(() => Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu', submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] },
    { role: 'editMenu' },
    { role: 'windowMenu' },
  ])));
}
app.on('before-quit', () => {
  quitting = true;
  macMedia.stop();
  stopInk();
  if (watcher) watcher.kill();
  if (mediaCtl) mediaCtl.kill();
  if (server) server.close();
});
app.on('window-all-closed', () => app.quit());
