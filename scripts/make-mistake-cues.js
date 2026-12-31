#!/usr/bin/env node
// Makes Recite's sounds, and measures them: the two mistake sounds (RECITE-15; lib/reciteLive/mistakeCue), and the ones a
// take starts and stops with (RECITE-53; lib/reciteLive/takeCue).
//
//   node scripts/make-mistake-cues.js            writes every sound to assets/audio (mistake-…, take-….wav)
//   node scripts/make-mistake-cues.js --measure <file.wav> [volume] …   prints a file's levels (volume: what the app plays it at)
//
// Made here from sine waves, nothing recorded or downloaded, so they are ours to use. Majd, Nov 27 2026: "the error sounds
// when making mistakes are SUPER quiet i can barely hear it even with my max volume on. also different mistakes should have
// different sounds like red vs yellow".
//
// - Red (a word wrong, skipped or added): two bell notes falling a fourth, G6 then D6 (1568 Hz, 1175 Hz), 0.34 s.
// - Amber (a wrong haraka or letter): one lighter bell note, A6 (1760 Hz), 0.22 s, 3 dB under the red.
// - The fuller two (mistake-word-full, mistake-slip-full; Revisely Dev, Dec 30 2026, a user report: "the error detection
//   sound doesn't seem loud enough"): the same notes, about twice as loud from an earpiece at the same peak (a simplified
//   Zwicker loudness: 3.9 to 7.8 sones red, 2.1 to 4.9 amber). An ear adds up what it hears over about 0.2 s and across
//   pitches, so they ring longer (0.40 s and 0.28 s), carry their octave and twelfth (2.4–5.3 kHz, where the ear is
//   sharpest) and are gently limited. lib/reciteLive/mistakeCue has what they do to the marks.
// - Start (listening): two soft notes rising a fifth, D6 then A6 (1175 Hz, 1760 Hz), 0.17 s: rising, where red falls.
//   As loud as a mistake's, since it plays from the earpiece too.
// - Stop (not listening any more): two soft notes falling a fifth, A5 then D5 (880 Hz, 587 Hz), 0.24 s. It plays once the
//   microphone is off, from the speaker, so it can sit an octave lower than red's fall and never be taken for a mistake.
// Why these pitches: while iOS records, a sound plays from the earpiece, which gives little below about 1 kHz, and a
// reciter's own voice covers the same low range. The old sound (780 Hz, then 520 Hz, at -16 dBFS, played at 0.7) sat in
// both, so even at full volume it was barely heard. 1.1–1.8 kHz is where the earpiece and the ear are strongest. Each note
// starts softly (no click) and dies away like a small bell, so it is calm; the second partial is an octave, quiet and
// shorter, never a voice's run of harmonics.

const fs = require('fs');
const path = require('path');

const SR = 44100;

/** A soft bell note at `f` Hz starting at `t0` s: a 5 ms rise, then an exponential ring (time constant `tau`). */
function bell(out, f, t0, { tau, length, octave = 0.2 }) {
  const start = Math.round(t0 * SR);
  const n = Math.round(length * SR);
  const rise = Math.round(0.005 * SR);
  const fade = Math.round(0.02 * SR);
  for (let i = 0; i < n && start + i < out.length; i++) {
    const t = i / SR;
    let env = Math.exp(-t / tau);
    if (i < rise) env *= 0.5 - 0.5 * Math.cos((Math.PI * i) / rise);
    if (i > n - fade) env *= 0.5 - 0.5 * Math.cos((Math.PI * (n - i)) / fade);
    const s = Math.sin(2 * Math.PI * f * t) + octave * Math.exp(-t / (tau / 2)) * Math.sin(2 * Math.PI * 2 * f * t);
    out[start + i] += env * s;
  }
}

function normalise(x, peakDb) {
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const k = 10 ** (peakDb / 20) / peak;
  for (let i = 0; i < x.length; i++) x[i] *= k;
  return x;
}

function wav(x) {
  const data = Buffer.alloc(x.length * 2);
  for (let i = 0; i < x.length; i++) data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

function word() {
  const x = new Float64Array(Math.round(0.34 * SR));
  bell(x, 1568, 0, { tau: 0.06, length: 0.16 });
  bell(x, 1175, 0.11, { tau: 0.09, length: 0.23 });
  return normalise(x, -1);
}

function slip() {
  const x = new Float64Array(Math.round(0.22 * SR));
  bell(x, 1760, 0, { tau: 0.07, length: 0.22, octave: 0.15 });
  return normalise(x, -4);
}

/** A fuller bell note: held 30 ms, then a longer ring, with its octave and twelfth. */
function fullBell(out, f, t0, { tau, length }) {
  const start = Math.round(t0 * SR);
  const n = Math.min(Math.round(length * SR), out.length - start);
  const rise = Math.round(0.005 * SR);
  const fade = Math.round(0.03 * SR);
  const w = 2 * Math.PI * f;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let env = Math.exp(-Math.max(0, t - 0.03) / tau);
    if (i < rise) env *= 0.5 - 0.5 * Math.cos((Math.PI * i) / rise);
    if (i > n - fade) env *= 0.5 - 0.5 * Math.cos((Math.PI * (n - i)) / fade);
    out[start + i] += env * (Math.sin(w * t) + 0.7 * Math.exp(-t / 0.25) * Math.sin(2 * w * t) + 0.45 * Math.exp(-t / 0.18) * Math.sin(3 * w * t));
  }
}

