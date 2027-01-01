#!/usr/bin/env node
/**
 * The marketing videos on revisely-dev (admin/videos.html, https://revisely-dev.web.app/videos): puts a video there,
 * and reads what Majd thinks of it and where he posted it. Needs nothing installed but ffmpeg.
 *
 *   node scripts/marketing-videos.js publish <folder>        # video.mp4, cover.jpg and info.json (format: below)
 *   node scripts/marketing-videos.js feedback [id] [--json]  # his answers, newest first
 *   node scripts/marketing-videos.js list
 *   node scripts/marketing-videos.js remove <id>             # takes it off the page; his answers stay
 *   node scripts/marketing-videos.js access <email> [--off]  # who may open the page (or --list)
 *
 * The key is ~/secrets/revisely-dev-admin.json, or GOOGLE_APPLICATION_CREDENTIALS. Only ever the dev project.
 *
 * info.json: { id, title, style: town|ad|quran|slot, version, captions: { instagram, tiktok, youtube_title, youtube },
 *   check_before_posting, audio_slot, loops, made_by, made_at }. No video, caption or account belongs in this
 * repository: it is public.
 *
 * Files go to Storage marketing/<id>/v<version>-<hash>/, where only an account with the marketingVideos claim reads
 * them (storage.rules). They are uploaded with no download token, so none has a link that opens by itself.
 */
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const STYLES = ['town', 'ad', 'quran', 'slot'];
const CAPTIONS = ['instagram', 'tiktok', 'youtube_title', 'youtube'];
const MB = 1024 * 1024;

/** What's wrong with an info.json and its video, and what to know about them. `probe`: what ffprobe says of video.mp4. */
function check(info, probe) {
  const wrong = [];
  const notes = [];
  if (!/^[a-z0-9-]{1,60}$/.test(info.id || '')) wrong.push('id must be short: lower-case letters, numbers and dashes');
  if (!info.title) wrong.push('title is missing');
  if (!STYLES.includes(info.style)) wrong.push(`style must be one of ${STYLES.join(', ')}`);
  if (info.version !== undefined && !(Number.isInteger(info.version) && info.version > 0)) wrong.push('version must be 1, 2, 3…');
  for (const k of Object.keys(info.captions || {})) if (!CAPTIONS.includes(k)) wrong.push(`captions has an unknown name: ${k}`);
  if ((info.captions?.youtube_title || '').length > 100) wrong.push('the YouTube title is over 100 characters');
  if (probe.video !== 'h264' || probe.pixels !== 'yuv420p') wrong.push(`video.mp4 must be H.264 in yuv420p (it is ${probe.video}, ${probe.pixels})`);
  if (probe.width !== 1080 || probe.height !== 1920) wrong.push(`video.mp4 must be 1080x1920 (it is ${probe.width}x${probe.height})`);
  if (info.audio_slot && probe.audio) wrong.push('audio_slot is true, so video.mp4 must have no sound');
  if (!info.audio_slot && !probe.audio) wrong.push('video.mp4 has no sound: set audio_slot to true if he puts his own on it');
  if (!info.captions || !CAPTIONS.some((k) => info.captions[k])) notes.push('No captions: he will have nothing to copy.');
  if (info.audio_slot && !info.loops) notes.push(`It doesn't loop, so he can use only ${Math.round(probe.seconds)} seconds of sound.`);
  if (info.audio_slot && info.loops && (probe.bytes / probe.seconds) * 180 > 200 * MB) {
    notes.push(`Repeated under three minutes of sound it makes a ${Math.round(((probe.bytes / probe.seconds) * 180) / MB)} MB file. 8 Mbit/s or less is better for a loop.`);
  }
  if (probe.bytes > 50 * MB) notes.push(`${Math.round(probe.bytes / MB)} MB: Android's share menu takes up to 50 MB, so there he saves it first and picks it in the app.`);
  return { wrong, notes };
}

// ---------- Firestore's REST values ----------

function toValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  return { mapValue: { fields: toFields(v) } };
}
const toFields = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, toValue(v)]));
function fromValue(v) {
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromValue);
  if ('mapValue' in v) return fromFields(v.mapValue.fields);
  if ('nullValue' in v) return null;
  return Object.values(v)[0];
}
const fromFields = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, fromValue(v)]));

// ---------- revisely-dev ----------

let KEY;
let token;

async function signIn() {
  const file = process.env.GOOGLE_APPLICATION_CREDENTIALS || path.join(os.homedir(), 'secrets', 'revisely-dev-admin.json');
  KEY = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (KEY.project_id !== 'revisely-dev') throw new Error(`The videos live on revisely-dev only; this key is for ${KEY.project_id}.`);
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const claim = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iss: KEY.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform', aud: KEY.token_uri, iat: now, exp: now + 3600 })}`;
  const assertion = `${claim}.${crypto.sign('RSA-SHA256', Buffer.from(claim), KEY.private_key).toString('base64url')}`;
  const res = await fetch(KEY.token_uri, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
  if (!res.ok) throw new Error(`Google refused the key (${res.status}).`);
  token = (await res.json()).access_token;
}

async function api(url, { method = 'GET', json, body, type, missing = false } = {}) {
  const res = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(json || type ? { 'content-type': type || 'application/json' } : {}) },
    body: json ? JSON.stringify(json) : body,
  });
  if (missing && res.status === 404) return null;
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${new URL(url).pathname}: ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

