// Finds YouTube videos for a song (no API key) and puts them in STORM's order:
//   1. official music video   2. official visual / visualizer
//   then official lyric videos
//   3. shows and sessions that aren't concerts (SNL, Vevo DSCVR, COLORS, Tiny Desk, set shoots...)
//   4. long films from the artist's own channel

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

let log = () => {};
function setLogger(fn) { log = fn; }

async function searchApi(query) {
  const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' },
    body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion: '2.20251201.01.00', hl: 'en', gl: 'US' } }, query }),
  });
  if (!res.ok) throw new Error('search api ' + res.status);
  const out = [];
  walk(await res.json(), out);
  return out;
}

async function searchPage(query) {
  const url = 'https://www.youtube.com/results?hl=en&gl=US&search_query=' + encodeURIComponent(query);
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', Cookie: 'CONSENT=YES+cb; SOCS=CAI' },
  });
  return parseResults(await res.text());
}

async function youtubeSearch(query) {
  let list = [];
  try { list = await searchApi(query); } catch (e) { log('search api failed: ' + e.message); }
  if (!list.length) {
    try { list = await searchPage(query); } catch (e) { log('search page failed: ' + e.message); }
  }
  log('search "' + query + '" -> ' + list.length + ' results');
  return list;
}

function parseResults(html) {
  const out = [];
  const m = html.match(/(?:var ytInitialData|window\["ytInitialData"\])\s*=\s*(\{.+?\});\s*(?:<\/script>|window\[)/s);
  if (m) {
    try { walk(JSON.parse(m[1]), out); } catch { /* ignore */ }
  }
  if (!out.length) {
    const seen = new Set();
    for (const mm of html.matchAll(/"videoId":"([\w-]{11})"/g)) {
      if (seen.has(mm[1])) continue;
      seen.add(mm[1]);
      out.push({ id: mm[1], title: '', channel: '', seconds: 0, live: false, bare: true });
    }
  }
  return out.slice(0, 25);
}

function walk(node, out) {
  if (!node || typeof node !== 'object' || out.length >= 25) return;
  if (Array.isArray(node)) { for (const n of node) walk(n, out); return; }
  const v = node.videoRenderer;
  if (v && v.videoId) {
    const len = text(v.lengthText);
    out.push({
      id: v.videoId,
      title: text(v.title),
      channel: text(v.ownerText) || text(v.longBylineText),
      seconds: toSeconds(len),
      live: !len,
      // a verified channel (the artist, their label, a show): the tick next to the channel name
      verified: /VERIFIED|OFFICIAL_ARTIST|CHECK_CIRCLE/.test(JSON.stringify(v.ownerBadges || []) + JSON.stringify(v.longBylineText || {})),
    });
    return;
  }
  for (const k in node) walk(node[k], out);
}

function text(t) {
  if (!t) return '';
  if (typeof t.simpleText === 'string') return t.simpleText;
  if (Array.isArray(t.runs)) return t.runs.map((r) => r.text).join('');
  return '';
}

function toSeconds(s) {
  if (!s || !/^\d+(:\d+)*$/.test(s.trim())) return 0;
  return s.trim().split(':').reduce((a, b) => a * 60 + parseInt(b, 10), 0);
}

// ---------- matching ----------

function norm(s) {
  return (s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}

// "Song (feat. X) - 2011 Remaster" -> "Song"
function cleanSong(title) {
  return (title || '').replace(/\s*[([].*?[)\]]/g, '').replace(/\s+-\s+.*$/, '').trim() || title || '';
}

// "Artist A, Artist B" -> "Artist A"
function firstArtist(artist) {
  return (artist || '').split(/,|;| feat\.? | ft\.? | & | x /i)[0].trim();
}

// loose match: the whole song name, or most of its words
function songMatch(t, song) {
  if (!song) return false;
  // whole words only: the song "More" must not match "Anymore"
  const has = (w) => (' ' + t + ' ').includes(' ' + w + ' ');
  if (has(song)) return true;
  // written together or apart ("POP/STARS" and "POPSTARS")
  if (song.replace(/ /g, '').length >= 6 && t.replace(/ /g, '').includes(song.replace(/ /g, ''))) return true;
  // a name of one or two words has to be there in full: "WATCH ME" isn't just any title with "watch" in it
  if (song.split(' ').length < 3) return false;
  const words = song.split(' ').filter((w) => w.length > 2);
  if (!words.length) return false;
  return words.filter(has).length >= Math.ceil(words.length * 0.6);
}

function artistMatch(t, ch, artist) {
  if (!artist) return false;
  const tight = artist.replace(/ /g, '');
  return t.includes(artist) || ch.includes(artist) || ch.replace(/ /g, '').includes(tight);
}

const JUNK = /\b(unofficial|fan mv|reactions?|reacts?|reacting|react|first time hearing|first listen|listening party|review|breakdown|analysis|vocal coach|commentary|reupload|cover|karaoke|tutorial|lesson|slowed|sped up|nightcore|8d audio|instrumental|bass boosted|1 hour|10 hours|fan made|fanmade|drum cam|lyrics?|letra|traduc|type beat|remix|asmr|compilation|tingles?|teaser|trailer|spoiler|making film|making of|reaction|dance practice|choreography|relay|challenge|vlog|unboxing|shorts|zip|fmv|mashup)\b/;
const CONCERT = /\b(concert|full show|full set|festival|coachella|lollapalooza|glastonbury|tour|crowd|fan ?cam|live at|live in|live from the|arena|stadium)\b/;
const SHOW = /\b(snl|saturday night live|dscvr|vevo|colors|a colors show|tiny desk|npr|session|sessions|performance|performs|live on|fallon|kimmel|colbert|late show|late night|tonight show|genius|open mic|lift|mtv|bbc|live lounge|radio 1|audiotree|kexp|sofar|la blogotheque|on set|studio)\b/;

// channels of the shows themselves
const SHOW_CH = /^(saturday night live|snl|npr music|npr|colors|a colors show|colorsxstudios|dscvr|vevo dscvr|genius|the tonight show starring jimmy fallon|jimmy kimmel live|the late show with stephen colbert|late night with seth meyers|kexp|audiotree live|bbc radio 1|bbc music|mtv|mtv unplugged|la blogotheque|sofar sounds|open mic|lift)$/;

// many videos in one, or videos about them: never the song's own video
const COMPILATION = /\b(music videos|mvs|(all|every) (\w+ ){0,4}(videos?|songs?|mv|cinematics?)|evolution|ranking|ranked|tier list|best of|playlist|medley|mashup|megamix|explained|timeline|marathon|collection|part \d+)\b/;

function judge(v, track, tier) {
  const t = norm(v.title);
  const ch = norm(v.channel);
  const song = norm(cleanSong(track.title));
  const artist = norm(firstArtist(track.artist));
  const sm = songMatch(t, song);
  const am = artistMatch(t, ch, artist);
  const many = t.match(COMPILATION);
  if (many && !song.includes(many[0])) return null;
  const vevo = /vevo$/.test(ch.replace(/ /g, ''));
  const topic = / topic$/.test(ch);
  if (v.live || topic) return null;
  const junk = t.match(JUNK);
  const isJunk = (junk && !song.includes(junk[0])) || (/\breact/.test(t) && !/react/.test(song)); // reactions, reacts, reactionz...

  // the uploader is one of the artists: the song's artist, or someone named in the video's title before the song
  // name (a featured artist posting the video, like glaive for "Tiffany Day & glaive - MEANT TO BE")
  const before = song && t.includes(song) ? t.slice(0, t.indexOf(song)) : '';
  const chName = ch.replace(/ ?(official|vevo|music)$/, '').trim();
  const ownCh = vevo || ch.includes(artist) || ch.replace(/ /g, '').includes(artist.replace(/ /g, ''))
    || (chName.length >= 3 && (' ' + before + ' ').includes(' ' + chName + ' '))
    // a channel named by what the artist's initials stand for (Dream Perfect Regime for DPR LIVE)
    || (ch.split(' ').length >= 2 && ch.split(' ').map((w) => w[0]).join('') === artist.split(' ')[0]);
  if (tier === 'video') {
    if (!sm || !am || isJunk) return null;
    // official only: a re-upload by someone else can be called "Official Music Video" too, so it has to come
    // from the artist's channel, their Vevo, or a verified channel (their label)
    if (!ownCh && !v.verified) return null;
    // whole words only: "live" must not catch names like glaive
    if (/visuali[sz]er|\baudio\b|\blive\b|performance|session|behind the scenes/.test(t)) return null;
    let s = 0;
    if (/official (music )?video|music video|official mv|\bmv\b|\bm v\b|official film/.test(t)) s += 4;
    if (/official/.test(t)) s += 1;
    // the real MV is about as long as the song; a long compilation or a short clip isn't it
    if (track.duration && v.seconds && Math.abs(v.seconds - track.duration) > 90) s -= 2;
    if (vevo) s += 3;
    if (ch.includes(artist)) s += 2;
    // the artist's own verified channel with just "Artist - Song" as the title, about as long as the song:
    // that's their music video too, even without "Official" in the name (e.g. "Tiffany Day, glaive - MEANT TO BE")
    // (the artist's name has to be in the title: a title that's only the song name is YouTube's auto-made "art track",
    // just the album cover on screen, so it isn't a visual at all)
    if (s < 3 && ownCh && v.verified && t.includes(artist) && track.duration && v.seconds && Math.abs(v.seconds - track.duration) < 20) s = 3;
    if (s < 3) return null;
    if (track.duration && v.seconds && Math.abs(v.seconds - track.duration) < 40) s += 1;
    if (v.seconds > 900) return null;
    return s;
  }
  if (tier === 'lyric') {
    // the official one only, from the artist or a verified channel (their label, or whoever made the song, like
    // League of Legends for K/DA): fan channels are verified too, but they don't call theirs the official lyric video
    if (!sm || !am || !/\blyrics?( music)? (video|visuali[sz]er)\b/.test(t)) return null;
    const rest = t.replace(/\blyrics?\b/g, ' ').match(JUNK);
    if (rest && !song.includes(rest[0])) return null;
    const official = /official/.test(t);
    if (!(ownCh || (v.verified && official))) return null;
    if (v.seconds > 900 || (track.duration && v.seconds && Math.abs(v.seconds - track.duration) > 60)) return null;
    let s = 3;
    if (official) s += 2;
    if (ownCh) s += 2;
    return s;
  }
  if (tier === 'visual') {
    if (!sm || !am || isJunk) return null;
    if (!/visuali[sz]er|official visual|\bvisual\b|visualiser/.test(t)) return null;
    // official only: the artist's own channel or Vevo, or called official
    if (!ownCh && !v.verified) return null;
    let s = 3;
    if (/official/.test(t)) s += 2;
    if (vevo || ch.includes(artist)) s += 2;
    if (v.seconds > 900) return null;
    return s;
  }
  if (tier === 'show') {
    // official sets only: posted by the show itself (SNL, Tiny Desk, COLORS...) or by the artist / their Vevo
    if (!sm || !am || isJunk) return null;
    if (CONCERT.test(t)) return null;
    if (!SHOW.test(t + ' ' + ch)) return null;
    if (/official (music )?video|visuali[sz]er/.test(t)) return null; // those belong to tiers 1-2
    if (v.seconds > 1500) return null;
    const showCh = SHOW_CH.test(ch);
    if (!showCh && !ownCh && !v.verified) return null;
    let s = 2;
    if (/snl|saturday night live|tiny desk|npr|colors|dscvr/.test(t + ' ' + ch)) s += 3;
    if (showCh) s += 1;
    return s;
  }
  if (tier === 'any') {
    if (v.bare) return 0;
    if (!sm || isJunk || CONCERT.test(t)) return null;
    if (v.seconds > 1200) return null;
    return am ? 2 : 1;
  }
  if (tier === 'film') {
    // the artist's own channel, not a fan's with the artist somewhere in its name
    const own = chName.replace(/ /g, '') === artist.replace(/ /g, '') || (v.verified && (' ' + ch + ' ').includes(' ' + artist + ' ')) || (vevo && am);
    if (!own) return null;
    if (isJunk) return null;
    if (v.seconds < 420) return null;
    if (CONCERT.test(t) || /full album|album stream|playlist|lyrics?|audio/.test(t)) return null;
    let s = 1;
    if (/film|movie|documentary|story|visual album/.test(t)) s += 3;
    return s;
  }
  return null;
}

// the order they play in: official music video, official visualizers, official lyric videos, official sets (SNL, Tiny Desk...),
// then longer films the artist made. After those the album cover shows (nothing else gets in)
const TIERS = ['video', 'visual', 'lyric', 'show', 'film'];
// videos from these tiers are the song itself, so they play in time with it
const SYNCED = { video: true, visual: true, lyric: true, show: true, film: false, any: true };

async function findVisuals(track) {
  const artist = firstArtist(track.artist);
  const song = cleanSong(track.title);
  const searches = [
    ['video', `${artist} ${song} official music video`],
    ['visual', `${artist} ${song} official visualizer`],
    ['lyric', `${artist} ${song} official lyric video`],
    ['show', `${artist} ${song} live performance show`],
    ['show', `${artist} ${song} session`],
    ['show', `${artist} ${song} tiny desk snl`],
    ['film', `${artist} short film`],
  ];
  const results = await Promise.all(searches.map(([, q]) => youtubeSearch(q).catch(() => [])));
  const pool = [];
  results.forEach((list) => list.forEach((v) => pool.push(v)));

  const seen = new Set();
  const ordered = [];
  for (const tier of TIERS) {
    const picks = [];
    for (const v of pool) {
      if (seen.has(v.id)) continue;
      const s = judge(v, track, tier);
      if (s === null) continue;
      if (picks.some((p) => p.id === v.id)) continue;
      picks.push({ ...v, tier, sync: SYNCED[tier], score: s });
    }
    picks.sort((a, b) => b.score - a.score);
    // just the best one from each step: music video, visualizer, set, film
    for (const p of picks.slice(0, 1)) {
      seen.add(p.id);
      ordered.push(p);
    }
  }
  if (!ordered.some((v) => ['video', 'visual', 'lyric'].includes(v.tier))) {
    // nothing official: note what came closest, to see why
    const near = pool.filter((v) => songMatch(norm(v.title), norm(cleanSong(track.title)))).slice(0, 6);
    log('no official video; closest: ' + near.map((v) => '"' + v.title + '" by ' + v.channel + (v.verified ? ' (verified)' : '') + ' ' + v.seconds + 's').join(' | '));
  }
  log('visuals for "' + track.artist + ' - ' + track.title + '": ' + (ordered.map((v) => v.tier + ':' + v.id + ' ' + v.title).join(' | ') || 'none'));
  return ordered;
}

module.exports = { setLogger, findVisuals, parseResults, judge, cleanSong, firstArtist, UA };
