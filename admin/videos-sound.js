// Majd's own sound on one of our videos, made on the phone itself (videos.js draws it): takes the sound out of a video
// he picks, and puts it on ours. His file never leaves the phone. Our picture is copied as it is, packet by packet, so
// it keeps its full quality; only the sound is encoded. A picture that loops is repeated to fit a longer sound.
import {
  ALL_FORMATS,
  AudioBufferSink,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  canEncodeAudio,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  Input,
  Mp4OutputFormat,
  Output,
  StreamTarget,
} from '/vendor/mediabunny.min.mjs';

const RATE = 48000;
const BITRATE = 192000; // stereo AAC that every browser's encoder takes
/** Reels and Shorts stop at three minutes, and a longer file is more than a phone should hold at once. */
export const MAX_SECONDS = 180;
/** How much of a long video's sound is read. */
export const READ_SECONDS = 600;

/** A problem said in words he can act on. */
export class SoundProblem extends Error {}

const decoder = () => new OfflineAudioContext(2, 1, RATE);

/** The sound of a video (or a sound file) from the phone, as an AudioBuffer. Reads only the sound, not the picture. */
export async function readSound(file, onProgress = () => {}) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  let track = null;
  try {
    const tracks = await input.getAudioTracks();
    const known = [];
    for (const t of tracks) {
      const codec = await t.getCodec(); // null for one no browser plays, such as an iPhone's spatial track beside its stereo one
      if (codec) known.push({ t, codec });
    }
    if (tracks.length && !known.length) throw new SoundProblem('This phone can’t read that video’s sound. Try another video.');
    const best = known.find((k) => k.codec === 'aac') || known[0];
    if (best) {
      track = best.t;
      const buffer = best.codec === 'aac' ? await readAac(track, onProgress) : await readDecoded(track, onProgress);
      if (buffer && buffer.length) return buffer;
    }
  } catch (err) {
    if (err instanceof SoundProblem) throw err;
    console.warn('videos: reading the sound', err);
    // below: the browser reads the whole file itself
  } finally {
    if (input.dispose) input.dispose();
  }
  if (file.size < 200e6) {
    try {
      return await decoder().decodeAudioData(await file.arrayBuffer());
    } catch {
      // said below
    }
  }
  throw new SoundProblem(track ? 'This phone can’t read that video’s sound. Try another video.' : 'There’s no sound in that video. Try another one.');
}

/** AAC (every phone's own videos): its packets go into a small sound-only file, which every browser can decode. */
async function readAac(track, onProgress) {
  const config = await track.getDecoderConfig();
  const sink = new EncodedPacketSink(track);
  const target = new BufferTarget();
  const out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const source = new EncodedAudioPacketSource('aac');
  out.addAudioTrack(source);
  await out.start();
  const whole = Math.min(READ_SECONDS, (await track.computeDuration()) || READ_SECONDS);
  let first = null;
  for await (const packet of sink.packets()) {
    if (first === null) first = packet.timestamp;
    const at = packet.timestamp - first;
    if (at >= READ_SECONDS) break;
    await source.add(packet.clone({ timestamp: at }), at === 0 ? { decoderConfig: config } : undefined);
    onProgress(Math.min(1, at / whole));
  }
  if (first === null) return null;
  await out.finalize();
  return decoder().decodeAudioData(target.buffer);
}

/** Any other sound (uncompressed, Opus): decoded piece by piece. */
async function readDecoded(track, onProgress) {
  const sink = new AudioBufferSink(track);
  const whole = Math.min(READ_SECONDS, (await track.computeDuration()) || READ_SECONDS);
  const parts = [];
  let first = null;
  let end = 0;
  for await (const { buffer, timestamp } of sink.buffers()) {
    if (first === null) first = timestamp;
    const at = timestamp - first;
    if (at >= READ_SECONDS) break;
    parts.push({ buffer, at });
    end = Math.max(end, at + buffer.duration);
    onProgress(Math.min(1, at / whole));
  }
  if (!parts.length) return null;
  const ctx = new OfflineAudioContext(2, Math.ceil(end * RATE), RATE);
  for (const { buffer, at } of parts) {
    const node = new AudioBufferSourceNode(ctx, { buffer });
    node.connect(ctx.destination);
    node.start(at);
  }
  return ctx.startRendering();
}

/** How loud the sound is along its length, 0 to 1, for drawing it. */
export function loudness(buffer, bars) {
  const data = buffer.getChannelData(0);
  const step = data.length / bars;
  const out = new Float32Array(bars);
  let top = 0;
  for (let i = 0; i < bars; i++) {
    const from = Math.floor(i * step);
    const to = Math.min(data.length, Math.floor((i + 1) * step));
    const skip = Math.max(1, Math.floor((to - from) / 400));
    let sum = 0;
    let n = 0;
    for (let j = from; j < to; j += skip) {
      sum += data[j] * data[j];
      n += 1;
    }
    out[i] = n ? Math.sqrt(sum / n) : 0;
    top = Math.max(top, out[i]);
  }
  if (top > 0) for (let i = 0; i < bars; i++) out[i] = Math.min(1, out[i] / top);
  return out;
}

