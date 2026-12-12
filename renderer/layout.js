/* VIZUALIZE — the parts, the blocks grid and where everything goes (shared by the visual page and the edit page)

   HOW A LAYOUT IS SAVED (a preset, version 2)
   Every part on screen is a block: a 20px square on a grid, with the part (song name, lyrics, cover…) drawn around it.
     blocks: { id: place }  where a place is one of
       { spot: n }           on one of the nine spots (corners 40px in, side middles, centre), whatever the window size
       { u, v }              its square's middle, as a share of the window's width and height (0 to 1)
       { rel: { to, dx, dy } } in a group: how many squares it sits from the block that holds the group's place
     links:  [[a, b], …]     blocks joined side by side (never diagonally). Joined blocks make a group
     opt:    { id: { align, valign, size, colour, font, weight, backdrop, lstyle } }
     filter: 'Nothing' | 'Grain' | 'Mono' | 'Grain/mono'
   The visual page and the edit page both place blocks from this, for whatever size the window is. */
(() => {
  const ORDER = ['cover', 'title', 'artist', 'album', 'date', 'timeline', 'lyrics', 'upnext', 'visual', 'viz'];
  const ITEMS = [['title', 'Song title'], ['cover', 'Album cover'], ['artist', 'Artist name'], ['album', 'Album name'], ['date', 'Release date'],
    ['timeline', 'Timeline'], ['lyrics', 'Lyrics'], ['upnext', 'Up next'], ['visual', 'Visual name'], ['viz', 'Sound blocks']];
  const LABEL = Object.fromEntries(ITEMS);
  // the Add/Remove list, by kind
  const CATALOG = [
    { name: 'Song info', items: ['title', 'artist', 'album', 'date', 'cover', 'timeline', 'lyrics', 'upnext', 'visual'] },
    { name: 'Visualizers', items: ['viz'] },
  ];
  const TEXT_PARTS = ['title', 'artist', 'album', 'date', 'timeline', 'lyrics', 'upnext', 'visual'];
  const VIZ_COLS = [3, 5, 4, 6, 5, 3, 4, 2, 3, 5, 4, 3, 2, 3, 2, 1];

  // the settings each block can have, and the order the buttons step through them
  const H_ALIGNS = ['left', 'center', 'right'], V_ALIGNS = ['top', 'middle', 'bottom'];
  const SIZES = Array.from({ length: 16 }, (_, i) => (i + 1) * 0.25); // 25% to 400%, every 25%
  const COLOURS = ['Black/white', 'Grey', 'Red']; // black/white: black or white, whichever stands out from the picture
  const FONTS = ['Head', 'Sub head', 'Body']; // display (Syne), mono, sans serif (Instrument Sans)
  const WEIGHTS = ['Light', 'Regular', 'Bold'];
  const BACKDROPS = ['Nothing', 'Black box', 'Mesh box', 'Shadow'];
  const LSTYLES = ['1 line', '3 lines', 'All lines', 'Brainrot'];
  const CAPS = ['No caps', 'First letter', 'All caps'];
  // text: Fill = one line until it reaches the edge of the window, then the next line;
  //       Fit = a box (its width set by dragging its sides in the edit page) the text wraps inside
  const WRAPS = ['Fill', 'Fit'];
  const FILTERS = ['Nothing', 'Grain', 'Mono', 'Grain/mono'];
  function opt(p, id) {
    const o = (p.opt && p.opt[id]) || {};
    return {
      align: H_ALIGNS.includes(o.align) ? o.align : 'center',
      valign: V_ALIGNS.includes(o.valign) ? o.valign : 'middle',
      size: o.size > 0 ? o.size : 1,
      colour: COLOURS.includes(o.colour) ? o.colour : 'Black/white',
      font: FONTS.includes(o.font) ? o.font : (id === 'title' ? 'Head' : 'Body'),
      weight: WEIGHTS.includes(o.weight) ? o.weight : null,
      backdrop: BACKDROPS.includes(o.backdrop) ? o.backdrop : 'Nothing',
      lstyle: LSTYLES.includes(o.lstyle) ? o.lstyle : '3 lines',
      caps: CAPS.includes(o.caps) ? o.caps : (id === 'title' ? 'All caps' : 'No caps'),
      wrap: WRAPS.includes(o.wrap) ? o.wrap : 'Fill',
      fitW: o.fitW > 0 ? o.fitW : 0.25, // the Fit box's width, as a share of the window's width
    };
  }
  // how many lyric lines show before and after the one being sung (lines of the song, not lines of text)
  function lyricRows(o) {
    if (o.lstyle === '1 line') return { before: 0, after: 0 };
    const n = o.lstyle === 'All lines' ? 6 : 2;
    if (o.valign === 'top') return { before: 0, after: n };
    if (o.valign === 'bottom') return { before: n, after: 0 };
    return { before: n / 2, after: n / 2 };
  }

  // ---------------------------------------------------------------- the grid
  const G = 20;
  const snap = (v) => Math.round(v / G) * G;
  const midCell = (v) => Math.floor((v - G) / 2 / G) * G;
  // the nine spots for a window size, on the grid: index = column * 3 + row (column: left, middle, right; row: top, middle, bottom)
  function spots(W, H) {
    const xs = [40, midCell(W), snap(W - 60)], ys = [40, midCell(H), snap(H - 60)];
    const out = [];
    xs.forEach((x) => ys.forEach((y) => out.push({ x, y })));
    return out;
  }
  const touching = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === G && (a.x === b.x || a.y === b.y);
  function groupOf(id, links) {
    const seen = new Set([id]), todo = [id];
    while (todo.length) {
      const a = todo.pop();
      links.forEach(([p, q]) => {
        const o = p === a ? q : q === a ? p : null;
        if (o && !seen.has(o)) { seen.add(o); todo.push(o); }
      });
    }
    return ORDER.filter((k) => seen.has(k));
  }
  // every block's square, in pixels, for a window W x H
  function squares(p, W, H) {
    const sp = spots(W, H), out = {};
    const cl = (v, max) => Math.max(0, Math.min(max, v));
    Object.entries(p.blocks || {}).forEach(([id, b]) => {
      if (b.rel) return;
      out[id] = b.spot != null && sp[b.spot] ? { ...sp[b.spot] } : { x: cl(snap((b.u || 0) * W - G / 2), W - G), y: cl(snap((b.v || 0) * H - G / 2), H - G) };
    });
    Object.entries(p.blocks || {}).forEach(([id, b]) => {
      if (!b.rel) return;
      const a = out[b.rel.to] || { x: 0, y: 0 };
      out[id] = { x: a.x + b.rel.dx * G, y: a.y + b.rel.dy * G };
    });
    return out;
  }
  // squares in pixels → places that hold at any size. One block per group holds the group's place
  // (prefer: a set of ids to choose first, e.g. the block that was dragged; otherwise whichever held it before)
  function toPlaces(sq, links, W, H, prefer, before) {
    const sp = spots(W, H), done = new Set(), out = {};
    ORDER.forEach((id0) => {
      if (!sq[id0] || done.has(id0)) return;
      const ids = groupOf(id0, links).filter((k) => sq[k]);
      const was = ids.find((k) => before && before[k] && !before[k].rel);
      const anchor = ids.find((k) => prefer && prefer.has(k)) || was || ids[0];
      const a = sq[anchor];
      ids.forEach((k) => {
        done.add(k);
        if (k === anchor) {
          const si = sp.findIndex((q) => q.x === a.x && q.y === a.y);
          out[k] = si >= 0 ? { spot: si } : { u: (a.x + G / 2) / W, v: (a.y + G / 2) / H };
        } else out[k] = { rel: { to: anchor, dx: (sq[k].x - a.x) / G, dy: (sq[k].y - a.y) / G } };
      });
    });
    return out;
  }
  const anchorOf = (p, ids) => ids.find((k) => p.blocks[k] && !p.blocks[k].rel) || ids[0];


  // ---------------------------------------------------------------- placing the parts
  // Every group gets one box: its parts sit in it side by side or stacked, in the same order as their squares, lined up by
  // each block's align (a part alone in its column, like a cover next to a stack of text, spans the whole height).
  // The squares sit where the group's align says on that box: left align puts them on its left edge, top on its top edge.
  //   parts: id → element (already styled and showing)   show(id): whether it's laid out
  //   sqOver / linksOver: squares and links to use instead of the saved ones (while dragging in the edit page)
  function arrange(parts, p, W, H, scale, show, sqOver, linksOver) {
    const sq = sqOver || squares(p, W, H);
    const ids = ORDER.filter((id) => sq[id] && parts[id] && show(id));
    const links = (linksOver || p.links || []).filter(([a, b]) => ids.includes(a) && ids.includes(b));
    const size = {};
    ids.forEach((id) => { size[id] = { w: parts[id].offsetWidth, h: parts[id].offsetHeight }; });
    const pos = {}, boxes = [];
    const colGap = 12 * scale, rowGap = 2 * scale;
    const fr = (a) => (a === 'left' || a === 'top' ? 0 : a === 'right' || a === 'bottom' ? 1 : 0.5);
    const done = new Set();
    ids.forEach((id0) => {
      if (done.has(id0)) return;
      const g = groupOf(id0, links).filter((k) => ids.includes(k));
      g.forEach((k) => done.add(k));
      const xs = [...new Set(g.map((k) => sq[k].x))].sort((a, b) => a - b);
      const ys = [...new Set(g.map((k) => sq[k].y))].sort((a, b) => a - b);
      const it = g.map((k) => {
        const c = xs.indexOf(sq[k].x), r = ys.indexOf(sq[k].y);
        const tall = ys.length > 1 && g.filter((j) => sq[j].x === sq[k].x).length === 1;
        return { k, c, r, tall, o: opt(p, k), w: size[k].w, h: size[k].h };
      });
      const tallCols = new Set(it.filter((x) => x.tall).map((x) => x.c));
      const free = xs.map((_, c) => c).filter((c) => !tallCols.has(c));
      it.forEach((x) => { x.wide = !x.tall && xs.length > 1 && g.filter((j) => sq[j].y === sq[x.k].y).length === 1 && free.includes(x.c); });
      const colW = xs.map(() => 0), rowH = ys.map(() => 0);
      it.forEach((x) => {
        if (!x.wide) colW[x.c] = Math.max(colW[x.c], x.w);
        if (!x.tall) rowH[x.r] = Math.max(rowH[x.r], x.h);
      });
      const spanW = () => free.reduce((s, c) => s + colW[c], 0) + colGap * Math.max(0, free.length - 1);
      it.filter((x) => x.wide).forEach((x) => { const d = x.w - spanW(); if (d > 0) colW[free[free.length - 1]] += d; });
      const rowsH = rowH.reduce((s, h) => s + h, 0) + rowGap * Math.max(0, ys.length - 1);
      const Hc = Math.max(rowsH, ...it.filter((x) => x.tall).map((x) => x.h), 0);
      const Wc = colW.reduce((s, w) => s + w, 0) + colGap * Math.max(0, xs.length - 1);
      // the group's place comes from the block that holds it
      const lead = opt(p, anchorOf(p, g));
      const fx = fr(lead.align), fy = fr(lead.valign);
      const colX = [], rowY = [];
      xs.forEach((_, c) => { colX[c] = c ? colX[c - 1] + colW[c - 1] + colGap : 0; });
      const oy = (Hc - rowsH) * fy;
      ys.forEach((_, r) => { rowY[r] = r ? rowY[r - 1] + rowH[r - 1] + rowGap : oy; });
      const local = {};
      it.forEach((x) => {
        const ix = fr(x.o.align), iy = fr(x.o.valign);
        let x0 = colX[x.c], cw = colW[x.c];
        if (x.wide) { x0 = colX[free[0]]; cw = spanW(); }
        const y0 = x.tall ? 0 : rowY[x.r], ch = x.tall ? Hc : rowH[x.r];
        local[x.k] = { x: x0 + (cw - x.w) * ix, y: y0 + (ch - x.h) * iy };
      });
      const X0 = xs[0], X1 = xs[xs.length - 1] + G, Y0 = ys[0], Y1 = ys[ys.length - 1] + G;
      const ax = X0 + fx * (X1 - X0), ay = Y0 + fy * (Y1 - Y0);
      let ox = ax - fx * Wc, oy2 = ay - fy * Hc;
      // the whole box stays inside the window
      ox = Math.max(0, Math.min(W - Wc, ox)); oy2 = Math.max(0, Math.min(H - Hc, oy2));
      g.forEach((k) => { pos[k] = { x: ox + local[k].x, y: oy2 + local[k].y }; });
      boxes.push({ ids: g, x: ox, y: oy2, w: Wc, h: Hc });
    });
    return { pos, sq, boxes };
  }
  function place(parts, pos) {
    ORDER.forEach((id) => {
      const el = parts[id], q = pos[id];
      if (!el || !q) return;
      el.style.transform = 'translate(' + Math.round(q.x) + 'px, ' + Math.round(q.y) + 'px)';
    });
  }

  // how each part looks: size, align, font, weight, colour, backdrop, lyrics style
  const LOOKS_FOR = ['title', 'artist', 'album', 'date', 'timeline', 'lyrics'];
  const COLOUR = { Grey: ['#a6a6a6', '#a6a6a6'], Red: ['#ff2a2a', 'rgba(255, 42, 42, 0.75)'] };
  function styleParts(parts, p, scale, show, W) {
    ORDER.forEach((id) => {
      const el = parts[id];
      if (!el) return;
      const on = !!(p.blocks && p.blocks[id]) && show(id);
      el.style.display = on ? '' : 'none';
      const o = opt(p, id);
      el.style.setProperty('--k', o.size * scale);
      el.classList.remove('a-left', 'a-center', 'a-right');
      el.classList.add('a-' + o.align);
      const c = COLOUR[o.colour];
      if (c) { el.style.setProperty('--ink', c[0]); el.style.setProperty('--muted', c[1]); } else { el.style.removeProperty('--ink'); el.style.removeProperty('--muted'); }
      const text = TEXT_PARTS.includes(id);
      el.classList.toggle('f-head', text && o.font === 'Head');
      el.classList.toggle('f-body', text && o.font === 'Body');
      el.classList.toggle('f-mono', text && o.font === 'Sub head');
      el.classList.toggle('c-upper', text && o.caps === 'All caps');
      el.classList.toggle('c-first', text && o.caps === 'First letter');
      el.classList.remove('c-lower');
      // Fit: the text wraps inside a box of its own width; Fill: one line until the edge of the window
      const fit = text && o.wrap === 'Fit' && id !== 'timeline';
      el.classList.toggle('boxed', fit);
      el.classList.toggle('fill', text && !fit);
      el.style.width = fit && W ? Math.round(o.fitW * W) + 'px' : '';
      ['w-light', 'w-regular', 'w-bold'].forEach((k) => el.classList.toggle(k, text && !!o.weight && k === 'w-' + o.weight.toLowerCase()));
      const looks = LOOKS_FOR.includes(id);
      el.classList.toggle('look-bg', looks && o.backdrop === 'Black box');
      el.classList.toggle('look-shadow', looks && o.backdrop === 'Shadow');
      el.classList.remove('look-outline');
      el.classList.toggle('bd-box', !looks && o.backdrop === 'Black box');
      el.classList.toggle('bd-shadow', !looks && o.backdrop === 'Shadow');
      el.classList.toggle('bd-mesh', o.backdrop === 'Mesh box');
      if (id === 'lyrics') {
        el.classList.toggle('brainrot', o.lstyle === 'Brainrot');
        el.classList.remove('yellow');
      }
    });
  }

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

  function buildPart(id) {
    const el = document.createElement('div');
    el.className = 'part';
    el.dataset.id = id;
    el.innerHTML = content(id);
    return el;
  }

  // ---------------------------------------------------------------- presets
  // the presets from the old edit page (Dylan's three); they're turned into blocks below
  const DEFAULT_PRESETS = [{"show": {"cover": true, "title": true, "artist": true, "album": true, "date": true, "timeline": true, "lyrics": true, "upnext": true, "visual": true, "viz": true}, "filters": {"bw": false, "grain": false}, "lyricsLook": "bg", "lyricsYellow": false, "lyricsBrainrot": false, "size": {"cover": 1, "title": 1, "artist": 1, "album": 1, "date": 1, "timeline": 1, "lyrics": 1.6445163321649183, "upnext": 1, "visual": 1, "viz": 1}, "align": {"cover": "left", "title": "left", "artist": "left", "album": "left", "date": "left", "timeline": "left", "lyrics": "left", "upnext": "right", "visual": "right", "viz": "center"}, "pos": {"cover": {"fx": 0.010416666666666666, "fy": 0.9092592592592592}, "title": {"fx": 0.05, "fy": 0.9092592592592592}, "artist": {"fx": 0.05, "fy": 0.9287037037037037}, "album": {"fx": 0.05, "fy": 0.9416666666666667}, "date": {"fx": 0.05, "fy": 0.9546296296296296}, "timeline": {"fx": 0.05, "fy": 0.9685185185185186}, "lyrics": {"fx": 0.020833333333333332, "fy": 0.44537037037037036}, "upnext": {"fx": 0.9020833333333333, "fy": 0.9185185185185185}, "visual": {"fx": 0.8958333333333334, "fy": 0.95}, "viz": {"fx": 0.4427083333333333, "fy": 0.8851851851851852}}, "links": [{"a": "artist", "sa": "bottom", "b": "album", "sb": "top"}, {"a": "date", "sa": "bottom", "b": "timeline", "sb": "top"}, {"a": "artist", "sa": "top", "b": "title", "sb": "bottom"}, {"a": "album", "sa": "bottom", "b": "date", "sb": "top"}, {"a": "cover", "sa": "right", "b": "title", "sb": "left"}, {"a": "visual", "sa": "top", "b": "upnext", "sb": "bottom"}], "spot": {"cover": "bl", "viz": "b", "visual": "br", "lyrics": "l"}}, {"show": {"cover": true, "title": true, "artist": true, "album": true, "date": true, "timeline": true, "lyrics": true, "upnext": false, "visual": false, "viz": true}, "filters": {"bw": false, "grain": false}, "lyricsLook": "bg", "lyricsYellow": false, "lyricsBrainrot": false, "size": {"cover": 1, "title": 1, "artist": 1, "album": 1, "date": 1, "timeline": 1, "lyrics": 1.3, "upnext": 1, "visual": 1, "viz": 1}, "align": {"cover": "left", "title": "left", "artist": "left", "album": "left", "date": "left", "timeline": "left", "lyrics": "center", "upnext": "right", "visual": "right", "viz": "center"}, "pos": {"cover": {"fx": 0.015625, "fy": 0.7777777777777778}, "title": {"fx": 0.090625, "fy": 0.7777777777777778}, "artist": {"fx": 0.090625, "fy": 0.8194444444444444}, "album": {"fx": 0.090625, "fy": 0.8611111111111112}, "date": {"fx": 0.090625, "fy": 0.9027777777777778}, "timeline": {"fx": 0.090625, "fy": 0.9444444444444444}, "lyrics": {"fx": 0.78125, "fy": 0.4166666666666667}, "upnext": {"fx": 0.828125, "fy": 0.8888888888888888}, "visual": {"fx": 0.828125, "fy": 0.7916666666666666}, "viz": {"fx": 0.4453125, "fy": 0.8333333333333334}}, "links": [{"a": "cover", "sa": "right", "b": "album", "sb": "left"}, {"a": "title", "sa": "bottom", "b": "artist", "sb": "top"}, {"a": "artist", "sa": "bottom", "b": "album", "sb": "top"}, {"a": "album", "sa": "bottom", "b": "date", "sb": "top"}, {"a": "date", "sa": "bottom", "b": "timeline", "sb": "top"}, {"a": "visual", "sa": "bottom", "b": "upnext", "sb": "top"}], "spot": {"cover": "bl", "lyrics": "c"}}, {"show": {"cover": false, "title": true, "artist": false, "album": false, "date": false, "timeline": false, "lyrics": false, "upnext": false, "visual": false, "viz": false}, "filters": {"bw": true, "grain": true}, "lyricsLook": "bg", "lyricsYellow": false, "lyricsBrainrot": false, "size": {"cover": 1, "title": 9.432529047812798, "artist": 1, "album": 1, "date": 1, "timeline": 2.8, "lyrics": 1, "upnext": 1, "visual": 3.4, "viz": 1}, "align": {"cover": "left", "title": "center", "artist": "left", "album": "left", "date": "left", "timeline": "left", "lyrics": "left", "upnext": "right", "visual": "left", "viz": "center"}, "pos": {"viz": {"fx": 0.49375, "fy": 0.18333333333333332}, "title": {"fx": 0.286317404722822, "fy": 0.4268775260814665}, "cover": {"fx": 0.2015625, "fy": 0.48055555555555557}, "artist": {"fx": 0.3125, "fy": 0.5013888888888889}, "album": {"fx": 0.3125, "fy": 0.5472222222222223}, "date": {"fx": 0.3125, "fy": 0.5916666666666667}, "visual": {"fx": 0.22109375, "fy": 0.525}, "timeline": {"fx": 0.1859375, "fy": 0.7166666666666667}, "lyrics": {"fx": 0.66484375, "fy": 0.44722222222222224}, "upnext": {"fx": 0.7109375, "fy": 0.7972222222222223}}, "links": [], "spot": {"title": "c"}}];
  const SPOT_INDEX = { tl: 0, l: 1, bl: 2, t: 3, c: 4, b: 5, tr: 6, r: 7, br: 8 };
  const STEP = { bottom: [0, 1], top: [0, -1], right: [1, 0], left: [-1, 0] };
  // an old preset (parts placed by position, joined edge to edge) → blocks on the grid that look the same
  function fromOld(o, W = 1280, H = 720) {
    const shown = ORDER.filter((id) => o.show && o.show[id]);
    const oldLinks = (o.links || []).filter((l) => shown.includes(l.a) && shown.includes(l.b));
    const sp = spots(W, H);
    const sq = {}, links = [], optOut = {}, prefer = new Set();
    const done = new Set();
    const lookOf = (k) => (k === 'lyrics' ? o.lyricsLook : (o.looks || {})[k]);
    ORDER.forEach((root) => {
      if (!shown.includes(root) || done.has(root)) return;
      // the group, and where each part sits on a little grid of its own (joined below = one row down, and so on)
      const cell = { [root]: [0, 0] };
      const taken = (x, y) => Object.values(cell).some(([a, b]) => a === x && b === y);
      let grew = true;
      while (grew) {
        grew = false;
        oldLinks.forEach((l) => {
          [[l.a, l.sa, l.b, 1], [l.b, l.sb, l.a, 1]].forEach(([a, side, b]) => {
            if (!cell[a] || cell[b]) return;
            let d = STEP[side];
            if (l.kind === 'fix') {
              const fx = a === l.a ? l.fx : -l.fx, fy = a === l.a ? l.fy : -l.fy;
              d = Math.abs(fx * W) > Math.abs(fy * H) ? [Math.sign(fx) || 1, 0] : [0, Math.sign(fy) || 1];
            }
            if (!d) return;
            let [x, y] = [cell[a][0] + d[0], cell[a][1] + d[1]];
            while (taken(x, y)) { x += d[0]; y += d[1]; }
            cell[b] = [x, y];
            grew = true;
          });
        });
      }
      const g = Object.keys(cell);
      g.forEach((k) => done.add(k));
      const spotted = g.find((k) => o.spot && o.spot[k] && SPOT_INDEX[o.spot[k]] != null);
      const si = spotted ? SPOT_INDEX[o.spot[spotted]] : null;
      const h = spotted ? H_ALIGNS[Math.floor(si / 3)] : ((o.align || {})[root] || 'left');
      const v = spotted ? V_ALIGNS[si % 3] : ((o.valign || {})[root] || 'top');
      const cols = (k) => g.filter((j) => cell[j][0] === cell[k][0]);
      // a part alone in its column (a cover beside a stack) moves to the row at the side the group is aligned to,
      // as long as it still touches the stack: it's drawn the full height of the group either way
      const rowsAll = g.map((k) => cell[k][1]);
      if (new Set(rowsAll).size > 1) g.forEach((k) => {
        if (cols(k).length !== 1) return;
        const want = v === 'bottom' ? Math.max(...rowsAll) : v === 'top' ? Math.min(...rowsAll) : cell[k][1];
        const [x] = cell[k];
        const neighbour = g.some((j) => j !== k && cell[j][1] === want && Math.abs(cell[j][0] - x) === 1);
        if (want !== cell[k][1] && neighbour && !taken(x, want)) cell[k] = [x, want];
      });
      const cx = g.map((k) => cell[k][0]), cy = g.map((k) => cell[k][1]);
      const minX = Math.min(...cx), maxX = Math.max(...cx), minY = Math.min(...cy), maxY = Math.max(...cy);
      // the block that holds the group's place: the one in the corner the group is aligned to
      const tx = h === 'left' ? minX : h === 'right' ? maxX : Math.round((minX + maxX) / 2);
      const ty = v === 'top' ? minY : v === 'bottom' ? maxY : Math.round((minY + maxY) / 2);
      const near = (k) => Math.abs(cell[k][0] - tx) + Math.abs(cell[k][1] - ty);
      const anchor = g.slice().sort((a, b) => near(a) - near(b) || (a === spotted ? -1 : 1))[0];
      prefer.add(anchor);
      let A;
      if (spotted) A = { ...sp[si] };
      else {
        const rp = (o.pos || {})[root] || { fx: 0, fy: 0 };
        // where the group's corner was (its saved outline, or the first part's top-left corner)
        const fx = { left: 0, center: 0.5, right: 1 }[h], fy = { top: 0, middle: 0.5, bottom: 1 }[v];
        // (no outline saved: a rough size of the part at full screen, times its size)
        const EST = { cover: [76, 76], title: [160, 17], artist: [90, 14], album: [90, 14], date: [80, 14], timeline: [200, 14], lyrics: [220, 72], upnext: [180, 34], visual: [200, 34], viz: [176, 70] };
        const k0 = (o.size || {})[root] || 1, e = EST[root] || [100, 20];
        const gx = rp.gw != null ? rp.gx + fx * rp.gw : rp.fx + fx * e[0] * k0 / 1920, gy = rp.gh != null ? rp.gy + fy * rp.gh : rp.fy + fy * e[1] * k0 / 1080;
        A = { x: Math.max(0, Math.min(W - G, snap(gx * W - G / 2))), y: Math.max(0, Math.min(H - G, snap(gy * H - G / 2))) };
      }
      g.forEach((k) => {
        sq[k] = { x: A.x + (cell[k][0] - cell[anchor][0]) * G, y: A.y + (cell[k][1] - cell[anchor][1]) * G };
        const look = lookOf(k);
        optOut[k] = {
          align: h, valign: v, size: Math.round(((o.size || {})[k] || 1) * 100) / 100,
          font: (o.fonts || {})[k] === 'head' ? 'Head' : (o.fonts || {})[k] === 'body' ? 'Body' : undefined,
          backdrop: look === 'bg' ? 'Black box' : look === 'shadow' || look === 'outline' ? 'Shadow' : 'Nothing',
        };
        const cs = (o.cases || {})[k];
        if (cs) optOut[k].caps = cs === 'upper' ? 'All caps' : 'No caps';
        if (k === 'lyrics') optOut[k].lstyle = o.lyricsBrainrot ? 'Brainrot' : '3 lines';
      });
      // joined: every two blocks of the group that touch side by side
      g.forEach((a, i) => g.slice(i + 1).forEach((b) => { if (touching(sq[a], sq[b])) links.push([a, b]); }));
    });
    const f = o.filters || {};
    return { v: 2, blocks: toPlaces(sq, links, W, H, prefer), links, opt: optOut, filter: f.bw && f.grain ? 'Grain/mono' : f.bw ? 'Mono' : f.grain ? 'Grain' : 'Nothing' };
  }
  // a fourth preset to play with: a few blocks around the screen
  function testPreset() {
    const sq = { title: { x: 320, y: 420 }, artist: { x: 760, y: 300 }, album: { x: 760, y: 320 }, lyrics: { x: 640, y: 100 }, viz: { x: 960, y: 560 } };
    const links = [['artist', 'album']];
    return { v: 2, blocks: toPlaces(sq, links, 1280, 720), links, opt: {}, filter: 'Nothing' };
  }
  function defaults() {
    return [...DEFAULT_PRESETS.map((o) => fromOld(o)), testPreset()];
  }
  // make sure a saved preset is one the current version can use (an old one is turned into blocks)
  function repair(p, fallback) {
    if (!p || typeof p !== 'object') return JSON.parse(JSON.stringify(fallback));
    if (p.v !== 2) return fromOld(p);
    const out = { v: 2, blocks: {}, links: [], opt: {}, filter: FILTERS.includes(p.filter) ? p.filter : 'Nothing' };
    Object.entries(p.blocks || {}).forEach(([k, b]) => { if (ORDER.includes(k) && b && typeof b === 'object') out.blocks[k] = b; });
    // a block placed next to one that's gone holds its own place again
    Object.keys(out.blocks).forEach((k) => { const r = out.blocks[k].rel; if (r && !out.blocks[r.to]) out.blocks[k] = { u: 0.5, v: 0.5 }; });
    out.links = (p.links || []).filter((l) => Array.isArray(l) && out.blocks[l[0]] && out.blocks[l[1]]);
    Object.entries(p.opt || {}).forEach(([k, o]) => { if (ORDER.includes(k) && o && typeof o === 'object') out.opt[k] = o; });
    return out;
  }

  window.VZ = {
    ORDER, ITEMS, LABEL, CATALOG, TEXT_PARTS, G, H_ALIGNS, V_ALIGNS, SIZES, COLOURS, FONTS, WEIGHTS, BACKDROPS, LSTYLES, FILTERS, CAPS, WRAPS,
    opt, lyricRows, spots, snap, touching, groupOf, squares, toPlaces, anchorOf, arrange, place, styleParts, buildPart, defaults, repair, fromOld,
  };
})();
