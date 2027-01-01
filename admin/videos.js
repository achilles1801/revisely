// The marketing videos (/videos): every video, saving and sharing it in full quality, his own sound on it
// (videos-sound.js), what he thinks of it and where he posted it. One account's, by the marketingVideos claim: the
// rules (firestore.rules, storage.rules) refuse everyone else, a console role included. A file is fetched with the
// account's own sign-in each time and never through a download link, which would open for anyone who had it.
// scripts/marketing-videos.js puts the videos here and reads his answers.
import { collection, connectFirestoreEmulator, doc, getDocs, getFirestore, serverTimestamp, setDoc } from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore-lite.js';
import { boot, currentUser, onUserChange, signInUrl, signOutNow } from '/firebase.js';
import { esc, toast } from '/ui.js';

const $ = (id) => document.getElementById(id);
const PLACES = [['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['youtube', 'YouTube']];
const STYLES = [['town', 'Town'], ['ad', 'Ads'], ['quran', 'Quran'], ['slot', 'Your sound']];
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
const ANDROID = /Android/.test(navigator.userAgent);
const ANDROID_SHARE_LIMIT = 50 * 1024 * 1024; // Chrome on Android refuses to share more
const KEPT = 'rvc.videos'; // covers and small copies on this device; signing out removes them (firebase.js)

let ctx = null;
let user = null;
let db = null;
let videos = [];
let reviews = {};
let filter = 'all';
let loadedAt = 0;
let listScroll = 0;
let shown = { view: null, id: null };

const video = (id) => videos.find((v) => v.id === id);
const review = (id) => reviews[id] || {};
const posts = (id) => review(id).posts || [];
const today = () => new Date().toLocaleDateString('en-CA');
const day = (d) => new Date(d + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const clockTenths = (s) => clock(Math.round(s * 10) / 10) + '.' + (Math.round(s * 10) % 10);

// ---------- files ----------

function fileUrl(path) {
  const host = ctx.emulators ? ctx.emulators.storage : 'https://firebasestorage.googleapis.com';
  return host + '/v0/b/' + ctx.bucket + '/o/' + encodeURIComponent(path) + '?alt=media';
}

/** A file, with his sign-in. `keep`: a small one, kept on this device for next time. */
async function getFile(path, { keep = false, onProgress, signal } = {}) {
  const key = location.origin + '/kept/' + path;
  const store = keep && 'caches' in window ? await caches.open(KEPT).catch(() => null) : null;
  const hit = store && (await store.match(key).catch(() => null));
  if (hit) return hit.blob();
  const res = await fetch(fileUrl(path), { headers: { Authorization: 'Firebase ' + (await user.getIdToken()) }, cache: 'no-store', signal });
  if (!res.ok) throw new Error('file ' + res.status);
  const type = path.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg'; // an iPhone plays and saves a file by its type
  let blob;
  const size = Number(res.headers.get('content-length')) || 0;
  if (onProgress && size && res.body) {
    const parts = [];
    let got = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      onProgress(got / size);
    }
    blob = new Blob(parts, { type });
  } else blob = await res.blob();
  if (store) store.put(key, new Response(blob, { headers: { 'content-type': type } })).catch(() => {});
  return blob;
}

const urls = new Map(); // small files already turned into an address for <img> and <video>
function smallUrl(path) {
  if (!urls.has(path)) {
    urls.set(path, getFile(path, { keep: true }).then((b) => URL.createObjectURL(b), (err) => {
      urls.delete(path);
      throw err;
    }));
  }
  return urls.get(path);
}

/** Copies of videos that have a newer cut, or are gone, leave this device. */
async function dropOld() {
  if (!('caches' in window)) return;
  const live = new Set(videos.flatMap((v) => Object.values(v.files)).map((p) => location.origin + '/kept/' + p));
  const store = await caches.open(KEPT);
  for (const req of await store.keys()) if (!live.has(decodeURI(req.url))) await store.delete(req);
}

/** The full-quality file of the video that's open: fetched once, ahead of the tap. */
let full = null;
function fullFile(v) {
  if (full && full.path === v.files.video && !full.failed) return full;
  dropFull();
  const stop = new AbortController();
  const f = { path: v.files.video, stop, part: 0, blob: null, failed: false, listeners: new Set() };
  const tell = () => f.listeners.forEach((fn) => fn(f));
  f.ready = getFile(v.files.video, { signal: stop.signal, onProgress: (p) => { f.part = p; tell(); } }).then(
    (b) => { f.blob = b; f.part = 1; tell(); return b; },
    (err) => { f.failed = true; tell(); throw err; },
  );
  f.ready.catch(() => {});
  full = f;
  return f;
}
function dropFull() {
  if (full) full.stop.abort();
  full = null;
}

// ---------- saving and sharing ----------

/**
 * The Save and Share buttons. On an iPhone both are the share sheet (its Save Video puts the file in Photos); on
 * Android saving is a download, which the gallery shows. The sheet opens only straight from a tap, so a file still on
 * its way asks for one more.
 */
function saveButtons(el, { name, load, note = '' }) {
  const share = navigator.canShare && navigator.canShare({ files: [new File(['x'], name, { type: 'video/mp4' })] });
  const sheetOnly = IOS && share;
  el.innerHTML =
    '<button type="button" class="btn main" data-do="save">' + (sheetOnly ? 'Save or share' : ANDROID ? 'Save to phone' : 'Download') + '</button>' +
    (share && !sheetOnly ? '<button type="button" class="btn" data-do="share">Share</button>' : '') +
    '<p class="sub" data-note>' + esc(note) + '</p>';
  const first = { save: el.querySelector('[data-do="save"]').textContent, share: 'Share' };
  const noteEl = el.querySelector('[data-note]');
  if (sheetOnly && !note) noteEl.textContent = 'Tap Save Video for Photos, or the app you’re posting to.';
  let wanted = null;

  const draw = (f) => {
    for (const b of el.querySelectorAll('[data-do]')) {
      const waiting = wanted === b.dataset.do;
      if (!waiting) b.textContent = first[b.dataset.do];
      else if (f.failed) b.textContent = 'It didn’t load. Tap to try again';
      else if (!f.blob) b.textContent = 'Getting it ready… ' + Math.round(f.part * 100) + '%';
      else b.textContent = 'Ready. Tap again';
    }
    if (f.blob && f.blob.size > ANDROID_SHARE_LIMIT && ANDROID) {
      const b = el.querySelector('[data-do="share"]');
      if (b) b.hidden = true;
      noteEl.textContent = 'This one is too big for the share menu here. Save it, then pick it inside Instagram, TikTok or YouTube.';
    }
    if (f.blob && wanted === 'save' && !sheetOnly) {
      wanted = null;
      download(f.blob, name);
      draw(f);
    }
  };
  el.onclick = async (e) => {
    const b = e.target.closest('[data-do]');
    if (!b) return;
    const f = load();
    f.listeners.add(draw);
    if (!f.blob) {
      wanted = b.dataset.do;
      draw(f);
      return;
    }
    wanted = null;
    if (b.dataset.do === 'save' && !sheetOnly) download(f.blob, name);
    else {
      try {
        await navigator.share({ files: [new File([f.blob], name, { type: 'video/mp4' })] });
      } catch (err) {
        if (err.name !== 'AbortError') toast(err.name === 'NotAllowedError' ? 'Tap it once more.' : 'The share menu didn’t open. Try again.');
      }
    }
    draw(f);
  };
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  if (ANDROID) toast('Saving. You’ll find it in your gallery, under Downloads.');
}

// ---------- his answers ----------

/** Saves part of his review, shown at once. Says on screen when it couldn't. */
async function saveReview(id, patch) {
  reviews[id] = { ...review(id), ...patch };
  try {
    await setDoc(doc(db, 'marketingReviews', id), { ...patch, updatedAt: serverTimestamp() }, { merge: true });
    return true;
  } catch (err) {
    console.warn('videos: saving', err);
    return false;
  }
}

// ---------- every video ----------

const FILTERS = {
  all: () => true,
  todo: (v) => !posts(v.id).length,
};

function statusLine(v) {
  const on = PLACES.filter(([key]) => posts(v.id).some((p) => p.platform === key)).map(([, name]) => name);
  return on.length ? '<span class="st">On ' + on.join(', ') + '</span>' : '<span class="st todo">Not posted yet</span>';
}

function tagOf(v) {
  const r = review(v.id);
  if (r.verdict && r.version && r.version < v.version) return 'New version';
  if (r.verdict === 'changes') return 'Needs changes';
  if (v.audioSlot) return 'Add your sound';
  if (r.verdict === 'like') return 'You like it';
  return '';
}

function drawList() {
  const styles = STYLES.filter(([key]) => videos.some((v) => v.style === key));
  const chips = [['all', 'All'], ['todo', 'Not posted'], ...(styles.length > 1 ? styles : [])];
  if (!chips.some(([key]) => key === filter)) filter = 'all';
  $('chips').innerHTML = chips.map(([key, name]) => '<button type="button" class="chip" data-f="' + key + '" aria-pressed="' + (key === filter) + '">' + name + '</button>').join('');
  const todo = videos.filter(FILTERS.todo).length;
  $('count').textContent = videos.length + (videos.length === 1 ? ' video' : ' videos') + (todo ? ', ' + todo + ' not posted yet' : ', all posted');
  const list = videos.filter(FILTERS[filter] || ((v) => v.style === filter));
  $('grid').innerHTML = list.map((v) => {
    const tag = tagOf(v);
    return '<button type="button" class="card" data-id="' + esc(v.id) + '"><div class="cover"><img alt="" data-path="' + esc(v.files.thumb) + '">' +
      (tag ? '<span class="tag">' + tag + '</span>' : '') + '</div><b>' + esc(v.title) + '</b>' + statusLine(v) + '</button>';
  }).join('');
  $('empty').hidden = list.length > 0;
  $('empty').textContent = videos.length ? 'Nothing here. Everything’s posted.' : 'No videos yet.';
  for (const img of $('grid').querySelectorAll('img')) seen.observe(img);
}

const seen = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    seen.unobserve(target);
    smallUrl(target.dataset.path).then((u) => { target.src = u; }, () => {});
  }
}, { rootMargin: '600px' });

