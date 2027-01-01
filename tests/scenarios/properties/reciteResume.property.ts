// A take whose connection drops shows the same take (BEHAVIOUR.md RECITE-5), against what a checker really sends: few
// words, so the same one is marked, fixed and marked again; jumps, with the marks they take back; searches beside the
// reciter; its own score. recite.property.ts sends anything in any order, where the same word hardly ever comes twice:
// these found, in a few hundred takes each, a mistake gone and one counted twice (Dec 31 2026).

import fc from 'fast-check';
import { quranWords } from '../../../src/lib/recite/__fixtures__/quranWords';
import type { LiveEvent, Mark } from '../../../src/lib/reciteLive/contract';
import { applyEvent, asReplayed, liveConnecting, liveStopping, mistakeCount, replayedUpTo, SEARCH_OVER, type LiveState } from '../../../src/lib/reciteLive/state';
import { setFixedStaysForTests } from '../../../src/lib/release/fixedStaysMistake';
import { runs } from './fixtures';

const words = quranWords();
const [FROM] = words.pageRange(193);
const RATE = 16000;

const markOf = (i: number): Mark => {
  const w = FROM + 2 + i;
  return { id: `${w}:word:0`, w, ayah: [words.ref(w).sura, words.ref(w).ayah], kind: 'word', sure: 'clear' };
};

type Step = { do: 'mark' | 'fix' | 'at' | 'score' | 'ayah' | 'beat' | 'seek'; i: number } | { do: 'jump'; i: number; back: number[] };
const stepArb: fc.Arbitrary<Step> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ do: fc.constantFrom('mark' as const, 'fix' as const), i: fc.nat(2) }) },
  { weight: 3, arbitrary: fc.record({ do: fc.constantFrom('at' as const, 'score' as const, 'ayah' as const, 'beat' as const, 'seek' as const), i: fc.nat(20) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant('jump' as const), i: fc.nat(20), back: fc.uniqueArray(fc.nat(2), { maxLength: 2 }) }) },
);
const stepsArb = fc.array(stepArb, { maxLength: 14 });

/** One of the checker's messages and when it sent it (s): those of one moment go together. */
interface Sent {
  e: LiveEvent;
  t: number;
}

/** What the checker sends for `steps`: it marks a word it hasn't marked, takes back one it has, and counts its own. */
function sentFor(steps: readonly Step[]): Sent[] {
  const out: Sent[] = [];
  const has = new Set<number>();
  let t = 3;
  let at = FROM;
  let looking = false;
  const send = (e: LiveEvent) => out.push({ e, t });
  const score = () => send({ type: 'score', score: { reached: 50, mistakes: has.size, tajweed: 0, unclear: 0, accuracy: 1 - has.size / 50 } });
  const lock = (w: number) => {
    at = w;
    looking = false;
    send({ type: 'locked', w, s: words.ref(w).sura, a: words.ref(w).ayah, t });
    send({ type: 'at', w, t });
  };
  const back = (i: number) => has.delete(i) && send({ type: 'unmark', id: markOf(i).id, why: 'corrected' });
  lock(FROM);
  for (const s of steps) {
    t += 0.5;
    if (s.do === 'mark' && !has.has(s.i)) {
      has.add(s.i);
      send({ type: 'mark', mark: markOf(s.i) });
      score();
    } else if (s.do === 'fix' && back(s.i)) score();
    else if (s.do === 'at' && FROM + s.i !== at) send({ type: 'at', w: (at = FROM + s.i), t });
    else if (s.do === 'score') score();
    else if (s.do === 'ayah') send({ type: 'ayah', s: words.ref(at).sura, a: words.ref(at).ayah });
    else if (s.do === 'beat') send({ type: 'beat', t });
    else if (s.do === 'seek') send({ type: 'seek', on: (looking = !looking), t });
    else if (s.do === 'jump') {
      s.back.forEach(back);
      lock(FROM + s.i);
      score();
    }
  }
  t += 0.5;
  send({ type: 'at', w: FROM + 30, t });
  score();
  return out;
}

/** The phone: what useLiveRecitation does with each message before the take has it. */
function phone() {
  let state: LiveState = liveConnecting({ anywhereFrom: FROM });
  let readies = 0;
  let shownT = 0;
  let until: number | null = null;
  const hear = (e: LiveEvent) => {
    if (e.type === 'ready' && ++readies > 1 && (e.from ?? 0) / RATE < shownT - 1) until = shownT;
    let replayed = false;
    if (until != null) {
      if (replayedUpTo(until, e)) until = null;
      else replayed = true;
    }
    const x = replayed ? asReplayed(state, e) : e;
    if (x.type === 'at' && readies > 1) state = applyEvent(state, SEARCH_OVER);
    if (x.type === 'at' && x.t != null) shownT = Math.max(shownT, x.t);
    if (e.type !== 'beat') state = applyEvent(state, x);
  };
  return {
    /** A connection: the checker holds `from` seconds of the take, and sends these. */
    connect: (from: number, es: readonly LiveEvent[]) => [{ type: 'ready' as const, take: 't', protocol: 10, from: Math.round(from * RATE) }, ...es].forEach(hear),
    hear: (es: readonly LiveEvent[]) => es.forEach(hear),
    /** Stop tapped: the rest of the take's audio is still to be checked. */
    stop: () => {
      state = liveStopping(state);
    },
    shows: () => ({ marks: state.marks, kept: [...(state.held ?? [])].sort(), score: state.score, mistakes: mistakeCount(state), cursor: state.cursor, start: state.start }),
  };
}

