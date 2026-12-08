/* VIZUALIZE — the parts and how they are laid out (shared by the visual page and the edit page) */
(() => {
  const ORDER = ['cover', 'title', 'artist', 'album', 'date', 'timeline', 'lyrics', 'upnext', 'visual', 'viz'];
  const ITEMS = [['title', 'Song title'], ['cover', 'Album cover'], ['artist', 'Artist name'], ['album', 'Album name'], ['date', 'Date'],
    ['timeline', 'Timeline'], ['lyrics', 'Lyrics'], ['upnext', 'Up next'], ['visual', 'Visual name'], ['viz', 'Sound visualizer']];
  const KEYS = ['show', 'filters', 'lyricsLook', 'lyricsYellow', 'lyricsBrainrot', 'timelineLook', 'looks', 'fonts', 'cases', 'valign', 'anchor', 'box', 'gap', 'size', 'align', 'pos', 'links', 'spot'];
  // size steps: everything starts at XS (its normal size); the others are bigger multiples of it
  const SIZES = [['XS', 1], ['S', 1.4], ['M', 2], ['L', 2.8], ['XL', 4]];
  const VIZ_COLS = [3, 5, 4, 6, 5, 3, 4, 2, 3, 5, 4, 3, 2, 3, 2, 1];

  const allOn = () => ORDER.reduce((o, k) => { o[k] = true; return o; }, {});
  const ones = () => ORDER.reduce((o, k) => { o[k] = 1; return o; }, {});
  // positions are kept as a share of the window, so a layout works at any window size
  const at = (o) => Object.fromEntries(Object.entries(o).map(([k, [x, y]]) => [k, { fx: x / 1280, fy: y / 720 }]));

  // Dylan's three presets, set up in the app's edit page: what a new setup starts with and what Reset goes back to
  const DEFAULT_PRESETS = [{"show": {"cover": true, "title": true, "artist": true, "album": true, "date": true, "timeline": true, "lyrics": true, "upnext": true, "visual": true, "viz": true}, "filters": {"bw": false, "grain": false}, "lyricsLook": "bg", "lyricsYellow": false, "lyricsBrainrot": false, "size": {"cover": 1, "title": 1, "artist": 1, "album": 1, "date": 1, "timeline": 1, "lyrics": 1.6445163321649183, "upnext": 1, "visual": 1, "viz": 1}, "align": {"cover": "left", "title": "left", "artist": "left", "album": "left", "date": "left", "timeline": "left", "lyrics": "left", "upnext": "right", "visual": "right", "viz": "center"}, "pos": {"cover": {"fx": 0.010416666666666666, "fy": 0.9092592592592592}, "title": {"fx": 0.05, "fy": 0.9092592592592592}, "artist": {"fx": 0.05, "fy": 0.9287037037037037}, "album": {"fx": 0.05, "fy": 0.9416666666666667}, "date": {"fx": 0.05, "fy": 0.9546296296296296}, "timeline": {"fx": 0.05, "fy": 0.9685185185185186}, "lyrics": {"fx": 0.020833333333333332, "fy": 0.44537037037037036}, "upnext": {"fx": 0.9020833333333333, "fy": 0.9185185185185185}, "visual": {"fx": 0.8958333333333334, "fy": 0.95}, "viz": {"fx": 0.4427083333333333, "fy": 0.8851851851851852}}, "links": [{"kind": "fix", "a": "title", "b": "album", "fx": 0, "fy": 0.032407407407407406}, {"kind": "fix", "a": "title", "b": "timeline", "fx": 0, "fy": 0.05925925925925926}, {"a": "artist", "sa": "top", "b": "title", "sb": "bottom"}, {"a": "album", "sa": "bottom", "b": "date", "sb": "top"}, {"a": "cover", "sa": "right", "b": "title", "sb": "left"}, {"a": "visual", "sa": "top", "b": "upnext", "sb": "bottom"}], "spot": {"cover": "bl", "viz": "b", "visual": "br", "lyrics": "l"}}, {"show": {"cover": true, "title": true, "artist": true, "album": true, "date": true, "timeline": true, "lyrics": true, "upnext": false, "visual": false, "viz": true}, "filters": {"bw": false, "grain": false}, "lyricsLook": "bg", "lyricsYellow": false, "lyricsBrainrot": false, "size": {"cover": 1, "title": 1, "artist": 1, "album": 1, "date": 1, "timeline": 1, "lyrics": 1.3, "upnext": 1, "visual": 1, "viz": 1}, "align": {"cover": "left", "title": "left", "artist": "left", "album": "left", "date": "left", "timeline": "left", "lyrics": "center", "upnext": "right", "visual": "right", "viz": "center"}, "pos": {"cover": {"fx": 0.015625, "fy": 0.7777777777777778}, "title": {"fx": 0.090625, "fy": 0.7777777777777778}, "artist": {"fx": 0.090625, "fy": 0.8194444444444444}, "album": {"fx": 0.090625, "fy": 0.8611111111111112}, "date": {"fx": 0.090625, "fy": 0.9027777777777778}, "timeline": {"fx": 0.090625, "fy": 0.9444444444444444}, "lyrics": {"fx": 0.78125, "fy": 0.4166666666666667}, "upnext": {"fx": 0.828125, "fy": 0.8888888888888888}, "visual": {"fx": 0.828125, "fy": 0.7916666666666666}, "viz": {"fx": 0.4453125, "fy": 0.8333333333333334}}, "links": [{"a": "cover", "sa": "right", "b": "album", "sb": "left"}, {"a": "title", "sa": "bottom", "b": "artist", "sb": "top"}, {"a": "artist", "sa": "bottom", "b": "album", "sb": "top"}, {"a": "album", "sa": "bottom", "b": "date", "sb": "top"}, {"a": "date", "sa": "bottom", "b": "timeline", "sb": "top"}, {"a": "visual", "sa": "bottom", "b": "upnext", "sb": "top"}], "spot": {"cover": "bl", "lyrics": "c"}}, {"show": {"cover": false, "title": true, "artist": false, "album": false, "date": false, "timeline": false, "lyrics": false, "upnext": false, "visual": false, "viz": false}, "filters": {"bw": true, "grain": true}, "lyricsLook": "bg", "lyricsYellow": false, "lyricsBrainrot": false, "size": {"cover": 1, "title": 9.432529047812798, "artist": 1, "album": 1, "date": 1, "timeline": 2.8, "lyrics": 1, "upnext": 1, "visual": 3.4, "viz": 1}, "align": {"cover": "left", "title": "center", "artist": "left", "album": "left", "date": "left", "timeline": "left", "lyrics": "left", "upnext": "right", "visual": "left", "viz": "center"}, "pos": {"viz": {"fx": 0.49375, "fy": 0.18333333333333332}, "title": {"fx": 0.286317404722822, "fy": 0.4268775260814665}, "cover": {"fx": 0.2015625, "fy": 0.48055555555555557}, "artist": {"fx": 0.3125, "fy": 0.5013888888888889}, "album": {"fx": 0.3125, "fy": 0.5472222222222223}, "date": {"fx": 0.3125, "fy": 0.5916666666666667}, "visual": {"fx": 0.22109375, "fy": 0.525}, "timeline": {"fx": 0.1859375, "fy": 0.7166666666666667}, "lyrics": {"fx": 0.66484375, "fy": 0.44722222222222224}, "upnext": {"fx": 0.7109375, "fy": 0.7972222222222223}}, "links": [], "spot": {"title": "c"}}];
  function defaults() {
    return JSON.parse(JSON.stringify(DEFAULT_PRESETS));
  }

  // make sure a saved preset has everything the current version expects
  function repair(p, fallback) {
    const out = JSON.parse(JSON.stringify(fallback));
    if (!p || typeof p !== 'object') return out;
    KEYS.forEach((k) => { if (p[k] !== undefined) out[k] = p[k]; });
    out.show = { ...fallback.show, ...(p.show || {}) };
    out.size = { ...fallback.size, ...(p.size || {}) };
    out.align = { ...fallback.align, ...(p.align || {}) };
    out.pos = { ...fallback.pos, ...(p.pos || {}) };
    out.gap = { ...(fallback.gap || {}), ...(p.gap || {}) };
    // older saves had Typing / Brainrot as lyric looks
    if (out.lyricsLook === 'brainrot') { out.lyricsLook = 'bg'; out.lyricsBrainrot = true; }
    if (!['plain', 'bg', 'outline', 'shadow'].includes(out.lyricsLook)) out.lyricsLook = 'bg';
    // song name, artist, album, date and timeline each have a look: plain, block, outline or shadow
    out.looks = { ...(fallback.looks || {}), ...(p.looks || {}) };
    Object.keys(out.looks).forEach((k) => { if (!['plain', 'bg', 'outline', 'shadow'].includes(out.looks[k])) delete out.looks[k]; });
    out.valign = { ...(fallback.valign || {}), ...(p.valign || {}) };
    out.anchor = { ...(fallback.anchor || {}), ...(p.anchor || {}) };
    out.box = { ...(fallback.box || {}), ...(p.box || {}) };
    out.fonts = { ...(fallback.fonts || {}), ...(p.fonts || {}) };
    out.cases = { ...(fallback.cases || {}), ...(p.cases || {}) };
    // timeline: the song length on the right of the bar, or on the left
    if (!['right', 'left'].includes(out.timelineLook)) out.timelineLook = 'right';
    out.links = (out.links || []).filter((l) => ORDER.includes(l.a) && ORDER.includes(l.b));
    return out;
  }

  const ALIGN_ICON = {
    left: '<rect x="0" y="1" width="10" height="2"/><rect x="0" y="4" width="6" height="2"/><rect x="0" y="7" width="8" height="2"/>',
    center: '<rect x="0" y="1" width="10" height="2"/><rect x="2" y="4" width="6" height="2"/><rect x="1" y="7" width="8" height="2"/>',
    right: '<rect x="0" y="1" width="10" height="2"/><rect x="4" y="4" width="6" height="2"/><rect x="2" y="7" width="8" height="2"/>',
  };
  const SIZE_ICON = '<rect x="5" y="0" width="5" height="2"/><rect x="8" y="0" width="2" height="5"/><rect x="6" y="2" width="2" height="2"/><rect x="4" y="4" width="2" height="2"/><rect x="2" y="6" width="2" height="2"/><rect x="0" y="8" width="5" height="2"/><rect x="0" y="5" width="2" height="5"/>';

  // one part's contents; [data-f] spots are filled in with the song
  function content(id) {
    switch (id) {
      case 'cover': return '<div class="cover" data-f="art"><svg class="cover-icon" viewBox="0 0 12 12" aria-label="Album cover"><rect x="5" y="1" width="2" height="7"/><rect x="7" y="1" width="3" height="2"/><rect x="2" y="7" width="5" height="4"/></svg></div>';
      case 'title': return '<div class="title-box"><div class="title-track"><span class="title" data-f="title">Song Title</span><span class="title copy" data-f="title" aria-hidden="true">Song Title</span></div></div>';
      case 'artist': return '<p class="muted" data-f="artist">Artist Name</p>';
      case 'album': return '<p class="muted" data-f="album">Album Name</p>';
      case 'date': return '<p class="muted" data-f="date">Mar 6, 2019</p>';
      case 'timeline': return '<div class="timeline"><div class="bar"><div class="bar-fill" data-f="bar" style="width: 35%"></div></div><p class="muted" data-f="length">3:24</p></div>';
      case 'lyrics': return '<div class="lyrics"><div class="lyr-track"><p class="now"><span data-f="l0">Current lyric line</span><span class="tr" data-f="t0"></span></p><p class="dim"><span data-f="l1">Next lyric line</span><span class="tr" data-f="t1"></span></p><p class="dim"><span data-f="l2">The line after that</span><span class="tr" data-f="t2"></span></p><p class="dim"><span data-f="l3">And one more</span><span class="tr" data-f="t3"></span></p><p class="dim"><span data-f="l4">And another</span><span class="tr" data-f="t4"></span></p></div><p class="rot"><span class="rot-tr" data-f="rot-tr"></span><span data-f="rot">look, i ain\'t even finna argue</span></p></div>';
      case 'upnext': return '<div class="col"><p class="muted">Up next</p><p class="strong" data-f="upnext">Next Song Title · Next Artist</p></div>';
      case 'visual': return '<div class="col"><p class="muted">Now showing</p><p class="strong" data-f="visual">Song Title (Official Visualizer)</p></div>';
      case 'viz': return '<div class="viz">' + VIZ_COLS.map((n) => '<div class="vc">' + '<span></span>'.repeat(n) + '</div>').join('') + '</div>';
      default: return '';
    }
  }

  function buildPart(id, edit) {
    const el = document.createElement('div');
    el.className = 'part';
    el.dataset.id = id;
    let html = content(id);
    if (edit) {
      html += ['top', 'right', 'bottom', 'left'].map((s) => '<span class="conn ' + s + '" data-side="' + s + '"></span>').join('');
      html += '<span class="block" title="Drag from here to pull this part out of a group"></span>';
      html += '<span class="hit" aria-hidden="true"></span><span class="outline" aria-hidden="true"></span>';
      html += '<span class="sizer" role="button" aria-label="Resize" title="Drag to make it bigger or smaller"></span>';
      html += '<span class="size-tag"></span>';
      html += '<button class="aligner" aria-label="Change alignment" title="Change alignment"><svg viewBox="0 0 10 10"></svg></button>';
    }
    el.innerHTML = html;
    return el;
  }

  // sizes are set for full screen; in a smaller window everything shrinks with it
  let SCALE = 1;
  function setScale(s) { SCALE = s > 0 ? s : 1; }
  const LOOKS_FOR = ['title', 'artist', 'album', 'date', 'timeline'];
  // every text part has a font (head = Syne, body = Instrument Sans) and caps (upper, as written, lower)
  const TEXT_PARTS = ['title', 'artist', 'album', 'date', 'timeline', 'lyrics', 'upnext', 'visual'];
  const fontOf = (p, id) => (p.fonts && p.fonts[id]) || (id === 'title' ? 'head' : 'body');
  const caseOf = (p, id) => (p.cases && p.cases[id]) || (id === 'title' ? 'upper' : 'none');
  function styleParts(parts, p) {
    const links = (p.links || []).filter((l) => p.show[l.a] && p.show[l.b]);
    ORDER.forEach((id) => {
      const el = parts[id];
      if (!el) return;
      // the text inside lines up however it's set; where the box sits is separate (spots and anchors)
      const al = p.align[id] || 'left';
      el.style.setProperty('--k', (p.size[id] || 1) * SCALE);
      el.style.display = p.show[id] ? '' : 'none';
      el.classList.remove('a-left', 'a-center', 'a-right');
      el.classList.add('a-' + al);
      if (id === 'lyrics') {
        el.classList.toggle('look-bg', p.lyricsLook === 'bg');
        el.classList.toggle('look-outline', p.lyricsLook === 'outline');
        el.classList.toggle('look-shadow', p.lyricsLook === 'shadow');
        el.classList.toggle('brainrot', !!p.lyricsBrainrot);
        el.classList.toggle('yellow', !!p.lyricsYellow);
      }
      if (id === 'timeline') el.classList.toggle('time-left', p.timelineLook === 'left');
      if (TEXT_PARTS.includes(id)) {
        const f = fontOf(p, id), c = caseOf(p, id);
        el.classList.toggle('f-head', f === 'head');
        el.classList.toggle('f-body', f === 'body');
        el.classList.toggle('c-upper', c === 'upper');
        el.classList.toggle('c-lower', c === 'lower');
      }
      if (LOOKS_FOR.includes(id)) {
        const lk = (p.looks && p.looks[id]) || 'plain';
        el.classList.toggle('look-bg', lk === 'bg');
        el.classList.toggle('look-outline', lk === 'outline');
        el.classList.toggle('look-shadow', lk === 'shadow');
      }
      const icon = el.querySelector('.aligner svg');
      if (icon) icon.innerHTML = ALIGN_ICON[al];
    });
  }

  // corners, side middles and the centre of the window
  function targets(w, h, W, H) {
    // corners sit as far in as the edge spots, so all eight make one square-cornered frame inside the window
    const m = 40, s = 40;
    return {
      tl: { x: m, y: m }, tr: { x: W - m - w, y: m }, bl: { x: m, y: H - m - h }, br: { x: W - m - w, y: H - m - h },
      t: { x: W / 2 - w / 2, y: s }, b: { x: W / 2 - w / 2, y: H - s - h }, l: { x: s, y: H / 2 - h / 2 }, r: { x: W - s - w, y: H / 2 - h / 2 },
      c: { x: W / 2 - w / 2, y: H / 2 - h / 2 },
    };
  }

  function groupOf(id, links) {
    const seen = new Set([id]);
    let grew = true;
    while (grew) {
      grew = false;
      links.forEach((l) => {
        if (seen.has(l.a) && !seen.has(l.b)) { seen.add(l.b); grew = true; }
        if (seen.has(l.b) && !seen.has(l.a)) { seen.add(l.a); grew = true; }
      });
    }
    return ORDER.filter((k) => seen.has(k));
  }

  function bbox(ids, pos, size) {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    ids.forEach((id) => {
      const p = pos[id], s = size[id];
      x1 = Math.min(x1, p.x); y1 = Math.min(y1, p.y); x2 = Math.max(x2, p.x + s.w); y2 = Math.max(y2, p.y + s.h);
    });
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }

  // work out where every shown part goes: joined parts touch edge to edge (stacked ones share a middle line),
  // groups stuck to a spot sit there, and nothing leaves the window
  function solve(p, size, W, H, override) {
    const visible = (id) => !!p.show[id] && size[id];
    const out = {};
    ORDER.forEach((id) => {
      const o = override && override[id];
      out[id] = o ? { ...o } : { x: (p.pos[id] ? p.pos[id].fx : 0) * W, y: (p.pos[id] ? p.pos[id].fy : 0) * H };
    });
    const links = p.links.filter((l) => visible(l.a) && visible(l.b));
    const done = new Set();
    ORDER.forEach((root) => {
      if (done.has(root) || !visible(root)) return;
      const group = groupOf(root, links);
      group.forEach((g) => done.add(g));
      const placed = new Set([group[0]]);
      let changed = true;
      while (changed) {
        changed = false;
        links.forEach((l) => {
          // parts grouped by drag-selecting keep their distance to each other
          if (l.kind === 'fix') {
            if (placed.has(l.a) && !placed.has(l.b) && group.includes(l.b)) { out[l.b] = { x: out[l.a].x + l.fx * W, y: out[l.a].y + l.fy * H }; placed.add(l.b); changed = true; }
            else if (placed.has(l.b) && !placed.has(l.a) && group.includes(l.a)) { out[l.a] = { x: out[l.b].x - l.fx * W, y: out[l.b].y - l.fy * H }; placed.add(l.a); changed = true; }
            return;
          }
          [[l.a, l.sa, l.b], [l.b, l.sb, l.a]].forEach(([a, side, b]) => {
            if (!placed.has(a) || placed.has(b) || !group.includes(b)) return;
            const P = out[a], ps = size[a], qs = size[b];
            const Q = {};
            // where along the shared edge: start (top / left), center, or end (bottom / right)
            const legacy = { left: 'start', center: 'center', right: 'end' }[p.align[group[0]] || 'left'];
            // joined parts line up by the group's alignment (left / middle / right, or top / middle / bottom side by side)
            const al = legacy;
            // the group's gap (0, 5, 20 ... 80px) sits between joined parts
            const gap = (p.gap && p.gap[group[0]]) || 0;
            if (side === 'bottom' || side === 'top') {
              Q.y = side === 'bottom' ? P.y + ps.h + gap : P.y - qs.h - gap;
              Q.x = al === 'start' ? P.x : al === 'end' ? P.x + ps.w - qs.w : P.x + ps.w / 2 - qs.w / 2;
            } else {
              Q.x = side === 'right' ? P.x + ps.w + gap : P.x - qs.w - gap;
              Q.y = al === 'start' ? P.y : al === 'end' ? P.y + ps.h - qs.h : P.y + ps.h / 2 - qs.h / 2;
            }
            out[b] = Q;
            placed.add(b);
            changed = true;
          });
        });
      }
      const bb = bbox(group, out, size);
      const spotKey = group.find((g) => p.spot[g]);
      let dx = 0, dy = 0;
      // a middle or right aligned group keeps its middle or right edge where it was set in the edit page,
      // so longer or shorter real text (a song title) still sits where it was put
      const rp = p.pos[group[0]];
      if (!spotKey && rp && rp.gw != null && !(override && override[group[0]])) {
        // which edge of the box stays put when the window or the text changes size: the one it was snapped to
        // (anchor), otherwise the side of the window it sits on (left / middle / right third), so a box near the
        // right grows and shrinks from its right edge, one near the bottom from its bottom edge
        const third = (c) => (c < 1 / 3 ? 'start' : c > 2 / 3 ? 'end' : 'mid');
        const an = p.anchor && p.anchor[group[0]];
        const hx = an ? { left: 'start', center: 'mid', right: 'end' }[an] || 'start' : third(rp.gx + rp.gw / 2);
        if (hx === 'mid') dx = (rp.gx + rp.gw / 2) * W - (bb.x + bb.w / 2);
        else if (hx === 'end') dx = (rp.gx + rp.gw) * W - (bb.x + bb.w);
        else dx = rp.gx * W - bb.x;
        if (rp.gh != null) {
          const vy = third(rp.gy + rp.gh / 2);
          if (vy === 'mid') dy = (rp.gy + rp.gh / 2) * H - (bb.y + bb.h / 2);
          else if (vy === 'end') dy = (rp.gy + rp.gh) * H - (bb.y + bb.h);
          else dy = rp.gy * H - bb.y;
        }
      }
      if (spotKey && !(override && override.__free)) {
        const t = targets(bb.w, bb.h, W, H)[p.spot[spotKey]];
        if (t) { dx = t.x - bb.x; dy = t.y - bb.y; }
      }
      // keep the whole group inside the window
      const nx = Math.max(0, Math.min(W - bb.w, bb.x + dx)), ny = Math.max(0, Math.min(H - bb.h, bb.y + dy));
      dx = nx - bb.x; dy = ny - bb.y;
      group.forEach((g) => { out[g] = { x: out[g].x + dx, y: out[g].y + dy }; });
    });
    return out;
  }

  function measure(parts) {
    const size = {};
    ORDER.forEach((id) => {
      const el = parts[id];
      if (!el || el.style.display === 'none') return;
      size[id] = { w: el.offsetWidth, h: el.offsetHeight };
    });
    return size;
  }

  // measure and place, then make any text part that would run past the right edge of the window
  // narrower so it goes onto more lines, and place again
  function fit(parts, p, W, H, override, opts) {
    TEXT_PARTS.forEach((id) => { if (parts[id] && id !== 'lyrics') parts[id].style.maxWidth = ''; });
    // a text part's box: the size set by dragging its corner (or, on the visual page, the size it had in the
    // edit page). The text keeps its font size and goes onto more lines when the box is narrower than it
    TEXT_PARTS.forEach((id) => {
      const el = parts[id];
      if (!el || id === 'lyrics' || id === 'timeline') return;
      const set = p.box && p.box[id];
      const w = set && set.w;
      el.style.width = w && p.show[id] ? w * W + 'px' : '';
      el.style.minHeight = set && set.h && p.show[id] ? set.h * H + 'px' : ''; // no w or h: that side hugs the text
      el.classList.toggle('boxed', !!(w && p.show[id]));
      // hug width: the box follows the text, which stays on one line however long it gets
      el.classList.toggle('hug-w', !w);
    });
    if (parts.lyrics) parts.lyrics.classList.toggle('hug-w', !(p.box && p.box.lyrics && p.box.lyrics.w));
    // brainrot: the word block is stretched to fill the lyrics box; the box's width sets how big the words are
    if (parts.lyrics) {
      const rot = parts.lyrics.querySelector('.rot');
      const set = p.box && p.box.lyrics;
      const bw = set ? set.w : (opts && opts.boxes && p.pos.lyrics && p.pos.lyrics.bw);
      if (rot && p.lyricsBrainrot && bw) {
        const w = bw * W;
        rot.style.width = w + 'px';
        rot.style.fontSize = (22 * w / 150) + 'px';
        rot.style.minHeight = set ? set.h * H + 'px' : '';
      } else if (rot) { rot.style.width = ''; rot.style.fontSize = ''; rot.style.minHeight = ''; }
    }
    // the lyrics: a set box width holds their lines (on the visual page the lyrics code sets it as lines change)
    // and its height decides how many lines show at once (lines that don't fit whole are hidden)
    if (parts.lyrics && p.box && p.box.lyrics && !(opts && opts.boxes)) {
      const lb = parts.lyrics.querySelector('.lyrics');
      if (lb) {
        lb.style.width = p.box.lyrics.w ? p.box.lyrics.w * W + 'px' : '';
        lb.style.height = p.lyricsBrainrot || !p.box.lyrics.h ? '' : p.box.lyrics.h * H + 'px';
        lb.style.overflow = p.lyricsBrainrot || !p.box.lyrics.h ? '' : 'hidden';
      }
    } else if (parts.lyrics && !(opts && opts.boxes)) {
      const lb = parts.lyrics.querySelector('.lyrics');
      if (lb) { lb.style.width = ''; lb.style.height = ''; lb.style.overflow = ''; }
    }
    let size = measure(parts);
    let pos = solve(p, size, W, H, override);
    const h0 = {};
    Object.keys(size).forEach((k) => { h0[k] = size[k].h; });
    // a few rounds, since narrowing a part can move its group
    for (let round = 0; round < 3; round++) {
      let again = false;
      TEXT_PARTS.forEach((id) => {
        if (id === 'lyrics' || !parts[id] || !size[id] || !pos[id]) return;
        if (parts[id].classList.contains('hug-w')) return; // hugging text never wraps
        if (pos[id].x + size[id].w > W - 20 + 0.5) {
          const cur = parseFloat(parts[id].style.maxWidth) || size[id].w;
          parts[id].style.maxWidth = Math.max(120, Math.min(cur, W - 20 - Math.max(20, pos[id].x))) + 'px';
          again = true;
        }
      });
      if (!again) break;
      size = measure(parts);
      pos = solve(p, size, W, H, override);
    }
    // real text is longer or shorter than the sample: nothing in a group may end up on top of something else.
    // A part in the same row is pushed to its right, otherwise below it (plus the group's gap)
    const links0 = p.links.filter((l) => size[l.a] && size[l.b] && p.show[l.a] && p.show[l.b]);
    const seen = new Set();
    const groups = [];
    ORDER.forEach((id) => {
      if (seen.has(id) || !p.show[id] || !size[id] || !pos[id]) return;
      const g = groupOf(id, links0).filter((k) => size[k] && pos[k] && p.show[k]);
      g.forEach((k) => seen.add(k));
      groups.push(g);
    });
    const hit = (a, b, A, B) => A[a].x < B[b].x + size[b].w - 0.5 && A[a].x + size[a].w > B[b].x + 0.5 && A[a].y < B[b].y + size[b].h - 0.5 && A[a].y + size[a].h > B[b].y + 0.5;
    groups.forEach((g) => {
      if (g.length < 2) return;
      const gap = (p.gap && p.gap[g[0]]) || 0;
      const order = [...g].sort((a, b) => pos[a].y - pos[b].y || pos[a].x - pos[b].x);
      for (let round = 0; round < 4; round++) {
        let moved = false;
        order.forEach((k, i) => order.slice(0, i).forEach((o) => {
          if (!hit(k, o, pos, pos)) return;
          // same row (tops close together): goes to its right; otherwise: goes under it
          if (Math.abs(pos[k].y - pos[o].y) < Math.min(size[k].h, size[o].h) / 2) pos[k] = { x: pos[o].x + size[o].w + gap, y: pos[k].y };
          else pos[k] = { x: pos[k].x, y: pos[o].y + size[o].h + gap };
          moved = true;
        }));
        if (!moved) break;
      }
    });
    // groups side by side don't run into each other either (not while something is being dragged)
    if (!override) {
      const gb = groups.map((g) => ({ g, b: bbox(g, pos, size) })).sort((a, b) => a.b.x - b.b.x);
      gb.forEach((cur, i) => gb.slice(0, i).forEach((o) => {
        const B = cur.b, O = o.b;
        const overlap = B.x < O.x + O.w && B.x + B.w > O.x && B.y < O.y + O.h && B.y + B.h > O.y;
        if (!overlap || B.x < O.x + O.w / 2) return;
        const dx = O.x + O.w + 10 - B.x;
        if (B.x + B.w + dx > W) return; // no room to the right: leave it
        cur.g.forEach((k) => { pos[k] = { x: pos[k].x + dx, y: pos[k].y }; });
        B.x += dx;
      }));
    }
    // and every group stays inside the window
    groups.forEach((g) => {
      const bb = bbox(g, pos, size);
      const dx = Math.max(0, Math.min(W - bb.w, bb.x)) - bb.x, dy = Math.max(0, Math.min(H - bb.h, bb.y)) - bb.y;
      if (dx || dy) g.forEach((k) => { pos[k] = { x: pos[k].x + dx, y: pos[k].y + dy }; });
    });
    // a part that went onto more lines got taller: whatever sits under it in its group moves down by as much
    const links = p.links.filter((l) => size[l.a] && size[l.b] && p.show[l.a] && p.show[l.b]);
    Object.keys(h0).forEach((id) => {
      const dh = size[id] ? size[id].h - h0[id] : 0;
      if (dh <= 0.5 || !pos[id]) return;
      const g = groupOf(id, links).filter((k) => pos[k] && size[k]);
      const below = g.filter((k) => k !== id && pos[k].y >= pos[id].y + h0[id] - 2
        && pos[k].x < pos[id].x + size[id].w && pos[k].x + size[k].w > pos[id].x);
      below.forEach((k) => { pos[k] = { x: pos[k].x, y: pos[k].y + dh }; });
      // and the whole group stays inside the window
      const bb = bbox(g, pos, size);
      const up = Math.max(0, bb.y + bb.h - H);
      if (up) g.forEach((k) => { pos[k] = { x: pos[k].x, y: Math.max(0, pos[k].y - up) }; });
    });
    // the group's alignment is a rule, kept whatever the text is: parts stacked in a column line up
    // left / middle / right, and columns side by side line up top / middle / bottom
    groups.forEach((g) => {
      if (g.length < 2) return;
      const root = g[0];
      const al = (p.align && p.align[root]) || 'left';
      const va = p.valign && p.valign[root];
      const ox = (a, b) => pos[a].x < pos[b].x + size[b].w - 1 && pos[a].x + size[a].w > pos[b].x + 1;
      const col = {};
      g.forEach((k) => { col[k] = k; });
      const cf = (k) => (col[k] === k ? k : (col[k] = cf(col[k])));
      g.forEach((a) => g.forEach((b) => { if (a !== b && ox(a, b)) col[cf(a)] = cf(b); }));
      const cols = {};
      g.forEach((k) => { (cols[cf(k)] = cols[cf(k)] || []).push(k); });
      const blocks = Object.values(cols);
      blocks.forEach((c) => {
        if (c.length < 2) return;
        const bb = bbox(c, pos, size);
        c.forEach((k) => {
          const x = al === 'center' ? bb.x + bb.w / 2 - size[k].w / 2 : al === 'right' ? bb.x + bb.w - size[k].w : bb.x;
          pos[k] = { x, y: pos[k].y };
        });
      });
      if (va && blocks.length > 1) {
        const bl = blocks.map((c) => ({ c, b: bbox(c, pos, size) }));
        // blocks that share some height form a row
        const row = bl.map((_, i) => i);
        const rf = (i) => (row[i] === i ? i : (row[i] = rf(row[i])));
        bl.forEach((A, i) => bl.forEach((B, j) => { if (i !== j && A.b.y < B.b.y + B.b.h - 1 && A.b.y + A.b.h > B.b.y + 1) row[rf(i)] = rf(j); }));
        const rows = {};
        bl.forEach((x, i) => { (rows[rf(i)] = rows[rf(i)] || []).push(x); });
        Object.values(rows).forEach((r) => {
          if (r.length < 2) return;
          const top = Math.min(...r.map((x) => x.b.y)), bot = Math.max(...r.map((x) => x.b.y + x.b.h));
          r.forEach((x) => {
            const y = va === 'top' ? top : va === 'bottom' ? bot - x.b.h : (top + bot) / 2 - x.b.h / 2;
            const dy = y - x.b.y;
            x.c.forEach((k) => { pos[k] = { x: pos[k].x, y: pos[k].y + dy }; });
          });
        });
      }
      // still inside the window
      const bb = bbox(g, pos, size);
      const dx = Math.max(0, Math.min(W - bb.w, bb.x)) - bb.x, dy = Math.max(0, Math.min(H - bb.h, bb.y)) - bb.y;
      if (dx || dy) g.forEach((k) => { pos[k] = { x: pos[k].x + dx, y: pos[k].y + dy }; });
    });
    return { size, pos };
  }

  function place(parts, pos) {
    ORDER.forEach((id) => {
      const el = parts[id], q = pos[id];
      if (!el || !q) return;
      el.style.transform = 'translate(' + Math.round(q.x) + 'px, ' + Math.round(q.y) + 'px)';
    });
  }

  window.VZ = { setScale, fit, TEXT_PARTS, fontOf, caseOf, ORDER, ITEMS, KEYS, SIZES, defaults, repair, buildPart, styleParts, targets, groupOf, bbox, solve, measure, place };
})();