$('chips').addEventListener('click', (e) => {
  const b = e.target.closest('[data-f]');
  if (!b) return;
  filter = b.dataset.f;
  drawList();
});
$('grid').addEventListener('click', (e) => {
  const card = e.target.closest('[data-id]');
  if (!card) return;
  // An iPhone lets this player make sound later only if the tap itself reached it.
  $('player').play().catch(() => {});
  listScroll = window.scrollY;
  history.pushState({ inside: true }, '', '#' + card.dataset.id);
  route();
});

// ---------- one video ----------

let noteTimer = 0;
let noteNow = null;

function openOne(v) {
  const r = review(v.id);
  const player = $('player');
  const c = v.captions || {};
  $('stageNote').hidden = false;
  $('stageNote').textContent = 'Loading…';
  player.removeAttribute('src');
  player.loop = v.loops === true;
  smallUrl(v.files.thumb).then((u) => { if (shown.id === v.id) player.poster = u; }, () => {});
  smallUrl(v.files.preview).then(
    (u) => {
      if (shown.id !== v.id || shown.view !== 'one') return;
      $('stageNote').hidden = true;
      player.src = u;
      player.play().catch(() => {});
      // The big file next, so Save answers the first tap. Not on a phone set to save data.
      if (!(navigator.connection && navigator.connection.saveData)) fullFile(v);
    },
    () => { $('stageNote').textContent = 'It didn’t load. Go back and try again.'; },
  );

  const changed = r.verdict && r.version && r.version < v.version;
  $('onePage').innerHTML =
    '<h1>' + esc(v.title) + '</h1>' +
    '<p class="sub">' + Math.round(v.seconds) + ' seconds' + (v.version > 1 ? ', version ' + v.version : '') + (v.audioSlot ? ', no sound yet' : '') + '</p>' +
    (v.checkBeforePosting ? '<p class="check">Before you post it: ' + esc(v.checkBeforePosting) + '</p>' : '') +
    (v.audioSlot ? '<div class="stack"><button type="button" class="btn main" data-sound>Add my sound</button><p class="sub">Pick a video from your photos. Its sound goes on this one.</p></div>' : '') +
    '<div class="stack" id="saveOne"></div>' +
    '<h2>What do you think?</h2>' +
    (changed ? '<p class="sub" style="margin-bottom:10px">This is a new version since you answered.</p>' : '') +
    '<div class="pair">' +
      '<button type="button" class="btn" data-verdict="like" aria-pressed="' + (r.verdict === 'like') + '">I like it</button>' +
      '<button type="button" class="btn" data-verdict="changes" aria-pressed="' + (r.verdict === 'changes') + '">Needs changes</button>' +
    '</div>' +
    '<textarea id="note" aria-label="Your note" placeholder="Anything to change?" maxlength="4000" style="margin-top:10px">' + esc(r.note || '') + '</textarea>' +
    '<p class="saved" id="noteSaved" aria-live="polite"></p>' +
    '<h2>Post it</h2><div id="places"></div>';
  saveButtons($('saveOne'), { name: v.id + '.mp4', load: () => fullFile(v) });
  if (v.audioSlot) {
    const save = $('saveOne').querySelector('.main');
    save.classList.remove('main');
  }
  drawPlaces(v, c);
}

