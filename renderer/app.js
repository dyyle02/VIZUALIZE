/* VIZUALIZE — renderer */
(() => {
  const api = window.storm;
  const VZ = window.VZ;
  const $ = (s) => document.querySelector(s);
  const body = document.body;
  const SPEED = 450; // px per second, for the opening logo
  // the squares' screen-change flights take as long as the opening move of the logo squares
  let SCREEN_TIME = 0.25;

  // ======================================================================
  // saved settings: which apps to follow, and the three layout presets
  // ======================================================================
  let apps = ['spotify'];
  let layout = { preset: 0, presets: VZ.defaults() };
  const preset = () => layout.presets[layout.preset];
  let saveTimer = null;
  function saveLayout() {
    if (typeof trackHistory === 'function' && screen === 'edit') trackHistory();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => api.setLayout(layout), 250);
  }
  api.settings().then((s) => {
    if (s && Array.isArray(s.apps)) apps = s.apps;
    const L = s && s.layout;
    if (L && Array.isArray(L.presets)) {
      const d = VZ.defaults();
      layout = { preset: Math.min(2, Math.max(0, L.preset | 0)), presets: d.map((p, i) => VZ.repair(L.presets[i], p)) };
    }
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
    const c = cross || { exit: [0, -57], start: [0, 57], listen: [-123, 0], edit: [123, 0] };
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
    startEl.classList.remove('panel-open');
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
      const goal = { start: [0, -20], exit: [0, 20], listen: [-20, 0], edit: [20, 0] };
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
      SCREEN_TIME = Math.max(0.15, longest);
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
    startEl.classList.remove('panel-open', 'ready');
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
    else if (k === 'exit') launch(() => api.win('quit'));
    else if (k === 'listen') {
      startEl.classList.toggle('panel-open');
      b.setAttribute('aria-expanded', String(startEl.classList.contains('panel-open')));
      renderPicker();
    }
  }));
  startEl.addEventListener('click', () => startEl.classList.remove('panel-open'));
  $('#media-panel').addEventListener('click', (e) => e.stopPropagation());

  // media picker: only apps playing something right now; all browsers count as one "Browser"
  const BROWSERS = ['chrome', 'edge', 'firefox', 'opera', 'brave'];
  function renderPicker() {
    const panel = $('#media-panel');
    if (!startEl.classList.contains('panel-open')) return;
    panel.innerHTML = '';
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
  }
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
    startAudio();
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
    if (typeof WW === 'function') return 1; // the design canvas board is always shown at full size
    const sw = (window.screen && window.screen.width) || window.innerWidth;
    const sh = (window.screen && window.screen.height) || window.innerHeight;
    return Math.min(1, window.innerWidth / sw, window.innerHeight / sh);
  }

  // which parts show, how they look, and where they sit
  function applyStage() {
    if (screen !== 'stage') return;
    const p = JSON.parse(JSON.stringify(preset()));
    // hide parts with nothing to show yet
    const hasSong = !!(track && current && current.title);
    if (!hasSong) VZ.ORDER.forEach((id) => { if (id !== 'viz') p.show[id] = false; });
    if (!meta.date) p.show.date = false;
    if (!track || !track.album) p.show.album = false;
    // song info, lyrics and the rest keep showing while a video loads or an ad is skipped
    if (!lyr.lines.length) p.show.lyrics = false;
    p.show.upnext = false; // Windows doesn't share the queue
    if (!(started && visuals[vIndex])) p.show.visual = false;
    stage.classList.toggle('bw', !!p.filters.bw);
    stage.classList.toggle('grain', !!p.filters.grain);
    VZ.setScale(viewScale());
    VZ.styleParts(stageParts, p);
    measureTitle(p);
    const W = window.innerWidth, H = window.innerHeight;
    VZ.place(stageParts, VZ.fit(stageParts, p, W, H, null, { boxes: true }).pos);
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
    for (let k = 0; k < lyr.lines.length; k++) { if (lyr.lines[k].t <= p + 0.25) i = k; else break; }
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
    // the top line is the one being sung; when it's done it goes and the rest move up
    setText('lyrics', 'l0', i < 0 ? '♪' : lineAt(i));
    for (let d = 1; d < LYR_ROWS; d++) setText('lyrics', 'l' + d, lineAt(i + d));
    const tbox = stageParts.lyrics.querySelector('.lyrics');
    tbox.classList.toggle('translated', !!lyr.translated);
    Array.from({ length: LYR_ROWS }, (_, d) => d).forEach((d, n) => {
      const L = lyr.lines[i + d];
      const en = L && L.en && L.en.toLowerCase() !== (L.text || '').toLowerCase() ? L.en : '';
      f('lyrics', 't' + n).forEach((e) => { e.textContent = en ? '(' + en + ')' : '\u00a0'; e.style.visibility = en ? '' : 'hidden'; });
    });
    // the lyrics area is as wide as the lines on screen now: it only makes room when a long line comes up
    // never wider than the window allows: a longer line goes onto a second line instead of off the screen
    const box = stageParts.lyrics.querySelector('.lyrics');
    box.style.minWidth = ''; box.style.width = '';
    // the lyrics keep the width of their box from the edit page; lines longer than that wrap inside it
    const pl = preset();
    // a fixed width keeps the lines inside it (long ones wrap); hug width follows the widest line on screen, never wrapping
    const lb = pl.box && pl.box.lyrics && pl.box.lyrics.w;
    // (no set width while hugging: the lyrics may still be hidden here, and a width measured then would be 0)
    lyrMinW = lb ? lb * window.innerWidth : 0;
    box.style.width = lb ? lyrMinW + 'px' : '';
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
    // words come in at singing speed (about 3 a second, a beat early so it never lags),
    // not spread over the whole gap, so the full line then stays up until the next one
    let n = words.length;
    const a = lyr.lines[lyrIndex], b = lyr.lines[lyrIndex + 1], p = songPos();
    if (lyr.synced && a && p !== null) {
      const gap = b ? b.t - a.t : 4;
      const sing = Math.min(gap * 0.7, words.reduce((s, w) => s + 0.18 + w.length * 0.03, 0));
      const t = p + 0.25 - a.t;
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
    const k = lyricsProgress();
    // when the line changes, everything glides up one row smoothly (eases out over 0.45 s)
    const t = Math.min(1, (performance.now() - slideAt) / 450);
    const off = 1 - (1 - Math.pow(1 - t, 3));
    const h = lyrRows[0].offsetHeight || 17; // the line leaving (it may take two lines when it wraps)
    const box = stageParts.lyrics.querySelector('.lyrics');
    // the lyrics area always shows four lyric lines: when one wraps onto a second line the area grows to fit it
    const normalH = parseFloat(getComputedStyle(box).fontSize) * 1.2;
    const pb = preset().box && preset().box.lyrics;
    let fourH;
    if (pb && pb.h) {
      // fixed height: the area stays exactly that tall and shows only the lines that fit whole inside it
      // (a long lyric that wraps takes up more room, so fewer lines show)
      fourH = pb.h * window.innerHeight;
      let used = 0, fit = 0;
      lyrRows.forEach((r, j) => {
        const d = used <= fourH + 0.5 || j <= fit + 1 ? '' : 'none'; // the ones that fit, plus the one sliding in
        if (r.style.display !== d) r.style.display = d;
        if (d === '') { used += r.offsetHeight || normalH; if (used <= fourH + 0.5) fit = j; }
      });
    } else {
      // hug height: always four lyric lines; one too long for a row wraps and the area grows to fit it
      const n = 4;
      // rows past the ones that can show (plus the one sliding in) are left out, so they don't widen the area
      lyrRows.forEach((r, j) => { const d = j <= n ? '' : 'none'; if (r.style.display !== d) r.style.display = d; });
      fourH = Math.max(n * normalH, lyrRows.slice(0, n).reduce((sum, r) => sum + r.offsetHeight, 0));
    }
    if (!preset().lyricsBrainrot) box.style.height = fourH + 'px'; else box.style.height = '';
    // the lyrics grew or shrank (a wrapped line came or went): place everything again, so they grow from their spot
    const hNow = preset().lyricsBrainrot ? -1 : Math.round(fourH);
    if (hNow !== lyrPlacedH) { lyrPlacedH = hNow; applyStage(); }
    lyrTrack.style.transform = 'translateY(' + (off * h).toFixed(2) + 'px)';
    // all lines are solid white; a line shows only while it sits fully inside the lyrics area,
    // and disappears at once when it moves past the edge
    lyrRows.forEach((r) => {
      const top = r.offsetTop - lyrRows[0].offsetTop + off * h;
      r.style.opacity = '1';
      r.style.visibility = top >= -0.5 && top + r.offsetHeight <= fourH + 0.5 ? 'visible' : 'hidden';
    });
    // brainrot: words pop in one at a time over the line
    if (preset().lyricsBrainrot) brainrotFrame(k);
    const yellow = preset().lyricsYellow;
    lyrRows[0].querySelector('span').style.color = yellow ? '#ffd400' : '';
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
  // against where the song is, and jump it back in line when they drift more than 0.75 seconds apart
  setInterval(async () => {
    if (!inStage || frozen || !started || userPaused || srcPaused || inAd) return;
    const v = visuals[vIndex];
    if (!v || !v.sync) return;
    const s = await run(PROBE);
    if (!s || s.none || s.ad || s.paused || !(s.url || '').includes(v.id)) return;
    const p = songPos();
    if (p === null || (s.d && p > s.d)) return;
    if (Math.abs(s.t - p) > 0.75) vidSeek(p + 0.15);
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
      audio = { ctx, analyser, data: new Uint8Array(analyser.frequencyBinCount), stream };
      api.log('sound visualizer: listening to system audio');
    } catch (err) {
      api.log('sound visualizer: could not listen to system audio (' + (err && err.message) + ')');
    }
  }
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
  (function vizFrame() {
    requestAnimationFrame(vizFrame);
    if (!inStage || frozen || !preset().show.viz) return;
    let target;
    const musicOn = current && current.playing && !userPaused;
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
    if (e.target.closest('.ctl, .handle-row') || frozen) return;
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
    if (!inStage || frozen || !stage.classList.contains('has-visual') || inAd || userPaused || srcPaused) { inkVotes = 0; return; }
    const flip = (!dark && b > 0.64) || (dark && b < 0.46);
    inkVotes = flip ? inkVotes + 1 : 0;
    if (inkVotes >= 3) { inkVotes = 0; setInk(!dark); }
  });

  // ---------- edge controls ----------
  $('#c-exit').addEventListener('click', (e) => {
    e.stopPropagation();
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
    layout.preset = (layout.preset + 1) % 3;
    saveLayout();
    updatePresetTip();
    titleMeasured = '';
    applyStage();
  });
  $('#c-stick').addEventListener('click', async (e) => {
    e.stopPropagation();
    stuck = !stuck;
    await api.win(stuck ? 'stick' : 'unstick');
    $('#stick-tip').textContent = stuck ? 'Unstick' : 'Stick';
    $('#c-stick').setAttribute('aria-label', stuck ? 'Unstick' : 'Stick');
  });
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
  // EDIT PAGE
  // ======================================================================
  const editEl = $('#edit');
  const parts = {};
  VZ.ORDER.forEach((id) => {
    const el = VZ.buildPart(id, true);
    $('#edit-parts').appendChild(el);
    parts[id] = el;
    el.addEventListener('pointerdown', (e) => grab(id, e, false));
    el.addEventListener('dblclick', (e) => { e.stopPropagation(); takeOut(id); });

  });
  const OPP = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
  let edPos = {};      // where every part is right now, in px
  let edSize = {};
  let drag = null;
  let resize = null;
  let hint = null;
  let mode = 'layout';
  let help = false;
  let confirmReset = false;
  let hoverId = null; // the selected part: its group shows the outline and tools
  let picked = []; // more groups picked with shift-click, for Ctrl+G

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

  function openEdit() {
    mode = 'layout';
    help = false;
    addOpen = false;
    lyricsMenu = false;
    hoverId = null;
    undoStack = []; redoStack = []; lastState = stateNow();
    confirmReset = false;
    drag = null;
    resize = null;
    hint = null;
    fillEditSample();
    flashTips(editEl);
    renderEdit();
    requestAnimationFrame(() => {
      renderEdit(); // again once fonts and sizes settle
      // layouts saved before parts remembered their outline: note it now, without making an undo step
      const was = layout.preset;
      let baked = false;
      [0, 1, 2].forEach((i) => {
        layout.preset = i;
        renderEdit();
        if (groupsNow().some((g) => !(preset().pos[g[0]] && preset().pos[g[0]].gw != null))) { commitPositions(); baked = true; }
      });
      layout.preset = was;
      renderEdit();
      if (baked) { undoStack = []; redoStack = []; lastState = stateNow(); }
    });
  }

  function visible(id) { return !!preset().show[id]; }
  function group(id, links) { return VZ.groupOf(id, (links || preset().links).filter((l) => visible(l.a) && visible(l.b))).filter(visible); }

  function renderEdit() {
    if (screen !== 'edit') return;
    const p = preset();
    const W = window.innerWidth, H = window.innerHeight;
    VZ.setScale(typeof viewScale === 'function' ? viewScale() : 1);
    VZ.styleParts(parts, p);
    const laid = VZ.fit(parts, p, W, H, drag && drag.moved ? drag.now : null);
    edSize = laid.size;
    edPos = laid.pos;
    VZ.place(parts, edPos);
    // blocks, join squares, snap markers
    const lit = {};
    if (hint && hint.join) { lit[hint.join.g + hint.join.side] = true; lit[hint.join.o + hint.join.oside] = true; }
    VZ.ORDER.forEach((id) => {
      const el = parts[id];
      el.querySelectorAll('.conn').forEach((c) => c.classList.toggle('lit', !!lit[id + c.dataset.side]));
      el.classList.toggle('dragging', !!(drag && drag.moved && drag.group.includes(id)));
    });
    renderGroupTools(p);
    const mk = $('#markers');
    mk.innerHTML = '';
    // like Figma: while a group is stuck to a corner, an edge or the middle, thin lines show what it lines up with
    if (drag && drag.moved && hint && hint.lines) hint.lines.forEach((l) => {
      const m = document.createElement('div');
      m.className = 'guide';
      m.style.left = Math.round(l.x) + 'px'; m.style.top = Math.round(l.y) + 'px'; m.style.width = Math.max(1, Math.round(l.w)) + 'px'; m.style.height = Math.max(1, Math.round(l.h)) + 'px';
      mk.appendChild(m);
    });
    if (drag && drag.moved && hint && !hint.join && hint.snap && hint.w) {
      const t = VZ.targets(hint.w, hint.h, W, H)[hint.snap];
      const k = hint.snap;
      const line = (x, y, w, h) => {
        const m = document.createElement('div');
        m.className = 'guide';
        m.style.left = x + 'px'; m.style.top = y + 'px'; m.style.width = w + 'px'; m.style.height = h + 'px';
        mk.appendChild(m);
      };
      const across = (y) => line(0, Math.round(y), W, 1);
      const down = (x) => line(Math.round(x), 0, 1, H);
      if (k === 'c' || k === 't' || k === 'b') down(W / 2);
      if (k === 'c' || k === 'l' || k === 'r') across(H / 2);
      if (k === 'tl' || k === 'tr' || k === 't') across(t.y);
      if (k === 'bl' || k === 'br' || k === 'b') across(t.y + hint.h);
      if (k === 'tl' || k === 'bl' || k === 'l') down(t.x);
      if (k === 'tr' || k === 'br' || k === 'r') down(t.x + hint.w);
    }
    editEl.classList.toggle('help-on', help);
    // show the filters on the stand-in picture
    editEl.classList.toggle('f-bw', !!p.filters.bw);
    editEl.classList.toggle('f-film', !!p.filters.grain);
    $('#filter-tip').textContent = filterName(!!p.filters.bw, !!p.filters.grain);
    // align and gap in the toolbar work on the selected group
    const selR = selectedRoots();
    editEl.classList.toggle('has-sel', selR.length > 0);
    const selV = selR.length ? ((p.valign && p.valign[selR[0]]) || 'top') : 'top';
    $('#e-valign').disabled = !selR.length;
    $('#e-valign svg').innerHTML = VALIGN_SVG[selV];
    $('#valign-tip').textContent = 'Align ' + selV;
    const selAl = selR.length ? (p.align[selR[0]] || 'left') : 'left';
    const gapG = selR.map((r) => group(r)).filter((g) => g.length > 1);
    // brainrot lyrics take their size from their box, so the Size slider doesn't apply to them
    const onlyRot = selR.length > 0 && p.lyricsBrainrot && selR.every((r) => group(r).every((k) => k === 'lyrics'));
    $('#e-size').disabled = !selR.length || onlyRot;
    if (onlyRot) sizeOpen = false;
    if (!selR.length) sizeOpen = false;
    placeSizePop();
    $('#e-align').disabled = !selR.length;
    $('#e-align svg').innerHTML = ALIGN_SVG[selAl];
    $('#align-tip').textContent = selR.length ? 'Align ' + selAl : 'Align';
    $('#e-gap').disabled = !gapG.length;
    $('#gap-tip').textContent = gapTag ? gapTag.text : (gapG.length ? 'Gap ' + ((p.gap && p.gap[gapG[0][0]]) || 0) + 'px' : 'Gap');
    $('#e-gap').classList.toggle('show-tip', !!gapTag);
    $('#e-undo').disabled = !undoStack.length;
    $('#e-redo').disabled = !redoStack.length;
    editEl.classList.toggle('add-open', addOpen);
    editEl.classList.toggle('lyrics-open', lyricsMenu);
    if (addOpen) renderAddPanel();
    if (lyricsMenu) renderLyricMenu();
    $('#e-trash').classList.toggle('over', !!(drag && drag.overTrash));
    $('#e-preset-tip').textContent = 'Preset ' + (layout.preset + 1);
    // toolbar style button: the look of the selected group, drawn as a little square
    const sty = styleNow();
    $('#e-style').disabled = !sty;
    $('#style-tip').textContent = sty ? STYLE_NAME[sty.look] : 'Readability';
    // style button: how the block is built (lyrics lines or brainrot, timeline length side)
    const bs = blockStyleNow();
    $('#e-look').disabled = !bs;
    $('#e-look svg').innerHTML = LOOK_SVG[bs ? bs.v : 'lines'];
    $('#look-tip').textContent = bs ? bs.s.name[bs.v] : 'Style';
    $('#e-look').setAttribute('aria-label', 'Style: ' + (bs ? bs.s.name[bs.v] : 'nothing with styles selected') + '. Click for the next one');
    // hug buttons: does the box hug the text (width / height) or keep a fixed size
    const hs = hugState();
    ['w', 'h'].forEach((ax) => {
      const b = $('#e-hug' + ax);
      b.disabled = !hs;
      const hug = hs ? hs[ax] : true;
      b.querySelector('svg').innerHTML = HUG_SVG[ax][hug ? 'hug' : 'fixed'];
      $('#hug' + ax + '-tip').textContent = (hug ? 'Hug ' : 'Fixed ') + (ax === 'w' ? 'width' : 'height');
    });
    // font and caps buttons: what the selected text is set to now
    const txt = textNow();
    $('#e-font').disabled = !txt;
    $('#font-tip').textContent = txt ? (txt.font === 'head' ? 'Head font' : 'Body font') : 'Font';
    $('#e-case').disabled = !txt;
    $('#e-case .glyph').textContent = { upper: 'AA', none: 'Aa', lower: 'aa' }[txt ? txt.cs : 'upper'];
    // group button: joins what's picked into one group, or takes a selected group apart
    const gr = groupState();
    $('#e-group').disabled = !gr;
    $('#group-tip').textContent = gr === 'ungroup' ? 'Ungroup' : 'Group';
    $('#case-tip').textContent = txt ? CASE_NAME[txt.cs] : 'Caps';
    $('#e-style').setAttribute('aria-label', 'Readability: ' + (sty ? STYLE_NAME[sty.look] : 'nothing selected') + '. Click for the next one');
    $('#e-preset').setAttribute('aria-label', 'Preset ' + (layout.preset + 1) + ', click for the next one');
    $('#reset-tip').textContent = confirmReset ? 'Are you sure?' : 'Reset';
    $('#reset-tip').classList.toggle('force', confirmReset);
    const hb = editEl.querySelector('.help-box');
    hb.style.transform = 'translate(-50%, -50%) scale(' + Math.min(W / 1280, H / 720, 1) + ')';
    hb.style.transformOrigin = '50% 50%';
  }

  // one outline around each group (or single part), with its tools: the middle square to move / snap it,
  // a resize square on the top-right corner, alignment just outside the bottom-right, and ungroup on the top-left
  const ALIGN_SVG = {
    left: '<rect x="0" y="1" width="10" height="2"/><rect x="0" y="4" width="6" height="2"/><rect x="0" y="7" width="8" height="2"/>',
    center: '<rect x="0" y="1" width="10" height="2"/><rect x="2" y="4" width="6" height="2"/><rect x="1" y="7" width="8" height="2"/>',
    right: '<rect x="0" y="1" width="10" height="2"/><rect x="4" y="4" width="6" height="2"/><rect x="2" y="7" width="8" height="2"/>',
  };
  // gap: two bars with a space between them
  const GAP_SVG = '<rect x="0" y="0" width="2" height="10"/><rect x="8" y="0" width="2" height="10"/><rect x="3" y="4" width="4" height="2"/>';
  let gapTag = null; // { root, text } shown for a moment after the gap changes
  // up and down: three bars hanging from the top, centred, or standing on the bottom
  const VALIGN_SVG = {
    top: '<rect x="1" y="0" width="2" height="10"/><rect x="4" y="0" width="2" height="6"/><rect x="7" y="0" width="2" height="8"/>',
    middle: '<rect x="1" y="0" width="2" height="10"/><rect x="4" y="2" width="2" height="6"/><rect x="7" y="1" width="2" height="8"/>',
    bottom: '<rect x="1" y="0" width="2" height="10"/><rect x="4" y="4" width="2" height="6"/><rect x="7" y="2" width="2" height="8"/>',
  };
  // ungroup: four separate squares in a grid
  const SPLIT_SVG = '<rect x="0" y="0" width="4" height="4"/><rect x="6" y="0" width="4" height="4"/><rect x="0" y="6" width="4" height="4"/><rect x="6" y="6" width="4" height="4"/>';
  function groupsNow() {
    const seen = new Set(), out = [];
    VZ.ORDER.forEach((id) => {
      if (seen.has(id) || !visible(id) || !edSize[id]) return;
      const g = group(id);
      g.forEach((k) => seen.add(k));
      out.push(g);
    });
    return out;
  }
  function renderGroupTools(p) {
    const box = $('#group-tools');
    box.innerHTML = '';
    if (hint && hint.join && edPos[hint.join.o]) {
      const tg = group(hint.join.o);
      const tb = VZ.bbox(tg, edPos, edSize);
      const f = document.createElement('div');
      f.className = 'gframe target';
      f.style.left = tb.x + 'px'; f.style.top = tb.y + 'px'; f.style.width = tb.w + 'px'; f.style.height = tb.h + 'px';
      box.appendChild(f);
    }
    // several groups picked (drag-select or shift-click): one outline round all of them; dragging any of them moves them all
    const many = picked.filter(visible);
    if (many.length > 1) {
      const all = many.flatMap((k) => group(k));
      const mb = VZ.bbox(all, edPos, edSize);
      const f = document.createElement('div');
      f.className = 'gframe';
      f.style.left = mb.x + 'px'; f.style.top = mb.y + 'px'; f.style.width = mb.w + 'px'; f.style.height = mb.h + 'px';
      box.appendChild(f);
    }
    // every group and part always has a grey outline; groups of more than one part get a G at the bottom right.
    // The selected one turns white and gets its tools
    groupsNow().forEach((g) => {
      const root = g[0];
      const inMany = many.length > 1 && many.some((k) => g.includes(k)) && !(drag && !drag.multi && drag.group.includes(root));
      const hot = !inMany && ((hoverId && g.includes(hoverId)) || (drag && !drag.multi && drag.group.includes(root)) || (resize && resize.group.includes(root)));
      const bb = VZ.bbox(g, edPos, edSize);
      if (!hot) {
        const f = document.createElement('div');
        f.className = 'gframe idle';
        f.style.left = bb.x + 'px'; f.style.top = bb.y + 'px'; f.style.width = bb.w + 'px'; f.style.height = bb.h + 'px';
        box.appendChild(f);
      }
      if (g.length > 1) {
        const G = document.createElement('span');
        G.className = 'gletter' + (hot ? ' hot' : '');
        G.textContent = 'G';
        G.style.left = (bb.x + bb.w + 4) + 'px'; G.style.top = (bb.y + bb.h - 13) + 'px';
        box.appendChild(G);
      }
      if (!hot) return;
      const add = (cls, x, y, html) => {
        const t = document.createElement(cls === 'gframe' ? 'div' : cls === 'galign' || cls === 'gsplit' ? 'button' : 'span');
        t.className = cls === 'gframe' ? 'gframe' : 'gtool ' + cls;
        t.style.left = x + 'px'; t.style.top = y + 'px';
        if (html) t.innerHTML = html;
        box.appendChild(t);
        return t;
      };
      const fr = add('gframe', bb.x, bb.y);
      fr.style.width = bb.w + 'px'; fr.style.height = bb.h + 'px';
      // the box's sides and corners are handles (like Figma): drag a side to move just that side,
      // a corner to move that corner; hold Alt to resize from the middle
      const E = 5, C = 7;
      [
        ['n', bb.x + C, bb.y - E, bb.w - 2 * C, 2 * E, 'ns-resize'], ['s', bb.x + C, bb.y + bb.h - E, bb.w - 2 * C, 2 * E, 'ns-resize'],
        ['w', bb.x - E, bb.y + C, 2 * E, bb.h - 2 * C, 'ew-resize'], ['e', bb.x + bb.w - E, bb.y + C, 2 * E, bb.h - 2 * C, 'ew-resize'],
        ['nw', bb.x - C, bb.y - C, 2 * C, 2 * C, 'nwse-resize'], ['se', bb.x + bb.w - C, bb.y + bb.h - C, 2 * C, 2 * C, 'nwse-resize'],
        ['ne', bb.x + bb.w - C, bb.y - C, 2 * C, 2 * C, 'nesw-resize'], ['sw', bb.x - C, bb.y + bb.h - C, 2 * C, 2 * C, 'nesw-resize'],
      ].forEach(([dir, x, y, w, h, cur]) => {
        const hd = add('ghandle', x, y);
        hd.style.width = Math.max(0, w) + 'px'; hd.style.height = Math.max(0, h) + 'px'; hd.style.cursor = cur;
        hd.addEventListener('pointerdown', (e) => grabSize(root, e, dir));
      });
      if (resize && resize.group.includes(root) && resize.tag) {
        const tag = add('gtag', bb.x + bb.w - 5, bb.y - 26);
        tag.textContent = resize.tag;
      }
      if (g.length > 1) {
        const sp = add('gsplit', bb.x - 5, bb.y - 5, '<svg viewBox="0 0 10 10">' + SPLIT_SVG + '</svg>');
        sp.setAttribute('aria-label', 'Ungroup');
        sp.title = 'Ungroup';
        sp.addEventListener('pointerdown', (e) => e.stopPropagation());
        sp.addEventListener('click', (e) => {
          e.stopPropagation();
          p.links = p.links.filter((l) => !(g.includes(l.a) && g.includes(l.b)));
          commitPositions();
          renderEdit();
        });
      }
    });
  }

  // ---------- toolbar: filter, size, undo / redo ----------
  const FILTER_STEPS = [[false, false], [true, false], [false, true], [true, true]];
  const filterName = (bw, film) => (bw && film ? 'Black & white + Grain' : bw ? 'Black & white' : film ? 'Grain' : 'No filter');
  $('#e-filter').addEventListener('click', (e) => {
    e.stopPropagation();
    const p = preset();
    const i = FILTER_STEPS.findIndex(([bw, film]) => bw === !!p.filters.bw && film === !!p.filters.grain);
    const [bw, film] = FILTER_STEPS[(i + 1) % FILTER_STEPS.length];
    p.filters = { ...p.filters, bw, grain: film };
    saveLayout();
    renderEdit();
  });
  // the selected group steps through XS, S, M, L, XL; nothing else changes
  // ---------- size: a vertical slider under the button. Top: the selection is half the window tall;
  // bottom: 1/64 of it. It changes the text size (and things with no text) of everything selected ----------
  let sizeOpen = false;
  const sizePop = $('#size-pop');
  const SMIN = 1 / 64, SMAX = 1 / 2;
  function sizeFrac() {
    const roots = selectedRoots();
    if (!roots.length) return null;
    const k = roots[0];
    return edSize[k] ? edSize[k].h / window.innerHeight : null;
  }
  function placeSizePop() {
    editEl.classList.toggle('size-open', sizeOpen);
    $('#e-size').setAttribute('aria-expanded', String(sizeOpen));
    if (!sizeOpen) return;
    const br = $('#e-size').getBoundingClientRect(), er = editEl.getBoundingClientRect();
    sizePop.style.left = (br.left - er.left + br.width / 2 - 10) + 'px';
    sizePop.style.top = (br.bottom - er.top + 12) + 'px';
    const f = sizeFrac();
    if (f == null) return;
    const t = Math.max(0, Math.min(1, Math.log(f / SMIN) / Math.log(SMAX / SMIN)));
    sizePop.querySelector('.knob').style.top = ((1 - t) * 160) + 'px';
    $('#size-tip').textContent = Math.max(1, Math.round(f * 100)) + '%';
  }
  $('#e-size').addEventListener('click', (e) => {
    e.stopPropagation();
    if (!selectedRoots().length) return;
    sizeOpen = !sizeOpen;
    addOpen = false;
    renderEdit();
  });
  function setSizeFrom(clientY) {
    const r = sizePop.querySelector('.track').getBoundingClientRect();
    let t = Math.max(0, Math.min(1, 1 - (clientY - r.top) / r.height));
    // five spots along the slider; the knob clicks onto one when it's close
    const spot = [0, 0.25, 0.5, 0.75, 1].find((v) => Math.abs(v - t) < 0.04);
    if (spot != null) t = spot;
    const want = SMIN * Math.pow(SMAX / SMIN, t);
    const now = sizeFrac();
    if (!now) return;
    const f = want / now;
    const p = preset();
    const W = window.innerWidth, H = window.innerHeight;
    // everything selected grows or shrinks by the same amount, each group from its own top-left corner
    selectedRoots().forEach((root) => {
      const g = group(root);
      const bb = VZ.bbox(g, edPos, edSize);
      g.forEach((k) => {
        p.size[k] = Math.max(0.05, (p.size[k] || 1) * f);
        if (p.box && p.box[k]) {
          const b0 = p.box[k], nb = { ...b0 };
          ['w', 'h', 'mw'].forEach((ax) => { if (b0[ax]) nb[ax] = b0[ax] * f; });
          p.box[k] = nb;
        }
        p.pos[k] = { fx: (bb.x + (edPos[k].x - bb.x) * f) / W, fy: (bb.y + (edPos[k].y - bb.y) * f) / H };
      });
      p.links.forEach((l) => { if (l.kind === 'fix' && g.includes(l.a)) { l.fx *= f; l.fy *= f; } });
    });
    renderEdit();
  }
  let sizeDrag = false;
  sizePop.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); sizeDrag = true; setSizeFrom(e.y); });
  window.addEventListener('pointermove', (e) => { if (sizeDrag) setSizeFrom(e.y); });
  window.addEventListener('pointerup', () => { if (sizeDrag) { sizeDrag = false; commitPositions(); renderEdit(); } });