/** The fade at the end: a second and a half, less for a short sound. So a recitation isn't chopped. */
export const fadeSeconds = (length) => Math.min(1.5, length / 4);

/** Sets the sound's start and end fades on a gain, from `at`. Used for listening and for the file, so they match. */
export function fade(gain, at, length) {
  const out = fadeSeconds(length);
  gain.setValueAtTime(0, at);
  gain.linearRampToValueAtTime(1, at + 0.015);
  gain.setValueAtTime(1, at + length - out);
  gain.linearRampToValueAtTime(0, at + length);
}

async function cut(buffer, start, length) {
  const ctx = new OfflineAudioContext(2, Math.round(length * RATE), RATE);
  const node = new AudioBufferSourceNode(ctx, { buffer });
  const gain = new GainNode(ctx);
  fade(gain.gain, 0, length);
  node.connect(gain).connect(ctx.destination);
  node.start(0, start, length);
  return ctx.startRendering();
}

/** Every packet of our picture, in the order it decodes, timed from 0. */
async function picture(video) {
  const input = new Input({ source: new BlobSource(video), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track) throw new SoundProblem('Our video didn’t open. Go back and open it again.');
  const packets = [];
  for await (const p of new EncodedPacketSink(track).packets()) packets.push(p);
  const first = Math.min(...packets.map((p) => p.timestamp));
  const end = Math.max(...packets.map((p) => p.timestamp + p.duration));
  return { codec: await track.getCodec(), config: await track.getDecoderConfig(), packets, first, seconds: end - first };
}

/**
 * How many packets to keep so the picture ends at `until`: the fewest that reach it and leave no frame needing one that
 * was dropped (the last shown frame of what's kept comes before every frame of what isn't).
 */
export function keepUntil(times, until) {
  const earliestAfter = new Array(times.length + 1).fill(Infinity);
  for (let i = times.length - 1; i >= 0; i--) earliestAfter[i] = Math.min(times[i], earliestAfter[i + 1]);
  let latest = -Infinity;
  for (let n = 1; n <= times.length; n++) {
    latest = Math.max(latest, times[n - 1]);
    if (earliestAfter[n] >= until - 1e-4 && latest < earliestAfter[n]) return n;
  }
  return times.length;
}

/**
 * Where the finished file goes: pieces handed to the browser as they're written, which it may keep off the heap. A loop
 * under three minutes of sound is a few hundred MB, too much to hold as one array on a phone.
 */
function pieces() {
  const done = [];
  let held = [];
  let size = 0;
  let at = 0;
  const flush = () => {
    if (held.length) done.push(new Blob(held));
    held = [];
    size = 0;
  };
  const writable = new WritableStream({
    write({ data, position }) {
      if (position !== at) throw new Error('written out of order');
      at += data.byteLength;
      size += data.byteLength;
      held.push(data);
      if (size > 16e6) flush();
    },
  });
  return { target: new StreamTarget(writable), file: () => { flush(); return new Blob(done, { type: 'video/mp4' }); } };
}

/**
 * Our video with his sound from `start` to `end` (seconds in his sound). `loops`: the picture repeats to fit a longer
 * sound and ends with it; otherwise it plays once, whole. Returns the finished mp4.
 */
export async function makeVideo({ video, sound, start, end, loops, onProgress = () => {} }) {
  const pic = await picture(video);
  const room = loops ? MAX_SECONDS : pic.seconds;
  const length = Math.min(end - start, room, sound.duration - start);
  const total = loops ? length : pic.seconds;
  if (!(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: RATE, bitrate: BITRATE }))) {
    (await import('/vendor/mediabunny-aac-encoder.min.mjs')).registerAacEncoder();
  }
  const { target, file } = pieces();
  const out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const pictures = new EncodedVideoPacketSource(pic.codec);
  const sounds = new AudioBufferSource({ codec: 'aac', bitrate: BITRATE });
  out.addVideoTrack(pictures);
  out.addAudioTrack(sounds);
  await out.start();

  const adding = (async () => {
    await sounds.add(await cut(sound, start, length));
    sounds.close();
  })();
  const times = pic.packets.map((p) => p.timestamp - pic.first);
  let sent = 0;
  for (let round = 0; round * pic.seconds < total - 1e-3; round++) {
    const from = round * pic.seconds;
    const keep = total - from >= pic.seconds - 1e-3 ? times.length : keepUntil(times, total - from);
    for (let i = 0; i < keep; i++) {
      const packet = pic.packets[i].clone({ timestamp: from + times[i], sequenceNumber: sent });
      await pictures.add(packet, sent === 0 ? { decoderConfig: pic.config } : undefined);
      sent += 1;
    }
    onProgress(Math.min(1, (from + pic.seconds) / total));
  }
  pictures.close();
  await adding;
  await out.finalize();
  return file();
}