function captionRows(key, c) {
  if (key === 'youtube') return [['Copy title', c.youtube_title], ['Copy description', c.youtube]].filter(([, t]) => t);
  return [['Copy caption', c[key]]].filter(([, t]) => t);
}

function drawPlaces(v, c = v.captions || {}, editing = null) {
  $('places').innerHTML = PLACES.map(([key, name]) => {
    const mine = posts(v.id).filter((p) => p.platform === key);
    const copies = captionRows(key, c);
    return '<section class="place" data-place="' + key + '"><div class="place-h"><b>' + name + '</b>' +
      (mine.length ? '<span class="done">Posted</span>' : '<span>Not posted</span>') + '</div>' +
      mine.map((p) => p.id === editing
        ? '<div class="edit" data-post="' + esc(p.id) + '"><label>Date<input type="date" value="' + esc(p.date) + '"></label>' +
          '<label>Link, if you want<input type="url" inputmode="url" placeholder="Paste the link" value="' + esc(p.link || '') + '"></label>' +
          '<div class="row"><button type="button" class="btn small main" data-act="done">Done</button><button type="button" class="btn small" data-act="remove">Remove</button></div></div>'
        : '<div class="post" data-post="' + esc(p.id) + '"><span>' + esc(day(p.date)) + '</span>' +
          (/^https?:\/\//.test(p.link || '') ? '<a href="' + esc(p.link) + '" target="_blank" rel="noopener noreferrer">' + esc(p.link.replace(/^https?:\/\/(www\.)?/, '')) + '</a>' : '<span class="grow"></span>') +
          '<button type="button" class="link" data-act="edit">' + (p.link ? 'Edit' : 'Add link or change date') + '</button></div>').join('') +
      '<div class="row">' + copies.map(([label], i) => '<button type="button" class="btn small" data-copy="' + i + '">' + label + '</button>').join('') +
        '<button type="button" class="btn small" data-act="posted">' + (mine.length ? 'Posted it again' : 'I posted it') + '</button></div>' +
      (copies.length ? '<details><summary>Read the ' + (key === 'youtube' ? 'title and description' : 'caption') + '</summary>' + copies.map(([, t]) => '<p class="caption" style="margin-bottom:8px">' + esc(t) + '</p>').join('') + '</details>' : '') +
      '</section>';
  }).join('');
}

async function savePosts(v, list, editing, said) {
  const before = posts(v.id);
  const saving = saveReview(v.id, { posts: list });
  drawPlaces(v, v.captions, editing);
  if (await saving) {
    if (said) toast(said);
    return;
  }
  reviews[v.id] = { ...review(v.id), posts: before };
  if (shown.id === v.id && shown.view === 'one') drawPlaces(v);
  toast('That didn’t save. Check your connection and try again.', 6000, true);
}

$('onePage').addEventListener('click', async (e) => {
  const v = video(shown.id);
  const b = e.target.closest('button');
  if (!v || !b) return;
  if ('sound' in b.dataset) return $('pickVideo').click();
  if (b.dataset.verdict) {
    const verdict = review(v.id).verdict === b.dataset.verdict ? null : b.dataset.verdict;
    const before = review(v.id).verdict || null;
    const draw = (now) => { for (const x of $('onePage').querySelectorAll('[data-verdict]')) x.setAttribute('aria-pressed', String(x.dataset.verdict === now)); };
    draw(verdict);
    if (verdict === 'changes') $('note').focus();
    if (!(await saveReview(v.id, { verdict, version: v.version }))) {
      reviews[v.id].verdict = before;
      if (shown.id === v.id) draw(before);
      toast('That didn’t save. Check your connection and try again.', 6000, true);
    }
    return;
  }
  const place = b.closest('[data-place]');
  if (!place) return;
  const key = place.dataset.place;
  if (b.dataset.copy) {
    const [, text] = captionRows(key, v.captions || {})[Number(b.dataset.copy)];
    const label = b.textContent;
    try {
      await navigator.clipboard.writeText(text);
      b.textContent = 'Copied';
      setTimeout(() => { b.textContent = label; }, 1800);
    } catch {
      place.querySelector('details').open = true;
      toast('Copying is blocked here. Hold the text to copy it.');
    }
    return;
  }
  const id = b.closest('[data-post]')?.dataset.post;
  const list = posts(v.id);
  if (b.dataset.act === 'posted') {
    const post = { id: Date.now().toString(36), platform: key, date: today(), link: '' };
    return savePosts(v, [...list, post], null, 'Logged for today.');
  }
  if (b.dataset.act === 'edit') return drawPlaces(v, v.captions, id);
  if (b.dataset.act === 'remove') return savePosts(v, list.filter((p) => p.id !== id), null, 'Removed.');
  if (b.dataset.act === 'done') {
    const box = b.closest('.edit');
    let link = box.querySelector('[type="url"]').value.trim();
    if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
    const date = box.querySelector('[type="date"]').value || today();
    return savePosts(v, list.map((p) => (p.id === id ? { ...p, date, link } : p)), null, 'Saved.');
  }
});

$('onePage').addEventListener('input', (e) => {
  if (e.target.id !== 'note') return;
  noteNow = { id: shown.id, note: e.target.value };
  $('noteSaved').className = 'saved';
  $('noteSaved').textContent = 'Saving…';
  clearTimeout(noteTimer);
  noteTimer = setTimeout(saveNote, 700);
});
$('onePage').addEventListener('focusout', (e) => { if (e.target.id === 'note') saveNote(); });
window.addEventListener('pagehide', () => saveNote());

async function saveNote() {
  clearTimeout(noteTimer);
  if (!noteNow) return;
  const { id, note } = noteNow;
  noteNow = null;
  const ok = await saveReview(id, { note, version: video(id).version });
  if (!ok && !noteNow) noteNow = { id, note }; // sent again with the next change, or on leaving
  const el = $('noteSaved');
  if (shown.id !== id || !el) return;
  el.className = 'saved' + (ok ? '' : ' bad');
  el.textContent = ok ? 'Saved' : 'Your note didn’t save. Check your connection, then tap the note and out again.';
}

// ---------- his own sound ----------

let media = null; // videos-sound.js, loaded when it's first needed
let snd = null; // { id, buffer, start, length, bars, made }
let audio = null;
let playing = null;

const soundEnd = () => Math.min(snd.buffer.duration, snd.start + snd.length);
const longest = (v) => (v.loops ? media.MAX_SECONDS : v.seconds);

for (const input of [$('pickVideo'), $('pickAudio')]) {
  input.addEventListener('change', () => {
    const file = input.files[0];
    input.value = '';
    if (file) takeSound(file);
  });
}

async function takeSound(file) {
  const v = video(shown.id);
  if (shown.view !== 'sound') {
    history.pushState({ inside: true }, '', '#' + v.id + '/sound');
    route();
  }
  stopSound();
  $('soundPage').innerHTML = '<h1>Taking the sound out…</h1><div class="meter"><i id="meter"></i></div><p class="sub" style="margin-top:12px">Your video stays on your phone.</p>';
  try {
    media = media || (await import('/videos-sound.js'));
    const buffer = await media.readSound(file, (p) => { if ($('meter')) $('meter').style.width = Math.round(p * 100) + '%'; });
    if (shown.view !== 'sound' || shown.id !== v.id) return;
    snd = { id: v.id, buffer, start: 0, length: Math.min(buffer.duration, longest(v)), bars: null, made: null };
    drawSound(v);
  } catch (err) {
    console.warn('videos: sound', err);
    if (shown.view !== 'sound') return;
    const why = media && err instanceof media.SoundProblem ? err.message : 'That didn’t work. Check your connection and try again.';
    drawPick(why);
  }
}

function drawPick(why = '') {
  $('soundPage').innerHTML = '<h1>Add your sound</h1>' + (why ? '<p class="check">' + esc(why) + '</p>' : '') +
    '<div class="stack"><button type="button" class="btn main" data-do="pick">Pick a video</button>' +
    '<button type="button" class="btn" data-do="pickAudio">Pick a sound file</button>' +
    '<p class="sub">It stays on your phone.</p></div>';
}

function drawSound(v) {
  const p = $('soundPlayer');
  p.muted = true;
  p.controls = false;
  p.loop = v.loops === true;
  smallUrl(v.files.preview).then((u) => { if (shown.view === 'sound' && !snd?.made) p.src = u; }, () => {});
  $('soundPage').innerHTML =
    '<div class="wave" id="wave"><canvas></canvas><div class="head" id="head" hidden></div>' +
    '<button type="button" class="hold" data-hold="start" aria-label="Where the sound starts"></button>' +
    '<button type="button" class="hold" data-hold="end" aria-label="Where the sound ends"></button></div>' +
    '<div class="times">' + ['start', 'end'].map((k) =>
      '<div class="time"><button type="button" data-nudge="' + k + '" data-by="-0.5" aria-label="' + k + ' half a second earlier">−</button><div><span>' + (k === 'start' ? 'Starts' : 'Ends') + '</span><b id="t-' + k + '"></b></div><button type="button" data-nudge="' + k + '" data-by="0.5" aria-label="' + k + ' half a second later">+</button></div>').join('') + '</div>' +
    '<p class="sub" id="soundSays" style="margin-top:12px;text-align:center"></p>' +
    '<div class="stack"><button type="button" class="btn" data-do="listen">Listen</button>' +
    '<button type="button" class="btn main" data-do="make">Use this sound</button></div>' +
    '<p style="text-align:center"><button type="button" class="link" data-do="pick">Pick another video</button><button type="button" class="link" data-do="pickAudio">Pick a sound file</button></p>';
  snd.bars = media.loudness(snd.buffer, Math.max(40, Math.round($('wave').clientWidth / 5)));
  placeSound();
}

function placeSound() {
  const v = video(snd.id);
  const D = snd.buffer.duration;
  const end = soundEnd();
  const wave = $('wave');
  wave.querySelector('[data-hold="start"]').style.left = (snd.start / D) * 100 + '%';
  wave.querySelector('[data-hold="end"]').style.left = (end / D) * 100 + '%';
  $('t-start').textContent = clockTenths(snd.start);
  $('t-end').textContent = clockTenths(end);
  const length = end - snd.start;
  const secs = (s) => Math.round(s) + (Math.round(s) === 1 ? ' second' : ' seconds');
  $('soundSays').textContent = v.loops
    ? 'Your video will be ' + secs(length) + ' long.' + (length > v.seconds + 0.5 ? ' The picture repeats to fit.' : '')
    : 'The video is ' + secs(v.seconds) + ' long' + (length < v.seconds - 1 ? ', so it ends with no sound.' : '.');
  const canvas = wave.querySelector('canvas');
  const scale = window.devicePixelRatio || 1;
  const W = (canvas.width = wave.clientWidth * scale);
  const H = (canvas.height = wave.clientHeight * scale);
  const g = canvas.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const on = css.getPropertyValue('--accent');
  const off = css.getPropertyValue('--line');
  const step = W / snd.bars.length;
  snd.bars.forEach((b, i) => {
    const at = ((i + 0.5) / snd.bars.length) * D;
    const h = Math.max(3 * scale, b * H * 0.9);
    g.fillStyle = at >= snd.start && at <= end ? on : off;
    g.fillRect(i * step + step * 0.2, (H - h) / 2, step * 0.6, h);
  });
}

function setStart(t) {
  snd.start = Math.max(0, Math.min(snd.buffer.duration - Math.min(1, snd.buffer.duration), t));
}
function setEnd(t) {
  const D = snd.buffer.duration;
  const end = Math.max(snd.start + Math.min(1, D), Math.min(D, t));
  snd.length = Math.min(end - snd.start, longest(video(snd.id)));
}

$('soundPage').addEventListener('pointerdown', (e) => {
  const hold = e.target.closest('[data-hold]');
  if (!hold || !snd) return;
  e.preventDefault();
  stopSound();
  const which = hold.dataset.hold;
  const box = $('wave').getBoundingClientRect();
  const at = (which === 'start' ? snd.start : soundEnd()) / snd.buffer.duration;
  const grab = e.clientX - (box.left + at * box.width); // the handle stays under the finger where it was taken
  hold.setPointerCapture(e.pointerId);
  const move = (ev) => {
    const t = ((ev.clientX - grab - box.left) / box.width) * snd.buffer.duration;
    if (which === 'start') setStart(t);
    else setEnd(t);
    placeSound();
  };
  const up = () => {
    hold.removeEventListener('pointermove', move);
    hold.removeEventListener('pointerup', up);
    hold.removeEventListener('pointercancel', up);
    listen(which === 'start' ? snd.start : Math.max(snd.start, soundEnd() - 3));
  };
  hold.addEventListener('pointermove', move);
  hold.addEventListener('pointerup', up);
  hold.addEventListener('pointercancel', up);
});

/** Plays his sound with the picture from `from` (a time in his sound), faded as the file will be. */
async function listen(from) {
  stopSound();
  const v = video(snd.id);
  if (navigator.audioSession) navigator.audioSession.type = 'playback'; // the ringer switch doesn't mute it
  audio = audio || new AudioContext();
  const mine = (playing = { stop: () => {} });
  await audio.resume();
  if (playing !== mine) return;
  const end = soundEnd();
  const length = end - snd.start;
  const at = audio.currentTime + 0.06;
  const node = new AudioBufferSourceNode(audio, { buffer: snd.buffer });
  const gain = new GainNode(audio);
  if (from === snd.start) media.fade(gain.gain, at, length);
  else {
    const out = Math.min(media.fadeSeconds(length), end - from);
    gain.gain.setValueAtTime(1, at + (end - from) - out);
    gain.gain.linearRampToValueAtTime(0, at + (end - from));
  }
  node.connect(gain).connect(audio.destination);
  node.start(at, from, end - from);
  const p = $('soundPlayer');
  p.currentTime = (from - snd.start) % v.seconds;
  p.play().catch(() => {});
  let frame = 0;
  const head = $('head');
  const tick = () => {
    const t = from + Math.max(0, audio.currentTime - at);
    head.hidden = false;
    head.style.left = (Math.min(t, end) / snd.buffer.duration) * 100 + '%';
    frame = requestAnimationFrame(tick);
  };
  tick();
  const button = $('soundPage').querySelector('[data-do="listen"]');
  if (button) button.textContent = 'Stop';
  mine.stop = () => {
    cancelAnimationFrame(frame);
    node.onended = null;
    try { node.stop(); } catch { /* ended */ }
    gain.disconnect();
    p.pause();
    head.hidden = true;
    if (button) button.textContent = 'Listen';
  };
  node.onended = () => { if (playing === mine) stopSound(); };
}
function stopSound() {
  const was = playing;
  playing = null;
  if (was) was.stop();
}

async function make(v) {
  stopSound();
  $('soundPage').innerHTML = '<h1>Putting it together…</h1><div class="meter"><i id="meter"></i></div>';
  const meter = (p) => { if ($('meter')) $('meter').style.width = Math.round(p * 100) + '%'; };
  try {
    const f = fullFile(v);
    const draw = () => meter(f.part * 0.8);
    f.listeners.add(draw);
    draw();
    const picture = await f.ready;
    f.listeners.delete(draw);
    const blob = await media.makeVideo({ video: picture, sound: snd.buffer, start: snd.start, end: soundEnd(), loops: v.loops === true, onProgress: (p) => meter(0.8 + p * 0.2) });
    if (shown.view !== 'sound' || shown.id !== v.id) return;
    snd.made = blob;
    drawMade(v);
  } catch (err) {
    console.warn('videos: making', err);
    if (shown.view !== 'sound') return;
    drawSound(v);
    toast('That didn’t work. Check your connection and try again.', 6000, true);
  }
}

function drawMade(v) {
  const p = $('soundPlayer');
  p.muted = false;
  p.controls = true;
  p.loop = false;
  p.src = URL.createObjectURL(snd.made);
  p.play().catch(() => {});
  $('soundPage').innerHTML = '<h1>It’s ready</h1><div class="stack" id="saveMade"></div>' +
    '<p style="text-align:center"><button type="button" class="link" data-do="again">Change the sound</button></p>';
  const f = { blob: snd.made, part: 1, listeners: new Set() };
  saveButtons($('saveMade'), { name: v.id + '-my-sound.mp4', load: () => f });
}

$('soundPage').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const v = video(shown.id);
  if (b.dataset.nudge) {
    const by = Number(b.dataset.by);
    stopSound();
    if (b.dataset.nudge === 'start') setStart(snd.start + by);
    else setEnd(soundEnd() + by);
    placeSound();
    listen(b.dataset.nudge === 'start' ? snd.start : Math.max(snd.start, soundEnd() - 3));
    return;
  }
  const what = b.dataset.do;
  if (what === 'pick') { stopSound(); $('pickVideo').click(); }
  if (what === 'pickAudio') { stopSound(); $('pickAudio').click(); }
  if (what === 'listen') { if (playing) stopSound(); else listen(snd.start); }
  if (what === 'make') make(v);
  if (what === 'again') { $('soundPlayer').pause(); snd.made = null; drawSound(v); }
});
window.addEventListener('resize', () => { if (shown.view === 'sound' && snd && $('wave')) placeSound(); });