const docsUrl = () => `https://firestore.googleapis.com/v1/projects/${KEY.project_id}/databases/(default)/documents`;
const bucket = () => `${KEY.project_id}.firebasestorage.app`;

async function readAll(name) {
  const out = {};
  let page = '';
  do {
    const r = await api(`${docsUrl()}/${name}?pageSize=300${page && `&pageToken=${page}`}`);
    for (const d of r.documents || []) out[d.name.split('/').pop()] = fromFields(d.fields);
    page = r.nextPageToken || '';
  } while (page);
  return out;
}

async function filesOf(id) {
  const r = await api(`https://storage.googleapis.com/storage/v1/b/${bucket()}/o?prefix=${encodeURIComponent(`marketing/${id}/`)}&fields=items(name)`);
  return (r.items || []).map((i) => i.name);
}
const deleteFile = (name) => api(`https://storage.googleapis.com/storage/v1/b/${bucket()}/o/${encodeURIComponent(name)}`, { method: 'DELETE', missing: true });

async function upload(name, file, contentType) {
  const edge = `edge-${crypto.randomBytes(12).toString('hex')}`;
  const about = JSON.stringify({ name, contentType, cacheControl: 'private, no-store' });
  const body = Buffer.concat([
    Buffer.from(`--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${about}\r\n--${edge}\r\nContent-Type: ${contentType}\r\n\r\n`),
    fs.readFileSync(file),
    Buffer.from(`\r\n--${edge}--`),
  ]);
  const done = await api(`https://storage.googleapis.com/upload/storage/v1/b/${bucket()}/o?uploadType=multipart`, { method: 'POST', body, type: `multipart/related; boundary=${edge}` });
  if (Number(done.size) !== fs.statSync(file).size) throw new Error(`${name} arrived short.`);
}

// ---------- commands ----------

function probeVideo(file) {
  const out = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { encoding: 'utf8' }));
  const v = out.streams.find((s) => s.codec_type === 'video') || {};
  return {
    video: v.codec_name, pixels: v.pix_fmt, width: v.width, height: v.height,
    audio: out.streams.some((s) => s.codec_type === 'audio'),
    seconds: Number(v.duration || out.format.duration), bytes: Number(out.format.size),
  };
}

async function publish(folder) {
  const at = (name) => path.join(folder, name);
  for (const name of ['video.mp4', 'cover.jpg', 'info.json']) if (!fs.existsSync(at(name))) throw new Error(`${at(name)} is missing.`);
  const info = JSON.parse(fs.readFileSync(at('info.json'), 'utf8'));
  const probe = probeVideo(at('video.mp4'));
  const { wrong, notes } = check(info, probe);
  if (path.basename(path.resolve(folder)) !== info.id) wrong.push(`the folder's name must be its id (${info.id})`);
  if (wrong.length) throw new Error(`Not sent. Fix this first:\n  - ${wrong.join('\n  - ')}`);

  await signIn();
  const version = info.version || 1;
  const hash = crypto.createHash('sha256').update(fs.readFileSync(at('video.mp4'))).update(fs.readFileSync(at('cover.jpg'))).digest('hex').slice(0, 8);
  const before = (await readAll('marketingVideos'))[info.id];
  const answered = (await readAll('marketingReviews'))[info.id];
  if (before && before.hash !== hash && version <= before.version && answered?.verdict) {
    notes.push(`The video changed but version is still ${version}. Make it ${before.version + 1} and send it again, so he sees it's new.`);
  }

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'marketing-video-'));
  try {
    // What the page plays: small, so it starts at once on a phone. Saving always takes video.mp4 itself.
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', at('video.mp4'), '-vf', 'scale=720:1280', '-c:v', 'libx264', '-preset', 'medium', '-crf', '25', '-maxrate', '2500k', '-bufsize', '5000k',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', path.join(work, 'preview.mp4')]);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', at('cover.jpg'), '-vf', 'scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280', '-q:v', '4', path.join(work, 'thumb.jpg')]);
    const base = `marketing/${info.id}/v${version}-${hash}`;
    const files = { video: `${base}/video.mp4`, preview: `${base}/preview.mp4`, thumb: `${base}/thumb.jpg` };
    await upload(files.video, at('video.mp4'), 'video/mp4');
    await upload(files.preview, path.join(work, 'preview.mp4'), 'video/mp4');
    await upload(files.thumb, path.join(work, 'thumb.jpg'), 'image/jpeg');
    await api(`${docsUrl()}/marketingVideos/${info.id}`, {
      method: 'PATCH',
      json: { fields: toFields({
        title: info.title, style: info.style, version, hash, files,
        seconds: Math.round(probe.seconds * 1000) / 1000, bytes: probe.bytes,
        captions: info.captions || {}, checkBeforePosting: info.check_before_posting || '',
        audioSlot: info.audio_slot === true, loops: info.loops === true,
        madeBy: info.made_by || '', madeAt: info.made_at || '',
        // Newest first on the page: words changed on the same cut don't move it.
        publishedAt: before && before.hash === hash ? new Date(before.publishedAt) : new Date(),
      }) },
    });
    for (const name of await filesOf(info.id)) if (!Object.values(files).includes(name)) await deleteFile(name);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  console.log(`✓ ${info.title} (version ${version}) is at https://revisely-dev.web.app/videos#${info.id}`);
  for (const n of notes) console.log(`  Note: ${n}`);
}

