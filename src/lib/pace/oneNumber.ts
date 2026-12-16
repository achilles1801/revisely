// Pace, "One number" (BEHAVIOUR.md ACT-65, Revisely Dev; one of the Pace versions picked in Settings › Testing). Majd, Dec 6 2026: "i rly
// just wanna how long it takes me to x on y thing in a simple manner". Built the way a map answers "how long to get there": where to (one
// pill: a page, a juz, a surah, all of it), the time as one number, and each way of getting there side by side with its own time (revising,
// reading, memorizing). Pure: every minute is Pace's own (lib/pace/answer over lib/howLong), so it never says anything Pace wouldn't.
// All time (Majd, Dec 7 2026: "shouldn't it just be all time always?"): every day since the first that counts, not three months.

import { getJuzForPage } from '../quranData';
import { pageTimes } from '../howLong/parts';
import { surahSharesOfPage } from '../pageSurahs';
import type { PartialPages } from '../passages';
import { TIME_KINDS, type TimeKind, type TimeSources } from '../howLong/times';
import { anyOf, answer, keptIn, opening, partShare, things, type Answer, type Kept, type PacePlan, type Thing } from './answer';
import type { Period } from './periods';

/**
 * Pace's answer, and one thing more: a juz or surah with only some of its pages timed (under the half ACT-58 asks for) still has a time,
 * spread from those pages to the pages they have of it, always "about" and always with how many were timed (`spread`). Majd asked about
 * Al-Baqarah and Yusuf by name, and Al-Baqarah would need some 24 pages timed before Pace said anything (orchestrator, Dec 6 2026).
 */
export type OneAnswer = Answer & { spread?: boolean };

/** One way of doing it, and its time for the thing asked; null minutes: not known for it. */
export interface Way {
  kind: TimeKind;
  /** It can be asked of this kind at all (all of it is revising's alone). */
  can: boolean;
  answer: OneAnswer;
}

export interface OneNumber {
  /** The period it looks at: all time, every day since the first that counts (or the first with anything). */
  period: Period & { every: true };
  /** The kinds there is any time of, in Pace's order; empty: nothing timed at all. */
  ways: Way[];
  /** The kind the number is of. */
  kind: TimeKind;
  thing: Thing;
  /** The number's answer: `ways`' entry for `kind`. */
  answer: OneAnswer;
  /** What can be asked of `kind`. */
  can: ReturnType<typeof things>;
  /** Every juz and surah it can be asked of: any it has a page of (revising, what is memorized), timed or not. */
  places: Places;
  kept: Kept;
}

export interface OneNumberInput {
  sources: TimeSources;
  today: string;
  from: string | null;
  memorized: readonly number[];
  plan: PacePlan | null;
  /** The partly memorized pages and their memorized ayahs: a page two surahs share is a surah's only by them (MEM-24). */
  partial?: PartialPages;
}

export interface Places {
  juz: number[];
  surah: number[];
}

/** The juz and surahs a kind has a page of: revising, what is memorized; reading and memorizing, what was timed. */
export function placesOf(kept: Kept): Places {
  const juz = new Set<number>();
  const surah = new Set<number>();
  for (const p of kept.pages) {
    juz.add(getJuzForPage(p));
    for (const n of surahSharesOfPage(p, kept.partial).keys()) surah.add(n);
  }
  return { juz: [...juz].sort((a, b) => a - b), surah: [...surah].sort((a, b) => a - b) };
}

/** How much of a page is the juz's or surah's (lib/pace/answer partShare, MEM-24). */
const shareOf = partShare;

/** Pace's answer to a thing; a juz or surah it has no time for, but some of its pages timed, spread from those pages. */
export function askOf(kept: Kept, thing: Thing, plan: PacePlan | null): OneAnswer {
  const a = answer(kept, thing, plan);
  if (a.minutes != null || (thing.of !== 'juz' && thing.of !== 'surah')) return a;
  const times = pageTimes(kept.list);
  let [have, timed, known] = [0, 0, 0];
  for (const p of kept.pages) {
    const share = shareOf(thing.of, thing.n, p, kept.partial);
    if (share === 0) continue;
    have += share;
    const time = times.get(p);
    if (time) {
      timed += share;
      known += time.minutes * share;
    }
  }
  if (timed <= 0 || known <= 0) return a;
  return { ...a, minutes: (known / timed) * have, about: true, pages: { have, timed }, spread: true };
}

/** Whether a thing can be asked of a kind: a page or all of it where `things` offers it, a juz or surah it has a page of. */
export function canAsk(can: ReturnType<typeof things>, places: Places, thing: Thing): boolean {
  if (thing.of === 'page') return can.page;
  if (thing.of === 'all') return can.all;
  return places[thing.of].includes(thing.n);
}

/**
 * The page's whole state. `kind` and `thing` are what was asked; a kind with no time falls back to the first with some, and a thing that
 * kind can't answer falls back to what Pace opens on (lib/pace/answer's opening) for it.
 */
/** All time: from the first day that counts, else the first day there is anything of, to today. */
export function allTime(input: Pick<OneNumberInput, 'sources' | 'today' | 'from'>): Period & { every: true } {
  const { revised, read, memorized, sessions } = input.sources;
  const first = input.from?.slice(0, 10) ?? [...revised, ...read, ...memorized, ...sessions].map((d) => d.day).reduce((a, b) => (b < a ? b : a), input.today);
  return { key: 'all', from: first < input.today ? first : input.today, to: input.today, every: true };
}

export function oneNumber(input: OneNumberInput, asked: { kind: TimeKind | null; thing: Thing | null }): OneNumber {
  const period = allTime(input);
  const kepts = TIME_KINDS.map((kind) => ({ kind, kept: keptIn(input.sources, kind, period, input.memorized, input.partial) })).filter(({ kind, kept }) => anyOf(kept.days, kind));
  const kind = kepts.find((k) => k.kind === asked.kind)?.kind ?? kepts[0]?.kind ?? 'revise';
  const kept = kepts.find((k) => k.kind === kind)?.kept ?? keptIn(input.sources, kind, period, input.memorized, input.partial);
  const can = things(kept, input.plan);
  const places = placesOf(kept);
  const thing = asked.thing && canAsk(can, places, asked.thing) ? asked.thing : opening(kept, input.plan, asked.thing);
  // A juz or surah can be asked of any kind (the answer says when it isn't known); a page or all of it only where `things` offers it.
  const ways: Way[] = kepts.map(({ kind: k, kept: kk }) => ({
    kind: k,
    can: thing.of === 'juz' || thing.of === 'surah' ? true : canAsk(things(kk, input.plan), placesOf(kk), thing),
    answer: askOf(kk, thing, input.plan),
  }));
  const shown = ways.find((w) => w.kind === kind)?.answer ?? askOf(kept, thing, input.plan);
  return { period, ways, kind, thing, answer: shown, can, places, kept };
}

/** The pieces of a time as the number draws them: "50" "min"; "1" "h" "5" "min". */
export function bigTime(said: number): { n: number; unit: 'h' | 'min' }[] {
  const [h, m] = [Math.floor(said / 60), said % 60];
  if (h === 0) return [{ n: m, unit: 'min' }];
  return m === 0 ? [{ n: h, unit: 'h' }] : [{ n: h, unit: 'h' }, { n: m, unit: 'min' }];
}
