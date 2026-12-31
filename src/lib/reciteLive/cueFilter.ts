// The mistake sound, kept out of what the checker hears (RECITE-15). Android plays it from the loudspeaker, 15 to 29 dB
// louder in the microphone than the voice, and words said under it were marked as skipped.
//
// The app knows when it played a sound and which notes are in it. So from that moment, for as long as the sound can last,
// the microphone's audio goes through a short filter: at each of the sound's notes and their harmonics, what stands far
// above the voice beside it is brought down to the voice's level. Everything else, and every other moment of the take,
// passes unchanged to the sample. It needs no exact timing (a phone plays a sound 50 to 300 ms after it's asked).
//
// While it works, audio goes on a tenth of a second later; no sample is lost or added, so times in the take don't move.
// The take's recording is made from the same audio, so the sound is down to the voice in it too.

import type { CueSound } from './mistakeCue';

const RATE = 16000;
/** The filter's window, 32 ms, moved on by a quarter of it. */
const N = 512;
const HOP = N / 4;
/** The microphone's chunk: what goes on keeps its size (the checker's audio is packed by it). */
const CHUNK = RATE / 10;
/** How long after it was asked for a sound can still be in the room: its start (0.6 s at most), itself, and its echo. */
const LASTS = Math.round(1.6 * RATE);
/** A note is held down when it stands this many times above the voice beside it (10 dB): the voice's own notes don't. */
const STANDS_OUT = 3;

/** The notes of each sound, in Hz (scripts/make-mistake-cues.js). */
const NOTES: Record<CueSound, readonly number[]> = { word: [1568, 1175], slip: [1760] };

const hann = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
/** What the four windows over a sample add up to, analysis times synthesis. */
const OVERLAP = 1.5;

const cos = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / N));
const sin = Float64Array.from({ length: N / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / N));
const reversed = Uint16Array.from({ length: N }, (_, i) => {
  let r = 0;
  for (let b = 1, v = i; b < N; b <<= 1, v >>= 1) r = (r << 1) | (v & 1);
  return r;
});

/** In place; its own inverse up to a swap of the two parts and a division by N. */
function fft(re: Float64Array, im: Float64Array): void {
  for (let i = 0; i < N; i++) {
    const j = reversed[i];
    if (j > i) {
      const a = re[i];
      re[i] = re[j];
      re[j] = a;
      const b = im[i];
      im[i] = im[j];
      im[j] = b;
    }
  }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1;
    const step = N / size;
    for (let from = 0; from < N; from += size) {
      for (let k = 0; k < half; k++) {
        const c = cos[k * step];
        const s = sin[k * step];
        const p = from + k;
        const q = p + half;
        const x = re[q] * c + im[q] * s;
        const y = im[q] * c - re[q] * s;
        re[q] = re[p] - x;
        im[q] = im[p] - y;
        re[p] += x;
        im[p] += y;
      }
    }
  }
}

interface Line {
  /** The bins the note fills. */
  bins: number[];
  /** The bins beside it that no note fills: the voice's level there. */
  beside: number[];
}

/** The sounds' notes and their first harmonics (a small loudspeaker adds them), as bins. */
function linesOf(sounds: readonly CueSound[]): Line[] {
  const at = [...new Set(sounds.flatMap((s) => NOTES[s]).flatMap((f) => [1, 2, 3, 4].map((h) => f * h)).filter((f) => f < 7600))];
  const hz = (bin: number) => (bin * RATE) / N;
  const all = Array.from({ length: N / 2 - 1 }, (_, i) => i + 1);
  return at.map((f) => ({
    bins: all.filter((b) => Math.abs(hz(b) - f) <= 160),
    beside: all.filter((b) => Math.abs(hz(b) - f) < 420 && at.every((g) => Math.abs(hz(b) - g) > 170)),
  }));
}

export interface CueFilter {
  /** A sound was just asked for: what the microphone gives from now on may hold it. */
  played(sound: CueSound): void;
  /** The microphone's next audio, in; what goes on to the checker, in chunks as they came (none while one is held). */
  feed(pcm: Int16Array): Int16Array[];
  /** What is still held: the take stops or pauses here. */
  flush(): Int16Array[];
  /** How many samples it keeps, for tests: bounded however long the sounds go on. */
  held(): number;
}