async function feedback(id, asJson) {
  await signIn();
  const [videos, reviews] = [await readAll('marketingVideos'), await readAll('marketingReviews')];
  if (id && !videos[id] && !reviews[id]) throw new Error(`No video is called ${id}.`);
  const all = Object.keys({ ...videos, ...reviews }).filter((k) => !id || k === id).map((k) => {
    const r = reviews[k] || {};
    return { id: k, title: videos[k]?.title || '(taken off the page)', version: videos[k]?.version ?? null, verdict: r.verdict || null, note: r.note || '', answered_version: r.version ?? null, posts: r.posts || [], updated_at: r.updatedAt || null };
  }).sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
  if (asJson) return console.log(JSON.stringify(all, null, 2));
  for (const v of all) {
    const said = v.verdict === 'like' ? 'likes it' : v.verdict === 'changes' ? 'NEEDS CHANGES' : v.note ? 'left a note' : 'no answer yet';
    console.log(`\n${v.id}: ${said}${v.answered_version && v.version && v.answered_version < v.version ? ` (about version ${v.answered_version}; version ${v.version} is up)` : ''}`);
    console.log(`  ${v.title}${v.updated_at ? `, last touched ${v.updated_at.slice(0, 16).replace('T', ' ')} UTC` : ''}`);
    if (v.note) console.log(`  Note: ${v.note.replace(/\n/g, '\n        ')}`);
    console.log(v.posts.length ? v.posts.map((p) => `  Posted on ${p.platform}, ${p.date}${p.link ? `: ${p.link}` : ''}`).join('\n') : '  Not posted yet');
  }
}

async function list() {
  await signIn();
  for (const [id, v] of Object.entries(await readAll('marketingVideos'))) console.log(`${id.padEnd(28)} v${v.version}  ${v.style.padEnd(6)} ${String(Math.round(v.seconds)).padStart(3)} s  ${(v.bytes / MB).toFixed(1).padStart(6)} MB  ${v.title}`);
}

async function remove(id) {
  if (!/^[a-z0-9-]{1,60}$/.test(id || '')) throw new Error('Name the video: its id.');
  await signIn();
  await api(`${docsUrl()}/marketingVideos/${id}`, { method: 'DELETE' });
  for (const name of await filesOf(id)) await deleteFile(name);
  console.log(`✓ ${id} is off the page. What he said about it is kept.`);
}

/** The marketingVideos claim: the one thing that opens the page. Every other claim on the account stays. */
async function access(email, off) {
  await signIn();
  const auth = `https://identitytoolkit.googleapis.com/v1/projects/${KEY.project_id}/accounts`;
  if (email === '--list') {
    let page = '';
    do {
      const r = await api(`${auth}:batchGet?maxResults=500${page && `&nextPageToken=${page}`}`);
      for (const u of r.users || []) if (JSON.parse(u.customAttributes || '{}').marketingVideos === true) console.log(u.email || u.localId);
      page = r.nextPageToken || '';
    } while (page);
    return;
  }
  if (!email || !email.includes('@')) throw new Error('Name the account: its email.');
  const user = (await api(`${auth}:lookup`, { method: 'POST', json: { email: [email] } })).users?.[0];
  if (!user) throw new Error(`No account on revisely-dev has the email ${email}.`);
  const claims = JSON.parse(user.customAttributes || '{}');
  if (off) delete claims.marketingVideos;
  else claims.marketingVideos = true;
  await api(`${auth}:update`, { method: 'POST', json: { localId: user.localId, customAttributes: JSON.stringify(claims) } });
  console.log(`✓ ${email} ${off ? 'can no longer open the videos (within the hour, when its sign-in renews)' : 'can open the videos'}.`);
}

async function main() {
  const [what, ...rest] = process.argv.slice(2);
  if (what === 'publish' && rest[0]) return publish(rest[0]);
  if (what === 'feedback') return feedback(rest.find((a) => !a.startsWith('--')), rest.includes('--json'));
  if (what === 'list') return list();
  if (what === 'remove') return remove(rest[0]);
  if (what === 'access') return access(rest[0], rest.includes('--off'));
  throw new Error('Usage: marketing-videos.js publish <folder> | feedback [id] [--json] | list | remove <id> | access <email> [--off] | access --list');
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
module.exports = { check, toFields, fromFields };
