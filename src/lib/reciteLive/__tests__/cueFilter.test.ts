// The mistake sound kept out of what the checker hears (BEHAVIOUR.md RECITE-15): the app's own sound files, as loud as
// Android's loudspeaker is in the microphone, over a made-up voice.
import fs from 'fs';
import path from 'path';
import { createCueFilter } from '../cueFilter';
import type { CueSound } from '../mistakeCue';

const RATE = 16000;
const CHUNK = 1600;

/** A bundled sound at 16 kHz, its loudest sample 1. */
function soundOf(which: CueSound): Float64Array {
  const b = fs.readFileSync(path.join(__dirname, `../../../../assets/audio/mistake-${which}.wav`));
  const sr = b.readUInt32LE(24);
  const x = new Int16Array(b.buffer.slice(b.byteOffset + 44, b.byteOffset + 44 + ((b.length - 44) & ~1)));
  const out = Float64Array.from({ length: Math.floor((x.length * RATE) / sr) }, (_, i) => {
    // The mean over the samples it stands for: enough of a low-pass for notes this low.
    const from = Math.floor((i * sr) / RATE);
    const to = Math.max(from + 1, Math.floor(((i + 1) * sr) / RATE));
    let sum = 0;
    for (let j = from; j < to; j++) sum += x[j];
    return sum / (to - from);
  });
  const top = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return out.map((v) => v / top);
}

/** Something like a voice: a buzz at 140 Hz with its overtones falling, louder and softer, and a little breath. */
function voice(seconds: number): Float64Array {
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  return Float64Array.from({ length: seconds * RATE }, (_, i) => {
    const t = i / RATE;
    let v = 0;
    for (let h = 1; h <= 40; h++) v += Math.sin(2 * Math.PI * 140 * h * t + h * h) / h;
    return 500 * (0.6 + 0.4 * Math.sin(2 * Math.PI * 3 * t)) * v + 20 * noise();
  });
}

const toPcm = (x: Float64Array) => Int16Array.from(x, (v) => Math.max(-32768, Math.min(32767, Math.round(v))));
const power = (x: ArrayLike<number>, from: number, to: number) => {
  let s = 0;
  for (let i = from; i < to; i++) s += x[i] * x[i];
  return 10 * Math.log10(s / (to - from) + 1e-9);
};

/** The take through the filter, chunk by chunk as the microphone gives it, each sound announced `early` s before it is heard. */
function run(pcm: Int16Array, sounds: { at: number; which: CueSound }[], early = 0.2) {
  const f = createCueFilter();
  const parts: Int16Array[] = [];
  let behind = 0;
  const due = [...sounds];
  for (let i = 0; i < pcm.length; i += CHUNK) {
    while (due.length && (due[0].at - early) * RATE <= i) f.played(due.shift()!.which);
    parts.push(...f.feed(pcm.subarray(i, i + CHUNK)));
    behind = Math.max(behind, Math.min(pcm.length, i + CHUNK) - parts.reduce((n, p) => n + p.length, 0));
  }
  parts.push(...f.flush());
  const out = new Int16Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return { out, behind, parts };
}

describe('[RECITE-15] Android’s mistake sound, kept out of what the checker hears', () => {
  const clean = voice(6);

  it.each(['word', 'slip'] as const)('%s, 24 dB over the voice: brought under it, whenever the phone gets to playing it', (which) => {
    const sound = soundOf(which);
    const at = 2;
    const level = 10 ** ((power(clean, 0, clean.length) + 24) / 20);
    const heard = clean.slice();
    sound.forEach((v, i) => (heard[at * RATE + i] += v * level));
    const to = at * RATE + sound.length;
    const over = (x: ArrayLike<number>) => power(Float64Array.from({ length: x.length }, (_, i) => x[i] - clean[i]), at * RATE, to) - power(clean, at * RATE, to);
    expect(over(toPcm(heard))).toBeGreaterThan(8);
    for (const early of [0.05, 0.3, 0.55]) expect(over(run(toPcm(heard), [{ at, which }], early).out)).toBeLessThan(-3);
  });

  it('every sample goes on, in order and in its place; away from a sound not one changes', () => {
    const pcm = toPcm(clean);
    expect(run(pcm, []).out).toEqual(pcm);
    const { out, behind, parts } = run(pcm, [{ at: 2, which: 'word' }, { at: 2.8, which: 'slip' }]);
    expect(out.length).toBe(pcm.length);
    expect(out.subarray(0, 1.7 * RATE)).toEqual(pcm.subarray(0, 1.7 * RATE));
    expect(out.subarray(4.5 * RATE)).toEqual(pcm.subarray(4.5 * RATE));
    // A tenth of a second late at most while it works, and in the microphone's own chunks.
    expect(behind).toBeLessThanOrEqual(CHUNK);
    expect(new Set(parts.map((p) => p.length))).toEqual(new Set([CHUNK]));
  });

  it('a sound that never reached the microphone (volume down, headphones) leaves the voice as it was, to the ear', () => {
    const pcm = toPcm(clean);
    const { out } = run(pcm, [{ at: 2, which: 'word' }]);
    const off = Float64Array.from({ length: pcm.length }, (_, i) => out[i] - pcm[i]);
    expect(power(off, 1.8 * RATE, 3.4 * RATE)).toBeLessThan(power(clean, 1.8 * RATE, 3.4 * RATE) - 15);
  });

  it('stopped while it works: what it held still goes on', () => {
    const pcm = toPcm(clean).subarray(0, 2.25 * RATE);
    expect(run(pcm, [{ at: 2.1, which: 'slip' }]).out.length).toBe(pcm.length);
  });
});
