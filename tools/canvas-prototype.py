import json, re, os
OUT=os.environ.get('OUT','/home/claude/cv/project/App.dc.html')
OPEN_EDIT=os.environ.get('OPEN_EDIT')=='1'
R='/home/claude/vizualize-repo/renderer/'
app=open(R+'app.js').read()
layoutjs=open(R+'layout.js').read()
css=open(R+'style.css').read()
html=open(R+'index.html').read()
COVER='/_blob/645bebb349982290b917330c197a88df'

# ---- the app's code, pointed at this board instead of the window
body=app[app.index('(() => {')+len('(() => {'):app.rindex('})();')]
body=body.replace("  const api = window.storm;\n","").replace("  const VZ = window.VZ;\n","")
body=body.replace("  const $ = (s) => document.querySelector(s);\n","").replace("  const body = document.body;\n","")
body=body.replace('document.querySelectorAll(','root.querySelectorAll(').replace('document.querySelector(','root.querySelector(')
body=body.replace('document.body','root').replace('document.documentElement','root')
body=body.replace('window.innerWidth','WW()').replace('window.innerHeight','HH()')
body=body.replace('ev.clientX','cx(ev)').replace('ev.clientY','cy(ev)').replace('e.clientX','cx(e)').replace('e.clientY','cy(e)').replace('setSizeFrom(e.y)','setSizeFrom(cy(e))')
body=re.sub(r"([\w$]+(?:\.querySelector\('[^']*'\))?|\$\('[^']*'\)|sizePop\.querySelector\('[^']*'\))\.getBoundingClientRect\(\)", r"lrect(\1)", body)
assert 'getBoundingClientRect' not in body, [m for m in re.findall(r".{40}getBoundingClientRect", body)]
body=body.replace("const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });","throw new Error('the prototype has no sound to listen to');")
body=body.replace('tryAgain < 2 &&','tryAgain < 0 &&')
# keys only while this board has focus (click it first), never the whole canvas
body=body.replace("window.addEventListener('keydown'","root.addEventListener('keydown'")
body+="\n    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (screen === 'stage') applyStage(); if (screen === 'edit') renderEdit(); });\n"
body=body.replace("  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') api.win('fullscreen-off'); });\n","")
assert 'window.storm' not in body

# ---- styles: the page is this board
css=re.sub(r"@font-face \{[^}]*\}\n?","",css)
css=css.replace("position: fixed","position: absolute")
css=css.replace("html, body {", ".vzb {")
css=re.sub(r"\bbody\.", ".vzb.", css)
css=css.replace(":root {", ".vzb {")

# ---- the page: all three screens, with a plain box where the video player goes
st=html.index('<body'); st=html.index('>',st)+1
en=html.index('<script src="layout.js">')
page=html[st:en].replace('<webview id="ytv"', '<div id="ytv"').replace('</webview>','</div>')
page=re.sub(r"<!--.*?-->","",page,flags=re.S)