;
  // align, gap and style work on everything selected (one group, or several picked together)
  $('#e-align').addEventListener('click', (e) => {
    e.stopPropagation();
    const roots = selectedRoots();
    if (!roots.length) return;
    const next = { left: 'center', center: 'right', right: 'left' }[preset().align[roots[0]] || 'left'];
    roots.forEach((r) => cycleAlign(r, next));
  });
  $('#e-valign').addEventListener('click', (e) => {
    e.stopPropagation();
    const roots = selectedRoots();
    if (!roots.length) return;
    const p = preset();
    const next = { top: 'middle', middle: 'bottom', bottom: 'top' }[(p.valign && p.valign[roots[0]]) || 'top'];
    roots.forEach((r) => cycleVAlign(r, next));
  });
  $('#e-gap').addEventListener('click', (e) => {
    e.stopPropagation();
    const gs = selectedRoots().map((r) => group(r)).filter((g) => g.length > 1);
    if (!gs.length) return;
    const p = preset();
    const old = (p.gap && p.gap[gs[0][0]]) || 0;
    const next = nextGap(old);
    gs.forEach((g) => stepGap(g, next));
  });
  // undo / redo: every saved change is a step
  let undoStack = [], redoStack = [], lastState = null;
  const stateNow = () => JSON.stringify({ preset: layout.preset, p: preset() });
  let lastTrack = 0;
  function trackHistory() {
    const s = stateNow();
    // changes made together (within a moment) count as one step
    if (lastState && s !== lastState && Date.now() - lastTrack > 300) { undoStack.push(lastState); if (undoStack.length > 100) undoStack.shift(); redoStack = []; }
    lastTrack = Date.now();
    lastState = s;
  }
  // double-click a part: it leaves its group; the rest of the group stays together where it is
  let clickSnap = null;
  function takeOut(id) {
    // the second click of the double-click shouldn't also change the part's look
    if (clickSnap && clickSnap.id === id && Date.now() - clickSnap.t < 600) {
      if (undoStack.length && undoStack[undoStack.length - 1] === clickSnap.state) undoStack.pop();
      applyState(clickSnap.state);
      $('#filter-tag').classList.remove('on');
    }
    clickSnap = null;
    const g = group(id);
    if (g.length < 2) return;
    const p = preset();
    const W = window.innerWidth, H = window.innerHeight;
    p.links = p.links.filter((l) => l.a !== id && l.b !== id);
    const rest = g.filter((k) => k !== id);
    const first = rest[0];
    rest.slice(1).forEach((k) => {
      if (!group(first).includes(k)) p.links.push({ kind: 'fix', a: first, b: k, fx: (edPos[k].x - edPos[first].x) / W, fy: (edPos[k].y - edPos[first].y) / H });
    });
    delete p.spot[id];
    hoverId = id;
    picked = [];
    commitPositions();
    renderEdit();
  }
  function applyState(s) {
    const o = JSON.parse(s);
    layout.preset = o.preset;
    layout.presets[o.preset] = o.p;
    lastState = s;
    api.setLayout(layout);
    renderEdit();
  }
  $('#e-undo').addEventListener('click', (e) => { e.stopPropagation(); if (!undoStack.length) return; redoStack.push(stateNow()); applyState(undoStack.pop()); });
  $('#e-redo').addEventListener('click', (e) => { e.stopPropagation(); if (!redoStack.length) return; undoStack.push(stateNow()); applyState(redoStack.pop()); });
  window.addEventListener('keydown', (e) => {
    if (screen !== 'edit' || !(e.ctrlKey || e.metaKey)) return;
    if (e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); $('#e-undo').click(); }
    if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) { e.preventDefault(); $('#e-redo').click(); }
    // Ctrl+G groups the picked groups (shift-click to pick), Ctrl+Shift+G ungroups the selected ones
    if (e.key.toLowerCase() === 'g') {
      e.preventDefault();
      if (e.shiftKey) ungroupSelected(); else groupPicked();
    }
  });
  function selectedRoots() {
    const roots = [...picked];
    if (hoverId && visible(hoverId)) roots.push(group(hoverId)[0]);
    return [...new Set(roots.filter(visible).map((k) => group(k)[0]))];
  }
  function groupPicked() {
    const roots = selectedRoots();
    if (roots.length < 2) return;
    const p = preset();
    const W = window.innerWidth, H = window.innerHeight;
    const first = roots[0];
    // the groups join where they sit now, keeping their spacing
    roots.slice(1).forEach((k) => p.links.push({ kind: 'fix', a: first, b: k, fx: (edPos[k].x - edPos[first].x) / W, fy: (edPos[k].y - edPos[first].y) / H }));
    roots.forEach((k) => group(k).forEach((g) => { delete p.spot[g]; }));
    picked = [];
    hoverId = first;
    renderEdit();
    // a new group is tidied straight away: even spacing (the group's gap) and lined up by its alignment
    const g = group(first).filter((k) => edPos[k] && edSize[k]);
    p.gap = p.gap || {};
    const gap = p.gap[first] != null ? p.gap[first] : 5;
    g.forEach((k) => { p.gap[k] = gap; });
    fitGroup(g, restack(g, gap));
    renderEdit();
    commitPositions();
  }
  function ungroupSelected() {
    const roots = selectedRoots();
    if (!roots.length) return;
    const p = preset();
    roots.forEach((r) => {
      const g = group(r);
      p.links = p.links.filter((l) => !(g.includes(l.a) && g.includes(l.b)));
    });
    picked = [];
    commitPositions();
    renderEdit();
  }

  // ---------- drag on the empty background: a box that groups (or ungroups) what it touches ----------
  let marquee = null;
  // pressing anywhere that isn't a part or a tool lets go of the selected one
  editEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || help || drag || resize) return;
    if (e.target.closest('.part, .gtool, button, #toolbar, #add-panel, #lyric-menu')) return;
    if (hoverId || picked.length) { hoverId = null; picked = []; renderEdit(); }
  });
  editEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || help) return;
    if (!(e.target === editEl || e.target.id === 'edit-parts' || e.target.id === 'markers' || e.target.id === 'group-tools')) return;
    marquee = { x: e.clientX, y: e.clientY, x2: e.clientX, y2: e.clientY };
  });
  function drawMarquee() {
    const m = $('#marquee');
    if (!marquee) { m.classList.remove('on'); return; }
    m.classList.add('on');
    m.style.left = Math.min(marquee.x, marquee.x2) + 'px';
    m.style.top = Math.min(marquee.y, marquee.y2) + 'px';
    m.style.width = Math.abs(marquee.x2 - marquee.x) + 'px';
    m.style.height = Math.abs(marquee.y2 - marquee.y) + 'px';
  }
  function finishMarquee() {
    const r = { x1: Math.min(marquee.x, marquee.x2), y1: Math.min(marquee.y, marquee.y2), x2: Math.max(marquee.x, marquee.x2), y2: Math.max(marquee.y, marquee.y2) };
    marquee = null;
    drawMarquee();
    if (r.x2 - r.x1 < 6 && r.y2 - r.y1 < 6) { if (hoverId || picked.length) { hoverId = null; picked = []; renderEdit(); } return; }
    const hit = VZ.ORDER.filter((id) => visible(id) && edSize[id] && edPos[id]
      && edPos[id].x < r.x2 && edPos[id].x + edSize[id].w > r.x1 && edPos[id].y < r.y2 && edPos[id].y + edSize[id].h > r.y1);
    // the box picks every group it touches: they show as one outline (Ctrl+G joins them into a group)
    const roots = [...new Set(hit.map((id) => group(id)[0]))];
    if (!roots.length) { hoverId = null; picked = []; renderEdit(); return; }
    if (roots.length === 1) { hoverId = roots[0]; picked = []; renderEdit(); return; }
    picked = roots;
    hoverId = null;
    renderEdit();
  }

  // ---------- add panel (top left) ----------
  let addOpen = false;
  function renderAddPanel() {
    const p = preset();
    const panel = $('#add-panel');
    panel.innerHTML = '';
    const row = (label, on, act, cls) => {
      const b = document.createElement(act ? 'button' : 'div');
      b.className = 'row' + (on ? ' on' : '') + (cls ? ' ' + cls : '');
      if (act) { b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', String(!!on)); }
      b.innerHTML = '<span class="box"></span><span class="lbl"></span>';
      b.lastChild.textContent = label;
      if (act) b.addEventListener('click', (e) => { e.stopPropagation(); act(); saveLayout(); renderEdit(); });
      panel.appendChild(b);
    };
    const gap = () => { const g = document.createElement('div'); g.className = 'bar'; panel.appendChild(g); };
    // every part, white when it's on the screen, black when it isn't; click to switch
    row('Show', false, null, 'head');
    VZ.ITEMS.forEach(([k, label]) => row(label, !!p.show[k], () => {
      if (p.show[k]) {
        p.show[k] = false;
        delete p.spot[k];
        p.links = p.links.filter((l) => l.a !== k && l.b !== k);
      } else {
        p.show[k] = true;
        p.pos[k] = { fx: 0.4, fy: 0.4 };
      }
    }));
    gap();
    row('Filters', false, null, 'head');
    [['bw', 'Black & white'], ['grain', 'Grain']].forEach(([k, label]) => row(label, p.filters[k], () => { p.filters[k] = !p.filters[k]; }));
  }
  $('#e-add').addEventListener('click', (e) => { e.stopPropagation(); addOpen = !addOpen; lyricsMenu = false; $('#e-add').setAttribute('aria-expanded', String(addOpen)); renderEdit(); });
  $('#add-panel').addEventListener('click', (e) => e.stopPropagation());

  // ---------- lyrics style menu (click the lyrics) ----------
  let lyricsMenu = false;
  function renderLyricMenu() {
    const p = preset();
    const m = $('#lyric-menu');
    m.innerHTML = '';
    const cur = p.lyricsLook || 'plain';
    [['plain', 'Plain'], ['bg', 'Block'], ['outline', 'Outline'], ['shadow', 'Shadow']].forEach(([k, label]) => {
      const b = document.createElement('button');
      b.className = 'check' + (cur === k ? ' on' : '');
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(cur === k));
      b.innerHTML = '<span class="box"></span><span></span>';
      b.lastChild.textContent = label;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        p.lyricsLook = k;
        p.lyricsYellow = false;
        saveLayout();
        renderEdit();
      });
      m.appendChild(b);
    });
    const P = edPos.lyrics, S = edSize.lyrics;
    if (P && S) {
      const W = window.innerWidth;
      const left = P.x + S.w + 30 + 160 < W ? P.x + S.w + 30 : Math.max(10, P.x - 190);
      m.style.left = left + 'px';
      m.style.top = Math.max(10, Math.min(window.innerHeight - 170, P.y)) + 'px';
    }
  }
  $('#lyric-menu').addEventListener('click', (e) => e.stopPropagation());
  let skipClose = false;
  editEl.addEventListener('click', (e) => {
    if (skipClose) { skipClose = false; return; }
    if (e.target.closest('#add-panel, #e-add, #lyric-menu')) return;
    if (addOpen || lyricsMenu) { addOpen = false; lyricsMenu = false; renderEdit(); return; }

  });

  // keep where things are now, as a share of the window
  function commitPositions() {
    const W = window.innerWidth, H = window.innerHeight;
    const p = preset();
    // each part also remembers its box (width and height), which the visual page keeps
    Object.keys(edPos).forEach((id) => { p.pos[id] = { fx: edPos[id].x / W, fy: edPos[id].y / H, bw: edSize[id] ? edSize[id].w / W : undefined, bh: edSize[id] ? edSize[id].h / H : undefined }; });
    // each group also remembers its outline, so middle / right alignment holds when the real text is a different length
    groupsNow().forEach((g) => {
      const bb = VZ.bbox(g, edPos, edSize);
      g.forEach((id) => { p.pos[id].gx = bb.x / W; p.pos[id].gw = bb.w / W; p.pos[id].gy = bb.y / H; p.pos[id].gh = bb.h / H; });
    });
    saveLayout();
  }

  const pt = (e) => ({ x: e.clientX, y: e.clientY });

  function grab(id, e, solo) {
    if (help || e.button !== 0) return;
    e.preventDefault();
    // shift-click adds a group to the selection (or takes it off), ready for Ctrl+G
    if (e.shiftKey) {
      const root = group(id)[0];
      if (hoverId && visible(hoverId) && !picked.length) picked = [group(hoverId)[0]];
      picked = picked.includes(root) ? picked.filter((k) => k !== root) : [...picked, root];
      hoverId = picked.length === 1 ? picked[0] : null;
      if (picked.length === 1) picked = [];
      renderEdit();
      return;
    }
    // pressing a part that's in a multi-selection drags them all; a plain click (no drag) goes to its own group
    if (picked.length > 1 && picked.some((r) => group(r).includes(id))) {
      grabMany(picked.flatMap((r) => group(r)), e);
      drag.clickTo = id;
      return;
    }
    // clicking a part selects its group: that's what shows the outline and its tools
    // the look only changes when this exact part was the last one clicked, not just any part of its group
    const wasSelected = hoverId === id && visible(id);
    hoverId = id;
    picked = [];
    let links = preset().links;
    if (solo) links = links.filter((l) => l.a !== id && l.b !== id);
    const g = VZ.groupOf(id, links.filter((l) => visible(l.a) && visible(l.b))).filter(visible);
    const start = {};
    Object.keys(edPos).forEach((k) => { start[k] = { ...edPos[k] }; });
    const q = pt(e);
    drag = { id, group: g, start, links, sx: q.x, sy: q.y, moved: false, now: null, wasSelected };
    renderEdit();
  }

  // move several picked groups together (they stay separate groups)
  function grabMany(ids, e) {
    if (help || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const start = {};
    Object.keys(edPos).forEach((k) => { start[k] = { ...edPos[k] }; });
    const q = pt(e);
    drag = { id: ids[0], group: ids, start, links: preset().links, sx: q.x, sy: q.y, moved: false, now: null, wasSelected: false, multi: true };
  }

  function conn(id, side, pos) {
    const p = pos[id], s = edSize[id];
    if (side === 'top') return { x: p.x + s.w / 2, y: p.y };
    if (side === 'bottom') return { x: p.x + s.w / 2, y: p.y + s.h };
    if (side === 'left') return { x: p.x, y: p.y + s.h / 2 };
    return { x: p.x + s.w, y: p.y + s.h / 2 };
  }

  function moveDrag(e) {
    const d = drag;
    const q = pt(e);
    const dx = q.x - d.sx, dy = q.y - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    const p = preset();
    if (!d.moved) {
      d.moved = true;
      // only now does anything come apart, so a plain click changes nothing
      p.links = d.links;
      d.group.forEach((g) => { delete p.spot[g]; });
    }
    const now = {};
    Object.keys(d.start).forEach((k) => { now[k] = { ...d.start[k] }; });
    d.group.forEach((g) => { now[g] = { x: d.start[g].x + dx, y: d.start[g].y + dy }; });
    // 1) join another part: an outline edge close to the facing edge of another part's outline.
    //    Along that edge it lines up at the start, the middle or the end, whichever is closest.
    let best = null;
    const NEAR = 20;
    if (!d.multi) d.group.forEach((g) => {
      const A = now[g], as = edSize[g];
      if (!as) return;
      VZ.ORDER.forEach((o) => {
        if (d.group.includes(o) || !visible(o) || !edSize[o]) return;
        const B = now[o], bs = edSize[o];
        const tries = [];
        // side by side (g's right to o's left, or g's left to o's right): line up top / middle / bottom
        const overlapY = A.y < B.y + bs.h + NEAR && A.y + as.h > B.y - NEAR;
        const overlapX = A.x < B.x + bs.w + NEAR && A.x + as.w > B.x - NEAR;
        if (overlapY) {
          tries.push({ side: 'right', gap: B.x - (A.x + as.w), x: B.x - as.w });
          tries.push({ side: 'left', gap: A.x - (B.x + bs.w), x: B.x + bs.w });
        }
        if (overlapX) {
          tries.push({ side: 'bottom', gap: B.y - (A.y + as.h), y: B.y - as.h });
          tries.push({ side: 'top', gap: A.y - (B.y + bs.h), y: B.y + bs.h });
        }
        tries.forEach((t) => {
          if (Math.abs(t.gap) > NEAR) return;
          // line up by the alignment of the group being joined
          const ga = preset().align[group(o)[0]] || 'left';
          const al = { left: 'start', center: 'center', right: 'end' }[ga];
          let fx, fy;
          if (t.side === 'left' || t.side === 'right') {
            const y = al === 'start' ? B.y : al === 'end' ? B.y + bs.h - as.h : B.y + bs.h / 2 - as.h / 2;
            fx = t.x - A.x; fy = y - A.y;
          } else {
            const x = al === 'start' ? B.x : al === 'end' ? B.x + bs.w - as.w : B.x + bs.w / 2 - as.w / 2;
            fx = x - A.x; fy = t.y - A.y;
          }
          const dist = Math.abs(t.gap) + Math.hypot(fx, fy) * 0.25;
          if (!best || dist < best.dist) best = { g, side: t.side, o, oside: OPP[t.side], al, dist, fx, fy };
        });
      });
    });
    if (best) {
      d.group.forEach((g) => { now[g] = { x: now[g].x + best.fx, y: now[g].y + best.fy }; });
      hint = { join: best };
    } else {
      // 2) snap to a spot on the window
      const bb = VZ.bbox(d.group, now, edSize);
      const t = VZ.targets(bb.w, bb.h, window.innerWidth, window.innerHeight);
      let snap = null, sd = d.multi ? -1 : 44;
      Object.keys(t).forEach((k) => {
        const dd = Math.hypot(t[k].x - bb.x, t[k].y - bb.y);
        if (dd < sd) { sd = dd; snap = k; }
      });
      if (snap) d.group.forEach((g) => { now[g] = { x: now[g].x + t[snap].x - bb.x, y: now[g].y + t[snap].y - bb.y }; });
      hint = { snap, w: bb.w, h: bb.h };
      // 3) not near a spot: line the outline's edges or middle up with other groups' edges or middles
      //    (and the middle of the window), like Figma, with a thin line showing what it lines up with
      if (!snap) {
        const W = window.innerWidth, H = window.innerHeight;
        const others = groupsNow().filter((og) => !og.some((k) => d.group.includes(k))).map((og) => VZ.bbox(og, now, edSize));
        // (several groups moving together line up as one outline)
        const xs = (b) => [b.x, b.x + b.w / 2, b.x + b.w], ys = (b) => [b.y, b.y + b.h / 2, b.y + b.h];
        const SNAP = 6;
        let bx = null, by = null;
        xs(bb).forEach((mine, side) => {
          others.forEach((o) => xs(o).forEach((v) => { const df = v - mine; if (Math.abs(df) <= SNAP && (!bx || Math.abs(df) < Math.abs(bx.df))) bx = { df, v, o, side }; }));
          const df = W / 2 - mine; if (Math.abs(df) <= SNAP && (!bx || Math.abs(df) < Math.abs(bx.df))) bx = { df, v: W / 2, o: null, side };
        });
        ys(bb).forEach((mine) => {
          others.forEach((o) => ys(o).forEach((v) => { const df = v - mine; if (Math.abs(df) <= SNAP && (!by || Math.abs(df) < Math.abs(by.df))) by = { df, v, o }; }));
          const df = H / 2 - mine; if (Math.abs(df) <= SNAP && (!by || Math.abs(df) < Math.abs(by.df))) by = { df, v: H / 2, o: null };
        });
        const mx = bx ? bx.df : 0, my = by ? by.df : 0;
        if (mx || my) d.group.forEach((g) => { now[g] = { x: now[g].x + mx, y: now[g].y + my }; });
        const nb = { x: bb.x + mx, y: bb.y + my, w: bb.w, h: bb.h };
        const lines = [];
        // a line down through the matched x, from the top of the two outlines to the bottom (whole window for its middle)
        if (bx) lines.push(bx.o ? { x: bx.v, y: Math.min(nb.y, bx.o.y), w: 1, h: Math.max(nb.y + nb.h, bx.o.y + bx.o.h) - Math.min(nb.y, bx.o.y) } : { x: bx.v, y: 0, w: 1, h: H });
        if (by) lines.push(by.o ? { x: Math.min(nb.x, by.o.x), y: by.v, w: Math.max(nb.x + nb.w, by.o.x + by.o.w) - Math.min(nb.x, by.o.x), h: 1 } : { x: 0, y: by.v, w: W, h: 1 });
        hint.lines = lines;
        // which of its own edges lined up (left, middle or right): on drop the text lines up the same way
        hint.alignX = bx ? ['left', 'center', 'right'][bx.side] : null;
      }
    }
    d.now = now;
    // over the bin in the bottom-left corner?
    const tb = $('#e-trash').getBoundingClientRect();
    d.overTrash = q.x > tb.left - 16 && q.x < tb.right + 16 && q.y < tb.bottom + 24;
    renderEdit();
  }

  function dropDrag() {
    const d = drag;
    drag = null;
    const p0 = preset();
    if (d && d.multi && !d.moved) {
      hint = null;
      if (d.clickTo) { hoverId = d.clickTo; picked = []; }
      renderEdit();
      return;
    }
    if (!d || !d.moved) {
      hint = null;
      // remember how things were, in case this click is the second half of a double-click
      // (a double-click is two clicks: keep the state from before the first one)
      if (d && d.wasSelected && !(clickSnap && clickSnap.id === d.id && Date.now() - clickSnap.t < 600)) clickSnap = { t: Date.now(), id: d.id, state: stateNow() };
      // a plain click on the lyrics opens the lyrics style list
      if (d && d.id === 'lyrics' && d.wasSelected) {
        // a click on the lyrics steps to the next readability (brainrot is under the Style button)
        const order = ['plain', 'bg', 'outline', 'shadow'];
        const cur = p0.lyricsLook || 'plain';
        const next = order[(order.indexOf(cur) + 1) % order.length];
        p0.lyricsLook = next;
        p0.lyricsYellow = false;
        saveLayout();
        const tag = $('#filter-tag');
        tag.textContent = { plain: 'Plain', bg: 'Block', outline: 'Outline', shadow: 'Shadow' }[next];
        tag.style.left = (edPos.lyrics.x + edSize.lyrics.w / 2) + 'px';
        tag.style.top = (edPos.lyrics.y - 28) + 'px';
        tag.classList.add('on');
        clearTimeout(tag._t);
        tag._t = setTimeout(() => tag.classList.remove('on'), 1200);
      }
      // a click on the song name, artist, album, date or timeline once it's selected steps to its next look:
      // plain, block, outline, shadow (readability)
      if (d && ['title', 'artist', 'album', 'date', 'timeline'].includes(d.id) && d.wasSelected) {
        const LOOK_ORDER = ['plain', 'bg', 'outline', 'shadow'];
        const LOOK_NAME = { plain: 'Plain', bg: 'Block', outline: 'Outline', shadow: 'Shadow' };
        p0.looks = p0.looks || {};
        const cur = p0.looks[d.id] || 'plain';
        const next = LOOK_ORDER[(LOOK_ORDER.indexOf(cur) + 1) % LOOK_ORDER.length];
        p0.looks[d.id] = next;
        const text = LOOK_NAME[next]; // the timeline's length side is under the Style button
        saveLayout();
        const tag = $('#filter-tag');
        const id = d.id;
        tag.textContent = text;
        tag.style.left = (edPos[id].x + edSize[id].w / 2) + 'px';
        tag.style.top = (edPos[id].y - 28) + 'px';
        tag.classList.add('on');
        clearTimeout(tag._t);
        tag._t = setTimeout(() => tag.classList.remove('on'), 1200);
      }
      renderEdit();
      return;
    }
    const p = preset();
    edPos = d.now || edPos;
    if (d.overTrash) {
      // dropped on the bin: those parts leave the layout (they can come back from +)
      d.group.forEach((g) => { p.show[g] = false; delete p.spot[g]; });
      hoverId = null;
      p.links = p.links.filter((l) => !d.group.includes(l.a) && !d.group.includes(l.b));
      hint = null;
      commitPositions();
      renderEdit();
      return;
    }
    // a new drop forgets which line the box was snapped to before
    if (p.anchor) d.group.forEach((k) => { delete p.anchor[k]; });
    if (hint && hint.join) {
      const j = hint.join;
      p.links = [...p.links, { a: j.o, sa: j.oside, b: j.g, sb: j.side }];
      // the joined part takes on the group's alignment
      const ga = p.align[group(j.o)[0]] || 'left';
      group(j.o).forEach((k) => { p.align[k] = ga; });
    } else if (hint && hint.alignX && !d.multi) {
      // snapped to a line: that edge (or the middle) of the box stays on it, whatever the text does
      p.anchor = p.anchor || {};
      d.group.forEach((k) => { p.anchor[k] = hint.alignX; delete p.spot[k]; });
    } else if (hint && hint.snap) {
      p.spot[d.group[0]] = hint.snap;
    }
    hint = null;
    commitPositions();
    renderEdit();
    // settle the joined positions without making a second undo step
    commitPositions();
    if (typeof stateNow === 'function') { undoStack.length && (undoStack[undoStack.length - 1] = undoStack[undoStack.length - 1]); lastState = stateNow(); }
  }

  // resize from the middle of the group; a single part sticks at S / M / L / XL (1/32, 1/16, 1/8, 1/4 of the window)
  // the corner square resizes the box, not the text: the corner follows the mouse, the opposite (bottom-left)
  // corner stays put, text keeps its font size and goes onto more lines in a narrower box.
  // (Parts with no text, like the cover or the sound visualizer, grow and shrink with their box.)
  // The text's size is the Size button in the toolbar.
  function grabSize(id, e, dir) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const p = preset();
    const g = group(id);
    const bb = VZ.bbox(g, edPos, edSize);
    g.forEach((k) => { delete p.spot[k]; });
    const k0 = {}, start = {}, s0 = {}, hug0 = {};
    g.forEach((k) => {
      k0[k] = p.size[k] || 1; start[k] = { ...edPos[k] }; s0[k] = { ...edSize[k] };
      const b = p.box && p.box[k];
      hug0[k] = { w: !(b && b.w), h: !(b && b.h) };
    });
    const fix = p.links.filter((l) => l.kind === 'fix' && g.includes(l.a)).map((l) => ({ l, fx: l.fx, fy: l.fy }));
    resize = { id, group: g, bb, dir: dir || 'ne', k0, start, s0, hug0, fix, tag: '' };
  }
  function moveSize(e) {
    const r = resize, p = preset();
    const W = window.innerWidth, H = window.innerHeight;
    const q = pt(e);
    const b = r.bb, d = r.dir;
    let x1 = b.x, y1 = b.y, x2 = b.x + b.w, y2 = b.y + b.h;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (e.altKey) {
      // from the middle: both sides move together
      if (/[ew]/.test(d)) { const hw = Math.max(15, Math.abs(q.x - cx)); x1 = cx - hw; x2 = cx + hw; }
      if (/[ns]/.test(d)) { const hh = Math.max(6, Math.abs(q.y - cy)); y1 = cy - hh; y2 = cy + hh; }
    } else {
      if (d.includes('e')) x2 = Math.max(x1 + 30, q.x);
      if (d.includes('w')) x1 = Math.min(x2 - 30, q.x);
      if (d.includes('s')) y2 = Math.max(y1 + 12, q.y);
      if (d.includes('n')) y1 = Math.min(y2 - 12, q.y);
    }
    x1 = Math.max(0, x1); y1 = Math.max(0, y1); x2 = Math.min(W, x2); y2 = Math.min(H, y2);
    const fx = (x2 - x1) / Math.max(1, b.w), fy = (y2 - y1) / Math.max(1, b.h);
    p.box = p.box || {};
    r.group.forEach((k) => {
      const textual = VZ.TEXT_PARTS.includes(k) && k !== 'timeline';
      if (textual) {
        const nb = { ...(p.box[k] || {}) };
        // a fixed side: the box gets resized and the text wraps inside it.
        // a side set to hug keeps hugging: dragging it makes the text bigger or smaller, so the box follows
        // (a side drag scales by that side's change, a corner by both)
        const ew = /[ew]/.test(d), ns = /[ns]/.test(d);
        if (ew && !r.hug0[k].w) nb.w = (r.s0[k].w * fx) / W;
        if (ns && !r.hug0[k].h) nb.h = (r.s0[k].h * fy) / H;
        const sx = ew && r.hug0[k].w ? fx : null, sy = ns && r.hug0[k].h ? fy : null;
        const sf = sx !== null && sy !== null ? Math.min(sx, sy) : sx !== null ? sx : sy;
        if (sf !== null) p.size[k] = r.k0[k] * Math.max(0.3 / r.k0[k], sf);
        else p.size[k] = r.k0[k];
        p.box[k] = nb;
      }
      else {
        // no text to wrap: it grows with the box (by the side that moved, or the smaller change for a corner)
        const f = /[ew]/.test(d) && /[ns]/.test(d) ? Math.min(fx, fy) : /[ew]/.test(d) ? fx : fy;
        p.size[k] = r.k0[k] * Math.max(0.3 / r.k0[k], f);
      }
      p.pos[k] = { fx: (x1 + (r.start[k].x - b.x) * fx) / W, fy: (y1 + (r.start[k].y - b.y) * fy) / H };
    });
    r.fix.forEach((o) => { o.l.fx = o.fx * fx; o.l.fy = o.fy * fy; });
    r.tag = Math.round(x2 - x1) + ' × ' + Math.round(y2 - y1);
    renderEdit();
  }
  // after a resize, parts in the group that now run into each other get pushed down until they just touch,
  // and the group's drag-select spacing is saved from where they ended up
  function realign(g) {
    const W = window.innerWidth, H = window.innerHeight, p = preset();
    const ids = g.filter((k) => edPos[k] && edSize[k]).sort((a, b) => edPos[a].y - edPos[b].y || edPos[a].x - edPos[b].x);
    const pos = {};
    ids.forEach((k, i) => {
      pos[k] = { ...edPos[k] };
      const s = edSize[k];
      for (let j = 0; j < i; j++) {
        const o = ids[j], op = pos[o], os = edSize[o];
        const overX = pos[k].x < op.x + os.w - 1 && pos[k].x + s.w > op.x + 1;
        const overY = pos[k].y < op.y + os.h - 1 && pos[k].y + s.h > op.y + 1;
        if (overX && overY) pos[k].y = op.y + os.h + ((p.gap && p.gap[g[0]]) || 0);
      }
    });
    p.links.forEach((l) => {
      if (l.kind === 'fix' && pos[l.a] && pos[l.b]) { l.fx = (pos[l.b].x - pos[l.a].x) / W; l.fy = (pos[l.b].y - pos[l.a].y) / H; }
    });
    ids.forEach((k) => { p.pos[k] = { fx: pos[k].x / W, fy: pos[k].y / H }; });
  }
  // the gap button: 0, 5, 20, 40, 60, 80px between the parts of a group, then back to 0
  const GAPS = [0, 5, 20, 40, 60, 80];
  function nextGap(old) { const i = GAPS.findIndex((g) => g > old); return i < 0 ? 0 : GAPS[i]; }
  // keep a group's parts where `pos` says: drag-select spacing and every part's place are saved from it
  // (the group's joins become plain "keep this distance" joins, so nothing else moves the parts around)
  function fitGroup(g, pos) {
    const p = preset();
    const W = window.innerWidth, H = window.innerHeight;
    const ids = g.filter((k) => pos[k]);
    if (!ids.length) return;
    const root = ids[0];
    p.links = p.links.filter((l) => !(ids.includes(l.a) && ids.includes(l.b)));
    ids.slice(1).forEach((k) => p.links.push({ kind: 'fix', a: root, b: k, fx: (pos[k].x - pos[root].x) / W, fy: (pos[k].y - pos[root].y) / H }));
    ids.forEach((k) => { p.pos[k] = { fx: pos[k].x / W, fy: pos[k].y / H }; });
  }
  // a group laid out again with a gap: its parts are sorted into columns (parts that overlap left to right)
  // and rows inside each column (parts at the same height). Rows stack top to bottom in the order they're in,
  // the gap between each; columns sit side by side, the gap between them. Order never changes.
  function restack(ids, gap) {
    const P = edPos, S = edSize;
    const ox = (a, b) => P[a].x < P[b].x + S[b].w - 1 && P[a].x + S[a].w > P[b].x + 1;
    const oy = (a, b) => P[a].y < P[b].y + S[b].h - 1 && P[a].y + S[a].h > P[b].y + 1;
    // columns: parts that overlap left to right (a row counts as one block)
    const colOf = {};
    ids.forEach((k) => { colOf[k] = k; });
    const cf = (k) => (colOf[k] === k ? k : (colOf[k] = cf(colOf[k])));
    ids.forEach((a) => ids.forEach((b) => { if (a !== b && ox(a, b)) colOf[cf(a)] = cf(b); }));
    const pos = {};
    ids.forEach((k) => { pos[k] = { ...P[k] }; });
    const cols = {};
    ids.forEach((k) => { (cols[cf(k)] = cols[cf(k)] || []).push(k); });
    const colList = Object.values(cols);
    // inside each column: rows top to bottom, each the gap below the one before
    colList.forEach((c) => {
      // rows: parts in this column side by side at the same height
      const rowOf = {};
      c.forEach((k) => { rowOf[k] = k; });
      const rf = (k) => (rowOf[k] === k ? k : (rowOf[k] = rf(rowOf[k])));
      c.forEach((a) => c.forEach((b) => { if (a !== b && oy(a, b) && !ox(a, b)) rowOf[rf(a)] = rf(b); }));
      const rows = {};
      c.forEach((k) => { (rows[rf(k)] = rows[rf(k)] || []).push(k); });
      const list = Object.values(rows).map((r) => ({ r, y: Math.min(...r.map((k) => P[k].y)), x: Math.min(...r.map((k) => P[k].x)) }))
        .sort((a, b) => a.y - b.y || a.x - b.x);
      let y = list.length ? list[0].y : 0;
      list.forEach((row) => {
        // items in a row: left to right, the gap between them, starting where the row starts
        const items = [...row.r].sort((a, b) => P[a].x - P[b].x);
        let x = P[items[0]].x;
        const h = Math.max(...items.map((k) => S[k].h));
        items.forEach((k) => { pos[k] = { x, y }; x += S[k].w + gap; });
        y += h + gap;
      });
    });
    // then every column is a block: blocks that share some height make a row; rows go top to bottom and
    // blocks in a row left to right, all starting from the group's top-left corner, the gap between each
    const left0 = Math.min(...ids.map((k) => P[k].x)), top0 = Math.min(...ids.map((k) => P[k].y));
    const blocks = colList.map((c) => ({ c, b: VZ.bbox(c, pos, S) }));
    const rw = blocks.map((_, i) => i);
    const rf2 = (i) => (rw[i] === i ? i : (rw[i] = rf2(rw[i])));
    blocks.forEach((A, i) => blocks.forEach((B, j) => { if (i !== j && A.b.y < B.b.y + B.b.h - 1 && A.b.y + A.b.h > B.b.y + 1) rw[rf2(i)] = rf2(j); }));
    const brows = {};
    blocks.forEach((bl, i) => { (brows[rf2(i)] = brows[rf2(i)] || []).push(bl); });
    let y = top0;
    Object.values(brows).sort((a, b) => Math.min(...a.map((x) => x.b.y)) - Math.min(...b.map((x) => x.b.y))).forEach((row) => {
      let x = left0;
      row.sort((a, b) => a.b.x - b.b.x).forEach((bl) => {
        const dx = x - bl.b.x, dy = y - bl.b.y; // blocks in a row line up at the top
        bl.c.forEach((k) => { pos[k] = { x: pos[k].x + dx, y: pos[k].y + dy }; });
        x += bl.b.w + gap;
      });
      y += Math.max(...row.map((bl) => bl.b.h)) + gap;
    });
    return pos;
  }
  // the gap button: steps through GAPS (above)
  function stepGap(g, to) {
    const p = preset();
    const old = (p.gap && p.gap[g[0]]) || 0;
    const gap = to != null ? to : nextGap(old);
    const ids = g.filter((k) => edPos[k] && edSize[k]);
    const pos = restack(ids, gap);
    p.gap = p.gap || {};
    g.forEach((k) => { p.gap[k] = gap; });
    fitGroup(ids, pos);
    gapTag = { root: g[0], text: 'Gap ' + gap + 'px' };
    clearTimeout(stepGap._t);
    stepGap._t = setTimeout(() => { gapTag = null; renderEdit(); }, 1200);
    renderEdit();
    commitPositions();
  }
  function dropSize() {
    const g = resize ? resize.group : [];
    resize = null;
    renderEdit();
    realign(g);
    renderEdit();
    commitPositions();
  }

  // alignment lines up the parts that are stacked in a column (left edges, middles or right edges);
  // parts side by side, like the cover next to the text, each keep their own column
  function cycleAlign(id, to) {
    const p = preset();
    const next = to || { left: 'center', center: 'right', right: 'left' }[p.align[id] || 'left'];
    group(id).forEach((k) => { p.align[k] = next; });
    // the layout keeps this as a rule (see VZ.fit), so it holds when the text changes
    renderEdit();
    commitPositions();
  }


  // up and down alignment lines up parts that sit side by side in a row (tops, middles or bottoms)
  function cycleVAlign(id, to) {
    const p = preset();
    const next = to || { top: 'middle', middle: 'bottom', bottom: 'top' }[(p.valign && p.valign[id]) || 'top'];
    p.valign = p.valign || {};
    group(id).forEach((k) => { p.valign[k] = next; });
    renderEdit();
    commitPositions();
  }


  window.addEventListener('pointermove', (e) => {
    if (screen !== 'edit') return;
    if (marquee) { marquee.x2 = e.clientX; marquee.y2 = e.clientY; drawMarquee(); return; }
    if (resize) moveSize(e);
    else if (drag) moveDrag(e);
  });
  window.addEventListener('pointerup', () => {
    if (screen !== 'edit') return;
    if (marquee) { finishMarquee(); return; }
    if (resize) dropSize();
    else if (drag) dropDrag();
  });

  // ---------- settings (fills the window) ----------
  function check(label, on, act, role) {
    const b = document.createElement('button');
    b.className = 'check' + (on ? ' on' : '');
    b.setAttribute('role', role || 'checkbox');
    b.setAttribute('aria-checked', String(!!on));
    b.innerHTML = '<span class="box"></span><span></span>';
    b.lastChild.textContent = label;
    b.addEventListener('click', () => { act(); saveLayout(); renderEdit(); });
    return b;
  }
  function renderSettings() {
    const p = preset();
    const pr = $('#set-presets'); pr.innerHTML = '';
    [0, 1, 2].forEach((i) => pr.appendChild(check('Preset ' + (i + 1), layout.preset === i, () => { layout.preset = i; }, 'radio')));
    const sh = $('#set-show'); sh.innerHTML = '';
    const names = Object.fromEntries(VZ.ITEMS);
    [['Song', ['title', 'cover', 'artist', 'album', 'date', 'timeline']], ['Lyrics', ['lyrics']], ['Extras', ['upnext', 'visual', 'viz']]].forEach(([head, keys], n) => {
      const hd = document.createElement('p');
      hd.className = 'sub';
      hd.textContent = head;
      if (n) hd.style.marginTop = '18px';
      sh.appendChild(hd);
      keys.forEach((k) => sh.appendChild(check(names[k], p.show[k], () => { p.show[k] = !p.show[k]; })));
    });
    const fl = $('#set-filters'); fl.innerHTML = '';
    [['bw', 'Black & white'], ['grain', 'Grain']].forEach(([k, label]) => fl.appendChild(check(label, p.filters[k], () => { p.filters[k] = !p.filters[k]; })));
    const ly = $('#set-lyrics'); ly.innerHTML = '';
    [['plain', 'Plain'], ['bg', 'Block'], ['outline', 'Outline'], ['shadow', 'Shadow']].forEach(([k, label]) => ly.appendChild(check(label, p.lyricsLook === k, () => { p.lyricsLook = k; }, 'radio')));
    const gap = document.createElement('div'); gap.className = 'gap'; ly.appendChild(gap);
    ly.appendChild(check('Yellow current line', p.lyricsYellow, () => { p.lyricsYellow = !p.lyricsYellow; }));
    ly.appendChild(check('Brainrot', p.lyricsBrainrot, () => { p.lyricsBrainrot = !p.lyricsBrainrot; }));
  }

  // ---------- edit page buttons ----------
  $('#e-exit').addEventListener('click', () => flyHome(editEl, () => show('start', { back: true })));
  // right: next preset
  $('#e-preset').addEventListener('click', (e) => { e.stopPropagation(); layout.preset = (layout.preset + 1) % 3; saveLayout(); renderEdit(); });
  // ---------- style button: plain, block, outline, shadow for every text part in the selected group ----------
  const STYLE_NAME = { plain: 'Plain', bg: 'Block', outline: 'Outline', shadow: 'Shadow', brainrot: 'Brainrot' };
  const STYLE_SVG = {
    plain: '<path fill-rule="evenodd" d="M3 3H17V17H3Z M5 5V15H15V5Z"/>',
    bg: '<rect x="3" y="3" width="14" height="14"/>',
    outline: '<path fill-rule="evenodd" d="M2 2H18V18H2Z M4 4V16H16V4Z"/><rect x="6" y="6" width="8" height="8"/>',
    shadow: '<rect x="6" y="6" width="12" height="12" opacity="0.4"/><rect x="2" y="2" width="12" height="12"/>',
    brainrot: '<rect x="2" y="4" width="16" height="3"/><rect x="2" y="9" width="11" height="3"/><rect x="2" y="14" width="7" height="3"/>',
  };
  const STYLED = ['title', 'artist', 'album', 'date', 'timeline', 'lyrics'];
  function styleNow() {
    const ids = selectedRoots().flatMap((r) => group(r)).filter((k) => STYLED.includes(k));
    if (!ids.length) return null;
    const p = preset();
    const k = hoverId && ids.includes(hoverId) ? hoverId : ids[0];
    const look = k === 'lyrics' ? (p.lyricsLook || 'plain') : ((p.looks && p.looks[k]) || 'plain');
    return { ids, look };
  }
  // ---------- style: how a block itself is built, for the parts that have more than one way
  // lyrics: lines or brainrot; timeline: the length on the right or the left ----------
  const BLOCK_STYLES = {
    lyrics: { order: ['lines', 'brainrot'], name: { lines: 'Lines', brainrot: 'Brainrot' },
      get: (p) => (p.lyricsBrainrot ? 'brainrot' : 'lines'), set: (p, v) => { p.lyricsBrainrot = v === 'brainrot'; } },
    timeline: { order: ['right', 'left'], name: { right: 'Length on the right', left: 'Length on the left' },
      get: (p) => (p.timelineLook === 'left' ? 'left' : 'right'), set: (p, v) => { p.timelineLook = v; } },
  };
  const LOOK_SVG = {
    lines: '<rect x="1" y="3" width="18" height="2"/><rect x="1" y="9" width="12" height="2"/><rect x="1" y="15" width="15" height="2"/>',
    brainrot: '<rect x="1" y="2" width="18" height="4"/><rect x="1" y="8" width="18" height="4"/><rect x="1" y="14" width="18" height="4"/>',
    right: '<rect x="1" y="9" width="12" height="2"/><rect x="15" y="7" width="4" height="6"/>',
    left: '<rect x="1" y="7" width="4" height="6"/><rect x="7" y="9" width="12" height="2"/>',
  };
  function blockStyleNow() {
    const ids = selectedRoots().flatMap((r) => group(r)).filter((k) => BLOCK_STYLES[k]);
    if (!ids.length) return null;
    const k = hoverId && ids.includes(hoverId) ? hoverId : ids[0];
    return { k, s: BLOCK_STYLES[k], v: BLOCK_STYLES[k].get(preset()) };
  }
  // ---------- font (head / body) and caps (ALL CAPS / as written / lowercase) for the selected text ----------
  const CASE_NAME = { upper: 'ALL CAPS', none: 'As written', lower: 'lowercase' };
  const CASE_SVG = {
    upper: '<rect x="1" y="3" width="8" height="15"/><rect x="11" y="3" width="8" height="15"/>',
    none: '<rect x="1" y="3" width="8" height="15"/><rect x="11" y="9" width="8" height="9"/>',
    lower: '<rect x="1" y="9" width="8" height="9"/><rect x="11" y="9" width="8" height="9"/>',
  };
  // ---------- hug or fixed: each text box can hug its text, or keep a set width / height ----------
  const HUG_SVG = {
    w: { hug: '<rect x="0" y="3" width="2" height="14"/><rect x="18" y="3" width="2" height="14"/><path d="M3 10L8 6V14Z"/><path d="M17 10L12 6V14Z"/>',
      fixed: '<rect x="0" y="3" width="2" height="14"/><rect x="18" y="3" width="2" height="14"/><rect x="2" y="9" width="16" height="2"/>' },
    h: { hug: '<rect x="3" y="0" width="14" height="2"/><rect x="3" y="18" width="14" height="2"/><path d="M10 3L6 8H14Z"/><path d="M10 17L6 12H14Z"/>',
      fixed: '<rect x="3" y="0" width="14" height="2"/><rect x="3" y="18" width="14" height="2"/><rect x="9" y="2" width="2" height="16"/>' },
  };
  const boxable = (k) => VZ.TEXT_PARTS.includes(k) && k !== 'timeline';
  function hugState() {
    const ids = selectedRoots().flatMap((r) => group(r)).filter(boxable);
    if (!ids.length) return null;
    const p = preset();
    const b = p.box && p.box[ids[0]];
    return { ids, w: !(b && b.w), h: !(b && b.h) };
  }
  ['w', 'h'].forEach((ax) => $('#e-hug' + ax).addEventListener('click', (e) => {
    e.stopPropagation();
    const hs = hugState();
    if (!hs) return;
    const p = preset();
    const W = window.innerWidth, H = window.innerHeight;
    p.box = p.box || {};
    const toFixed = hs[ax];
    hs.ids.forEach((k) => {
      const b = { ...(p.box[k] || {}) };
      // fixed: keep the size it is right now; hug: let that side follow the text again
      if (toFixed) b[ax] = edSize[k] ? (ax === 'w' ? edSize[k].w / W : edSize[k].h / H) : null;
      else b[ax] = null;
      if (ax === 'w') delete b.mw;
      p.box[k] = b;
    });
    renderEdit();
    commitPositions();
  }));
  function textNow() {
    const ids = selectedRoots().flatMap((r) => group(r)).filter((k) => VZ.TEXT_PARTS.includes(k));
    if (!ids.length) return null;
    const p = preset();
    const k = hoverId && ids.includes(hoverId) ? hoverId : ids[0];
    return { ids, font: VZ.fontOf(p, k), cs: VZ.caseOf(p, k) };
  }
  function groupState() {
    const roots = selectedRoots();
    if (roots.length > 1) return 'group';
    if (roots.length === 1 && group(roots[0]).length > 1) return 'ungroup';
    return null;
  }
  $('#e-group').addEventListener('click', (e) => {
    e.stopPropagation();
    const st = groupState();
    if (st === 'group') groupPicked();
    else if (st === 'ungroup') ungroupSelected();
  });
  $('#e-font').addEventListener('click', (e) => {
    e.stopPropagation();
    const t = textNow();
    if (!t) return;
    const p = preset();
    p.fonts = p.fonts || {};
    const next = t.font === 'head' ? 'body' : 'head';
    t.ids.forEach((k) => { p.fonts[k] = next; });
    saveLayout();
    renderEdit();
  });
  $('#e-case').addEventListener('click', (e) => {
    e.stopPropagation();
    const t = textNow();
    if (!t) return;
    const p = preset();
    p.cases = p.cases || {};
    const next = { upper: 'none', none: 'lower', lower: 'upper' }[t.cs];
    t.ids.forEach((k) => { p.cases[k] = next; });
    saveLayout();
    renderEdit();
  });
  $('#e-style').addEventListener('click', (e) => {
    e.stopPropagation();
    const sty = styleNow();
    if (!sty) return;
    const p = preset();
    // readability: what sits behind or around the text so it reads over any picture
    const order = ['plain', 'bg', 'outline', 'shadow'];
    const next = order[(order.indexOf(sty.look) + 1) % order.length];
    p.looks = p.looks || {};
    sty.ids.forEach((k) => {
      if (k === 'lyrics') p.lyricsLook = next;
      else p.looks[k] = next;
    });
    saveLayout();
    renderEdit();
  });
  $('#e-look').addEventListener('click', (e) => {
    e.stopPropagation();
    const b = blockStyleNow();
    if (!b) return;
    const p = preset();
    const next = b.s.order[(b.s.order.indexOf(b.v) + 1) % b.s.order.length];
    // every selected part of the same kind changes together
    selectedRoots().flatMap((r) => group(r)).filter((k) => k === b.k).length && b.s.set(p, next);
    saveLayout();
    renderEdit();
  });
  $('#help').addEventListener('click', () => { help = false; renderEdit(); });
  $('#settings').addEventListener('click', (e) => { if (!e.target.closest('button')) { mode = 'layout'; renderEdit(); } });
  const resetBtn = $('#e-reset');
  resetBtn.addEventListener('click', () => {
    if (!confirmReset) { confirmReset = true; renderEdit(); return; }
    // put the current preset back the way it started
    layout.presets[layout.preset] = VZ.defaults()[layout.preset];
    confirmReset = false;
    saveLayout();
    renderEdit();
  });
  resetBtn.addEventListener('mouseleave', () => { if (confirmReset) { confirmReset = false; renderEdit(); } });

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
  const ARROWS = { ArrowLeft: '#c-change', ArrowRight: '#c-preset', ArrowUp: '#c-stick', ArrowDown: '#c-exit' };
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
  })();

  show('start');
})();