// ---------- moving between them ----------

function route() {
  const [id, part] = decodeURIComponent(location.hash.slice(1)).split('/');
  const v = id && video(id);
  const view = !v ? 'list' : part === 'sound' && v.audioSlot ? 'sound' : 'one';
  if (view === shown.view && (v ? v.id : null) === shown.id) return;
  saveNote();
  stopSound();
  $('player').pause();
  $('soundPlayer').pause();
  const was = shown;
  shown = { view, id: v ? v.id : null };
  for (const name of ['list', 'one', 'sound']) $(name).hidden = name !== view;
  if (was.id !== shown.id) snd = null;
  if (view === 'list') {
    dropFull();
    $('player').removeAttribute('src');
    $('player').removeAttribute('poster');
    drawList();
    window.scrollTo(0, listScroll);
  } else {
    window.scrollTo(0, 0);
    if (view === 'one') openOne(v);
    else if (!snd) drawPick();
  }
}
for (const b of document.querySelectorAll('[data-back]')) {
  b.addEventListener('click', () => {
    if (history.state && history.state.inside) return history.back();
    history.replaceState(null, '', shown.view === 'sound' ? '#' + shown.id : location.pathname);
    route();
  });
}
window.addEventListener('popstate', () => { if (loadedAt) route(); });

