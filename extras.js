// Album art, release date (iTunes, no key) and synced lyrics (LRCLIB, no key).
const { cleanSong, firstArtist } = require('./youtube');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatDate(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

const norm = (s) => (s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// how sure we are that a search result is this song by this artist
function score(track, title, artist, album) {
  const song = norm(cleanSong(track.title)), who = norm(firstArtist(track.artist)), alb = norm(track.album);
  const t = norm(cleanSong(title)), a = norm(artist), c = norm(album);
  let s = 0;
  if (t === song) s += 3; else if (t && (t.includes(song) || song.includes(t))) s += 1; else s -= 5;
  if (a === who || a.startsWith(who) || who.startsWith(a)) s += 3; else if (a.includes(who) || who.includes(a)) s += 1; else s -= 5;
  if (alb && c === alb) s += 3;
  return s;
}

async function asDataUrl(url) {
  const img = await fetch(url);
  if (!img.ok) return null;
  const buf = Buffer.from(await img.arrayBuffer());
  return `data:${img.headers.get('content-type') || 'image/jpeg'};base64,${buf.toString('base64')}`;
}

// album cover and release date, looked up online (Deezer first, then iTunes), not taken from the music app
async function songMeta(track) {
  let art = null, date = '';
  const term = `${firstArtist(track.artist)} ${cleanSong(track.title)}`;
  try {
    const r = await fetch('https://api.deezer.com/search?limit=10&q=' + encodeURIComponent(term));
    const j = await r.json();
    const best = (j.data || []).map((x) => ({ x, s: score(track, x.title, x.artist && x.artist.name, x.album && x.album.title) }))
      .filter((r) => r.s >= 3).sort((p, q) => q.s - p.s)[0];
    if (best && best.x.album) {
      const cover = best.x.album.cover_xl || best.x.album.cover_big;
      if (cover) art = await asDataUrl(cover);
      try {
        const alb = await (await fetch('https://api.deezer.com/album/' + best.x.album.id)).json();
        if (alb && alb.release_date) date = formatDate(alb.release_date);
      } catch { /* no date */ }
      log('cover from Deezer: ' + best.x.artist.name + ' - ' + best.x.album.title);
    }
  } catch (e) { log('deezer lookup failed: ' + e.message); }
  if (art && date) return { art, date };
  try {
    const r = await fetch('https://itunes.apple.com/search?media=music&entity=song&limit=10&term=' + encodeURIComponent(term));
    const j = await r.json();
    const best = (j.results || []).map((x) => ({ x, s: score(track, x.trackName, x.artistName, x.collectionName) }))
      .filter((r) => r.s >= 3).sort((p, q) => q.s - p.s)[0];
    if (best) {
      if (!art && best.x.artworkUrl100) { art = await asDataUrl(best.x.artworkUrl100.replace('100x100bb', '1000x1000bb')); log('cover from iTunes: ' + best.x.collectionName); }
      if (!date && best.x.releaseDate) date = formatDate(best.x.releaseDate);
    }
  } catch (e) { log('itunes lookup failed: ' + e.message); }
  if (!art) log('no cover found online for ' + term);
  return { art, date };
}

// "[01:23.45] line" -> [{ t: 83.45, text: 'line' }]
function parseLrc(lrc) {
  const out = [];
  for (const raw of (lrc || '').split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (!stamps.length) continue;
    const text = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const s of stamps) out.push({ t: parseInt(s[1], 10) * 60 + parseFloat(s[2]), text });
  }
  return out.sort((a, b) => a.t - b.t).filter((l, i, a) => l.text || (a[i + 1] && a[i + 1].text));
}

let log = () => {};
function setLogger(fn) { log = fn; }

// Lyrics come from LRCLIB (lrclib.net), a free community database of time-synced lyrics.
// Several lookups, from exact to loose; a synced match beats plain text.
async function lyrics(track) {
  const headers = { 'User-Agent': 'VIZUALIZE (music visuals app)' };
  const artist = firstArtist(track.artist);
  const title = cleanSong(track.title);
  const dur = track.duration ? Math.round(track.duration) : 0;
  const okDur = (x) => !dur || !x.duration || Math.abs(x.duration - dur) <= 6;
  const getJson = async (url) => {
    try { const r = await fetch(url, { headers }); return r.ok ? await r.json() : null; } catch { return null; }
  };
  const tries = [];
  const exact = (a, t, withAlbum) => {
    const q = new URLSearchParams({ artist_name: a, track_name: t });
    if (withAlbum && track.album) q.set('album_name', track.album);
    if (dur) q.set('duration', String(dur));
    return 'https://lrclib.net/api/get?' + q;
  };
  tries.push(['get', exact(artist, title, true)]);
  tries.push(['get', exact(artist, title, false)]);
  if (track.title !== title) tries.push(['get', exact(artist, track.title, false)]);
  if (track.artist !== artist) tries.push(['get', exact(track.artist, title, false)]);
  tries.push(['search', 'https://lrclib.net/api/search?' + new URLSearchParams({ track_name: title, artist_name: artist })]);
  tries.push(['search', 'https://lrclib.net/api/search?' + new URLSearchParams({ q: `${artist} ${title}` })]);
  tries.push(['search', 'https://lrclib.net/api/search?' + new URLSearchParams({ q: title })]);

  // lyrics in their own writing (Hangul, kana, Cyrillic...) beat romanized copies like "nareul saranghae"
  const NATIVE = /[\u0370-\u03FF\u0400-\u04FF\u0590-\u06FF\u0900-\u0DFF\u0E00-\u0E7F\u1100-\u11FF\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/g;
  const nativeShare = (t) => { const m = (t || '').match(NATIVE); return m ? m.length / Math.max(1, (t || '').replace(/\s/g, '').length) : 0; };
  let plain = null;
  let firstSynced = null;
  for (const [kind, url] of tries) {
    const data = await getJson(url);
    const list = kind === 'get' ? (data ? [data] : []) : (Array.isArray(data) ? data : []);
    const good = list.filter((x) => x && okDur(x) && (kind === 'get'
      || (x.artistName || '').toLowerCase().includes(artist.toLowerCase().split(' ')[0])
      // artists listed in their own script (e.g. a K-pop group in Hangul): trust a close length match instead
      || (dur && x.duration && Math.abs(x.duration - dur) <= 2 && nativeShare(x.artistName) > 0.3)));
    const synced = good.filter((x) => x.syncedLyrics);
    const native = synced.find((x) => nativeShare(x.syncedLyrics) > 0.15);
    if (native) {
      log('lyrics: synced match in original writing for "' + track.artist + ' - ' + track.title + '"');
      return { synced: true, lines: parseLrc(native.syncedLyrics) };
    }
    if (!firstSynced && synced.length) firstSynced = synced[0];
    if (!plain) plain = good.find((x) => x.plainLyrics) || null;
  }
  if (firstSynced) {
    log('lyrics: synced match for "' + track.artist + ' - ' + track.title + '"');
    return { synced: true, lines: parseLrc(firstSynced.syncedLyrics) };
  }
  if (plain) {
    log('lyrics: only unsynced text for "' + track.artist + ' - ' + track.title + '"');
    return { synced: false, lines: plain.plainLyrics.split(/\r?\n/).filter(Boolean).map((text) => ({ t: 0, text })) };
  }
  log('lyrics: none found for "' + track.artist + ' - ' + track.title + '"');
  return { synced: false, lines: [] };
}

// English meaning for lyrics in another language (Google Translate's free web endpoint).
// Returns { lang, lines } where lines[i] is the English for texts[i], or { lang: 'en' } when it's already English.
// Songs that mix English with another script (K-pop) only send the non-English lines, so the language is found
// right and the request stays small. Busy answers (429) are tried again after a wait, and results are kept.
const trCache = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function trFetch(url) {
  const waits = [0, 1500, 4000, 9000];
  let last = null;
  for (const w of waits) {
    if (w) await sleep(w);
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (res.ok) return res.json();
    last = res.status;
    if (res.status !== 429 && res.status < 500) break;
  }
  throw new Error('http ' + last);
}
async function translate(texts) {
  const key = texts.join('\n');
  if (trCache.has(key)) return trCache.get(key);
  try {
    const nonLatin = (t) => /[^\u0000-\u024F\u1E00-\u1EFF\s\d\p{P}\p{S}]/u.test(t);
    const pick = texts.map((t, i) => i).filter((i) => nonLatin(texts[i]));
    const idx = pick.length ? pick : texts.map((t, i) => i);
    const send = idx.map((i) => texts[i]);
    const got = [];
    let lang = '';
    // send in chunks so each request stays small
    for (let i = 0; i < send.length;) {
      const chunk = [];
      let len = 0;
      while (i < send.length && len + send[i].length < 1800) { chunk.push(send[i]); len += send[i].length + 1; i++; }
      if (!chunk.length) { chunk.push(send[i].slice(0, 1800)); i++; }
      const data = await trFetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=' + encodeURIComponent(chunk.join('\n')));
      if (!lang) lang = data[2] || '';
      if (lang === 'en') { const r = { lang }; trCache.set(key, r); return r; }
      const text = (data[0] || []).map((seg) => seg[0] || '').join('');
      const lines = text.split('\n');
      for (let k = 0; k < chunk.length; k++) got.push((lines[k] || '').trim());
    }
    const out = texts.map(() => '');
    idx.forEach((i, n) => { out[i] = got[n] || ''; });
    log('lyrics translated from ' + lang + ' (' + idx.length + ' lines)');
    const r = { lang, lines: out };
    trCache.set(key, r);
    return r;
  } catch (e) {
    log('translate failed: ' + e.message);
    return { lang: '' };
  }
}

module.exports = { setLogger, songMeta, lyrics, parseLrc, formatDate, translate };
