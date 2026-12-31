/* VIZUALIZE — renderer */
(() => {
  const api = window.storm;
  const VZ = window.VZ;
  const $ = (s) => document.querySelector(s);
  const body = document.body;
  const SPEED = 450; // px per second, for the opening logo
  // the squares' screen-change flights take as long as the opening move of the logo squares
  let SCREEN_TIME = 0.25;
  // a widget: this same page in its own small window, always on the visual page (see "widgets" in main.js)
  const query = new URLSearchParams(typeof location === 'object' ? location.search : '');
  const WIDGET = query.has('widget');
  const NO_VIDEO = WIDGET && query.get('video') === '0';
  if (WIDGET) { body.classList.add('widget'); document.documentElement.classList.toggle('see-through', NO_VIDEO); document.documentElement.classList.toggle('round', query.has('round')); }

  // ======================================================================
  // saved settings: which apps to follow, and the four layout presets
  // ======================================================================
  let apps = ['spotify'];
  let layout = { preset: 0, presets: VZ.defaults() };
  const preset = () => layout.presets[layout.preset];
  let saveTimer = null;
  function saveLayout() {
    if (WIDGET) { api.widgetSet({ preset: layout.preset }); return; } // a widget only picks which preset it shows
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => api.setLayout(layout), 250);
  }
  function useLayout(L) {
    if (!L || !Array.isArray(L.presets)) return;
    const d = VZ.defaults();
    // presets saved by the old edit page are turned into blocks the first time
    layout = { preset: Math.min(d.length - 1, Math.max(0, L.preset | 0)), presets: d.map((p, i) => VZ.repair(L.presets[i], p)) };
  }
  api.settings().then((s) => {
    if (s && Array.isArray(s.apps)) apps = s.apps;
    useLayout(s && s.layout);
    if (s) snapOn = s.snap !== false;
    if (WIDGET) { useWidget(s && s.widget); show('stage'); return; }
    if (screen === 'edit') renderEdit();
    if (screen === 'stage') applyStage();
  });

  // ======================================================================
  // screens
  // ======================================================================
  let screen = 'start';
  let lastMove = 0;
  function show(name, opts) {
    const prev = screen;
    screen = name;
    body.classList.remove('screen-start', 'screen-stage', 'screen-edit');
    body.classList.add('screen-' + name);
    if (prev === 'stage' && name !== 'stage') leaveStage();
    if (name === 'start') openStart(opts && opts.back);
    if (name === 'edit') openEdit();
    if (name === 'stage') enterStage();
  }

  // labels show for 3 seconds when a page opens, then all go at once
  function flashTips(section) {
    section.classList.add('show-tips');
    clearTimeout(section._tips);
    section._tips = setTimeout(() => { section.classList.remove('show-tips'); if (section === stage && Date.now() - lastMove > 3000) stage.classList.add('controls-off'); }, 3000);
  }

  // where the four squares sit around the name (from the middle of the window)
  let cross = null;
  function saveCross() {
    const W = window.innerWidth, H = window.innerHeight;
    cross = {};
    startEl.querySelectorAll('.sq-btn').forEach((b) => {
      const r = b.querySelector('.sq').getBoundingClientRect();
      cross[b.dataset.key] = [r.left + r.width / 2 - W / 2, r.top + r.height / 2 - H / 2];
    });
  }

  // leaving the visual or edit page: the four edge squares fly back around the name, then the starting page shows
  let flying = false;
  function flyHome(section, done) {
    if (flying) return;
    flying = true;
    section.classList.add('flying');
    section.classList.remove('show-tips');
    const W = window.innerWidth, H = window.innerHeight;
    const c = cross || { exit: [0, 57], start: [0, -57], edit: [-123, 0], listen: [123, 0] };
    let longest = 0;
    section.querySelectorAll('[data-sq]').forEach((b) => {
      const sq = b.querySelector('.sq');
      const goal = c[b.dataset.sq];
      if (!sq || !goal) return;
      const r = sq.getBoundingClientRect();
      const dx = W / 2 + goal[0] - (r.left + r.width / 2), dy = H / 2 + goal[1] - (r.top + r.height / 2);
      const t = SCREEN_TIME;
      longest = Math.max(longest, t);
      sq.style.transition = 'transform ' + t.toFixed(3) + 's linear';
      sq.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
    });
    setTimeout(() => {
      section.querySelectorAll('[data-sq] .sq').forEach((sq) => { sq.style.transition = 'none'; sq.style.transform = ''; });
      section.classList.remove('flying');
      flying = false;
      done();
    }, longest * 1000 + 30);
  }

  // ======================================================================
  // STARTING PAGE
  // ======================================================================
  const startEl = $('#start');
  let launching = false;
  let firstOpen = true;

  function sqOf(key) { return startEl.querySelector('[data-key="' + key + '"] .sq'); }

  function openStart(back) {
    launching = false;
    startEl.classList.remove('panel-open', 'short-open');
    ['exit', 'start', 'edit', 'listen'].forEach((k) => { const s = sqOf(k); s.style.transition = 'none'; s.style.transform = ''; });
    if (back || !firstOpen) {
      startEl.classList.add('sq-on', 'ready', 'title-on');
      requestAnimationFrame(saveCross);
      return;
    }
    firstOpen = false;
    // opening: the four squares start together as the logo, hold, move out, then the name appears
    startEl.classList.remove('ready', 'title-on', 'sq-on');
    const go = () => {
      const W = window.innerWidth, H = window.innerHeight;
      const goal = { start: [0, -20], exit: [0, 20], edit: [-20, 0], listen: [20, 0] };
      let longest = 0;
      const back = {};
      Object.keys(goal).forEach((k) => {
        const s = sqOf(k);
        const r = s.getBoundingClientRect();
        const dx = W / 2 + goal[k][0] - (r.left + r.width / 2), dy = H / 2 + goal[k][1] - (r.top + r.height / 2);
        s.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
        back[k] = Math.hypot(dx, dy) / SPEED;
        longest = Math.max(longest, back[k]);
      });
      saveCross();
      // (kept short whatever happened to the window while it opened: a window resized or maximized mid-way made it crawl)
      SCREEN_TIME = Math.min(0.35, Math.max(0.15, longest));
      startEl.classList.add('sq-on');
      setTimeout(() => {
        Object.keys(goal).forEach((k) => { const s = sqOf(k); s.style.transition = 'transform ' + back[k].toFixed(3) + 's linear'; s.style.transform = ''; });
        setTimeout(() => startEl.classList.add('ready', 'title-on'), longest * 1000);
      }, 500);
    };
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(go));
  }

  // squares fly in a straight line to the edges, then the next page opens
  function launch(next) {
    if (launching || !startEl.classList.contains('ready')) return;
    launching = true;
    saveCross();
    startEl.classList.remove('panel-open', 'short-open', 'ready');
    const W = window.innerWidth, H = window.innerHeight;
    let longest = 0;
    ['exit', 'start', 'edit', 'listen'].forEach((k) => {
      const s = sqOf(k);
      const r = s.getBoundingClientRect();
      let d = 0, t = 'none';
      // each square flies straight out to the edge it sits nearest (Start is on top, Exit at the bottom)
      const cx = r.left + r.width / 2 - W / 2, cy = r.top + r.height / 2 - H / 2;
      if (Math.abs(cy) >= Math.abs(cx)) {
        if (cy < 0) { d = r.top; t = 'translateY(' + -d + 'px)'; } else { d = H - r.bottom; t = 'translateY(' + d + 'px)'; }
      } else if (cx > 0) { d = W - r.right; t = 'translateX(' + d + 'px)'; } else { d = r.left; t = 'translateX(' + -d + 'px)'; }
      const dur = SCREEN_TIME;
      longest = Math.max(longest, dur);
      s.style.transition = 'transform ' + dur.toFixed(3) + 's linear';
      s.style.transform = t;
    });
    setTimeout(next, longest * 1000 + 30);
  }

  startEl.querySelectorAll('.sq-btn').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const k = b.dataset.key;
    if (!startEl.classList.contains('ready')) return;
    if (k === 'start') launch(() => show('stage'));
    else if (k === 'edit') launch(() => show('edit'));
    else if (k === 'exit') {
      // Shortcuts: the keys, and what the visual page's buttons do
      startEl.classList.remove('panel-open');
      startEl.classList.toggle('short-open');
      b.setAttribute('aria-expanded', String(startEl.classList.contains('short-open')));
    } else if (k === 'listen') {
      startEl.classList.remove('short-open');
      startEl.classList.toggle('panel-open');
      b.setAttribute('aria-expanded', String(startEl.classList.contains('panel-open')));
      renderPicker();
    }
  }));
  startEl.addEventListener('click', () => startEl.classList.remove('panel-open', 'short-open'));
  $('#media-panel').addEventListener('click', (e) => e.stopPropagation());
  $('#short-panel').addEventListener('click', (e) => e.stopPropagation());

  // media picker: only apps playing something right now; all browsers count as one "Browser"
  const BROWSERS = ['chrome', 'edge', 'firefox', 'opera', 'brave'];
  let snapOn = true; // the app's window sticks to the corners, edges and middle of the screen
  function renderPicker() {
    const panel = $('#media-panel');
    if (!startEl.classList.contains('panel-open')) return;
    panel.innerHTML = '';
    const head = (t) => { const h = document.createElement('p'); h.className = 'ehead'; h.textContent = t; panel.appendChild(h); };
    head('Media');
    const rows = [];
    const seen = new Set();
    appList.filter((a) => !a.missing).forEach((a) => {
      const isB = BROWSERS.includes(a.key);
      const key = isB ? 'browser' : a.key;
      if (seen.has(key)) return;
      seen.add(key);
      const keys = isB ? BROWSERS : [a.key];
      rows.push({ key, name: isB ? 'Browser' : a.name, keys, on: keys.some((k) => apps.includes(k)) });
    });
    if (!rows.length) {
      const p = document.createElement('p');
      p.className = 'empty';
      p.textContent = 'Nothing is playing right now';
      panel.appendChild(p);
    }
    rows.forEach((r) => {
      const b = document.createElement('button');
      b.className = 'check' + (r.on ? ' on' : '');
      b.setAttribute('role', 'checkbox');
      b.setAttribute('aria-checked', String(r.on));
      b.innerHTML = '<span class="box"></span><span></span>';
      b.lastChild.textContent = r.name;
      b.addEventListener('click', async (e) => {
        e.stopPropagation();
        apps = r.on ? apps.filter((k) => !r.keys.includes(k)) : [...new Set([...apps, ...r.keys])];
        await api.setApps(apps);
        renderPicker();
      });
      panel.appendChild(b);
    });
    // optional: sign in with YouTube Premium for no ads (on Google's own page; signing out clears it)
    head('YouTube');
    const yt = document.createElement('button');
    yt.className = 'check yt-account' + (ytSigned ? ' on' : '');
    yt.setAttribute('role', 'checkbox');
    yt.setAttribute('aria-checked', String(ytSigned));
    yt.innerHTML = '<span class="box"></span><span></span>';
    yt.lastChild.textContent = ytSigned ? 'YouTube signed in (click to sign out)' : 'Sign in to YouTube Premium (no ads)';
    yt.addEventListener('click', async (e) => {
      e.stopPropagation();
      ytSigned = ytSigned ? await api.youtubeSignout() : await api.youtubeSignin();
      renderPicker();
    });
    panel.appendChild(yt);
    // presets: copy all four as text (to keep or share), or paste ones copied before
    head('Presets');
    const act = (label, fn) => {
      const b = document.createElement('button');
      b.className = 'check act';
      b.innerHTML = '<span class="box"></span><span></span>';
      b.lastChild.textContent = label;
      b.addEventListener('click', async (e) => {
        e.stopPropagation();
        const said = await fn();
        b.lastChild.textContent = said;
        setTimeout(() => { b.lastChild.textContent = label; }, 1500);
      });
      panel.appendChild(b);
    };
    act('Copy presets', async () => {
      await api.copyText(JSON.stringify({ vizualize: 'presets', presets: layout.presets }));
      return 'Copied';
    });
    act('Paste presets', async () => {
      let got = null;
      try {
        // forgiving: words around the presets, or the curly quotes some apps put in, don't matter
        const raw = String(await api.pasteText()).replace(/[\u201c\u201d\u201e\u2033]/g, '"');
        const from = raw.search(/[{[]/), to = Math.max(raw.lastIndexOf('}'), raw.lastIndexOf(']'));
        const t = JSON.parse(raw.slice(from, to + 1));
        got = Array.isArray(t) ? t : t && Array.isArray(t.presets) ? t.presets : null;
      } catch { got = null; }
      if (!got || !got.length) return 'No presets to paste';
      const d = VZ.defaults();
      layout = { preset: 0, presets: d.map((p, i) => VZ.repair(got[i], p)) };
      saveLayout();
      return 'Pasted';
    });
    // widgets: the visual page in its own small windows (right-click one for its menu)
    if (api.widgetAdd) {
      head('Window');
      const sn = document.createElement('button');
      sn.className = 'check' + (snapOn ? ' on' : '');
      sn.setAttribute('role', 'checkbox');
      sn.setAttribute('aria-checked', String(snapOn));
      sn.innerHTML = '<span class="box"></span><span>Snap to corners</span>';
      sn.addEventListener('click', async (e) => { e.stopPropagation(); snapOn = await api.setSnap(!snapOn); renderPicker(); });
      panel.appendChild(sn);
      act('Add a widget', async () => { await api.widgetAdd(); return 'Added'; });
      // the same as clicking the menu bar item, in case that's hidden (a full menu bar, or the notch)
      act('Pop widgets out or in', async () => ((await api.widgetPop()) ? 'Popped out' : 'Popped in'));
      act('Remove all widgets', async () => { const n = await api.widgetCount(); await api.widgetClear(); return n ? 'Removed' : 'No widgets to remove'; });
    }
    // a small window: the list moves up (and scrolls if it has to) so all of it can be reached
    panel.style.top = panel.style.maxHeight = '';
    const r = panel.getBoundingClientRect();
    if (r.bottom > window.innerHeight - 10) {
      panel.style.top = (10 - Math.min(r.top - 10, r.bottom - window.innerHeight + 10)) + 'px';
      panel.style.maxHeight = (window.innerHeight - 20) + 'px';
    }
  }
  window.addEventListener('resize', renderPicker); // it only draws while it's open
  let ytSigned = false;
  if (api.youtubeStatus) api.youtubeStatus().then((s) => { ytSigned = !!s; renderPicker(); }).catch(() => {});

  // ======================================================================
  // media: what is playing
  // ======================================================================
  let current = null;
  let currentAt = 0;
  let appList = [];
  let trackKey = null;
  let track = null;

  function songPos() {
    if (!current || typeof current.position !== 'number') return null;
    return current.position + (current.playing ? (Date.now() - currentAt) / 1000 : 0);
  }

  api.onMedia((m) => {
    appList = m.apps || [];
    current = m.current;
    currentAt = Date.now();
    if (screen === 'start') renderPicker();
    if (!current || !current.title) trackKey = null;
    if (current && current.title) {
      const key = (current.artist + ' — ' + current.title).toLowerCase();
      if (key !== trackKey) {
        trackKey = key;
        track = { title: current.title, artist: current.artist, album: current.album || '', duration: current.duration || 0 };
        if (screen === 'stage') loadTrack();
      } else if (track && !track.duration && current.duration) {
        track.duration = current.duration;
      }
    }
    if (screen === 'stage') syncState();
  });

  // ======================================================================
  // VISUAL PAGE
  // ======================================================================
  const stage = $('#stage');
  const stageParts = {};
  VZ.ORDER.forEach((id) => {
    const el = VZ.buildPart(id, false);
    if (id === 'viz') {
      // live visualizer: every column is 6 squares tall, lit from the bottom
      el.querySelectorAll('.vc').forEach((c) => { c.innerHTML = '<span></span>'.repeat(6); });
    }
    $('#stage-parts').appendChild(el);
    stageParts[id] = el;
  });
  const f = (id, key) => stageParts[id].querySelectorAll('[data-f="' + key + '"]');
  const setText = (id, key, t) => f(id, key).forEach((e) => { e.textContent = t; });

  let seq = 0;
  let visuals = [];
  let vIndex = 0;
  let userPaused = false;
  let srcPaused = false;
  let stuck = false;
  let lyr = { synced: false, lines: [] };
  let meta = { art: null, date: '' };
  let inStage = false;
  let frozen = false;

  function enterStage() {
    inStage = true;
    frozen = false;
    userPaused = false;
    stage.classList.remove('show-pause', 'show-play', 'frozen', 'controls-off');
    flashTips(stage);
    updatePresetTip();
    applyStage();
    if (WIDGET) api.widgetListen(); else startAudio();
    if (track && current && current.title) loadTrack(); else syncState();
  }

  function leaveStage() {
    if (!inStage) return;
    inStage = false;
    seq++;
    stopVideo();
    stopAudio();
    api.ink(false);
    stage.className = 'screen';
    body.classList.remove('ink-dark');
  }

  // how big the window is next to the full screen: parts shrink and grow with it, so a layout looks the same in a window
  function viewScale() {
    // everything is sized for a 1280 x 720 window (1x) and grows or shrinks with the window, so a layout looks the
    // same at any size: twice as big at 2560 x 1440. Whichever of width or height is tighter decides
    if (typeof WW === 'function') return 1; // the design canvas board is 1280 x 720
    return Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  }

  // which parts show, how they look, and where they sit
  // in a widget words are never smaller than about 10px, the cover 36px and the media buttons 16px
  const WIDGET_LEAST = { title: 0.7, artist: 0.77, album: 0.86, date: 0.86, timeline: 0.86, visual: 0.86, lyrics: 0.67, cover: 0.47, mprev: 0.8, mplay: 0.8, mnext: 0.8 };
  // those sizes can make the lyrics run into the song info beside them: then the lyrics wrap in the room that's left
  // (and long song info wraps in its own half)
  function widgetRoom(p, W, H) {
    if (!p.blocks.lyrics) return null;
    const box = (id) => (p.blocks[id] && stageParts[id].style.display !== 'none' ? stageParts[id].getBoundingClientRect() : null);
    const l = box('lyrics');
    const info = ['cover', 'title', 'artist', 'album', 'date'].map((id) => [id, box(id)]).filter(([, b]) => b && b.width);
    if (!l || !info.some(([, b]) => b.left < l.right + 6 && b.right > l.left - 6 && b.top < l.bottom && b.bottom > l.top)) return null;
    const left = Math.min(...info.map(([, b]) => b.left)), right = Math.max(...info.map(([, b]) => b.right));
    const align = VZ.opt(p, 'lyrics').align;
    if (align === 'center') return null; // one above the other: nothing beside it to make room for
    const opt = { ...p.opt };
    // a small widget has no room side by side: the song info goes to the top, the lyrics under it
    if (W < 240) {
      const blocks = { ...p.blocks };
      const root = info.map(([id]) => id).find((id) => !blocks[id].rel);
      if (!root) return null;
      const top = Math.min(...info.map(([, b]) => b.top)), me = stageParts[root].getBoundingClientRect();
      const x = p.blocks.cover && p.blocks.cover.rel ? 40 : 20;
      blocks[root] = { u: x / W, v: (16 + Math.max(0, me.top - top)) / H };
      blocks.lyrics = { u: (align === 'right' ? W - 36 : 16) / W, v: (H - 36) / H };
      info.forEach(([id, b]) => { if (id !== 'cover' && b.width > W - 76) opt[id] = { ...opt[id], wrap: 'Fit', fitW: (W - 76) / W }; });
      opt.lyrics = { ...opt.lyrics, valign: 'bottom', wrap: 'Fit', fitW: (W - 32) / W };
      return { ...p, blocks, opt };
    }
    // the far edge of the song info, no more than just past the middle
    const edge = align === 'right' ? Math.min(right, W * 0.5) : Math.max(left, W * 0.5);
    info.forEach(([id, b]) => {
      const room = align === 'right' ? edge - b.left : b.right - edge;
      if (id !== 'cover' && b.width > room + 1) opt[id] = { ...opt[id], wrap: 'Fit', fitW: Math.max(40, room) / W };
    });
    opt.lyrics = { ...opt.lyrics, wrap: 'Fit', fitW: Math.max(90, align === 'right' ? l.right - edge - 10 : edge - l.left - 10) / W };
    return { ...p, opt };
  }
  function applyStage() {
    if (screen !== 'stage') return;
    const p = preset();
    // parts with nothing to show yet are left out (song info, lyrics and the rest keep showing while a video loads or an ad is skipped)
    const hasSong = !!(track && current && current.title);
    const shown = (id) => {
      if (!p.blocks[id]) return false;
      if (!hasSong && !VZ.VIZ_PARTS.includes(id)) return false;
      if (id === 'date' && !meta.date) return false;
      if (id === 'album' && (!track || !track.album)) return false;
      if (id === 'lyrics' && !lyr.lines.length) return false;
      if (id === 'upnext') return false; // Windows doesn't share the queue
      if (id === 'visual' && !(started && visuals[vIndex])) return false;
      return true;
    };
    stage.classList.toggle('bw', p.filter === 'Mono' || p.filter === 'Grain/mono');
    stage.classList.toggle('grain', p.filter === 'Grain' || p.filter === 'Grain/mono');
    stage.classList.toggle('dim', p.filter === 'Dim');
    // Black / White: no visuals, just the colour, with the words in the other one
    stage.classList.toggle('plain-black', p.filter === 'Black');
    stage.classList.toggle('plain-white', p.filter === 'White');
    if (p.filter === 'Black' || p.filter === 'White') setInk(p.filter === 'White');
    const scale = viewScale();
    const W = window.innerWidth, H = window.innerHeight;
    VZ.styleParts(stageParts, p, scale, shown, W, WIDGET ? WIDGET_LEAST : null);
    measureTitle(p);
    VZ.place(stageParts, VZ.arrange(stageParts, p, W, H, scale, shown).pos);
    const q = WIDGET ? widgetRoom(p, W, H) : null;
    if (q) {
      VZ.styleParts(stageParts, q, scale, shown, W, WIDGET_LEAST);
      VZ.place(stageParts, VZ.arrange(stageParts, q, W, H, scale, shown).pos);
    }
  }

  function updatePresetTip() {
    $('#preset-tip').textContent = 'Preset ' + (layout.preset + 1);
    $('#c-preset').setAttribute('aria-label', 'Preset ' + (layout.preset + 1) + ', click for the next one');
  }

  // listening (no song) → finding (song, no visual yet) → playing
  function syncState() {
    if (!inStage || frozen) return;
    const hasSong = !!(current && current.title);
    if (!hasSong) {
      stage.classList.add('loading');
      stage.classList.remove('has-visual');
      stopVideo();
      api.ink(false);
      setInk(false);
      applyStage();
      return;
    }
    const nowPaused = !current.playing;
    if (nowPaused !== srcPaused) {
      srcPaused = nowPaused;
      stage.classList.toggle('show-pause', srcPaused || userPaused);
      if (!srcPaused) { stage.classList.add('show-play'); clearTimeout(playTimer); playTimer = setTimeout(() => stage.classList.remove('show-play'), 500); }
      // music started again from the music app itself: drop our pause too
      if (!srcPaused && userPaused) { userPaused = false; stage.classList.remove('show-pause'); }
      if (srcPaused) pauseVideo(); else if (!userPaused) resumeVideo();
    }
    updateInfo();
  }

  async function loadTrack() {
    const my = ++seq;
    stopVideo();
    visuals = [];
    vIndex = 0;
    userPaused = false;
    srcPaused = !current.playing;
    stage.classList.remove('has-visual', 'yt-on', 'fallback-on', 'show-pause', 'show-play');
    stage.classList.toggle('show-pause', srcPaused);
    stage.classList.add('loading');
    api.ink(false);
    setInk(false);
    meta = { art: null, date: '' };
    lyr = { synced: false, lines: [] };
    lyrIndex = -2;
    lyrMinW = 0;
    titleText = null;
    updateInfo();

    api.songMeta(track).then((m) => {
      if (my !== seq) return;
      meta = m;
      updateInfo();
      if (stage.classList.contains('fallback-on')) showFallback();
    });
    api.lyrics(track).then((l) => {
      if (my !== seq) return;
      lyr = l;
      renderLyrics(true);
      applyStage();
      // lyrics in another language get their English meaning underneath
      const texts = l.lines.map((x) => x.text || '');
      const getEnglish = (tries) => api.translate(texts).then((t) => {
        if (my !== seq) return;
        // translation was busy: try again a bit later
        if ((!t || (!t.lines && t.lang !== 'en')) && tries > 0) { setTimeout(() => getEnglish(tries - 1), 15000); return; }
        if (!t || !t.lines || t.lang === 'en') return;
        lyr.lines.forEach((x, i) => { x.en = t.lines[i] || ''; });
        lyr.translated = true;
        renderLyrics(true);
      });
      if (l.lines.length) getEnglish(2);
    });
    // a widget without the video: just the words and shapes
    if (NO_VIDEO) { stage.classList.remove('loading'); return; }
    let list = await api.findVisuals(track).catch(() => []);
    // nothing found can mean the connection wasn't ready (just woke up, just went online): try twice more
    for (let tryAgain = 0; tryAgain < 2 && !list.length && my === seq; tryAgain++) {
      await new Promise((r) => setTimeout(r, 3000));
      if (my !== seq) return;
      api.log('no videos yet, searching again');
      list = await api.findVisuals(track).catch(() => []);
    }
    if (my !== seq) return;
    visuals = list;
    api.log('found ' + visuals.length + ' videos');
    if (visuals.length) playIndex(0);
    else showFallback();
  }

  api.onCover((c) => {
    if (!track || !c || !c.art || meta.art) return; // only fills in when nothing was found online
    if (c.key !== (track.artist + ' — ' + track.title).toLowerCase()) return;
    meta = { ...meta, art: c.art };
    updateInfo();
    if (stage.classList.contains('fallback-on')) showFallback();
  });

  // ---------- song info ----------
  function fmt(sec) {
    if (!sec && sec !== 0) return '';
    const s = Math.max(0, Math.round(sec));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function updateInfo() {
    if (!track) { applyStage(); return; }
    f('cover', 'art').forEach((e) => { e.style.backgroundImage = meta.art ? 'url("' + meta.art + '")' : ''; });
    if (titleText !== track.title) { titleText = track.title; setText('title', 'title', track.title); }
    setText('artist', 'artist', track.artist);
    setText('album', 'album', track.album);
    setText('date', 'date', meta.date || '');
    setText('timeline', 'length', fmt(track.duration || (current && current.duration) || 0));
    const v = visuals[vIndex];
    setText('visual', 'visual', v ? v.title : '');
    applyStage();
  }

  // long titles slide in a loop; they may reach the middle of the window
  let titleText = null;
  let titleMeasured = '';
  function measureTitle() {
    // the song name shows in full, however long
    const el = stageParts.title;
    el.querySelector('.title-box').style.maxWidth = '';
    el.querySelector('.title-box').style.width = '';
    el.querySelector('.title-track').classList.remove('marquee');
  }


  // ---------- lyrics ----------
  let lyrIndex = -2;
  let lyrMinW = 0;
  function activeIndex() {
    if (!lyr.lines.length) return -1;
    if (!lyr.synced) return 0;
    const p = songPos();
    if (p === null) return 0;
    let i = -1;
    // a line changes right when it's sung (not early)
    for (let k = 0; k < lyr.lines.length; k++) { if (lyr.lines[k].t <= p) i = k; else break; }
    return i;
  }
  function lineAt(i) {
    const l = lyr.lines[i];
    return l ? (l.text || '♪') : '';
  }
  let slideAt = 0;
  function renderLyrics(force) {
    const i = activeIndex();
    if (i === lyrIndex && !force) return;
    if (i !== lyrIndex && lyrIndex !== -2) slideAt = performance.now();
    lyrIndex = i;
    // the lines of the song around the one being sung: how many before and after it depends on the lyrics style
    // (1 line, 3 lines, all lines) and its up/down align (top: it comes first; bottom: it comes last; middle: in between)
    const rows = VZ.lyricRows(VZ.opt(preset(), 'lyrics'));
    lyrBefore = rows.before; lyrCount = rows.before + rows.after + 1;
    for (let d = 0; d < LYR_ROWS; d++) {
      const li = i - lyrBefore + d;
      setText('lyrics', 'l' + d, d === lyrBefore ? (i < 0 ? '♪' : lineAt(i)) : (li >= 0 && lineAt(li)) || '\u00a0');
      // the lines already sung (above the one being sung) fade back
      lyrRows[d].className = d === lyrBefore ? 'now' : d < lyrBefore ? 'dim past' : 'dim';
    }
    const tbox = stageParts.lyrics.querySelector('.lyrics');
    tbox.classList.toggle('translated', !!lyr.translated);
    Array.from({ length: LYR_ROWS }, (_, d) => d).forEach((d, n) => {
      const L = lyr.lines[i - lyrBefore + d];
      const en = L && L.en && L.en.toLowerCase() !== (L.text || '').toLowerCase() ? L.en : '';
      f('lyrics', 't' + n).forEach((e) => { e.textContent = en ? '(' + en + ')' : '\u00a0'; e.style.visibility = en ? '' : 'hidden'; });
    });
    // the lyrics area is as wide as the lines on screen now: it only makes room when a long line comes up
    // never wider than the window allows: a longer line goes onto a second line instead of off the screen
    const box = stageParts.lyrics.querySelector('.lyrics');
    box.style.minWidth = ''; box.style.width = '';
    applyStage();
  }

  // lyrics keep moving: each line travels up one row over the time it is sung,
  // so long lines move slowly and quick ones faster, and the line being sung stays near the middle
  const lyrTrack = stageParts.lyrics.querySelector('.lyr-track');
  // enough rows for a tall lyrics box (its height in lines decides how many show)
  const LYR_ROWS = 24;
  while (lyrTrack.children.length < LYR_ROWS) {
    const n = lyrTrack.children.length;
    const row = lyrTrack.lastElementChild.cloneNode(true);
    row.className = 'dim'; row.style.display = 'none';
    row.children[0].dataset.f = 'l' + n; row.children[1].dataset.f = 't' + n;
    lyrTrack.appendChild(row);
  }
  const lyrRows = [...lyrTrack.children];
  let lyrBefore = 0, lyrCount = 3;
  function lyricsProgress() {
    if (!lyr.synced || !lyr.lines.length || lyrIndex < 0) return 0;
    const p = songPos();
    const a = lyr.lines[lyrIndex], b = lyr.lines[lyrIndex + 1];
    if (p === null || !a || !b || b.t <= a.t) return 0;
    return Math.max(0, Math.min(1, (p - a.t) / (b.t - a.t)));
  }
  const rotEl = stageParts.lyrics.querySelector('[data-f="rot"]');
  const rotTr = stageParts.lyrics.querySelector('[data-f="rot-tr"]');
  function brainrotFrame(k) {
    const full = lyrIndex < 0 ? '...' : lineAt(lyrIndex);
    const words = full.split(/\s+/).filter(Boolean);
    // words come in about as fast as they're sung (a word every quarter second or so, longer words a bit slower),
    // never faster than the line itself, so the full line then stays up until the next one
    let n = words.length;
    const a = lyr.lines[lyrIndex], b = lyr.lines[lyrIndex + 1], p = songPos();
    if (lyr.synced && a && p !== null) {
      const gap = b ? b.t - a.t : 4;
      const sing = Math.min(gap * 0.85, words.reduce((s, w) => s + 0.22 + w.length * 0.04, 0));
      const t = p - a.t;
      n = Math.max(1, Math.min(words.length, Math.ceil(words.length * (sing > 0 ? t / sing : 1))));
    }
    const shown = words.slice(0, n).join(' ');
    if (rotEl.textContent !== shown) rotEl.textContent = shown;
    // English meaning above, small, in brackets
    const L = lyr.lines[lyrIndex];
    const en = lyr.translated && L && L.en && L.en.toLowerCase() !== (L.text || '').toLowerCase() ? '(' + L.en + ')' : '';
    rotEl.parentNode.classList.toggle('translated', !!lyr.translated);
    if (rotTr.textContent !== en) rotTr.textContent = en;
  }
  let lyrPlacedH = -2;
  (function lyricsFrame() {
    requestAnimationFrame(lyricsFrame);
    if (!inStage || frozen || !lyr.lines.length) return;
    renderLyrics(false);
    // once the line being sung is done (its words have had time to be sung, or the next line is about to start),
    // it turns grey like the lines already sung, until the next line comes in
    const la = lyr.lines[lyrIndex], lb = lyr.lines[lyrIndex + 1], lp = songPos();
    let over = false;
    if (lyr.synced && la && lp !== null) {
      const words = (la.text || '').split(/\s+/).filter(Boolean).length;
      const end = Math.min(lb ? lb.t : Infinity, la.t + 1.2 + words * 0.4);
      over = lp >= end;
    }
    const nowRow = lyrRows[lyrBefore];
    if (nowRow && nowRow.classList.contains('past') !== over) nowRow.classList.toggle('past', over);
    const k = lyricsProgress();
    // when the line changes, everything glides up one row smoothly (eases out over 0.45 s)
    const t = Math.min(1, (performance.now() - slideAt) / 450);
    const off = 1 - (1 - Math.pow(1 - t, 3));
    const h = lyrRows[0].offsetHeight || 17; // the line leaving (it may take two lines when it wraps)
    const box = stageParts.lyrics.querySelector('.lyrics');
    // the lyrics area shows its lines (1, 3 or more); a line too long for a row wraps and the area grows to fit it
    const normalH = parseFloat(getComputedStyle(box).fontSize) * 1.2;
    const n = lyrCount;
    // rows past the ones that show (plus the one sliding in) are left out, so they don't widen the area
    lyrRows.forEach((r, j) => { const d = j <= n ? '' : 'none'; if (r.style.display !== d) r.style.display = d; });
    const fourH = Math.max(n * normalH, lyrRows.slice(0, n).reduce((sum, r) => sum + r.offsetHeight, 0));
    const brain = VZ.opt(preset(), 'lyrics').lstyle === 'Brainrot';
    if (!brain) box.style.height = fourH + 'px'; else box.style.height = '';
    // the lyrics grew or shrank (a wrapped line came or went): place everything again, so they grow from their spot
    const hNow = brain ? -1 : Math.round(fourH);
    if (hNow !== lyrPlacedH) { lyrPlacedH = hNow; applyStage(); }
    lyrTrack.style.transform = 'translateY(' + (off * h).toFixed(2) + 'px)';
    // a line shows only while it sits fully inside the lyrics area, and disappears at once when it moves past the edge
    // (lines already sung are faded by their class)
    lyrRows.forEach((r) => {
      const top = r.offsetTop - lyrRows[0].offsetTop + off * h;
      if (r.style.opacity) r.style.opacity = '';
      r.style.visibility = top >= -0.5 && top + r.offsetHeight <= fourH + 0.5 ? 'visible' : 'hidden';
    });
    // brainrot: words pop in one at a time over the line
    if (brain) brainrotFrame(k);
  })();

  // ---------- video ----------
  // YouTube's embeddable player is blocked for many music videos (error 150),
  // so the regular YouTube page is loaded hidden and only its video is shown.
  const wv = $('#ytv');
  let watchdog = null;
  let started = false;
  let last = null;
  let loading = false;
  let loadStart = 0;
  let noVideoRuns = 0;

  const CLEAN_CSS = `
    html, body { overflow: hidden !important; background: #000 !important; }
    #masthead-container, ytd-masthead, #guide, tp-yt-app-drawer, #secondary, #below, #comments, ytd-watch-metadata,
    #related, ytd-popup-container, tp-yt-iron-overlay-backdrop, #chat, ytd-engagement-panel-section-list-renderer,
    .ytp-chrome-top, .ytp-chrome-bottom, .ytp-gradient-top, .ytp-gradient-bottom, .ytp-watermark, .ytp-pause-overlay,
    .ytp-ce-element, .ytp-cards-teaser, .ytp-endscreen-content, .ytp-videowall-still, .ytp-paid-content-overlay,
    .ytp-large-play-button, .ytp-spinner, .ytp-contextmenu, .ytp-autonav-endscreen, .ytp-iv-player-content,
    .iv-branding, .annotation, .ytp-suggested-action, .ytp-bezel, .ytp-tooltip, .ytp-caption-window-container,
    .ytp-overlay-bottom-right, .ytp-player-content, .ytp-skip-ad, ytd-mealbar-promo-renderer, #dialog { display: none !important; }
    #movie_player, .html5-video-player, #player-container, #player, #full-bleed-container {
      position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important;
      max-width: none !important; max-height: none !important; z-index: 2147483646 !important; background: #000 !important; }
    .html5-video-container { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; }
    video.html5-main-video { position: fixed !important; left: 0 !important; top: 0 !important; width: 100vw !important;
      height: 100vh !important; object-fit: cover !important; z-index: 2147483647 !important; }
  `;
  const PROBE = `(() => {
    const v = document.querySelector('video.html5-main-video') || document.querySelector('video');
    const pe = document.querySelector('yt-playability-error-supported-renderers');
    const err = !!document.querySelector('.ytp-error') || !!(pe && !pe.hidden && pe.offsetHeight > 0 && pe.innerText.trim().length > 0);
    if (!v) return { none: true, err, url: location.href, title: document.title, text: (document.body ? document.body.innerText : '').replace(/\s+/g, ' ').slice(0, 140) };
    v.muted = true;
    // a sharp picture (YouTube otherwise picks a low one for a player it thinks is small): 1080p, or the best below it.
    // Set once per video, so it never makes the video stop and load again
    try {
      const mp = document.getElementById('movie_player');
      const vid = new URLSearchParams(location.search).get('v');
      if (mp && mp.getAvailableQualityLevels && window.__vzQ !== vid) {
        const lv = mp.getAvailableQualityLevels().filter((q) => q !== 'auto');
        const order = ['hd1080', 'hd720', 'large', 'medium'];
        const pick = order.find((q) => lv.includes(q)) || lv[lv.length - 1];
        if (pick) { mp.setPlaybackQualityRange(pick, pick); window.__vzQ = vid; }
      }
    } catch (e) { /* the player isn't ready yet */ }
    return { t: v.currentTime, d: v.duration || 0, paused: v.paused, ended: v.ended, ready: v.readyState,
             ad: !!document.querySelector('.ad-showing'), err, url: location.href };
  })()`;
  const run = (js) => (wv && wv.executeJavaScript ? wv.executeJavaScript(js).catch(() => null) : Promise.resolve(null));
  const vidPlay = () => run(`(() => { const v = document.querySelector('video'); if (v) { v.muted = true; v.play().catch(() => {}); } })()`);
  const vidPause = () => run(`(() => { const v = document.querySelector('video'); if (v) v.pause(); })()`);
  const vidSeek = (t) => run(`(() => { const v = document.querySelector('video'); if (v) v.currentTime = ${Math.max(0, t)}; })()`);

  let pendingUrl = null;
  function load(url) {
    try {
      const r = wv.loadURL(url);
      if (r && r.catch) r.catch(() => {});
      pendingUrl = null;
    } catch {
      pendingUrl = url;
    }
  }
  wv.addEventListener('dom-ready', () => {
    try { wv.setAudioMuted(true); } catch { /* ignore */ }
    try { wv.insertCSS(CLEAN_CSS).catch(() => {}); } catch { /* ignore */ }
    if (pendingUrl) { const u = pendingUrl; pendingUrl = null; load(u); }
  });

  function playIndex(i) {
    if (!inStage) return;
    const v = visuals[i];
    if (!v) { showFallback(); return; }
    vIndex = i;
    started = false;
    loadStart = Date.now();
    last = null;
    loading = true;
    api.log('playing ' + v.tier + ' ' + v.id + ' ' + v.title);
    stage.classList.remove('fallback-on', 'yt-on', 'cover-fill');
    coverTurn = false;
    const p = v.sync ? Math.max(0, Math.floor((songPos() || 0) + 1)) : 0;
    load('https://www.youtube.com/watch?v=' + v.id + (p ? '&t=' + p + 's' : ''));
    clearTimeout(watchdog);
    const fire = () => {
      if (!inStage || started) return;
      // an ad playing (or one that just finished) isn't the video failing: give it more time
      if (inAd || Date.now() - adEndedAt < 8000) { watchdog = setTimeout(fire, 2000); return; }
      // what the page looked like, so a stuck start can be traced in the log
      const st = last ? (last.none ? 'no video on the page' : 'ready ' + last.ready + ', ' + (last.paused ? 'paused' : 'playing') + ', at ' + (last.t || 0).toFixed(1) + 's' + (last.ad ? ', ad' : '')) : 'page not loaded';
      api.log('video ' + v.id + ' did not start (' + st + '), trying the next one' + (last && last.none ? ' | page: ' + (last.title || '') + ' | ' + (last.text || '') : ''));
      // two pages in a row with no video at all: the ad blocker's page scripts may be breaking YouTube, turn them off
      // it had an ad first: the video itself is usually fine, so give it one more go before moving on
      if (adSince > loadStart && !v.retried) { v.retried = true; api.log('it had an ad first: trying ' + v.id + ' once more'); playIndex(vIndex); return; }
      noVideoRuns = last && last.none ? noVideoRuns + 1 : 0;
      if (noVideoRuns >= 2 && api.adblockRelax) api.adblockRelax();
      nextVisual(true);
    };
    watchdog = setTimeout(fire, 10000);
  }

  setInterval(async () => {
    if (!inStage || !loading || frozen) return;
    const s = await run(PROBE);
    if (!s || !inStage || frozen) return;
    // right after switching videos the old page can still answer (already ended, say): only listen to the new one
    const want = visuals[vIndex] && visuals[vIndex].id;
    if (want && !(s.url || '').includes(want)) return;
    last = s;
    if (s.err) { api.log('youtube page error on ' + (visuals[vIndex] && visuals[vIndex].id)); loading = false; nextVisual(true); return; }
    if (s.none) return;
    setAd(!!s.ad);
    if (s.ad) {
      // still stuck on an ad after 12 seconds: load the video again (usually comes back without the ad)
      if (Date.now() - adSince > 12000) { api.log('stuck on an ad, reloading the video'); adSince = Date.now(); playIndex(vIndex); return; }
      // an ad got through: press Skip if it's there, otherwise race through it (16x) and jump to its end when it's a short one
      run(`(() => {
        const b = document.querySelector('.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern');
        if (b) b.click();
        const v = document.querySelector('video');
        if (v) {
          v.muted = true;
          v.playbackRate = 16;
          if (isFinite(v.duration) && v.duration > 0 && v.duration < 120 && v.currentTime < v.duration - 0.2) v.currentTime = v.duration - 0.1;
        }
      })()`);
      if (s.paused && !userPaused && !srcPaused) vidPlay();
      return;
    }
    if (!started) {
      if (s.ready >= 2 && !s.paused) {
        started = true;
        clearTimeout(watchdog);
        noVideoRuns = 0;
        api.log('video started after ' + ((Date.now() - loadStart) / 1000).toFixed(1) + 's');
        try { wv.insertCSS(CLEAN_CSS).catch(() => {}); } catch { /* ignore */ } // YouTube's own page bits stay hidden
        stage.classList.add('yt-on', 'has-visual');
        stage.classList.remove('loading');
        api.ink(true);
        if (userPaused || srcPaused) vidPause();
        updateInfo();
      } else if (s.paused && !userPaused && !srcPaused) {
        vidPlay();
      }
      return;
    }
    if (s.ended) { nextVisual(false); return; } // goes on to the next visual, and from the last back to the first
    if (s.paused && !userPaused && !srcPaused) vidPlay();
  }, 400);

  let inAd = false;
  let coverTurn = false; // the album cover is showing between the last visual and the first
  let adSince = 0;
  let adEndedAt = 0;
  function setAd(on) {
    if (on === inAd) return;
    inAd = on;
    if (on) adSince = Date.now(); else adEndedAt = Date.now();
    stage.classList.toggle('ad', on);
    if (on) { api.log('ad playing, hiding it'); setInk(false); }
    else run(`(() => { const v = document.querySelector('video'); if (v) v.playbackRate = 1; })()`);
    if (!on && started) {
      const v = visuals[vIndex];
      const p = songPos();
      if (v && v.sync && p !== null) vidSeek(p + 0.3);
    }
  }

  function nextVisual(broken) {
    if (!visuals.length) { showFallback(); return; }
    if (broken) {
      visuals.splice(vIndex, 1);
      if (!visuals.length) { showFallback(); return; }
      playIndex(vIndex % visuals.length);
    } else {
      playIndex((vIndex + 1) % visuals.length);
    }
  }

  function stopVideo() {
    clearTimeout(watchdog);
    setAd(false);
    loading = false;
    started = false;
    if (!pendingUrl || pendingUrl !== 'about:blank') load('about:blank');
    stage.classList.remove('yt-on');
  }

  function showFallback() {
    if (started || loading) stopVideo();
    stage.classList.add('cover-fill'); // the album cover always fills the whole window
    stage.classList.remove('loading');
    stage.classList.add('fallback-on', 'has-visual');
    const art = meta.art ? 'url("' + meta.art + '")' : '';
    api.log('album cover showing' + (stage.classList.contains('cover-fill') ? ' (full screen)' : '') + ': ' + (meta.art ? meta.art.slice(0, 80) : 'no cover found yet'));
    $('#fallback-blur').style.backgroundImage = art;
    $('#fallback-art').style.backgroundImage = art;
    if (!meta.art) setTimeout(() => { if (inStage && meta.art) showFallback(); }, 2500);
    api.ink(true);
    applyStage();
  }

  function pauseVideo() { if (started) vidPause(); }
  function resumeVideo() {
    if (!started) return;
    const v = visuals[vIndex];
    const p = songPos();
    if (v && v.sync && p !== null && last && (!last.d || p < last.d)) vidSeek(p + 0.3);
    vidPlay();
  }

  // keep music videos and visualizers in time with the song: every 5 seconds, check where the video is
  // against where the song is, and jump it back in line when they drift more than 0.4 seconds apart
  setInterval(async () => {
    if (!inStage || frozen || !started || userPaused || srcPaused || inAd) return;
    const v = visuals[vIndex];
    if (!v || !v.sync) return;
    const s = await run(PROBE);
    if (!s || s.none || s.ad || s.paused || !(s.url || '').includes(v.id)) return;
    const p = songPos();
    if (p === null || (s.d && p > s.d)) return;
    if (Math.abs(s.t - p) > 0.4) vidSeek(p + 0.15);
  }, 5000);

  // progress bar + lyrics
  setInterval(() => {
    if (!inStage || frozen || !track) return;
    const p = songPos();
    const d = track.duration || (current && current.duration) || 0;
    f('timeline', 'bar').forEach((e) => { e.style.width = (p !== null && d ? Math.min(100, (p / d) * 100) : 0) + '%'; });
  }, 200);

  // sound visualizer: listens to the computer's sound and lights squares by loudness, low notes on the left
  const vizCols = [...stageParts.viz.querySelectorAll('.vc')];
  let vizLevels = vizCols.map(() => 0);
  let audio = null; // { ctx, analyser, data, stream }
  let audioTried = false;
  async function startAudio() {
    if (audio || audioTried) return;
    audioTried = true;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      stream.getVideoTracks().forEach((t) => t.stop());
      if (!stream.getAudioTracks().length) throw new Error('no audio');
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.6;
      ctx.createMediaStreamSource(stream).connect(analyser);
      audio = { ctx, analyser, data: new Uint8Array(analyser.frequencyBinCount), wave: new Uint8Array(analyser.fftSize), stream };
      api.log('sound visualizer: listening to system audio');
    } catch (err) {
      api.log('sound visualizer: could not listen to system audio (' + (err && err.message) + ')');
    }
  }
  if (WIDGET) window.__vzListen = startAudio;
  function stopAudio() {
    if (!audio) return;
    audio.stream.getTracks().forEach((t) => t.stop());
    audio.ctx.close().catch(() => {});
    audio = null;
    audioTried = false;
  }
  // 16 bands spread evenly on a musical (log) scale from 40 Hz to 12 kHz
  function bandLevels() {
    const { analyser, data, ctx } = audio;
    analyser.getByteFrequencyData(data);
    const hzPerBin = ctx.sampleRate / analyser.fftSize;
    const out = [];
    for (let b = 0; b < 16; b++) {
      const lo = 40 * Math.pow(12000 / 40, b / 16), hi = 40 * Math.pow(12000 / 40, (b + 1) / 16);
      let sum = 0, n = 0;
      for (let i = Math.floor(lo / hzPerBin); i <= Math.ceil(hi / hzPerBin) && i < data.length; i++) { sum += data[i]; n++; }
      const v = n ? sum / n / 255 : 0;
      out.push(Math.max(0, Math.min(6, Math.round((v - 0.2) / 0.6 * 6 + b * 0.08))));
    }
    return out;
  }
  // the sound line: the shape of the sound right now, loud and jagged, with two fading copies trailing behind;
  // the pixel runner: a step on every beat
  const waveEls = ['w0', 'w1', 'w2'].map((c) => stageParts.vizline.querySelector('.' + c));
  const N_WAVE = 89;
  let waveHist = [Array(N_WAVE).fill(30), Array(N_WAVE).fill(30), Array(N_WAVE).fill(30)];
  let waveTick = 0;
  function soundLine(musicOn, now) {
    let pts;
    if (audio && musicOn) {
      audio.analyser.getByteTimeDomainData(audio.wave);
      const w = audio.wave, step = Math.floor(w.length / 2 / (N_WAVE - 1));
      // how loud it is right now: quiet parts get pushed up too, so the line is never calm while music plays
      let peak = 0;
      for (let i = 0; i < w.length; i += 8) peak = Math.max(peak, Math.abs(w[i] - 128));
      const gain = 28 / Math.max(14, peak) * 1.6;
      pts = Array.from({ length: N_WAVE }, (_, i) => 30 + Math.max(-29, Math.min(29, (w[i * step] - 128) * gain)));
    } else if (musicOn) {
      // no sound to listen to: a busy wave anyway
      pts = Array.from({ length: N_WAVE }, (_, i) => 30 + Math.max(-29, Math.min(29,
        (Math.sin(i / 2.2 + now * 9) * 18 + Math.sin(i * 1.7 - now * 23) * 8 + (Math.random() - 0.5) * 10) * (0.6 + 0.4 * Math.sin(now * 3 + i / 20)))));
    } else pts = Array(N_WAVE).fill(30);
    // the trails step back every few frames, so they hang a moment behind the line
    if (++waveTick % 4 === 0) waveHist = [pts, waveHist[0], waveHist[1]];
    else waveHist[0] = pts;
    waveEls.forEach((el, k) => el.setAttribute('d', VZ.wavePath(waveHist[k])));
  }
  // beats: a sudden jump in the low notes. The tempo is the usual gap between beats (folded into 80–180 BPM),
  // and the runner's steps are nudged toward the beats a little at a time, so it keeps an even pace
  const beat = { prev: 0, flux: 0, last: 0, gaps: [], period: 0.5, phase: 0, frame: -1, t: 0 };
  function bassLevel() {
    const { data, ctx, analyser } = audio;
    const hzPerBin = ctx.sampleRate / analyser.fftSize;
    let sum = 0, n = 0;
    for (let i = Math.floor(40 / hzPerBin); i <= Math.ceil(150 / hzPerBin); i++) { sum += data[i]; n++; }
    return n ? sum / n / 255 : 0;
  }
  function pixelRunner(musicOn, now) {
    const dt = Math.min(0.1, beat.t ? now - beat.t : 0);
    beat.t = now;
    let frame = 0;
    if (musicOn) {
      if (audio) {
        const b = bassLevel();
        const rise = Math.max(0, b - beat.prev);
        beat.prev = b;
        const onset = rise > Math.max(0.015, beat.flux * 2.5) && now - beat.last > 0.2;
        beat.flux = beat.flux * 0.95 + rise * 0.05;
        if (onset) {
          let gap = now - beat.last;
          beat.last = now;
          if (gap < 2) {
            while (gap > 0.75) gap /= 2;
            while (gap < 0.33) gap *= 2;
            beat.gaps.push(gap);
            if (beat.gaps.length > 16) beat.gaps.shift();
            if (beat.gaps.length >= 4) {
              const sorted = beat.gaps.slice().sort((x, y) => x - y);
              beat.period += (sorted[Math.floor(sorted.length / 2)] - beat.period) * 0.15;
            }
          }
          // a beat near where a step was due pulls the steps a little toward it; one far off is ignored
          const off = beat.phase - Math.round(beat.phase);
          if (Math.abs(off) < 0.35) beat.phase -= off * 0.3;
        }
      } else beat.period = 0.5;
      beat.phase += dt / beat.period;
      // one step per beat, four frames a step (the foot lands on the beat)
      frame = Math.floor(beat.phase * 4) % 4;
    }
    if (frame !== beat.frame) { beat.frame = frame; stageParts.vizrun.innerHTML = VZ.runSvg(frame); }
  }
  (function vizFrame() {
    requestAnimationFrame(vizFrame);
    if (!inStage || frozen) return;
    stageParts.mplay.classList.toggle('paused', !!(srcPaused || userPaused || !(current && current.playing)));
    const p0 = preset();
    const musicOn = !!(current && current.playing && !userPaused);
    const now = performance.now() / 1000;
    if (p0.blocks.vizline) soundLine(musicOn, now);
    if (p0.blocks.vizrun) {
      if (audio) audio.analyser.getByteFrequencyData(audio.data);
      pixelRunner(musicOn, now);
    }
    if (!p0.blocks.viz) return;
    let target;
    if (audio && musicOn) target = bandLevels();
    else if (audio) target = vizLevels.map(() => 0);
    else {
      // no access to the sound: a gentle stand-in while music plays
      const playing = current && current.playing && !userPaused;
      target = vizLevels.map((_, i) => (playing && Math.random() < 0.15 ? 1 + Math.round(Math.random() * 5 * (1 - Math.abs(i - 4) / 14)) : null));
    }
    // jump up straight away, fall back one square at a time
    vizLevels = vizLevels.map((lv, i) => {
      const t = target[i];
      if (t === null || t === undefined) return lv;
      if (t > lv) return t;
      return Math.max(t, lv - 0.25);
    });
    vizCols.forEach((c, i) => c.querySelectorAll('span').forEach((s, k) => { s.style.visibility = k < Math.round(vizLevels[i]) ? 'visible' : 'hidden'; }));
  })();

  // ---------- pause / play ----------
  // clicking the visual page doesn't pause any more: the pause and play icons only show what the music app is doing
  let playTimer = null;
  let clickTimer = null;
  stage.addEventListener('dblclick', (e) => {
    if (WIDGET || e.target.closest('.ctl, .handle-row') || frozen) return;
    clearTimeout(clickTimer);
    api.win('maximize-toggle');
  });
  function togglePause() {
    clearTimeout(playTimer);
    if (!userPaused) {
      userPaused = true;
      stage.classList.remove('show-play');
      stage.classList.add('show-pause');
      pauseVideo();
      api.media('pause', current && current.app);
    } else {
      userPaused = false;
      stage.classList.remove('show-pause');
      stage.classList.add('show-play');
      playTimer = setTimeout(() => stage.classList.remove('show-play'), 500);
      api.media('play', current && current.app);
      if (!srcPaused) resumeVideo();
    }
  }

  // the media control blocks: previous song, play/pause, next song (through Windows' media controls, like pause does)
  ['mprev', 'mplay', 'mnext'].forEach((id) => stageParts[id].querySelector('.mctl').addEventListener('click', (e) => {
    e.stopPropagation();
    if (frozen) return;
    if (id === 'mplay') togglePause();
    else api.media(id === 'mnext' ? 'next' : 'previous', current && current.app);
  }));

  // ---------- black or white, depending on the picture ----------
  let dark = false;
  function setInk(d) {
    dark = d;
    body.classList.toggle('ink-dark', d);
  }
  // the reading includes the text itself, so a big title can tip it back and forth: it only flips after
  // three readings in a row agree, and never while the music is paused (the picture isn't changing then)
  let inkVotes = 0;
  api.onBrightness((b) => {
    if (!inStage || frozen || !stage.classList.contains('has-visual') || inAd || userPaused || srcPaused
      || stage.classList.contains('plain-black') || stage.classList.contains('plain-white')) { inkVotes = 0; return; }
    const flip = (!dark && b > 0.64) || (dark && b < 0.46);
    inkVotes = flip ? inkVotes + 1 : 0;
    if (inkVotes >= 3) { inkVotes = 0; setInk(!dark); }
  });

  // ---------- edge controls ----------
  $('#c-exit').addEventListener('click', async (e) => {
    e.stopPropagation();
    if (WIDGET) { useWidget(await api.widgetSet({ out: !popped })); return; } // a widget has no Exit: its top button is Pop out / Pop in
    // everything stops where it is, the squares fly home, then the starting page shows
    frozen = true;
    stage.classList.add('frozen');
    pauseVideo();
    flyHome(stage, () => show('start', { back: true }));
  });
  // change visual: the next video; after the last one the album cover fills the screen, then it starts over at the first
  $('#c-change').addEventListener('click', (e) => {
    e.stopPropagation();
    if (coverTurn || !visuals.length || vIndex + 1 >= visuals.length) {
      if (coverTurn && visuals.length) {
        stage.classList.add('loading'); stage.classList.remove('yt-on'); applyStage();
        playIndex(0);
      } else {
        coverTurn = true;
        stage.classList.add('cover-fill');
        showFallback();
      }
      return;
    }
    stage.classList.add('loading'); stage.classList.remove('yt-on'); applyStage(); nextVisual(false);
  });
  $('#c-preset').addEventListener('click', (e) => {
    e.stopPropagation();
    layout.preset = (layout.preset + 1) % layout.presets.length;
    saveLayout();
    updatePresetTip();
    titleMeasured = '';
    applyStage();
  });
  $('#c-stick').addEventListener('click', async (e) => {
    e.stopPropagation();
    if (WIDGET) { useWidget(await api.widgetSet({ top: !stuck })); return; }
    stuck = !stuck;
    await api.win(stuck ? 'stick' : 'unstick');
    $('#stick-tip').textContent = stuck ? 'Unstick' : 'Stick';
    $('#c-stick').setAttribute('aria-label', stuck ? 'Unstick' : 'Stick');
  });
  // a widget's own settings: which preset it shows, and whether it's on the desktop or on top of other windows
  let popped = false; // popped out: over other windows, in a corner, out of the mouse's way
  function useWidget(w) {
    if (!w) return;
    popped = !!w.out;
    $('#c-exit .tip').textContent = popped ? 'Pop in' : 'Pop out';
    $('#c-exit').setAttribute('aria-label', popped ? 'Pop in' : 'Pop out');
    body.classList.toggle('popped', popped);
    layout.preset = Math.min(layout.presets.length - 1, Math.max(0, w.preset | 0));
    stuck = !!w.top;
    const name = stuck ? 'Put on desktop' : 'Put on top';
    $('#stick-tip').textContent = name;
    $('#c-stick').setAttribute('aria-label', name);
    if (screen === 'stage') { updatePresetTip(); titleMeasured = ''; applyStage(); }
  }
  if (WIDGET) {
    api.onWidget(useWidget);
    // reaching its corner it squashes a little against the side it's going to, and springs back
    if (query.has('round')) api.onWidgetLand((d) => {
      const at = (v) => (v > 0 ? '100%' : v < 0 ? '0%' : '50%');
      stage.style.transformOrigin = at(d.x) + ' ' + at(d.y);
      const s = (k) => 'scale(' + (d.x ? 1 - k : 1 - k / 6) + ', ' + (d.y ? 1 - k : 1 - k / 6) + ')';
      stage.animate([{ transform: s(0) }, { transform: s(0.07), offset: 0.25 }, { transform: s(0), offset: 0.55 }, { transform: s(0.02), offset: 0.75 }, { transform: s(0) }], { duration: 420, easing: 'ease-in-out' });
    });
    // presets changed on the edit page show in the widgets right away
    api.onLayout((L) => { const mine = layout.preset; useLayout(L); useWidget({ preset: mine, top: stuck, out: popped }); });
  }
  $('#c-min').addEventListener('click', (e) => { e.stopPropagation(); api.win('minimize'); });
  // the same buttons in the top row of the start and edit pages
  document.querySelectorAll('.win-btn[data-win]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); api.win(b.dataset.win); }));
  $('#c-max').addEventListener('click', (e) => { e.stopPropagation(); api.win('maximize-toggle'); });
  $('#c-close').addEventListener('click', (e) => { e.stopPropagation(); api.win('quit'); });

  // controls stay while the mouse is on the window and disappear when it leaves
  // ...and also after 3 seconds without the mouse moving
  let idleTimer = null;
  function wake() {
    lastMove = Date.now();
    stage.classList.remove('controls-off');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (!stage.classList.contains('show-tips')) stage.classList.add('controls-off'); }, 3000);
  }
  // leaving the page can mean the mouse went onto the drag handle at the top: the controls stay while it's
  // still over the window, and go once it has really left
  let leaveWatch = null;
  document.documentElement.addEventListener('mouseleave', () => {
    clearTimeout(idleTimer);
    clearInterval(leaveWatch);
    const check = () => (api.cursorIn ? api.cursorIn() : Promise.resolve(false)).then((inside) => {
      if (inside) return;
      clearInterval(leaveWatch);
      if (!stage.classList.contains('show-tips')) stage.classList.add('controls-off');
    }).catch(() => {});
    check();
    leaveWatch = setInterval(check, 300);
  });
  document.documentElement.addEventListener('mouseenter', () => clearInterval(leaveWatch));
  document.documentElement.addEventListener('mouseenter', wake);
  window.addEventListener('mousemove', wake);
  window.addEventListener('mousedown', wake);

  // loading squares
  let step = 0;
  setInterval(() => {
    if (frozen) return;
    step = (step + 1) % 3;
    document.querySelectorAll('#loader span').forEach((s, i) => s.classList.toggle('on', i === step));
  }, 110);

  // ======================================================================
  // EDIT PAGE — every part is a block: a square on a 20px grid that you move around, like a building game.
  // Blocks set side by side join into a group. Spots (corners, side middles, centre) hold blocks at any window size.
  // ======================================================================
  const editEl = $('#edit');
  const ui = $('#edit-ui');
  const parts = {};
  VZ.ORDER.forEach((id) => {
    const el = VZ.buildPart(id);
    $('#edit-parts').appendChild(el);
    parts[id] = el;
  });
  // enough lyric rows for "All lines"
  (() => {
    const tr = parts.lyrics.querySelector('.lyr-track');
    while (tr.children.length < 24) tr.appendChild(tr.lastElementChild.cloneNode(true));
  })();
  const G = VZ.G;
  const ed = { selected: null, solo: null, picked: [], drag: null, box: null, addOpen: false, confirmReset: false, noHover: null };
  let hist = [], future = [];
  let lastPress = null;
  const EW = () => window.innerWidth, EH = () => window.innerHeight;
  const P = () => preset();

  function fillEditSample() {
    const t = track || { title: 'Song Title', artist: 'Artist Name', album: 'Album Name' };
    parts.title.querySelectorAll('[data-f="title"]').forEach((e) => { e.textContent = t.title; });
    parts.artist.querySelector('[data-f="artist"]').textContent = t.artist || 'Artist Name';
    parts.album.querySelector('[data-f="album"]').textContent = t.album || 'Album Name';
    parts.date.querySelector('[data-f="date"]').textContent = meta.date || 'Mar 6, 2019';
    const cov = parts.cover.querySelector('[data-f="art"]');
    cov.style.backgroundImage = meta.art ? 'url("' + meta.art + '")' : '';
    cov.classList.toggle('has-art', !!meta.art);
  }
  // the edit page's lyrics: as many lines as the lyrics style shows, the one being sung where the align puts it
  const SAMPLE_BEFORE = ['The line before', 'Two lines back', 'Three lines back', 'Earlier in the verse', 'Back in the verse'];
  const SAMPLE_AFTER = ['Next lyric line', 'The line after that', 'And one more', 'And another', 'Further on', 'Near the end'];
  const sampleLine = (d) => (d === 0 ? 'Current lyric line' : d < 0 ? SAMPLE_BEFORE[(-d - 1) % SAMPLE_BEFORE.length] : SAMPLE_AFTER[(d - 1) % SAMPLE_AFTER.length]);
  function fillEditLyrics() {
    const { before, after } = VZ.lyricRows(VZ.opt(P(), 'lyrics'));
    [...parts.lyrics.querySelectorAll('.lyr-track p')].forEach((r, j) => {
      r.style.display = j <= before + after ? '' : 'none';
      r.className = j === before ? 'now' : j < before ? 'dim past' : 'dim';
      r.children[0].textContent = sampleLine(j - before);
    });
  }

  // ---------- the layout as squares ----------
  const sqNow = () => VZ.squares(P(), EW(), EH());
  function setSquares(sq, links, prefer) {
    const p = P();
    p.blocks = VZ.toPlaces(sq, links, EW(), EH(), prefer, p.blocks);
    p.links = links;
  }
  const groupOfId = (id) => VZ.groupOf(id, P().links);
  // what's highlighted: the blocks a box was dragged over, or the clicked block's group (just the block after a double-click)
  function lit() {
    if (ed.picked.length) return new Set(ed.picked);
    if (!ed.selected || !P().blocks[ed.selected]) return new Set();
    if (ed.solo) return new Set([ed.solo]);
    return new Set(groupOfId(ed.selected));
  }

  // ---------- undo / redo ----------
  const snapshot = () => JSON.stringify(P());
  function remember() { hist.push(snapshot()); if (hist.length > 100) hist.shift(); future = []; }
  function restore(j) {
    layout.presets[layout.preset] = JSON.parse(j);
    // the highlight stays on (on whatever of it still exists)
    const has = (id) => !!P().blocks[id];
    if (!has(ed.selected)) ed.selected = null;
    if (!has(ed.solo)) ed.solo = null;
    ed.picked = ed.picked.filter(has);
    saveLayout();
    renderEdit();
  }
  function undo() { if (!hist.length) return; future.push(snapshot()); restore(hist.pop()); }
  function redo() { if (!future.length) return; hist.push(snapshot()); restore(future.pop()); }

  // ---------- settings of the highlighted blocks ----------
  function setOpt(fn, only) {
    remember();
    const p = P();
    p.opt = p.opt || {};
    lit().forEach((id) => { if (!only || only(id)) p.opt[id] = { ...(p.opt[id] || {}), ...fn(VZ.opt(p, id)) }; });
    saveLayout();
    renderEdit();
  }
  const cycle = (list, v) => list[(list.indexOf(v) + 1) % list.length];
  const selOpt = () => VZ.opt(P(), ed.selected);
  const isText = (id) => VZ.TEXT_PARTS.includes(id);
  const sizeStep = (v, k) => {
    const S = VZ.SIZES;
    if (k > 0) return S.find((x) => x > v + 0.001) || v;
    return [...S].reverse().find((x) => x < v - 0.001) || v;
  };
  const ACT = {
    halign: () => { const v = cycle(VZ.H_ALIGNS, selOpt().align); setOpt(() => ({ align: v })); },
    valign: () => { const v = cycle(VZ.V_ALIGNS, selOpt().valign); setOpt(() => ({ valign: v })); },
    // a group grows and shrinks together: once its biggest block is at 600% (or its smallest at 25%) none of them change
    smaller: () => { const S = VZ.SIZES; if ([...lit()].some((id) => VZ.opt(P(), id).size <= S[0] + 0.001)) return; setOpt((o) => ({ size: sizeStep(o.size, -1) })); },
    bigger: () => { const S = VZ.SIZES; if ([...lit()].some((id) => VZ.opt(P(), id).size >= S[S.length - 1] - 0.001)) return; setOpt((o) => ({ size: sizeStep(o.size, 1) })); },
    colour: () => { const v = cycle(VZ.COLOURS, selOpt().colour); setOpt(() => ({ colour: v })); },
    font: () => { const v = cycle(VZ.FONTS, selOpt().font); setOpt(() => ({ font: v }), isText); },
    weight: () => { const v = cycle(VZ.WEIGHTS, selOpt().weight || 'Bold'); setOpt(() => ({ weight: v }), isText); },
    backdrop: () => { const v = cycle(VZ.BACKDROPS, selOpt().backdrop); setOpt(() => ({ backdrop: v })); },
    caps: () => { const v = cycle(VZ.CAPS, selOpt().caps); setOpt(() => ({ caps: v }), isText); },
    wrap: () => { const v = cycle(VZ.WRAPS, selOpt().wrap); setOpt(() => ({ wrap: v }), isText); },
    lstyle: () => { const v = cycle(VZ.LSTYLES, VZ.opt(P(), 'lyrics').lstyle); setOpt(() => ({ lstyle: v }), (id) => id === 'lyrics'); },
    filter: () => { remember(); P().filter = cycle(VZ.FILTERS, P().filter); saveLayout(); renderEdit(); },
    undo, redo,
  };

  // ---------- adding and removing blocks ----------
  function toggleBlock(id) {
    remember();
    const p = P(), sq = sqNow();
    if (p.blocks[id]) {
      delete sq[id];
      setSquares(sq, p.links.filter((k) => !k.includes(id)));
      if (p.opt) delete p.opt[id];
      if (ed.selected === id) ed.selected = null;
      ed.solo = null;
      ed.picked = ed.picked.filter((x) => x !== id);
    } else {
      // a new block goes in the middle of the screen (the first free cell from there), highlighted
      const mid = VZ.spots(EW(), EH())[4];
      const taken = (x, y) => Object.values(sq).some((q) => q.x === x && q.y === y);
      let x = mid.x;
      const y = mid.y;
      for (let r = 0; taken(x, y) && r < 30; r++) x = mid.x + ((r % 2) ? -1 : 1) * Math.ceil(r / 2) * G * 2;
      sq[id] = { x, y };
      setSquares(sq, p.links);
      ed.selected = id; ed.solo = null; ed.picked = [];
    }
    saveLayout();
    renderEdit();
  }

  // ---------- dragging blocks ----------
  function follow(onMove, onUp) {
    const up = (e) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      onUp(e);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }
  function grab(id, e) {
    e.preventDefault();
    e.stopPropagation();
    // a double click takes the block out of its group: it highlights alone and drags alone
    const now = Date.now(), dbl = lastPress && lastPress.id === id && now - lastPress.t < 350;
    lastPress = { id, t: now };
    const solo = dbl ? id : ed.solo === id ? id : null;
    const sq = sqNow(), b = sq[id];
    // pressing a block inside a box selection picks up everything highlighted; any other block clears it
    const inPick = !solo && ed.picked.length && lit().has(id);
    if (!inPick) ed.picked = [];
    const ids = solo ? [id] : inPick ? [...lit()] : groupOfId(id);
    const members = ids.map((m) => ({ id: m, dx: sq[m].x - b.x, dy: sq[m].y - b.y }));
    if (!inPick) ed.selected = id;
    ed.solo = solo;
    ed.addOpen = false;
    ed.drag = { id, solo: !!solo, members, ox: e.clientX - b.x, oy: e.clientY - b.y, fx: b.x, fy: b.y };
    follow((ev) => {
      const d = ed.drag;
      if (!d) return;
      // the block follows the mouse freely, kept inside the window
      const dxs = d.members.map((m) => m.dx), dys = d.members.map((m) => m.dy);
      d.fx = Math.max(-Math.min(...dxs), Math.min(EW() - G - Math.max(...dxs), ev.clientX - d.ox));
      d.fy = Math.max(-Math.min(...dys), Math.min(EH() - G - Math.max(...dys), ev.clientY - d.oy));
      renderEdit();
    }, drop);
    renderEdit();
  }
  // where a dragged block (and the rest of what it carries) would land: the nearest grid cell, or a spot when it's on or next to one.
  // ok is false when another block is already there (blocks never sit on top of each other)
  function landing(d) {
    let x = VZ.snap(d.fx), y = VZ.snap(d.fy);
    const near = VZ.spots(EW(), EH()).find((q) => Math.abs(q.x - x) <= G && Math.abs(q.y - y) <= G);
    if (near) { x = near.x; y = near.y; }
    const mine = new Set(d.members.map((m) => m.id));
    const at = d.members.map((m) => ({ id: m.id, x: x + m.dx, y: y + m.dy }));
    const sq = sqNow();
    const ok = at.every((t) => t.x >= 0 && t.y >= 0 && t.x <= EW() - G && t.y <= EH() - G
      && !Object.entries(sq).some(([k, q]) => !mine.has(k) && q.x === t.x && q.y === t.y));
    return { x, y, ok, at, mine };
  }
  function drop() {
    const d = ed.drag;
    ed.drag = null;
    if (!d) { renderEdit(); return; }
    const l = landing(d), sq = sqNow(), b0 = sq[d.id];
    // let go somewhere taken, or without moving (a click or double-click): nothing changes
    if (!l.ok || (b0 && l.x === b0.x && l.y === b0.y)) { renderEdit(); return; }
    remember();
    l.at.forEach((t) => { sq[t.id] = { x: t.x, y: t.y }; });
    // a block pulled out alone leaves its group; then whatever it now sits next to (side by side) joins up with it
    let links = d.solo ? P().links.filter((k) => !k.includes(d.id)) : P().links.slice();
    const has = (a, b) => links.some((k) => k.includes(a) && k.includes(b));
    l.at.forEach((t) => Object.keys(sq).forEach((k) => { if (!l.mine.has(k) && VZ.touching(t, sq[k]) && !has(t.id, k)) links.push([t.id, k]); }));
    links = links.filter(([a, b]) => sq[a] && sq[b] && VZ.touching(sq[a], sq[b]));
    setSquares(sq, links, new Set([d.id]));
    // landing on a spot sets the align to match it: top-left spot = left + top, bottom middle = centre + bottom, and so on
    const si = VZ.spots(EW(), EH()).findIndex((q) => q.x === l.x && q.y === l.y);
    if (si >= 0) {
      const p = P();
      p.opt = p.opt || {};
      l.at.forEach((t) => { p.opt[t.id] = { ...(p.opt[t.id] || {}), align: VZ.H_ALIGNS[Math.floor(si / 3)], valign: VZ.V_ALIGNS[si % 3] }; });
    }
    ed.solo = null;
    saveLayout();
    renderEdit();
  }

  // ---------- drag on the empty screen: a box. Every block it touches gets highlighted ----------
  function boxHits() {
    const b = ed.box;
    if (!b) return [];
    const l = Math.min(b.x0, b.x1), r = Math.max(b.x0, b.x1), t = Math.min(b.y0, b.y1), btm = Math.max(b.y0, b.y1);
    if (r - l < 4 && btm - t < 4) return [];
    return Object.entries(sqNow()).filter(([, q]) => q.x + G > l && q.x < r && q.y + G > t && q.y < btm).map(([k]) => k);
  }
  editEl.addEventListener('pointerdown', (e) => {
    if (screen !== 'edit' || e.button !== 0 || e.clientY < 20 || e.target.closest('button, .ctl, .top-row, .elist, .erow, .eblock')) return;
    ed.selected = null; ed.solo = null; ed.picked = []; ed.addOpen = false;
    ed.box = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY };
    follow((ev) => { if (ed.box) { ed.box.x1 = ev.clientX; ed.box.y1 = ev.clientY; renderEdit(); } }, () => {
      const ids = boxHits();
      ed.box = null;
      ed.picked = ids;
      ed.selected = ids[0] || null;
      renderEdit();
    });
    renderEdit();
  });

  // ---------- drawing the edit page ----------
  const MESH_GREY = 'repeating-conic-gradient(#6b6b6b 0 25%, transparent 0 50%) 0 0 / 2px 2px';
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  // three bars the same size (6 x 20 px, 1px apart); the one for the current align is filled, the others are 1px outlines
  const svgBars = (horiz, on) => '<svg viewBox="0 0 20 20" width="20" height="20" fill="#fff" shape-rendering="crispEdges" aria-hidden="true">'
    + [0, 1, 2].map((j) => {
      const [x, y, w, h] = horiz ? [j * 7, 0, 6, 20] : [0, j * 7, 20, 6];
      const outer = 'M' + x + ' ' + y + 'H' + (x + w) + 'V' + (y + h) + 'H' + x + 'Z';
      return '<path fill-rule="evenodd" d="' + outer + (j === on ? '' : ' M' + (x + 1) + ' ' + (y + 1) + 'V' + (y + h - 1) + 'H' + (x + w - 1) + 'V' + (y + 1) + 'Z') + '"/>';
    }).join('') + '</svg>';
  const SV = '<svg viewBox="0 0 20 20" width="20" height="20" fill="#fff" shape-rendering="crispEdges" aria-hidden="true">';
  const ICON = {
    smaller: SV + '<rect x="2" y="9" width="16" height="2"/></svg>',
    bigger: SV + '<rect x="2" y="9" width="16" height="2"/><rect x="9" y="2" width="2" height="16"/></svg>',
    fill: SV + '<rect x="1" y="5" width="18" height="2"/><rect x="1" y="9" width="18" height="2"/><rect x="1" y="13" width="10" height="2"/><rect x="0" y="2" width="1" height="16"/><rect x="19" y="2" width="1" height="16"/></svg>',
    fit: SV + '<path fill-rule="evenodd" d="M2 2H18V18H2Z M3 3V17H17V3Z"/><rect x="5" y="6" width="10" height="2"/><rect x="5" y="10" width="10" height="2"/><rect x="5" y="14" width="6" height="2"/></svg>',
    undo: SV + '<rect x="6" y="5" width="9" height="2"/><rect x="15" y="5" width="2" height="9"/><rect x="5" y="14" width="12" height="2"/><path d="M7 1L1 6L7 11Z"/></svg>',
    redo: SV + '<rect x="5" y="5" width="9" height="2"/><rect x="3" y="5" width="2" height="9"/><rect x="3" y="14" width="12" height="2"/><path d="M13 1L19 6L13 11Z"/></svg>',
  };
  const FONT_CSS = { Head: "font-family: 'Syne', sans-serif; font-weight: 800", 'Sub head': "font-family: 'IBM Plex Mono', ui-monospace, monospace", Body: "font-family: 'Outfit', system-ui, sans-serif", Serif: "font-family: 'Playfair Display', Georgia, serif" };
  const SWATCH = { 'Black/white': 'linear-gradient(135deg, #fff 50%, #000 50%)', Grey: '#a6a6a6', Red: '#ff2a2a' };
  const btn = (act, label, icon, tip) => '<button class="ebtn" data-act="' + act + '" aria-label="' + esc(label) + '">' + icon + '<span class="ctip">' + esc(tip) + '</span></button>';
  const row = (x, y, inner) => '<div class="erow" style="left: ' + x + 'px; top: ' + y + 'px">' + inner + '</div>';

  function renderEdit() {
    if (screen !== 'edit') return;
    const p = P(), W = EW(), H = EH(), scale = viewScale(), d = ed.drag;
    const sq0 = sqNow();
    // while dragging: the squares follow the mouse; the parts sit where they'd land on the grid
    const sqShow = { ...sq0 }, sqLay = { ...sq0 };
    if (d) d.members.forEach((m) => { sqShow[m.id] = { x: d.fx + m.dx, y: d.fy + m.dy }; sqLay[m.id] = { x: VZ.snap(d.fx + m.dx), y: VZ.snap(d.fy + m.dy) }; });
    const linksLay = d && d.solo ? p.links.filter((k) => !k.includes(d.id)) : p.links;
    editEl.classList.toggle('f-grain', p.filter === 'Grain' || p.filter === 'Grain/mono');
    editEl.classList.toggle('f-mono', p.filter === 'Mono' || p.filter === 'Grain/mono');
    editEl.classList.toggle('f-dim', p.filter === 'Dim');
    editEl.classList.toggle('f-black', p.filter === 'Black');
    editEl.classList.toggle('f-white', p.filter === 'White');
    VZ.styleParts(parts, p, scale, () => true, W);
    fillEditLyrics();
    const laid = VZ.arrange(parts, p, W, H, scale, () => true, sqLay, linksLay);
    VZ.place(parts, laid.pos);

    const ids = VZ.ORDER.filter((id) => sq0[id]);
    const land = d ? landing(d) : null;
    const mine = land ? land.mine : new Set();
    const L = lit();
    // while a box is being dragged, the blocks under it fill red as it goes
    boxHits().forEach((k) => L.add(k));
    const joining = new Set();
    if (land && land.ok) land.at.forEach((t) => ids.forEach((k) => { if (!mine.has(k) && VZ.touching(t, sq0[k])) joining.add(k); }));
    const filled = (k) => L.has(k) || joining.has(k);
    let html = '';
    // the spots (and their guide lines), while something is highlighted or dragged; with a group they take its shape
    const sel = ed.selected && sq0[ed.selected] ? ed.selected : null;
    const on = !!(d || sel);
    if (on) {
      let shape = [{ dx: 0, dy: 0 }];
      if (d) shape = d.members.map((m) => ({ dx: m.dx, dy: m.dy }));
      else { const s = sq0[sel]; shape = ids.filter((k) => L.has(k)).map((k) => ({ dx: sq0[k].x - s.x, dy: sq0[k].y - s.y })); }
      // the spot a dragged block would snap to turns white
      const snapTo = land && land.ok ? VZ.spots(W, H).find((q) => q.x === land.x && q.y === land.y) : null;
      VZ.spots(W, H).forEach((q) => shape.forEach((o) => { html += '<div class="espot' + (snapTo && q.x === snapTo.x && q.y === snapTo.y ? ' on' : '') + '" style="left: ' + (q.x + o.dx) + 'px; top: ' + (q.y + o.dy) + 'px"></div>'; }));
      // guide lines just outside the block's edges (the block being held, where it is now)
      const bx = d ? Math.round(d.fx) : sq0[sel].x, by = d ? Math.round(d.fy) : sq0[sel].y;
      html += '<div class="eline h" style="top: ' + (by - 1) + 'px"></div><div class="eline h" style="top: ' + (by + G) + 'px"></div>'
        + '<div class="eline v" style="left: ' + (bx - 1) + 'px"></div><div class="eline v" style="left: ' + (bx + G) + 'px"></div>';
    }
    // the blocks
    ids.forEach((k) => {
      const q = sqShow[k];
      html += '<button class="eblock' + (filled(k) ? ' lit' : '') + (mine.has(k) ? ' dragging' : '') + '" data-id="' + k + '" aria-label="' + esc(VZ.LABEL[k]) + ' block: drag to move, double-click to take it out of its group" style="left: ' + q.x + 'px; top: ' + q.y + 'px"></button>';
    });
    // the connectors: a line from the middle of one square to the other, and a thin mesh seam between two filled squares
    p.links.forEach(([a, b]) => {
      if (d && d.solo && (a === d.id || b === d.id)) return;
      if (d && mine.has(a) !== mine.has(b)) return;
      if (!sq0[a] || !sq0[b] || !VZ.touching(sq0[a], sq0[b])) return;
      const A = sqShow[a], B = sqShow[b];
      const across = Math.abs(A.y - B.y) < Math.abs(A.x - B.x);
      const left = Math.min(A.x, B.x) + G / 2, top = Math.min(A.y, B.y) + G / 2;
      if (filled(a) && filled(b)) {
        html += across ? '<div class="eseam" style="left: ' + Math.max(A.x, B.x) + 'px; top: ' + (A.y - 1) + 'px; width: 1px; height: ' + (G + 2) + 'px"></div>'
          : '<div class="eseam" style="left: ' + (A.x - 1) + 'px; top: ' + Math.max(A.y, B.y) + 'px; width: ' + (G + 2) + 'px; height: 1px"></div>';
      }
      html += '<div class="econn" style="left: ' + (across ? left : left - 1) + 'px; top: ' + (across ? top - 1 : top) + 'px; width: ' + (across ? Math.abs(A.x - B.x) : 2) + 'px; height: ' + (across ? 2 : Math.abs(A.y - B.y)) + 'px"></div>';
    });
    if (ed.box) {
      const b = ed.box;
      html += '<div class="ebox" style="left: ' + Math.min(b.x0, b.x1) + 'px; top: ' + Math.min(b.y0, b.y1) + 'px; width: ' + Math.abs(b.x1 - b.x0) + 'px; height: ' + Math.abs(b.y1 - b.y0) + 'px"></div>';
    }
    // buttons step out of the way of blocks: the edge ones slide along their edge, the rows move up a row at a time
    const squares = ids.map((k) => (mine.has(k) ? { x: VZ.snap(sqShow[k].x), y: VZ.snap(sqShow[k].y) } : sq0[k]));
    const hits = (x, y, w = G, h = G) => squares.some((q) => q.x < x + w && q.x + G > x && q.y < y + h && q.y + G > y);
    const sp = VZ.spots(W, H);
    if (sel) {
      const o = VZ.opt(p, sel);
      const allText = L.size > 0 && [...L].every(isText), hasLyrics = L.has('lyrics');
      const main = [], extra = [];
      const wIcon = '<span class="eglyph" style="font-weight: ' + ({ Light: 400, Regular: 500, Bold: 700 })[o.weight || 'Bold'] + '">B</span>';
      const bd = { Nothing: 'border: 1px dashed #fff', 'Black box': 'background: #000; border: 1px solid #fff', 'Mesh box': 'background: repeating-conic-gradient(#fff 0 25%, transparent 0 50%) 0 0 / 2px 2px', Shadow: 'border: 1px solid #fff; box-shadow: inset 6px 6px 0 #000' }[o.backdrop];
      const lo = VZ.opt(p, 'lyrics');
      const bars = { '1 line': [2], '3 lines': [1, 2, 3], 'All lines': [0, 1, 2, 3, 4], Brainrot: [] }[lo.lstyle];
      const lIcon = SV + [0, 1, 2, 3, 4].map((j) => (bars.includes(j) ? '<rect x="1" y="' + (1 + 4 * j) + '" width="18" height="2"/>' : '')).join('') + (lo.lstyle === 'Brainrot' ? '<rect x="1" y="3" width="18" height="14"/>' : '') + '</svg>';
      main.push(btn('halign', 'Horizontal align: ' + o.align, svgBars(true, VZ.H_ALIGNS.indexOf(o.align)), 'Horizontal align: ' + { left: 'Left', center: 'Centre', right: 'Right' }[o.align]));
      main.push(btn('valign', 'Vertical align: ' + o.valign, svgBars(false, VZ.V_ALIGNS.indexOf(o.valign)), 'Vertical align: ' + { top: 'Top', middle: 'Middle', bottom: 'Bottom' }[o.valign]));
      main.push('<span class="egrp">' + btn('smaller', 'Smaller', ICON.smaller, 'Smaller') + '<span class="esize">' + Math.round(o.size * 100) + '%</span>' + btn('bigger', 'Bigger', ICON.bigger, 'Bigger') + '</span>');
      main.push(btn('colour', 'Font colour: ' + o.colour, '<span class="eicon" style="background: ' + SWATCH[o.colour] + '"></span>', 'Colour: ' + o.colour));
      main.push(btn('backdrop', 'Backdrop: ' + o.backdrop, '<span class="eicon" style="' + bd + '"></span>', 'Backdrop: ' + o.backdrop));
      // only for text blocks: font, weight, caps, and fill / fit (that one for a single block)
      if (allText) {
        extra.push(btn('font', 'Font: ' + o.font, '<span class="eglyph" style="' + FONT_CSS[o.font] + '">Aa</span>', 'Font: ' + o.font + ' · ' + { Head: 'display', 'Sub head': 'mono', Body: 'sans serif', Serif: 'serif' }[o.font]));
        if (![...L].filter(isText).some((k) => VZ.opt(p, k).font === 'Head')) extra.push(btn('weight', 'Font weight: ' + (o.weight || 'Bold'), wIcon, 'Weight: ' + (o.weight || 'Bold')));
        extra.push(btn('caps', 'Caps: ' + o.caps, '<span class="eglyph small">' + { 'No caps': 'aa', 'First letter': 'Aa', 'All caps': 'AA' }[o.caps] + '</span>', 'Caps: ' + o.caps));
        if (L.size === 1 && sel !== 'timeline') extra.push(btn('wrap', 'Text: ' + o.wrap, o.wrap === 'Fit' ? ICON.fit : ICON.fill, o.wrap === 'Fit' ? 'Fit: drag the box to set its width' : 'Fill: one line until the edge'));
      }
      // only for the lyrics: how many lines, or brainrot
      if (hasLyrics) extra.push(btn('lstyle', 'Lyrics style: ' + lo.lstyle, lIcon, 'Style: ' + lo.lstyle));
      // a square apart from each other (the size buttons stay together), the block-specific ones a little further on
      // the buttons sit along the bottom, unless what's highlighted is down there too: then they move to the top
      // (one cell beyond the top spots, the same way they sit one cell beyond the bottom ones)
      const nearBottom = [...L].some((k) => {
        if (sq0[k] && sq0[k].y >= H - 160) return true;
        const q = laid.pos[k], el = parts[k];
        return q && el && q.y + el.offsetHeight > H - 100 && q.y < H;
      });
      const step = nearBottom ? G : -G;
      const x1 = sp[2].x + G, w1 = (main.length * 2 + 2 + (extra.length ? 1 + extra.length * 2 : 0)) * G;
      let y1 = nearBottom ? sp[0].y - G : sp[2].y + G;
      for (let k = 0; k < 30 && hits(x1, y1, w1, G); k++) y1 += step;
      html += row(x1, y1, main.join('') + (extra.length ? '<span class="egap"></span>' + extra.join('') : ''));
      // Fit: the box the text wraps inside, with its sides to drag
      if (L.size === 1 && o.wrap === 'Fit' && isText(sel) && sel !== 'timeline' && laid.pos[sel]) {
        const q = laid.pos[sel], el = parts[sel];
        html += '<div class="efit" style="left: ' + Math.round(q.x) + 'px; top: ' + Math.round(q.y) + 'px; width: ' + el.offsetWidth + 'px; height: ' + el.offsetHeight + 'px">'
          + '<span class="efit-h" data-fit="l" style="left: -5px"></span><span class="efit-h" data-fit="r" style="right: -5px"></span></div>';
      }
      // the background buttons, one cell right of and below the bottom-middle spot: filter, undo, redo
      const x2 = sp[5].x + G;
      let y2 = nearBottom ? sp[3].y - G : sp[5].y + G;
      for (let k = 0; k < 30 && hits(x2, y2, 5 * G, G); k++) y2 += step;
      const fIcon = '<span class="eicon" style="' + ({ Nothing: 'border: 1px dashed #fff', Grain: 'background: repeating-conic-gradient(#fff 0 25%, transparent 0 50%) 0 0 / 4px 4px', Mono: 'background: linear-gradient(90deg, #fff 50%, #6b6b6b 50%)', 'Grain/mono': 'background: repeating-conic-gradient(#000 0 25%, transparent 0 50%) 0 0 / 4px 4px, linear-gradient(90deg, #fff 50%, #6b6b6b 50%)', Dim: 'border: 1px solid #fff; background: linear-gradient(180deg, #fff 50%, #6b6b6b 50%)', Black: 'background: #000; border: 1px solid #fff', White: 'background: #fff' })[p.filter] + '"></span>';
      html += row(x2, y2, btn('filter', 'Filter: ' + p.filter, fIcon, 'Filter: ' + p.filter) + btn('undo', 'Undo', ICON.undo, 'Undo') + btn('redo', 'Redo', ICON.redo, 'Redo'));
    }
    // the Add/Remove list: every block there is, by kind; red when it's on screen
    if (ed.addOpen) {
      html += '<div class="elist" role="group" aria-label="Blocks">' + VZ.CATALOG.map((c) => '<div class="ecol"><p class="ehead">' + esc(c.name) + '</p>'
        + c.items.map((k) => '<button role="checkbox" class="eitem' + (ed.noHover === k ? ' nohover' : '') + '" data-add="' + k + '" aria-checked="' + !!p.blocks[k] + '"><span class="ebox-c' + (p.blocks[k] ? ' on' : '') + '"></span><span>' + esc(VZ.LABEL[k]) + '</span></button>').join('')
        + '</div>').join('') + '</div>';
    }
    ui.innerHTML = html;
    // the edge buttons (on the grid, at the middles of the edges), out of the way of blocks too
    const slide = (x, y, alongX) => {
      for (let k = 0; k < 40; k++) {
        const o = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * G;
        const nx = alongX ? x + o : x, ny = alongX ? y : y + o;
        if (!hits(nx, ny)) return { x: nx, y: ny };
      }
      return { x, y };
    };
    const putCtl = (el, q) => { el.style.left = (q.x - 10) + 'px'; el.style.top = (q.y - 10) + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto'; };
    putCtl($('#e-add'), slide(sp[3].x, 0, true));
    // the Edit square comes back as Exit (on the left, where it flew to); Reset sits at the bottom
    putCtl($('#e-exit'), slide(0, sp[1].y, false));
    putCtl($('#e-reset'), slide(sp[3].x, H - G, true));
    putCtl($('#e-preset'), slide(W - G, sp[1].y, false));
    // the buttons' labels (under them, on the bottom row with Exit) start at their button and run right; one that would run into
    // Exit (or its label) or off the window ends at its button instead
    const ex = $('#e-reset'), exX = parseFloat(ex.style.left) + 10, exLab = ex.querySelector('.tip').offsetWidth || 40;
    const busy = [exX - exLab - 6, exX + G + 4];
    ui.querySelectorAll('.erow').forEach((r) => {
      const rx = parseFloat(r.style.left), atBottom = parseFloat(r.style.top) > H / 2;
      r.querySelectorAll('.ebtn').forEach((b) => {
        const tip = b.querySelector('.ctip');
        const bx = rx + b.offsetLeft;
        // (Exit is only in the way when the buttons are along the bottom)
        const w = tip.offsetWidth, cross = (a) => atBottom && a < busy[1] && a + w > busy[0];
        const flip = (bx + w > W) || (cross(bx) && !cross(bx + G - w));
        tip.classList.toggle('flip', flip);
        tip.classList.toggle('up', !atBottom);
      });
    });
    $('#e-add').setAttribute('aria-expanded', String(ed.addOpen));
    $('#e-preset-tip').textContent = 'Preset ' + (layout.preset + 1);
    $('#e-preset').setAttribute('aria-label', 'Preset ' + (layout.preset + 1) + ', click for the next one');
    $('#reset-tip').textContent = ed.confirmReset ? 'Are you sure?' : 'Reset';
    editEl.classList.toggle('dragging', !!d);
  }

  ui.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('[data-fit]');
    if (h && ed.selected) {
      e.preventDefault(); e.stopPropagation();
      const id = ed.selected, o = VZ.opt(P(), id), x0 = e.clientX, w0 = parts[id].offsetWidth;
      // a centred box grows on both sides; the side you drag moves with the mouse
      const k = (h.dataset.fit === 'r' ? 1 : -1) * (o.align === 'center' ? 2 : 1);
      remember();
      follow((ev) => {
        const w = Math.max(40, Math.min(EW() - 20, w0 + (ev.clientX - x0) * k));
        const p = P(); p.opt = p.opt || {}; p.opt[id] = { ...(p.opt[id] || {}), fitW: w / EW() };
        renderEdit();
      }, () => { saveLayout(); renderEdit(); });
      return;
    }
    const b = e.target.closest('.eblock');
    if (b) { grab(b.dataset.id, e); return; }
    if (e.target.closest('.erow, .elist')) e.stopPropagation();
  });
  ui.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]');
    if (a && ACT[a.dataset.act]) { e.stopPropagation(); ACT[a.dataset.act](); return; }
    const add = e.target.closest('[data-add]');
    if (add) { e.stopPropagation(); ed.noHover = add.dataset.add; toggleBlock(add.dataset.add); }
  });
  // a clicked label keeps its white hover off until the mouse leaves it and comes back
  ui.addEventListener('pointerout', (e) => {
    const add = e.target.closest('[data-add]');
    if (add && ed.noHover === add.dataset.add && !add.contains(e.relatedTarget)) { ed.noHover = null; add.classList.remove('nohover'); }
  });

  function openEdit() {
    Object.assign(ed, { selected: null, solo: null, picked: [], drag: null, box: null, addOpen: false, confirmReset: false, noHover: null });
    hist = []; future = [];
    fillEditSample();
    flashTips(editEl);
    renderEdit();
    requestAnimationFrame(() => renderEdit()); // again once fonts and sizes settle
  }

  // ---------- edge buttons: Add/Remove (top), Reset (left), Preset (right), Exit (bottom) ----------
  $('#e-add').addEventListener('pointerdown', (e) => e.stopPropagation());
  $('#e-add').addEventListener('click', (e) => { e.stopPropagation(); ed.addOpen = !ed.addOpen; renderEdit(); });
  $('#e-exit').addEventListener('pointerdown', (e) => e.stopPropagation());
  $('#e-exit').addEventListener('click', () => flyHome(editEl, () => show('start', { back: true })));
  $('#e-preset').addEventListener('pointerdown', (e) => e.stopPropagation());
  $('#e-preset').addEventListener('click', (e) => {
    e.stopPropagation();
    // the next preset, 1 to 4; each keeps its own layout
    layout.preset = (layout.preset + 1) % layout.presets.length;
    hist = []; future = [];
    Object.assign(ed, { selected: null, solo: null, picked: [], addOpen: false });
    saveLayout();
    renderEdit();
  });
  const resetBtn = $('#e-reset');
  resetBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  resetBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!ed.confirmReset) { ed.confirmReset = true; renderEdit(); return; }
    // put this preset back the way it started
    remember();
    layout.presets[layout.preset] = VZ.defaults()[layout.preset];
    Object.assign(ed, { confirmReset: false, selected: null, solo: null, picked: [] });
    saveLayout();
    renderEdit();
  });
  resetBtn.addEventListener('mouseleave', () => { if (ed.confirmReset) { ed.confirmReset = false; renderEdit(); } });
  // Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z): undo / redo
  window.addEventListener('keydown', (e) => {
    if (screen !== 'edit' || !(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
  });

  // ======================================================================
  // window size changes
  // ======================================================================
  window.addEventListener('resize', () => {
    titleMeasured = '';
    if (screen === 'stage') { applyStage(); if (lyr.lines.length) renderLyrics(true); }
    if (screen === 'edit') renderEdit();
    if (screen === 'start' && startEl.classList.contains('ready')) saveCross();
  });

  // full screen: holding the top bar pulls the app back into a window that follows the mouse
  api.onFullscreen((f) => body.classList.toggle('fullscreen', f));
  let pulling = false;
  document.querySelectorAll('.handle-row').forEach((h) => h.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !body.classList.contains('fullscreen')) return;
    pulling = true;
    api.pullOut();
  }));
  // the visual page: press anywhere (not on a button) and drag to move the window; in full screen it pulls the
  // window out like the top bar does. A double-click still makes it full screen
  let moving = false, pressAt = null;
  stage.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || frozen || e.target.closest('.ctl, .handle-row, button')) return;
    pressAt = { x: e.screenX, y: e.screenY };
  });
  // the starting page: drag anywhere that isn't a button or the apps list. The edit page: drag along the top
  // row (the top 20px, beside the window buttons), since dragging anywhere else draws a box around blocks
  startEl.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || e.target.closest('button, #media-panel, .handle-row')) return;
    pressAt = { x: e.screenX, y: e.screenY };
  });
  editEl.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || e.clientY >= 20 || e.target.closest('button, .ctl, .eblock')) return;
    pressAt = { x: e.screenX, y: e.screenY };
  });
  // it only starts once the mouse has moved a little, so clicks and double-clicks stay clicks
  window.addEventListener('mousemove', (e) => {
    if (!pressAt || moving || pulling) return;
    if (!(e.buttons & 1)) { pressAt = null; return; }
    if (Math.hypot(e.screenX - pressAt.x, e.screenY - pressAt.y) < 5) return;
    pressAt = null;
    if (body.classList.contains('fullscreen')) { pulling = true; api.pullOut(); return; }
    moving = true;
    api.moveStart();
  });
  const endMoves = () => {
    pressAt = null;
    if (pulling) { pulling = false; api.pullEnd(); }
    if (moving) { moving = false; api.moveEnd(); }
  };
  window.addEventListener('mouseup', endMoves);
  window.addEventListener('blur', endMoves);

  // Esc leaves full screen
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') api.win('fullscreen-off'); });
  // visual page: the arrow keys press the four edge buttons, each pointing its way
  // (left: change visual, right: next preset, up: stick, down: exit)
  const ARROWS = { ArrowLeft: '#c-change', ArrowRight: '#c-preset', ArrowUp: '#c-exit', ArrowDown: '#c-stick' };
  window.addEventListener('keydown', (e) => {
    if (screen !== 'stage' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || !ARROWS[e.key]) return;
    const b = $(ARROWS[e.key]);
    if (!b) return;
    e.preventDefault();
    wake(); // the controls show, so you see which button was pressed
    b.click();
  });
  // a clicked button lets go of focus, so a key pressed later (space, enter, media keys) can't press it again
  document.addEventListener('click', () => {
    const a = document.activeElement;
    if (a && a.tagName === 'BUTTON') a.blur();
  });

  // the grain as a picture, for the edit page preview
  (() => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="linear" slope="2.6" intercept="-0.8"/><feFuncG type="linear" slope="2.6" intercept="-0.8"/><feFuncB type="linear" slope="2.6" intercept="-0.8"/></feComponentTransfer></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>';
    document.documentElement.style.setProperty('--grain-img', 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")');
    // drawn once into a plain picture, so moving it around (the static) costs nothing
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 300; c.height = 300;
        c.getContext('2d').drawImage(img, 0, 0);
        document.documentElement.style.setProperty('--grain-img', 'url("' + c.toDataURL('image/png') + '")');
      } catch (e) { /* keep the drawing */ }
    };
    img.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
  })();

  // opening: the starting page, or (after Ctrl+R) the page the app was on before it restarted
  if (WIDGET) return; // it opens on the visual page as soon as its settings are read
  show('start');
  (async () => {
    let info = null;
    try { info = api.restartInfo ? await api.restartInfo() : null; } catch (e) { info = null; }
    if (!info) return;
    if (info.on) {
      window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'r') { e.preventDefault(); api.restart(screen); }
      });
    }
    if (info.resume === 'stage' || info.resume === 'edit') show(info.resume);
  })();
})();