// ---------- opening ----------

async function load() {
  const [v, r] = await Promise.all([getDocs(collection(db, 'marketingVideos')), getDocs(collection(db, 'marketingReviews'))]);
  const at = (x) => (x.publishedAt ? x.publishedAt.toMillis() : 0);
  videos = v.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => at(b) - at(a));
  reviews = Object.fromEntries(r.docs.map((d) => [d.id, d.data()]));
  loadedAt = Date.now();
  dropOld().catch(() => {});
}

// Back on the page after a while: new videos show without a reload.
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !loadedAt || shown.view !== 'list' || Date.now() - loadedAt < 30000) return;
  await load().then(drawList, () => {});
});

function notHis(text) {
  $('boot').hidden = true;
  $('no').hidden = false;
  $('noText').textContent = text;
}
for (const id of ['signOutBtn', 'noSignOut']) {
  $(id).addEventListener('click', async () => {
    await signOutNow(ctx).catch(() => {});
    location.replace(signInUrl('/videos'));
  });
}

async function start() {
  try {
    ctx = await boot();
    ({ user } = await currentUser(ctx));
  } catch (err) {
    $('boot').textContent = err.message;
    return;
  }
  if (!user) return location.replace(signInUrl());
  onUserChange(ctx, (u) => { if (!u) location.replace(signInUrl('/videos')); });
  // The claim arrives with the next sign-in token: one from before it was given is renewed once.
  let { claims } = await user.getIdTokenResult();
  if (!claims.marketingVideos) ({ claims } = await user.getIdTokenResult(true).catch(() => ({ claims })));
  if (!claims.marketingVideos) return notHis('You’re signed in as ' + (user.email || 'someone else') + '.');
  db = getFirestore(ctx.app);
  if (ctx.emulators) connectFirestoreEmulator(db, ctx.emulators.firestoreHost, ctx.emulators.firestorePort);
  try {
    await load();
  } catch (err) {
    console.warn('videos: list', err);
    $('boot').innerHTML = 'The videos didn’t load. Check your connection.<br><br><button class="btn" type="button" onclick="location.reload()">Try again</button>';
    return;
  }
  $('boot').hidden = true;
  route();
}
start();