/** Rounds the peaks off, so the rest can be louder at the same peak. */
function limit(x, drive) {
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(drive * x[i]);
  return x;
}

function wordFull() {
  const x = new Float64Array(Math.round(0.4 * SR));
  fullBell(x, 1568, 0, { tau: 0.12, length: 0.2 });
  fullBell(x, 1175, 0.13, { tau: 0.16, length: 0.27 });
  return normalise(limit(normalise(x, 0), 1.6), -1);
}

function slipFull() {
  const x = new Float64Array(Math.round(0.28 * SR));
  fullBell(x, 1760, 0, { tau: 0.12, length: 0.28 });
  return normalise(limit(normalise(x, 0), 1.6), -1);
}

function start() {
  const x = new Float64Array(Math.round(0.17 * SR));
  bell(x, 1175, 0, { tau: 0.04, length: 0.1, octave: 0.08 });
  bell(x, 1760, 0.06, { tau: 0.045, length: 0.11, octave: 0.08 });
  return normalise(x, -2);
}

function stop() {
  const x = new Float64Array(Math.round(0.24 * SR));
  bell(x, 880, 0, { tau: 0.05, length: 0.12, octave: 0.1 });
  bell(x, 587, 0.075, { tau: 0.07, length: 0.165, octave: 0.1 });
  return normalise(x, -9);
}

// ——— Measuring ———

function readWav(file) {
  const buf = fs.readFileSync(file);
  let off = 12;
  let sr = SR;
  while (off < buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const len = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') sr = buf.readUInt32LE(off + 12);
    if (id === 'data') {
      const x = new Float64Array(len / 2);
      for (let i = 0; i < x.length; i++) x[i] = buf.readInt16LE(off + 8 + i * 2) / 32768;
      return { x, sr };
    }
    off += 8 + len;
  }
  throw new Error(`${file}: no data`);
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(a * k);
        const wi = Math.sin(a * k);
        const xr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi;
        const xi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr;
        re[i + k + len / 2] = re[i + k] - xr;
        im[i + k + len / 2] = im[i + k] - xi;
        re[i + k] += xr;
        im[i + k] += xi;
      }
    }
  }
}

/** IEC 61672 A-weighting, as a gain (not dB). */
function aWeight(f) {
  const f2 = f * f;
  const ra = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2));
  return ra * 10 ** (2.0 / 20);
}

/**
 * A phone earpiece held away from the ear (Recite's case): a small receiver loses its low end when it isn't sealed to an
 * ear. Modelled as a second-order high-pass at 1 kHz, an assumption, not a measurement of an iPhone.
 */
function earpiece(f) {
  const r = (f / 1000) ** 2;
  return r / Math.sqrt((1 - r) ** 2 + 2 * r);
}

/** The loudest 50 ms window's RMS, in dB, of `x` filtered by `gain(f)`. */
function loudest(x, sr, gain) {
  let n = 1;
  while (n < x.length * 2) n <<= 1;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  re.set(x);
  fft(re, im);
  for (let k = 0; k <= n / 2; k++) {
    const g = gain((k * sr) / n);
    re[k] *= g;
    im[k] *= g;
    if (k > 0 && k < n / 2) {
      re[n - k] *= g;
      im[n - k] *= g;
    }
  }
  // inverse by conjugation
  for (let k = 0; k < n; k++) im[k] = -im[k];
  fft(re, im);
  const y = re.subarray(0, x.length).map((v) => v / n);
  const w = Math.round(0.05 * sr);
  let best = 0;
  let sum = 0;
  for (let i = 0; i < y.length; i++) {
    sum += y[i] * y[i];
    if (i >= w) sum -= y[i - w] * y[i - w];
    best = Math.max(best, sum / Math.min(i + 1, w));
  }
  return 10 * Math.log10(best + 1e-20);
}

function measure(file, volume) {
  const { x, sr } = readWav(file);
  const v = 20 * Math.log10(volume);
  let peak = 0;
  for (const s of x) peak = Math.max(peak, Math.abs(s));
  const db = (n) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}`;
  const flat = loudest(x, sr, () => 1) + v;
  const a = loudest(x, sr, aWeight) + v;
  const ear = loudest(x, sr, (f) => aWeight(f) * earpiece(f)) + v;
  console.log(
    `${path.basename(file)} at volume ${volume}: ${(x.length / sr).toFixed(2)} s, peak ${db(20 * Math.log10(peak) + v)} dBFS, ` +
      `loudest 50 ms ${db(flat)} dB, A-weighted ${db(a)} dB(A), through an earpiece (model) ${db(ear)} dB(A)`,
  );
  return { flat, a, ear };
}

if (process.argv[2] === '--measure') {
  const args = process.argv.slice(3);
  for (let i = 0; i < args.length; i++) {
    const vol = Number(args[i + 1]);
    if (Number.isFinite(vol)) {
      measure(args[i], vol);
      i++;
    } else measure(args[i], 1);
  }
} else {
  const dir = path.join(__dirname, '..', 'assets', 'audio');
  const files = { 'mistake-word': word, 'mistake-slip': slip, 'mistake-word-full': wordFull, 'mistake-slip-full': slipFull, 'take-start': start, 'take-stop': stop };
  for (const [name, make] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, `${name}.wav`), wav(make()));
    measure(path.join(dir, `${name}.wav`), 1);
  }
}
