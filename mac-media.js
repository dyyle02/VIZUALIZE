// Mac: what's playing in Spotify and Apple Music, and play / pause / next / previous for them.
// Windows does this with now-playing.ps1 and media-control.ps1; a Mac asks the apps directly with AppleScript.
// The first time, macOS asks "VIZUALIZE wants to control Spotify" (or Music): that has to be allowed.
const { execFile } = require('child_process');

// the apps VIZUALIZE can follow on a Mac: the process name, and the name VIZUALIZE knows it by
const APPS = [
  { proc: 'Spotify', id: 'Spotify', ms: true, art: true },
  { proc: 'Music', id: 'AppleMusic', ms: false, art: false },
];

const run = (cmd, args) => new Promise((resolve) => {
  execFile(cmd, args, { timeout: 4000 }, (err, out) => resolve(err ? null : String(out)));
});
// asking an app that isn't open would open it, so check first
const isOpen = async (proc) => (await run('/usr/bin/pgrep', ['-x', proc])) !== null;

function script(a) {
  return `tell application "${a.proc}"
  set s to (player state as string)
  if s is "stopped" then return "stopped"
  set t to current track
  set out to s & tab & (name of t) & tab & (artist of t) & tab & (album of t) & tab & (player position as string) & tab & ((duration of t) as string)
  ${a.art ? 'try\n    set out to out & tab & (artwork url of t)\n  end try' : ''}
  return out
end tell`;
}
// numbers can come back with a comma for the decimal point, depending on the Mac's region
const num = (s) => { const n = parseFloat(String(s || '').replace(',', '.')); return Number.isFinite(n) ? n : null; };

async function read(a) {
  if (!(await isOpen(a.proc))) return null;
  const out = await run('/usr/bin/osascript', ['-e', script(a)]);
  if (out === null) return null;
  const line = out.replace(/\n$/, '');
  if (line === 'stopped') return { app: a.id, title: '', artist: '', album: '', playing: false, position: null, duration: null };
  const [state, title, artist, album, pos, dur, art] = line.split('\t');
  let d = num(dur);
  if (d !== null && a.ms) d /= 1000;
  return {
    app: a.id, title: title || '', artist: artist || '', album: album || '',
    playing: state === 'playing', position: num(pos), duration: d, art: art && /^https?:/.test(art) ? art : '',
  };
}

let timer = null;
const sentArt = new Map();
// calls onSessions(list) about once a second, in the same shape now-playing.ps1 gives on Windows
function start(onSessions) {
  stop();
  let busy = false;
  timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      const list = (await Promise.all(APPS.map(read))).filter(Boolean);
      for (const s of list) {
        const key = s.app + '|' + s.artist + '|' + s.title;
        if (s.art && sentArt.get(s.app) !== key) { s.thumb = s.art; sentArt.set(s.app, key); }
        delete s.art;
      }
      onSessions(list);
    } catch { /* try again next time */ }
    busy = false;
  }, 1000);
}
function stop() { if (timer) clearInterval(timer); timer = null; }

// play / pause / next / previous in the app being followed (or whichever of them is open)
async function control(action, appId) {
  const verb = { play: 'play', pause: 'pause', next: 'next track', previous: 'previous track' }[action] || 'pause';
  let a = APPS.find((x) => x.id === appId);
  if (!a || !(await isOpen(a.proc))) {
    a = null;
    for (const x of APPS) if (await isOpen(x.proc)) { a = x; break; }
  }
  if (!a) return false;
  return (await run('/usr/bin/osascript', ['-e', `tell application "${a.proc}" to ${verb}`])) !== null;
}

module.exports = { start, stop, control };