export function createCueFilter(): CueFilter {
  /** The notes to hold down for each set of sounds that has been in the room at once. */
  const known: Record<string, Line[]> = {};
  /** The sounds that may be in the room, and how many samples each may still last. */
  let on: { sound: CueSound; left: number }[] = [];
  /** The last window's worth of audio that went by untouched, for the filter's first windows to start in. */
  let before = new Float64Array(N);
  /** While filtering: the audio in (from a window before the first sample held), and the filtered sum over it. */
  let input: Float64Array | null = null;
  let sum = new Float64Array(0);
  /** Where in `input` the next window starts, and the next sample that hasn't gone on. */
  let next = 0;
  let sent = 0;
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  /** Two windows at once, one in each part of the transform (half the work): their sizes, and how far each bin goes down. */
  const size = [new Float64Array(N / 2), new Float64Array(N / 2)];
  const gain = [new Float64Array(N / 2).fill(1), new Float64Array(N / 2).fill(1)];

  /** How far down each of a window's bins goes: a note standing far above the voice beside it, to that voice's level. */
  const weigh = (lines: Line[], sizes: Float64Array, gains: Float64Array): boolean => {
    let any = false;
    for (const line of lines) {
      const beside = line.beside.map((b) => sizes[b]).sort((x, y) => x - y);
      const voice = beside.length ? beside[beside.length >> 1] : 0;
      for (const b of line.bins) {
        if (sizes[b] <= STANDS_OUT * voice) continue;
        // Two notes can share a bin (an overtone of one, another sound's note): the lower of the two, not both.
        gains[b] = Math.min(gains[b], voice / sizes[b]);
        any = true;
      }
    }
    return any;
  };

  /** Every window that is whole by now. */
  const work = () => {
    if (!input) return;
    const names = [...new Set(on.map((o) => o.sound))].sort();
    const lines = (known[names.join()] ??= linesOf(names));
    while (next + N <= input.length) {
      const two = next + HOP + N <= input.length;
      for (let i = 0; i < N; i++) {
        re[i] = input[next + i] * hann[i];
        im[i] = two ? input[next + HOP + i] * hann[i] : 0;
      }
      fft(re, im);
      for (let b = 1; b < N / 2; b++) {
        const c = N - b;
        const ar = re[b] + re[c];
        const ai = im[b] - im[c];
        const br = im[b] + im[c];
        const bi = re[c] - re[b];
        size[0][b] = Math.sqrt(ar * ar + ai * ai);
        size[1][b] = Math.sqrt(br * br + bi * bi);
      }
      const first = weigh(lines, size[0], gain[0]);
      const second = two && weigh(lines, size[1], gain[1]);
      if (first || second) {
        for (let b = 1; b < N / 2; b++) {
          const p = gain[0][b];
          const q = gain[1][b];
          if (p === 1 && q === 1) continue;
          const c = N - b;
          const ar = ((re[b] + re[c]) / 2) * p;
          const ai = ((im[b] - im[c]) / 2) * p;
          const br = ((im[b] + im[c]) / 2) * q;
          const bi = ((re[c] - re[b]) / 2) * q;
          re[b] = ar - bi;
          im[b] = ai + br;
          re[c] = ar + bi;
          im[c] = br - ai;
          gain[0][b] = 1;
          gain[1][b] = 1;
        }
        fft(im, re);
        for (let i = 0; i < N; i++) {
          sum[next + i] += (re[i] * hann[i]) / (N * OVERLAP);
          if (two) sum[next + HOP + i] += (im[i] * hann[i]) / (N * OVERLAP);
        }
      } else {
        // Nothing stands out (most windows): they go on as they came.
        for (let i = 0; i < N; i++) {
          const w = (hann[i] * hann[i]) / OVERLAP;
          sum[next + i] += input[next + i] * w;
          if (two) sum[next + HOP + i] += input[next + HOP + i] * w;
        }
      }
      next += two ? 2 * HOP : HOP;
    }
  };

  const take = (to: number): Int16Array => {
    const out = new Int16Array(to - sent);
    for (let i = 0; i < out.length; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(sum[sent + i])));
    sent = to;
    return out;
  };

  const add = (pcm: ArrayLike<number>) => {
    const old = input as Float64Array;
    const grown = new Float64Array(old.length + pcm.length);
    grown.set(old);
    grown.set(pcm, old.length);
    input = grown;
    const more = new Float64Array(grown.length);
    more.set(sum);
    sum = more;
  };

  /**
   * What has gone on and no later window reads is let go. On a run of mistakes the sounds follow each other without a gap,
   * so the filter can stay on for minutes: it must hold no more in the tenth than in the first. The last window's worth
   * stays, since `flush` starts what comes next from it.
   */
  const drop = () => {
    if (!input) return;
    const from = Math.min(sent, next, input.length - N);
    if (from <= 0) return;
    input = input.slice(from);
    sum = sum.slice(from);
    next -= from;
    sent -= from;
  };

  /** Everything held goes on: the last windows run over silence, which is taken off again. */
  const flush = (): Int16Array[] => {
    if (!input) return [];
    const end = input.length;
    const tail = input.slice(end - N);
    add(new Float64Array(N));
    work();
    const out: Int16Array[] = [];
    while (sent < end) out.push(take(Math.min(end, sent + CHUNK)));
    before = tail;
    input = null;
    on = [];
    return out;
  };

  return {
    played(sound) {
      on = [...on.filter((o) => o.sound !== sound), { sound, left: LASTS }];
    },
    feed(pcm) {
      if (on.length === 0) {
        const last = new Float64Array(N);
        const keep = Math.min(N, pcm.length);
        last.set(before.subarray(keep));
        for (let i = 0; i < keep; i++) last[N - keep + i] = pcm[pcm.length - keep + i];
        before = last;
        return [pcm];
      }
      if (!input) {
        input = before.slice();
        sum = new Float64Array(N);
        next = HOP;
        sent = N;
      }
      add(pcm);
      work();
      on = on.map((s) => ({ ...s, left: s.left - pcm.length })).filter((s) => s.left > 0);
      if (on.length === 0) return flush();
      // A sample is done once no later window reaches it.
      const out: Int16Array[] = [];
      while (sent + CHUNK <= next) out.push(take(sent + CHUNK));
      drop();
      return out;
    },
    held: () => input?.length ?? 0,
    flush,
  };
}