const events = (s: readonly Sent[]) => s.map((x) => x.e);
/** The messages up to each moment of the take. */
const moments = (all: readonly Sent[]) => [...new Set(all.map((x) => x.t))].map((t) => all.filter((x) => x.t <= t));

/** What a checker that still holds the take sends after `ready`: what the phone should be showing (its `snapshot`). */
function snapshot(sent: readonly Sent[]): LiveEvent[] {
  const t = sent[sent.length - 1].t;
  const marks = new Map<string, LiveEvent>();
  const back = new Set<string>();
  const last: Partial<Record<LiveEvent['type'], LiveEvent>> = {};
  for (const { e } of sent) {
    last[e.type] = e.type === 'locked' || e.type === 'at' ? { ...e, t } : e;
    if (e.type === 'mark') {
      marks.set(e.mark.id, e);
      back.delete(e.mark.id);
    } else if (e.type === 'unmark') {
      marks.delete(e.id);
      back.add(e.id);
    }
  }
  const backs = [...back].sort().map((id): LiveEvent => ({ type: 'unmark', id, why: 'corrected' }));
  return [last.locked, ...marks.values(), ...backs, last.ayah, last.at, last.score].filter((e): e is LiveEvent => e != null);
}

/** Whether the checker's search is open at the end of `sent` (a place found or moving closes it, as the app has it). */
const looking = (sent: readonly Sent[]) => sent.reduce((on, { e }) => (e.type === 'seek' ? e.on : e.type === 'at' || e.type === 'locked' ? false : on), false);

describe('[RECITE-5] a take whose connection drops ends as it would have with no drop: its marks, its score, its mistakes', () => {
  beforeEach(() => setFixedStaysForTests(true));
  afterEach(() => setFixedStaysForTests(undefined));

  it('on a checker that has to check it again from its start, dropped twice, at any message', () => {
    fc.assert(
      fc.property(stepsArb, fc.nat(), fc.nat(), fc.nat(), (steps, a, b, c) => {
        const all = sentFor(steps);
        const whole = phone();
        whole.connect(0, events(all));
        const p = phone();
        // Dropped between two moments: what was sent before, sent again, changes nothing.
        const at = moments(all);
        const first = at[a % at.length];
        p.connect(0, events(first));
        const before = p.shows();
        p.connect(0, events(first));
        expect(p.shows()).toEqual(before);
        // Dropped at any message, twice more.
        const one = 1 + (b % all.length);
        p.connect(0, events(all.slice(0, one)));
        p.connect(0, events(all.slice(0, one + (c % (all.length - one + 1)))));
        p.connect(0, events(all));
        expect(p.shows()).toEqual(whole.shows());
      }),
      { numRuns: runs(500) },
    );
  });

  it('stopped while the connection is down, on a checker that has to check it again', () => {
    fc.assert(
      fc.property(stepsArb, fc.nat(), (steps, a) => {
        const all = sentFor(steps);
        const at = moments(all);
        const first = at[a % at.length];
        const whole = phone();
        whole.connect(0, events(first));
        whole.stop();
        whole.hear(events(all.slice(first.length)));
        const p = phone();
        p.connect(0, events(first));
        p.stop();
        p.connect(0, events(all));
        expect(p.shows()).toEqual(whole.shows());
      }),
      { numRuns: runs(300) },
    );
  });

  // (Not while its search is open: the checker doesn't say so again, so a take-back then reads as a word fixed on the spot.)
  it('on the checker that still holds it, which says where the take is', () => {
    fc.assert(
      fc.property(stepsArb, fc.nat(), (steps, a) => {
        const all = sentFor(steps);
        const whole = phone();
        whole.connect(0, events(all));
        const at = moments(all).filter((m) => !looking(m));
        const held = at[a % at.length];
        const p = phone();
        p.connect(0, events(held));
        p.connect(held[held.length - 1].t, snapshot(held));
        p.hear(events(all.slice(held.length)));
        expect(p.shows()).toEqual(whole.shows());
      }),
      { numRuns: runs(300) },
    );
  });
});