pre = r'''
    const root = this.boardEl;
    if (!root || root._vz) return;
    root._vz = true;
    root.classList.add('vzb', 'screen-start');
    root.tabIndex = -1;
    root.style.outline = 'none';
    root.addEventListener('pointerdown', () => root.focus({ preventScroll: true }));
    const style = document.createElement('style');
    style.textContent = __CSS__;
    root.appendChild(style);
    const holder = document.createElement('div');
    holder.innerHTML = __HTML__;
    while (holder.firstChild) root.appendChild(holder.firstChild);
    __LAYOUTJS__
    const VZ = window.VZ;
    const $ = (s) => root.querySelector(s);
    const body = root;
    // sizes and mouse positions inside this 1280 x 720 board, whatever the canvas zoom
    const WW = () => 1280, HH = () => 720;
    const scale = () => { const r = root.getBoundingClientRect(); return { r, k: r.width / 1280 || 1 }; };
    const cx = (e) => { const s = scale(); return (e.clientX - s.r.left) / s.k; };
    const cy = (e) => { const s = scale(); return (e.clientY - s.r.top) / s.k; };
    const lrect = (el) => { const s = scale(), b = el.getBoundingClientRect(); const left = (b.left - s.r.left) / s.k, top = (b.top - s.r.top) / s.k; return { left, top, x: left, y: top, width: b.width / s.k, height: b.height / s.k, right: left + b.width / s.k, bottom: top + b.height / s.k }; };
    // a stand-in for the desktop side: one song playing (made up), its lyrics, and no videos, so the album cover shows
    const SONG = { app: 'spotify', title: 'Song Title', artist: 'Artist Name', album: 'Album Name', duration: 196 };
    const WORDS = ['(instrumental)', 'Lights on the water, we drove all night', 'Counting the exits, nothing in sight', 'You said the static sounded like rain',
      'I turned it up and called out your name', 'Every song was ours for a minute', 'Every window had the moon in it', 'Hold on, hold on, the road is long',
      'Hum it again till the morning comes', 'Lights on the water, we drove all night', 'Counting the exits, nothing in sight', 'You said the static sounded like rain',
      'I turned it up and called out your name', 'Hold on, hold on, the road is long', 'Hum it again till the morning comes'];
    const LINES = WORDS.map((text, i) => ({ t: i * 12, text }));
    let started0 = Date.now(), playing0 = true, pausedAt = 0;
    const pos = () => playing0 ? ((Date.now() - started0) / 1000) % SONG.duration : pausedAt;
    let mediaCb = null;
    const media = () => ({ apps: [{ key: 'spotify', name: 'Spotify' }], current: { ...SONG, playing: playing0, position: pos() } });
    let dbP = null;
    const layoutDb = () => dbP || (dbP = Promise.race([window.claude && window.claude.use ? window.claude.use('db').catch(() => null) : Promise.resolve(null), new Promise((r) => setTimeout(() => r(null), 4000))]));
    const api = {
      // the layout (presets) made on this board is kept in the design's own storage, so it's there next time (and Claude can read it)
      settings: async () => {
        const db = await layoutDb();
        let L = null;
        try { const v = db && await db.doc('app/layout').get(); L = v && (v.data !== undefined ? v.data : v); L = L && (L.layout || L); } catch (e) { L = null; }
        // (also kept in this browser, so a new version of the board doesn't lose them)
        if (!(L && Array.isArray(L.presets))) { try { L = JSON.parse(localStorage.getItem('vizualize-layout') || 'null'); } catch (e) { L = null; } }
        return L && Array.isArray(L.presets) ? { apps: ['spotify'], layout: L } : { apps: ['spotify'] };
      },
      setLayout: (L) => {
        try { localStorage.setItem('vizualize-layout', JSON.stringify(L)); } catch (e) { /* no storage here */ }
        layoutDb().then((db) => { if (db) db.doc('app/layout').set({ layout: JSON.parse(JSON.stringify(L)) }).catch(() => {}); });
      },
      setApps: () => Promise.resolve(), log: () => {}, ink: () => {}, win: () => {},
      onMedia: (cb) => { mediaCb = cb; setTimeout(() => cb(media()), 50); setInterval(() => cb(media()), 2000); },
      media: (what) => { if (what === 'pause') { pausedAt = pos(); playing0 = false; } if (what === 'play') { started0 = Date.now() - pausedAt * 1000; playing0 = true; } if (mediaCb) mediaCb(media()); },
      songMeta: () => Promise.resolve({ art: '__COVER__', date: 'Mar 6, 2026' }),
      lyrics: () => Promise.resolve({ synced: true, lines: LINES.map((l) => ({ ...l })) }),
      translate: () => Promise.resolve({ lang: 'en' }),
      findVisuals: () => new Promise((r) => setTimeout(() => r([]), 1500)),
      onCover: () => {}, onBrightness: () => {}, onFullscreen: () => {},
      cursorIn: () => Promise.resolve(true), adblockRelax: () => {}, pullOut: () => {}, pullEnd: () => {}, moveStart: () => {}, moveEnd: () => {},
      copyText: (t) => { try { return navigator.clipboard.writeText(t); } catch (e) { return Promise.resolve(); } },
      pasteText: () => { try { return navigator.clipboard.readText(); } catch (e) { return Promise.resolve(''); } },
      youtubeStatus: () => Promise.resolve(false), youtubeSignin: () => Promise.resolve(false), youtubeSignout: () => Promise.resolve(false),
    };
    (() => {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.95" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="linear" slope="2.2" intercept="-0.6"/><feFuncG type="linear" slope="2.2" intercept="-0.6"/><feFuncB type="linear" slope="2.2" intercept="-0.6"/></feComponentTransfer></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>';
      root.style.setProperty('--grain-img', 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")');
    })();
'''
pre=pre.replace('__CSS__',json.dumps(css)).replace('__HTML__',json.dumps(page)).replace('__LAYOUTJS__',layoutjs).replace('__COVER__',COVER)
code=pre+body
if OPEN_EDIT: code += "\n    setTimeout(() => show('edit'), 400);\n"

head='''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>VIZUALIZE · App</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Syne:wght@800&amp;family=Instrument+Sans:wght@400;500;600;700&amp;family=IBM+Plex+Mono:wght@400;500;600;700&amp;family=Outfit:wght@300;400;500;600;700&amp;family=Playfair+Display:wght@400;500;700&amp;display=swap" rel="stylesheet">
<style>
body{margin:0}
</style>
</helmet>
<div ref="{{boardRef}}" style="width: 1280px; height: 720px; position: relative; overflow: hidden; background: #000000; color: #ffffff; font-family: 'Instrument Sans', system-ui, sans-serif; user-select: none"></div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":1280,"height":720}}'>
class Component extends DCLogic {
  constructor(props) {
    super(props);
    // this board runs the app itself (start page, visual page, edit page) with a made-up song playing
    this.boardRef = (el) => { this.boardEl = el; };
  }
  componentDidMount() {
'''
tail='''
  }
  renderVals() {
    return { boardRef: this.boardRef };
  }
}
</script>
</body>
</html>
'''
out=head+code+tail
assert out.count('</script')==2, out.count('</script')
if OPEN_EDIT: out=out.replace('<title>VIZUALIZE · App</title>','<title>VIZUALIZE · Old edit page</title>')
open(OUT,'w').write(out)
print('ok', len(out))
