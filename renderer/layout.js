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
  const ORDER = ['cover', 'title', 'artist', 'album', 'date', 'timeline', 'lyrics', 'upnext', 'visual', 'viz', 'vizline', 'vizrun', 'mprev', 'mplay', 'mnext'];
  const ITEMS = [['title', 'Song title'], ['cover', 'Album cover'], ['artist', 'Artist name'], ['album', 'Album name'], ['date', 'Release date'],
    ['timeline', 'Timeline'], ['lyrics', 'Lyrics'], ['upnext', 'Up next'], ['visual', 'Visual name'], ['viz', 'Sound blocks'],
    ['vizline', 'Sound line'], ['vizrun', 'Pixel runner'], ['mprev', 'Previous song'], ['mplay', 'Play/pause'], ['mnext', 'Next song']];
  const LABEL = Object.fromEntries(ITEMS);
  // the Add/Remove list, by kind
  const CATALOG = [
    { name: 'Song info', items: ['title', 'artist', 'album', 'date', 'cover', 'timeline', 'lyrics', 'upnext', 'visual'] },
    { name: 'Media controls', items: ['mprev', 'mplay', 'mnext'] },
    { name: 'Visualizers', items: ['viz', 'vizline', 'vizrun'] },
  ];
  // the visualizers show with or without a song
  const VIZ_PARTS = ['viz', 'vizline', 'vizrun'];
  const TEXT_PARTS = ['title', 'artist', 'album', 'date', 'timeline', 'lyrics', 'upnext', 'visual'];
  // the pixel runner: one step in four frames (contact, down, passing, in the air), the same for the left and right step;
  // it sits a pixel lower on the way down and a pixel higher in the air, a bounce (14 x 14 pixels)
  const RUN_FRAMES = ['<rect x="9" y="0" width="2" height="1"/><rect x="8" y="1" width="4" height="1"/><rect x="8" y="2" width="4" height="1"/><rect x="9" y="3" width="2" height="1"/><rect x="7" y="4" width="3" height="1"/><rect x="6" y="5" width="5" height="1"/><rect x="5" y="6" width="2" height="1"/><rect x="8" y="6" width="3" height="1"/><rect x="12" y="6" width="1" height="1"/><rect x="4" y="7" width="2" height="1"/><rect x="8" y="7" width="2" height="1"/><rect x="11" y="7" width="2" height="1"/><rect x="8" y="8" width="2" height="1"/><rect x="7" y="9" width="4" height="1"/><rect x="6" y="10" width="2" height="1"/><rect x="10" y="10" width="2" height="1"/><rect x="5" y="11" width="2" height="1"/><rect x="11" y="11" width="2" height="1"/><rect x="4" y="12" width="2" height="1"/><rect x="12" y="12" width="1" height="1"/><rect x="3" y="13" width="2" height="1"/><rect x="12" y="13" width="2" height="1"/>','<rect x="9" y="0" width="2" height="1"/><rect x="8" y="1" width="4" height="1"/><rect x="8" y="2" width="4" height="1"/><rect x="9" y="3" width="2" height="1"/><rect x="7" y="4" width="3" height="1"/><rect x="6" y="5" width="5" height="1"/><rect x="5" y="6" width="1" height="1"/><rect x="7" y="6" width="3" height="1"/><rect x="11" y="6" width="1" height="1"/><rect x="4" y="7" width="1" height="1"/><rect x="7" y="7" width="2" height="1"/><rect x="11" y="7" width="1" height="1"/><rect x="7" y="8" width="3" height="1"/><rect x="6" y="9" width="2" height="1"/><rect x="9" y="9" width="2" height="1"/><rect x="4" y="10" width="3" height="1"/><rect x="10" y="10" width="1" height="1"/><rect x="3" y="11" width="1" height="1"/><rect x="10" y="11" width="1" height="1"/><rect x="10" y="12" width="2" height="1"/>','<rect x="9" y="0" width="2" height="1"/><rect x="8" y="1" width="4" height="1"/><rect x="8" y="2" width="4" height="1"/><rect x="9" y="3" width="2" height="1"/><rect x="8" y="4" width="2" height="1"/><rect x="7" y="5" width="4" height="1"/><rect x="7" y="6" width="4" height="1"/><rect x="12" y="6" width="1" height="1"/><rect x="6" y="7" width="1" height="1"/><rect x="8" y="7" width="2" height="1"/><rect x="11" y="7" width="2" height="1"/><rect x="8" y="8" width="2" height="1"/><rect x="8" y="9" width="4" height="1"/><rect x="8" y="10" width="1" height="1"/><rect x="11" y="10" width="2" height="1"/><rect x="7" y="11" width="2" height="1"/><rect x="10" y="11" width="2" height="1"/><rect x="7" y="12" width="1" height="1"/><rect x="6" y="13" width="2" height="1"/>','<rect x="9" y="0" width="2" height="1"/><rect x="8" y="1" width="4" height="1"/><rect x="8" y="2" width="4" height="1"/><rect x="9" y="3" width="2" height="1"/><rect x="7" y="4" width="3" height="1"/><rect x="6" y="5" width="5" height="1"/><rect x="5" y="6" width="1" height="1"/><rect x="7" y="6" width="3" height="1"/><rect x="12" y="6" width="1" height="1"/><rect x="4" y="7" width="1" height="1"/><rect x="7" y="7" width="2" height="1"/><rect x="11" y="7" width="2" height="1"/><rect x="7" y="8" width="3" height="1"/><rect x="6" y="9" width="5" height="1"/><rect x="5" y="10" width="2" height="1"/><rect x="10" y="10" width="2" height="1"/><rect x="4" y="11" width="2" height="1"/><rect x="11" y="11" width="1" height="1"/><rect x="3" y="12" width="2" height="1"/>'];
  const RUN_DY = [0, 1, 0, -1];
  const runSvg = (i) => '<svg class="run" viewBox="0 -1 14 16" shape-rendering="crispEdges" aria-label="Pixel runner"><g' + (RUN_DY[i] ? ' transform="translate(0 ' + RUN_DY[i] + ')"' : '') + '>' + RUN_FRAMES[i] + '</g></svg>';
  // the sound line: a wave across, 176 x 60
  const wavePath = (pts) => 'M' + pts.map((y, i) => (i * 176 / (pts.length - 1)).toFixed(1) + ' ' + y.toFixed(1)).join(' L');
  const MEDIA_ICON = {
    mprev: '<rect x="0" y="0" width="2" height="10"/><polygon points="10,0 2,5 10,10"/>',
    mnext: '<rect x="8" y="0" width="2" height="10"/><polygon points="0,0 8,5 0,10"/>',
    mplay: '<g class="i-pause"><rect x="1" y="0" width="3" height="10"/><rect x="6" y="0" width="3" height="10"/></g><polygon class="i-play" points="1,0 10,5 1,10"/>',
  };
  const VIZ_COLS = [3, 5, 4, 6, 5, 3, 4, 2, 3, 5, 4, 3, 2, 3, 2, 1];

  // the settings each block can have, and the order the buttons step through them
  const H_ALIGNS = ['left', 'center', 'right'], V_ALIGNS = ['top', 'middle', 'bottom'];
  const SIZES = Array.from({ length: 24 }, (_, i) => (i + 1) * 0.25); // 25% to 600%, every 25%
  const COLOURS = ['Black/white', 'Grey', 'Red']; // black/white: black or white, whichever stands out from the picture
  const FONTS = ['Head', 'Sub head', 'Body', 'Serif']; // display (Syne), mono (IBM Plex Mono), sans serif (Outfit), serif (Playfair Display)
  const WEIGHTS = ['Light', 'Regular', 'Bold'];
  const BACKDROPS = ['Nothing', 'Black box', 'Mesh box', 'Shadow'];
  const LSTYLES = ['1 line', '3 lines', 'All lines', 'Brainrot'];
  const CAPS = ['No caps', 'First letter', 'All caps'];
  // text: Fill = one line until it reaches the edge of the window, then the next line;
  //       Fit = a box (its width set by dragging its sides in the edit page) the text wraps inside
  const WRAPS = ['Fill', 'Fit'];
  const FILTERS = ['Nothing', 'Grain', 'Mono', 'Grain/mono', 'Dim', 'Black', 'White']; // dim: the video under a 50% black, for big lyrics over it; black / white: no video, just that colour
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
    // all lines: as many as there's room for in the lyrics part (they run off the top and bottom of the window)
    const n = o.lstyle === 'All lines' ? 22 : 2;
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
      // all lines of the lyrics, on their own: the line being sung sits where the align says (on the square), and the
      // rest run on past the top and bottom of the window
      const allLyrics = g.length === 1 && g[0] === 'lyrics' && opt(p, 'lyrics').lstyle === 'All lines';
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
      // the box always goes where its block is, even if that puts part of it past the edge of the window
      if (allLyrics) {
        const el = parts.lyrics, now = el.querySelector('.lyr-track p.now');
        let top = 0;
        for (let n = now; n && n !== el; n = n.offsetParent) top += n.offsetTop;
        oy2 = ay - (top + fy * (now ? now.offsetHeight : 0));
      }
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
  // least: the smallest --k each part may have (widgets are small, and words still have to be readable)
  function styleParts(parts, p, scale, show, W, least) {
    ORDER.forEach((id) => {
      const el = parts[id];
      if (!el) return;
      const on = !!(p.blocks && p.blocks[id]) && show(id);
      el.style.display = on ? '' : 'none';
      const o = opt(p, id);
      el.style.setProperty('--k', Math.max(o.size * scale, (least && least[id]) || 0));
      el.classList.remove('a-left', 'a-center', 'a-right');
      el.classList.add('a-' + o.align);
      const c = COLOUR[o.colour];
      // the colour covers the whole block, its grey parts too (artist, album, date, 'Up next'…): black/white makes them
      // the same black or white as the rest
      el.classList.toggle('c-col', !!c);
      if (c) { el.style.setProperty('--ink', c[0]); el.style.setProperty('--muted', c[1]); } else { el.style.removeProperty('--ink'); el.style.setProperty('--muted', 'var(--ink)'); }
      const text = TEXT_PARTS.includes(id);
      el.classList.toggle('f-head', text && o.font === 'Head');
      el.classList.toggle('f-body', text && o.font === 'Body');
      el.classList.toggle('f-mono', text && o.font === 'Sub head');
      el.classList.toggle('f-serif', text && o.font === 'Serif');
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
      // Mesh box: the same as the black box (behind each line of text), in a see-through mesh of black pixels
      el.classList.toggle('look-mesh', looks && o.backdrop === 'Mesh box');
      el.classList.toggle('bd-mesh', !looks && o.backdrop === 'Mesh box');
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
      case 'vizline': {
        // the line now, and two fading copies of the lines just before it
        const demo = (k) => wavePath(Array.from({ length: 89 }, (_, i) => 30 + Math.max(-29, Math.min(29, (Math.sin(i / 2.2 + k) * 20 + Math.sin(i * 1.7 + k * 3) * 9) * Math.sin(i / 28 + 0.3)))));
        return '<svg class="wave" viewBox="0 0 176 60" preserveAspectRatio="none" aria-label="Sound line">'
          + '<path class="w2" d="' + demo(1.2) + '"/><path class="w1" d="' + demo(0.6) + '"/><path class="w0" d="' + demo(0) + '"/></svg>';
      }
      case 'vizrun': return runSvg(0);
      case 'mprev': case 'mplay': case 'mnext':
        return '<button class="mctl" data-m="' + id + '" aria-label="' + LABEL[id] + '"><svg viewBox="0 0 10 10">' + MEDIA_ICON[id] + '</svg></button>';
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
  // Dylan's three presets, as they are in the app on his computer (made in the old edit page); they're turned into blocks below
  const DEFAULT_PRESETS = [{"show":{"cover":true,"title":true,"artist":true,"album":true,"date":true,"timeline":true,"lyrics":true,"upnext":false,"visual":false,"viz":false},"filters":{"bw":false,"grain":false},"lyricsLook":"plain","lyricsYellow":false,"lyricsBrainrot":false,"size":{"cover":2.749522065662203,"title":4.070365740228137,"artist":4.070365740228137,"album":3.722309954431322,"date":1.8786303416437558,"timeline":1.9266416947495912,"lyrics":4.4193012881929885,"upnext":1,"visual":1,"viz":1},"align":{"cover":"left","title":"left","artist":"left","album":"left","date":"left","timeline":"left","lyrics":"left","upnext":"right","visual":"right","viz":"center"},"pos":{"cover":{"fx":0.11355141705668229,"fy":0.48878119724939406,"bw":0.10920436817472699,"bh":0.19390581717451524,"gx":0.11355141705668229,"gw":0.10920436817472699,"gy":0.48878119724939406,"gh":0.19390581717451524},"title":{"fx":0.051772960200634606,"fy":0.6210526653934384,"bw":0.31045241809672386,"bh":0.06371191135734072,"gx":0.051772960200634606,"gw":0.31045241809672386,"gy":0.6210526653934384,"gh":0.06371191135734072},"artist":{"fx":0.2998228821975144,"fy":0.7319020983695104,"bw":0.0873634945397816,"bh":0.04986149584487535,"gx":0.2998228821975144,"gw":0.0873634945397816,"gy":0.7319020983695104,"gh":0.04986149584487535},"album":{"fx":0.47854914196567844,"fy":0.5621883994654605,"bw":0.07878315132605304,"bh":0.04709141274238227,"gx":0.47854914196567844,"gw":0.07878315132605304,"gy":0.5621883994654605,"gh":0.04709141274238227},"date":{"fx":0.41791962511019976,"fy":0.2490305385431095,"bw":0.06474258970358815,"bh":0.0221606648199446,"gx":0.41791962511019976,"gw":0.06474258970358815,"gy":0.2490305385431095,"gh":0.0221606648199446},"timeline":{"fx":0.7383775636669998,"fy":0.7208217659595381,"bw":0.19266770670826833,"bh":0.024930747922437674,"gx":0.7383775636669998,"gw":0.19266770670826833,"gy":0.7208217659595381,"gh":0.024930747922437674},"lyrics":{"fx":0.46692670563267835,"fy":0.37174518616906166,"bw":0.4079563182527301,"bh":0.29362880886426596,"gx":0.46692670563267835,"gw":0.4079563182527302,"gy":0.37174518616906166,"gh":0.29362880886426596},"upnext":{"fx":0.0796875,"fy":-0.022222222222222223},"visual":{"fx":0.0734375,"fy":0.009259259259259259},"viz":{"fx":0.058333333333333334,"fy":-0.03148148148148148}},"links":[],"spot":{},"timelineLook":"left","looks":{"title":"plain","artist":"bg","timeline":"plain","album":"plain","date":"plain"},"fonts":{},"cases":{},"valign":{},"anchor":{"album":"center","artist":"center"},"box":{"lyrics":{"w":0.40826830216763366,"h":0.29362880886426596},"album":{},"date":{}},"gap":{"cover":0,"title":0,"artist":0,"album":0,"date":0,"timeline":0}},{"show":{"cover":false,"title":true,"artist":true,"album":true,"date":false,"timeline":false,"lyrics":false,"upnext":false,"visual":false,"viz":false},"filters":{"bw":true,"grain":true},"lyricsLook":"bg","lyricsYellow":false,"lyricsBrainrot":false,"size":{"cover":0.7609486541601581,"title":9.435185307079108,"artist":3.225240208467436,"album":1.7579868190192178,"date":1,"timeline":1,"lyrics":4,"upnext":1,"visual":1,"viz":1},"align":{"cover":"left","title":"center","artist":"center","album":"center","date":"left","timeline":"left","lyrics":"right","upnext":"right","visual":"right","viz":"center"},"pos":{"cover":{"fx":0.11822916666666668,"fy":-0.025925925925925925},"title":{"fx":0.01558846453624318,"fy":0.42738589211618255,"bw":0.9688230709275136,"bh":0.10235131396957123,"gx":0.01558846453624318,"gw":0.9688230709275136,"gy":0.42738589211618255,"gh":0.14522821576763487},"artist":{"fx":0.4540140296180826,"fy":0.5297372060857538,"bw":0.09197194076383476,"bh":0.027662517289073305,"gx":0.01558846453624318,"gw":0.9688230709275136,"gy":0.42738589211618255,"gh":0.14522821576763487},"album":{"fx":0.43842556508183944,"fy":0.5573997233748271,"bw":0.12314886983632112,"bh":0.015214384508990318,"gx":0.01558846453624318,"gw":0.9688230709275136,"gy":0.42738589211618255,"gh":0.14522821576763487},"date":{"fx":0.08958333333333333,"fy":0.02962962962962963},"timeline":{"fx":0.08958333333333333,"fy":0.04259259259259259},"lyrics":{"fx":0.4,"fy":0.39999999999999997},"upnext":{"fx":0.828125,"fy":0.8888888888888888},"visual":{"fx":0.828125,"fy":0.7916666666666664},"viz":{"fx":0.06666666666666667,"fy":-0.06203703703703703}},"links":[{"a":"visual","sa":"bottom","b":"upnext","sb":"top"},{"a":"artist","sa":"bottom","b":"album","sb":"top"},{"a":"title","sa":"bottom","b":"artist","sb":"top"}],"spot":{"title":"c"},"timelineLook":"right","looks":{"title":"plain","album":"plain","artist":"plain"},"fonts":{"lyrics":"body"},"cases":{"lyrics":"none"},"valign":{"lyrics":"bottom","title":"bottom"},"anchor":{},"box":{"lyrics":{"w":0.3684867585133093,"h":0.2659279778393352},"title":{"w":0.9688230709275136,"h":null},"album":{},"artist":{}},"gap":{"title":0,"artist":0,"album":0}},{"show":{"cover":false,"title":false,"artist":false,"album":false,"date":false,"timeline":false,"lyrics":true,"upnext":false,"visual":false,"viz":false},"filters":{"bw":false,"grain":true},"lyricsLook":"plain","lyricsYellow":false,"lyricsBrainrot":true,"size":{"cover":1,"title":5.796854783302741,"artist":2,"album":1.4,"date":1,"timeline":2.8,"lyrics":6.611556957991958,"upnext":1,"visual":3.4,"viz":1},"align":{"cover":"left","title":"center","artist":"center","album":"center","date":"center","timeline":"left","lyrics":"center","upnext":"right","visual":"left","viz":"center"},"pos":{"viz":{"fx":0.49374999999999986,"fy":0.1833333333333333},"title":{"fx":0.031201248049921998,"fy":0.05540166204986151},"cover":{"fx":0.39999999999999997,"fy":0.4},"artist":{"fx":0.07644305772230889,"fy":0.13019390581717452},"album":{"fx":0.11583463338533541,"fy":0.11772853185595568},"date":{"fx":0.10725429017160687,"fy":0.1481994459833795},"visual":{"fx":0.22109374999999998,"fy":0.525},"timeline":{"fx":0.39999999999999997,"fy":0.4},"lyrics":{"fx":0.31981279251170047,"fy":0.29362880886426596,"bw":0.36037441497659906,"bh":0.41274238227146814,"gx":0.31981279251170047,"gw":0.36037441497659906,"gy":0.29362880886426596,"gh":0.41274238227146814},"upnext":{"fx":0.7109375,"fy":0.7972222222222222}},"links":[],"spot":{"lyrics":"c"},"timelineLook":"right","looks":{},"fonts":{"artist":"head"},"cases":{},"valign":{"title":"top","artist":"top","album":"top","date":"top","lyrics":"top"},"anchor":{},"box":{"lyrics":{"w":null,"h":null}},"gap":{"title":0,"artist":0,"album":0,"date":0}}];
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
        // a text box with a set width keeps it: Fit
        const bx = (o.box || {})[k];
        if (bx && bx.w > 0 && k !== 'timeline') { optOut[k].wrap = 'Fit'; optOut[k].fitW = Math.round(bx.w * 1000) / 1000; }
        const cs = (o.cases || {})[k];
        if (cs) optOut[k].caps = cs === 'upper' ? 'All caps' : 'No caps';
        if (k === 'lyrics') {
          // a lyrics box with a set height showed only the lines that fit in it: a short one (under about five rows of
          // text, where long lines wrap onto two) showed the line being sung, so it's 1 line here
          const rowsFit = bx && bx.h ? (bx.h * 1080) / (15 * 1.2 * (optOut[k].size || 1)) : 99;
          optOut[k].lstyle = o.lyricsBrainrot ? 'Brainrot' : rowsFit < 5 ? '1 line' : '3 lines';
        }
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
  // Dylan's four presets, made on the edit page (what a new setup starts with and what Reset goes back to)
  const PRESETS_NOW = [{"v":2,"blocks":{"cover":{"rel":{"to":"artist","dx":-1,"dy":-1}},"title":{"rel":{"to":"artist","dx":0,"dy":-1}},"artist":{"spot":1},"album":{"rel":{"to":"artist","dx":0,"dy":1}},"lyrics":{"spot":7}},"links":[["title","artist"],["album","artist"],["title","cover"]],"opt":{"cover":{"align":"left","valign":"middle","size":0.75,"backdrop":"Nothing"},"title":{"align":"left","valign":"middle","size":0.75,"backdrop":"Nothing"},"artist":{"align":"left","valign":"middle","size":1.25,"backdrop":"Nothing","colour":"Grey"},"album":{"align":"left","valign":"middle","size":1,"backdrop":"Nothing","colour":"Grey"},"lyrics":{"align":"right","valign":"middle","size":1.5,"backdrop":"Nothing","wrap":"Fill","fitW":0.4003125190734863,"lstyle":"3 lines"}},"filter":"Nothing"},{"v":2,"blocks":{"title":{"rel":{"to":"album","dx":0,"dy":-2}},"artist":{"rel":{"to":"album","dx":0,"dy":-1}},"album":{"spot":4}},"links":[["title","artist"],["artist","album"]],"opt":{"title":{"align":"center","valign":"middle","size":6,"backdrop":"Nothing","wrap":"Fill","fitW":0.969},"artist":{"align":"center","valign":"middle","size":2,"backdrop":"Nothing"},"album":{"align":"center","valign":"middle","size":1.5,"backdrop":"Nothing","colour":"Grey"}},"filter":"Grain/mono"},{"v":2,"blocks":{"lyrics":{"spot":4}},"links":[],"opt":{"lyrics":{"align":"center","valign":"middle","size":4,"backdrop":"Nothing","lstyle":"Brainrot"}},"filter":"Grain"},{"v":2,"blocks":{"lyrics":{"spot":7},"viz":{"spot":0},"vizline":{"u":0.026041666666666668,"v":0.21296296296296297},"vizrun":{"u":0.026041666666666668,"v":0.37962962962962965}},"links":[],"opt":{"lyrics":{"backdrop":"Nothing","align":"right","valign":"top","size":6,"wrap":"Fill","lstyle":"All lines","colour":"Black/white","fitW":0.9895833333333334,"font":"Body","weight":"Bold","caps":"No caps"},"viz":{"align":"left","valign":"top"},"vizline":{"align":"left","valign":"top"},"vizrun":{"align":"left","valign":"top","size":2.75}},"filter":"Dim"}];
  function defaults() {
    return JSON.parse(JSON.stringify(PRESETS_NOW));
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
    ORDER, ITEMS, LABEL, CATALOG, VIZ_PARTS, RUN_FRAMES, runSvg, wavePath, TEXT_PARTS, G, H_ALIGNS, V_ALIGNS, SIZES, COLOURS, FONTS, WEIGHTS, BACKDROPS, LSTYLES, FILTERS, CAPS, WRAPS,
    opt, lyricRows, spots, snap, touching, groupOf, squares, toPlaces, anchorOf, arrange, place, styleParts, buildPart, defaults, repair, fromOld,
  };
})();
