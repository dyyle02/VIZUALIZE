const { app, BrowserWindow, ipcMain, shell, session, webFrameMain, desktopCapturer, screen, net, clipboard, Menu, Tray, nativeImage } = require('electron');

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
const widgetWins = new Map(); // the open widgets, by id
const allWins = () => [win, ...widgetWins.values()].filter((w) => w && !w.isDestroyed());
const winOf = (e) => { const w = BrowserWindow.fromWebContents(e.sender); return w && !w.isDestroyed() ? w : null; };
const widgetOf = (w) => { for (const [id, x] of widgetWins) if (x === w) return (settings.widgets || []).find((c) => c.id === id) || null; return null; };
let server = null;
let port = 0;
let watcher = null;
let quitting = false;
let sessions = [];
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
let settings = { apps: ['spotify'], layout: null, snap: true };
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
  for (const w of allWins()) w.webContents.send(channel, payload);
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
const inkTimers = new Map(); // one reading per window that asked for it
function startInk(w) {
  stopInk(w);
  inkTimers.set(w, setInterval(async () => {
    if (w.isDestroyed()) return stopInk(w);
    if (w.isMinimized() || !w.isVisible() || (dodge.has(w) && dodge.get(w).sliding)) return; // not mid-slide: it would stutter
    try {
      const img = await w.webContents.capturePage();
      const small = img.resize({ width: 32, height: 18, quality: 'good' });
      const bmp = small.toBitmap(); // BGRA
      let sum = 0;
      const n = bmp.length / 4;
      for (let i = 0; i < bmp.length; i += 4) {
        sum += (0.0722 * bmp[i] + 0.7152 * bmp[i + 1] + 0.2126 * bmp[i + 2]) / 255;
      }
      if (!w.isDestroyed()) w.webContents.send('brightness', sum / n);
    } catch { /* window busy */ }
  }, 600));
}
function stopInk(w) {
  for (const x of w ? [w] : [...inkTimers.keys()]) { clearInterval(inkTimers.get(x)); inkTimers.delete(x); }
}

// ---------- window ----------
const PAGE_PREFS = {
  preload: path.join(__dirname, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  autoplayPolicy: 'no-user-gesture-required',
  backgroundThrottling: false,
  webviewTag: true,
};
// the parts every window with the visual page needs (the app's own window and the widgets)
function setUpPage(w) {
  // the hidden YouTube page: never let it open windows or navigate away from YouTube
  // the hidden YouTube page gets the ad remover, and ad servers are blocked outright
  w.webContents.on('will-attach-webview', (_e, prefs) => {
    prefs.preload = path.join(__dirname, 'yt-preload.js');
    prefs.contextIsolation = false;
    prefs.nodeIntegration = false;
  });
  w.webContents.on('did-attach-webview', (_e, guest) => {
    guest.setAudioMuted(true);
    guest.setWindowOpenHandler(() => ({ action: 'deny' }));
    guest.on('will-navigate', (ev, url) => { if (!/^https:\/\/(www\.|m\.)?youtube\.com\//.test(url)) ev.preventDefault(); });
  });
  w.webContents.setWindowOpenHandler(({ url }) => {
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
  w.webContents.on('did-frame-finish-load', (_e, isMain, processId, routingId) => {
    if (isMain) return;
    try {
      const f = webFrameMain.fromId(processId, routingId);
      if (f && /youtube(-nocookie)?\.com\/embed/.test(f.url)) f.executeJavaScript(HIDE_YT).catch(() => {});
    } catch { /* frame gone */ }
  });
}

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
    webPreferences: PAGE_PREFS,
  });
  setUpPage(win);
  // no ad blocking (it stopped videos loading); thumbnails and channel pictures are never shown, so skipping them
  // just makes the hidden page load faster. Ads that play are covered and skipped by the visual page
  // also: videos played here never go into the YouTube account's watch history (when signed in with Premium),
  // since the reports YouTube uses to build the history are never sent
  session.fromPartition('persist:youtube').webRequest.onBeforeRequest({ urls: [
    '*://i.ytimg.com/*', '*://yt3.ggpht.com/*',
    '*://www.youtube.com/api/stats/watchtime*', '*://www.youtube.com/api/stats/playback*',
    '*://s.youtube.com/api/stats/watchtime*', '*://s.youtube.com/api/stats/playback*',
  ] }, (_d, cb) => cb({ cancel: true }));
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
  // with widgets out, closing the app's window only puts it away: the widgets keep going
  win.on('close', (e) => {
    if (quitting || !widgetWins.size) return;
    e.preventDefault();
    hideMain();
  });
  await win.loadURL(`http://127.0.0.1:${port}/`);
}
function hideMain() {
  if (!win || win.isDestroyed()) return;
  resumeTo = '';
  const away = () => { win.hide(); win.loadURL(`http://127.0.0.1:${port}/`); }; // back to the starting page, nothing left playing
  if (win.isFullScreen()) { win.once('leave-full-screen', away); win.setFullScreen(false); } else away();
}
function showMain() {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

// ---------- widgets ----------
// a widget is the visual page in its own small window: no Exit, no window buttons. Each one keeps its own place, size,
// preset, whether it shows the video, and whether it sits on the desktop (behind other windows) or on top of them.
// They're saved in settings.widgets and come back when the app opens. Right-click one for its menu
const saveWidgets = () => { clearTimeout(saveWidgets.t); saveWidgets.t = setTimeout(saveSettings, 400); };
function placeWidget(w, cfg) {
  const mac = process.platform === 'darwin';
  if (mac) w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: !!cfg.out, skipTransformProcessType: true });
  if (cfg.out) {
    // popped out: over everything, the Dock too. Off first, so it takes even coming from under the other windows
    w.setAlwaysOnTop(false);
    w.setAlwaysOnTop(true, 'status');
    w.moveTop();
  } else if (cfg.top) w.setAlwaysOnTop(true, 'floating');
  // Mac: one level under normal windows, still above the desktop's icons, so it can be clicked and moved
  else if (mac) w.setAlwaysOnTop(true, 'normal', -1);
  // Windows has no such level: an ordinary window that other windows can cover
  else w.setAlwaysOnTop(false);
}
const onScreen = (b) => !!b && screen.getAllDisplays().map((d) => d.workArea).some((a) => b.x < a.x + a.width - 40 && b.x + b.width > a.x + 40 && b.y < a.y + a.height - 40 && b.y + 20 > a.y);
function openWidget(cfg) {
  if (!onScreen(cfg.bounds)) {
    const a = screen.getPrimaryDisplay().workArea;
    const n = widgetWins.size; // top right, the next ones under it
    cfg.bounds = { ...WIDGET_SIZE, x: a.x + a.width - WIDGET_SIZE.width - WIDGET_PAD, y: a.y + WIDGET_PAD + (n % 4) * (WIDGET_SIZE.height + 16) };
    cfg.medium = true;
  }
  if (cfg.snap || cfg.dodge) cfg.out = true; // what the top button was before Pop out
  delete cfg.snap;
  delete cfg.dodge;
  if (!cfg.medium) { // made before widgets were this size
    cfg.bounds = { ...WIDGET_SIZE, x: cfg.bounds.x + cfg.bounds.width - WIDGET_SIZE.width, y: cfg.bounds.y };
    cfg.medium = true;
    saveWidgets();
  }
  const mac = process.platform === 'darwin';
  const clear = cfg.video === false; // no video: just the words and shapes, straight on the wallpaper
  const w = new BrowserWindow({
    ...cfg.bounds, minWidth: 120, minHeight: 113, frame: false, show: false, title: 'VIZUALIZE widget',
    // on a Mac the page draws the corners itself, as round as the Mac's own widgets (a window's are less round)
    transparent: clear || mac, backgroundColor: clear || mac ? '#00000000' : '#000000', hasShadow: false, roundedCorners: !mac,
    skipTaskbar: true, fullscreenable: false, maximizable: false, minimizable: false, acceptFirstMouse: true,
    icon: path.join(__dirname, 'renderer', 'icon.ico'), webPreferences: PAGE_PREFS,
  });
  widgetWins.set(cfg.id, w);
  setUpPage(w);
  if (process.platform === 'darwin') {
    w.setHiddenInMissionControl(true);
  }
  placeWidget(w, cfg);
  if (cfg.out) { const c = cornerFor(w); if (c) w.setBounds(c); w.setIgnoreMouseEvents(true); }
  w.on('resized', () => { if (cfg.out) slideTo(w, cornerFor(w)); }); // back into its corner after its size is changed
  watchMouse();
  w.once('ready-to-show', () => { if (!w.isDestroyed()) w.showInactive(); });
  const keep = () => { if (!w.isDestroyed() && !cfg.out && !dodgeOf(w).sliding) { cfg.bounds = w.getBounds(); saveWidgets(); } }; // popped out: keeps the place it came from
  w.on('move', keep);
  w.on('resize', keep);
  w.on('closed', () => {
    stopInk(w);
    if (dodge.has(w)) { clearTimeout(dodge.get(w).sliding); dodge.delete(w); }
    if (widgetWins.get(cfg.id) !== w) return; // being swapped for a new window
    widgetWins.delete(cfg.id);
    if (quitting) return;
    settings.widgets = settings.widgets.filter((c) => c !== cfg);
    saveSettings();
    if (win && !win.isDestroyed() && !win.isVisible() && !widgetWins.size) showMain(); // never leave the app running with nothing to see
  });
  w.webContents.on('context-menu', () => widgetMenu(w, cfg));
  w.loadURL(`http://127.0.0.1:${port}/?widget=1${mac ? '&round=1' : ''}${clear ? '&video=0' : ''}`);
  return w;
}
function addWidget(from, out) {
  settings.widgets = settings.widgets || [];
  const cfg = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    preset: from ? from.preset : (settings.layout && settings.layout.preset) || 0, top: from ? from.top : false, out: false, video: from ? from.video : true, bounds: null,
  };
  settings.widgets.push(cfg);
  saveSettings();
  const w = openWidget(cfg);
  if (out) w.once('show', () => popWidget(w, cfg, true));
  log('widget added');
}
// see-through or not can only be chosen when a window is made, so switching the video makes the window again in the same place
function setWidgetVideo(cfg, on) {
  cfg.video = on;
  saveWidgets();
  const old = widgetWins.get(cfg.id);
  widgetWins.delete(cfg.id);
  openWidget(cfg);
  if (old && !old.isDestroyed()) old.destroy();
}
function setWidgetTop(w, cfg, top) {
  cfg.top = top;
  placeWidget(w, cfg);
  saveWidgets();
  w.webContents.send('widget', cfg);
}
// Popped in, a widget stays wherever it's put. Pop out (the top button, or the menu bar) lifts it over other windows and
// into a corner, where it springs to another corner whenever the mouse touches it, so what was under it can be seen.
// It can't be caught or clicked while it's out (clicks go through to what's under it): Pop in, from the menu bar or
// Settings, is how to get back to it
const DODGE_NEAR = 0; // px: it moves as soon as the mouse touches it
const dodge = new Map(); // window -> { sliding, to, vx, vy }
const dodgeOf = (w) => { if (!dodge.has(w)) dodge.set(w, { sliding: null, vx: 0, vy: 0 }); return dodge.get(w); };
const hits = (a, b, m = 0) => a.x < b.x + b.width + m && a.x + a.width > b.x - m && a.y < b.y + b.height + m && a.y + a.height > b.y - m;
// a spring: quick off the mark, a little past the spot, then settles. However far it goes it overshoots about the same
// (18px, just inside the gap to the screen's edge), so it looks like it bounces off the side
// Sent somewhere else on the way, it keeps the speed it has and swings round
function slideTo(w, to) {
  const d = dodgeOf(w), from = w.getBounds(), dist = to ? Math.hypot(to.x - from.x, to.y - from.y) : 0;
  const vx = d.sliding ? d.vx : 0, vy = d.sliding ? d.vy : 0;
  clearTimeout(d.sliding);
  d.sliding = null;
  if (dist < 1) return;
  d.to = to;
  const over = Math.log(Math.min(0.2, 18 / dist));
  const zeta = -over / Math.hypot(Math.PI, over), rate = 12.5, damp = zeta * rate / Math.sqrt(1 - zeta * zeta); // rate: how fast it swings
  const ax = from.x - to.x, ay = from.y - to.y, bx = (vx + damp * ax) / rate, by = (vy + damp * ay) / rate;
  const t0 = performance.now();
  let landed = false, lx = from.x, ly = from.y;
  const step = () => {
    if (w.isDestroyed()) return;
    const t = (performance.now() - t0) / 1000, e = Math.exp(-damp * t), c = Math.cos(rate * t), s = Math.sin(rate * t);
    const ox = e * (ax * c + bx * s), oy = e * (ay * c + by * s); // how far from the spot it still is
    d.vx = e * ((bx * rate - damp * ax) * c - (ax * rate + damp * bx) * s);
    d.vy = e * ((by * rate - damp * ay) * c - (ay * rate + damp * by) * s);
    const done = t > 1.5 || e * (dist + Math.hypot(bx, by)) < 0.5;
    const x = Math.round(done ? to.x : to.x + ox), y = Math.round(done ? to.y : to.y + oy);
    if (x !== lx || y !== ly) { w.setPosition(x, y, false); lx = x; ly = y; }
    if (!landed && Math.hypot(ox, oy) < dist * 0.015 + 1) { landed = true; w.webContents.send('widget-land', { x: Math.sign(Math.round(to.x - from.x)), y: Math.sign(Math.round(to.y - from.y)) }); }
    d.sliding = done ? null : setTimeout(step, 7);
  };
  d.sliding = setTimeout(step, 0);
}
// the closest corner without another popped out widget in it. Moving away from the mouse (with where it is and which way
// it's going): the closest other corner that isn't back toward where the mouse is coming from
function cornerFor(w, mouse, going, spot) {
  const b = w.getBounds();
  const far = (r) => Math.hypot(r.x - b.x, r.y - b.y);
  let list = corners(b, screen.getDisplayMatching(b).workArea).sort((p, q) => far(p) - far(q));
  if (mouse) list = list.filter((r) => Math.hypot(r.x - spot.x, r.y - spot.y) > 60 && !hits({ ...mouse, width: 1, height: 1 }, r, DODGE_NEAR));
  const others = [...widgetWins.values()].filter((x) => x !== w && !x.isDestroyed() && (widgetOf(x) || {}).out).map((x) => (dodgeOf(x).sliding ? dodgeOf(x).to : x.getBounds()));
  const free = list.filter((r) => !others.some((o) => hits(r, o)));
  const speed = going ? Math.hypot(going.x, going.y) : 0;
  const toward = (r) => speed > 20 && far(r) > 0 && -((r.x - b.x) * going.x + (r.y - b.y) * going.y) / (far(r) * speed) > 0.8;
  return free.find((r) => !toward(r)) || free[0] || list[0] || null;
}
let dodgeTimer = null;
function watchMouse() {
  const any = (settings.widgets || []).some((c) => c.out && widgetWins.has(c.id));
  if (!any) { clearInterval(dodgeTimer); dodgeTimer = null; return; }
  if (dodgeTimer) return;
  const trail = []; // where the mouse was over the last moment, for how fast and which way it's going
  dodgeTimer = setInterval(() => {
    const m = screen.getCursorScreenPoint(), now = performance.now();
    trail.push({ ...m, t: now });
    while (trail.length > 2 && now - trail[0].t > 60) trail.shift();
    const old = trail[0], dt = (now - old.t) / 1000 || 1;
    const going = { x: (m.x - old.x) / dt, y: (m.y - old.y) / dt }; // px a second
    for (const cfg of settings.widgets || []) {
      const w = widgetWins.get(cfg.id);
      if (!cfg.out || !w || w.isDestroyed() || !w.isVisible()) continue;
      const d = dodgeOf(w);
      const spot = d.sliding ? { ...w.getBounds(), x: d.to.x, y: d.to.y } : w.getBounds(); // on its way: the corner it's going to
      if (!hits({ x: m.x, y: m.y, width: 1, height: 1 }, spot, DODGE_NEAR)) continue;
      const to = cornerFor(w, m, going, spot);
      if (to) slideTo(w, to);
    }
  }, 8);
}
// a new size, keeping hold of the corner of the widget that's closest to a corner of the screen
function sizeWidget(w, cfg, size) {
  const side = (r) => {
    const a = screen.getDisplayMatching(r).workArea;
    return { right: r.x + r.width / 2 > a.x + a.width / 2, low: r.y + r.height / 2 > a.y + a.height / 2 };
  };
  // held by the same corner until it's dragged somewhere else, so going through the sizes brings it back to the same place
  cfg.grip = cfg.grip || side(cfg.out ? cfg.bounds : w.getBounds());
  const grow = (r, { right, low }) => {
    return { ...size, x: right ? r.x + r.width - size.width : r.x, y: low ? r.y + r.height - size.height : r.y };
  };
  const now = grow(w.getBounds(), cfg.out ? side(w.getBounds()) : cfg.grip);
  if (cfg.out) cfg.bounds = grow(cfg.bounds, cfg.grip); else cfg.bounds = now;
  w.setBounds(now);
  if (cfg.out) slideTo(w, cornerFor(w));
  saveWidgets();
}
const sizeItems = (list) => Object.entries(WIDGET_SIZES).map(([name, size]) => ({
  label: name, type: 'radio', enabled: list.length > 0,
  checked: list.length > 0 && list.every((c) => c.bounds && c.bounds.width === size.width && c.bounds.height === size.height),
  click: () => list.forEach((c) => { const w = widgetWins.get(c.id); if (w && !w.isDestroyed()) sizeWidget(w, c, size); }),
}));
function popWidget(w, cfg, out) {
  if (!!cfg.out === out) return;
  const d = dodgeOf(w);
  if (out) cfg.bounds = d.sliding ? { ...w.getBounds(), x: d.to.x, y: d.to.y } : w.getBounds(); // where it goes back to
  cfg.out = out;
  w.setIgnoreMouseEvents(out);
  placeWidget(w, cfg);
  if (out) slideTo(w, cornerFor(w));
  else { w.setSize(cfg.bounds.width, cfg.bounds.height); slideTo(w, onScreen(cfg.bounds) ? cfg.bounds : cornerFor(w)); }
  watchMouse();
  saveWidgets();
  w.webContents.send('widget', cfg);
  if (tray) tray.setToolTip(trayTip());
}
// the menu bar item (Windows: next to the clock): a click pops the widgets out, or back in; a right-click has the rest
let tray = null;
const openWidgets = () => (settings.widgets || []).filter((c) => widgetWins.has(c.id));
const trayTip = () => (openWidgets().some((c) => c.out) ? 'Pop the widget in' : 'Pop the widget out');
function popAll() {
  const list = openWidgets();
  if (!list.length) { addWidget(null, true); return; } // none yet: a new one, popped out
  const out = !list.some((c) => c.out);
  for (const c of list) popWidget(widgetWins.get(c.id), c, out);
}
function makeTray() {
  try {
    const mac = process.platform === 'darwin';
    const img = nativeImage.createFromPath(path.join(__dirname, 'renderer', mac ? 'trayTemplate.png' : 'icon.ico'));
    if (mac) img.setTemplateImage(true); // black or white to match the menu bar
    tray = new Tray(img);
    tray.setToolTip(trayTip());
    tray.on('click', popAll);
    tray.on('right-click', () => tray.popUpContextMenu(Menu.buildFromTemplate([
      { label: trayTip(), click: popAll },
      { type: 'separator' },
      ...sizeItems(openWidgets()),
      { type: 'separator' },
      { label: 'Add a widget', click: () => addWidget() },
      { type: 'separator' },
      { label: 'Open VIZUALIZE', click: showMain },
      { label: 'Quit VIZUALIZE', click: () => app.quit() },
    ])));
  } catch (e) { log('no menu bar item: ' + e.message); }
}
function widgetMenu(w, cfg) {
  const many = ((settings.layout && settings.layout.presets) || [0, 0, 0, 0]).length;
  Menu.buildFromTemplate([
    { label: cfg.out ? 'Pop in' : 'Pop out', click: () => popWidget(w, cfg, !cfg.out) },
    { type: 'separator' },
    { label: 'On the desktop', type: 'radio', enabled: !cfg.out, checked: !cfg.top, click: () => setWidgetTop(w, cfg, false) },
    { label: 'On top of other windows', type: 'radio', enabled: !cfg.out, checked: !!cfg.top, click: () => setWidgetTop(w, cfg, true) },
    { type: 'separator' },
    ...Array.from({ length: many }, (_, i) => ({
      label: 'Preset ' + (i + 1), type: 'radio', checked: cfg.preset === i,
      click: () => { cfg.preset = i; saveWidgets(); w.webContents.send('widget', cfg); },
    })),
    { type: 'separator' },
    ...sizeItems([cfg]),
    { type: 'separator' },
    { label: 'Show video', type: 'checkbox', checked: cfg.video !== false, click: () => setWidgetVideo(cfg, cfg.video === false) },
    { type: 'separator' },
    { label: 'Add another widget', click: () => addWidget(cfg) },
    { label: 'Remove this widget', click: () => w.close() },
    { type: 'separator' },
    { label: 'Open VIZUALIZE', click: showMain },
    { label: 'Quit VIZUALIZE', click: () => app.quit() },
  ]).popup({ window: w });
}
ipcMain.handle('widget-add', () => { addWidget(); return widgetWins.size; });
ipcMain.handle('widget-clear', () => { for (const w of [...widgetWins.values()]) w.close(); return 0; });
ipcMain.handle('widget-pop', () => { popAll(); return openWidgets().some((c) => c.out); });
ipcMain.handle('widget-count', () => widgetWins.size);
// the widget's own Preset and On top buttons
ipcMain.handle('widget-set', (e, change) => {
  const w = winOf(e), cfg = w && widgetOf(w);
  if (!cfg || !change) return null;
  if (Number.isInteger(change.preset)) { cfg.preset = change.preset; saveWidgets(); }
  if (typeof change.top === 'boolean') setWidgetTop(w, cfg, change.top);
  if (typeof change.out === 'boolean') popWidget(w, cfg, change.out);
  return cfg;
});
// listening to the computer's sound needs a click on the page first; a widget starts by itself, so it's allowed from here
ipcMain.handle('widget-listen', (e) => { if (winOf(e) && widgetOf(winOf(e))) e.sender.executeJavaScript('window.__vzListen && window.__vzListen()', true).catch(() => {}); });

ipcMain.handle('settings', (e) => { const w = winOf(e); return { ...settings, widget: (w && widgetOf(w)) || null }; });
// Ctrl+R (Dylan's own copy): close and reopen the app, back on the page it was on. Only works when a file called
// vizualize-restart.on sits next to VIZUALIZE.exe (or when running from the source folder)
const restartOn = () => { try { return !app.isPackaged || fs.existsSync(path.join(path.dirname(process.execPath), 'vizualize-restart.on')); } catch { return false; } };
let resumeTo = (process.argv.find((a) => a.startsWith('--resume=')) || '').slice('--resume='.length);
ipcMain.handle('restart-info', () => ({ on: restartOn(), resume: resumeTo }));
ipcMain.handle('restart', (_e, page) => {
  if (!restartOn()) return;
  const args = process.argv.slice(1).filter((a) => !a.startsWith('--resume'));
  args.push('--resume=' + (['start', 'stage', 'edit'].includes(page) ? page : 'start'));
  const b = win.getNormalBounds();
  args.push('--resume-win=' + (win.isFullScreen() ? 'full' : win.isMaximized() ? 'max' : 'win') + ',' + [b.x, b.y, b.width, b.height].join(','));
  log('restarting (Ctrl+R) back to ' + page);
  quitting = true; // the widgets stay in the settings and come back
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
ipcMain.handle('set-snap', (_e, on) => { settings.snap = !!on; saveSettings(); return settings.snap; });
ipcMain.handle('set-layout', (_e, layout) => { settings.layout = layout; saveSettings(); for (const w of widgetWins.values()) if (!w.isDestroyed()) w.webContents.send('layout', layout); return true; });
ipcMain.handle('find-visuals', async (_e, track) => { try { return await yt.findVisuals(track); } catch (e) { console.error(e); return []; } });
ipcMain.handle('song-meta', async (_e, track) => {
  const meta = await extras.songMeta(track);
  const own = covers.get((track.artist + '|' + track.title).toLowerCase());
  if (own && !meta.art) meta.art = own; // the music app's own cover only when nothing was found online
  return meta;
});
ipcMain.handle('lyrics', (_e, track) => extras.lyrics(track));
ipcMain.handle('translate', (_e, texts) => extras.translate(Array.isArray(texts) ? texts.map(String) : []));
ipcMain.handle('ink', (e, on) => { const w = winOf(e); if (!w) return; if (on) startInk(w); else stopInk(w); });
ipcMain.handle('log', (_e, msg) => log('[screen] ' + msg));
// is the mouse over the window? (the drag handle doesn't send mouse events, so the page can't tell on its own)
ipcMain.handle('cursor-in', (e) => {
  const win = winOf(e);
  if (!win) return false;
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
// a popped out widget lives in the corners of the screen: dragged near one it jumps to it, and let go anywhere else it
// slides to the closest one that's free
const SNAP_NEAR = 50;
// the Mac's own widget sizes: small is 164, and the others are two small ones with the 16px between them
const WIDGET_SIZES = { Small: { width: 164, height: 164 }, Medium: { width: 344, height: 164 }, Large: { width: 344, height: 344 } };
const WIDGET_SIZE = WIDGET_SIZES.Medium; // a new one
const WIDGET_PAD = 20; // widgets keep this far from the screen's edges, like the Mac's own
const corners = (r, area) => {
  const A = { x: area.x + WIDGET_PAD, y: area.y + WIDGET_PAD, r: area.x + area.width - WIDGET_PAD, b: area.y + area.height - WIDGET_PAD };
  return [A.x, A.r - r.width].flatMap((x) => [A.y, A.b - r.height].map((y) => ({ ...r, x, y })));
};
function snapSpot(r, c) {
  return corners(r, screen.getDisplayNearestPoint(c).workArea).find((q) => Math.abs(q.x - r.x) <= SNAP_NEAR && Math.abs(q.y - r.y) <= SNAP_NEAR) || r;
}
// the app's own window (Settings: Snap to corners): the screen has the same nine spots as the edit page (corners, middles
// of the edges, centre). Dragged near one it jumps to it, keeping its size, and lets go when it's dragged further
function snapWindow(r, c) {
  const A = screen.getDisplayNearestPoint(c).workArea; // without the taskbar, or the Mac's menu bar and Dock
  const near = (v, list) => list.reduce((a, q) => (Math.abs(q - v) < Math.abs(a - v) ? q : a));
  const x = near(r.x, [A.x, A.x + Math.round((A.width - r.width) / 2), A.x + A.width - r.width]);
  const y = near(r.y, [A.y, A.y + Math.round((A.height - r.height) / 2), A.y + A.height - r.height]);
  return Math.abs(x - r.x) <= SNAP_NEAR && Math.abs(y - r.y) <= SNAP_NEAR ? { ...r, x, y } : r;
}
// dragging from anywhere on the visual page moves the window: it follows the mouse until the button is let go
let moveTimer = null;
let moveWin = null; // the window being dragged
let snapped = null; // the window's size before it was snapped to half or a quarter of the screen
ipcMain.handle('move-start', (e) => {
  const win = winOf(e);
  const widget = win && widgetOf(win);
  if (widget) delete widget.grip;
  if (!win || win.isDestroyed() || win.isFullScreen()) return;
  let b = win.getBounds();
  const c = screen.getCursorScreenPoint();
  // a snapped window goes back to its own size as you drag it away, staying under the mouse
  if (snapped && !widget) {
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
    const r = { x: p.x - ox, y: p.y - oy, width: b.width, height: b.height };
    win.setBounds(widget ? (widget.out ? snapSpot(r, p) : r) : settings.snap ? snapWindow(r, p) : r);
  }, 10);
  moveWin = win;
});
// with Snap to corners off, letting go at the edge of the screen snaps like Windows: top = full screen, left / right = half,
// a corner = a quarter
ipcMain.handle('move-end', (e) => {
  const was = !!moveTimer;
  clearInterval(moveTimer); moveTimer = null; moveWin = null;
  const from = winOf(e);
  if (was && from && widgetOf(from)) {
    if (widgetOf(from).out) slideTo(from, cornerFor(from)); // popped out: to the closest corner
    return;
  }
  if (settings.snap || !was || !win || win.isDestroyed() || from !== win) return;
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

ipcMain.handle('win', (e, action) => {
  if (!win || winOf(e) !== win) return null;
  if (action === 'quit') { if (widgetWins.size) hideMain(); else app.quit(); }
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
  showMain();
});

app.whenReady().then(async () => {
  loadSettings();
  await createWindow();
  for (const cfg of settings.widgets || []) openWidget(cfg);
  makeTray();
  app.on('activate', showMain); // Mac: clicking the Dock icon brings the app's window back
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
