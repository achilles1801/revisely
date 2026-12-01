// What the sun's page says, in words (lib/sunView says what, in facts; the strings: src/i18n/en/sun.ts).

import { formatNumeral, formatPercentage, t } from '../i18n';
import { shiftDay } from './dayKeys';
import { dayAndMonth } from './insightsRange';
import { NBSP, spokenText, surahName } from './passages';
import { rowName, type LastRevisedRow } from './lastRevised';
import type { SunCut } from './sunCut';
import type { MiddleUnit, SunPage, SunSays, SunSurah } from './sunView';

/** This many late surahs are named; the rest are "and 2 more". */
export const MOST_NAMED = 4;
/** "Revise these first tomorrow" for this many days' worth of late pages, or pages, whichever is more: past that it is another day. */
export const MOST_FIRST_DAYS = 2;
export const MOST_FIRST_PAGES = 20;

export interface SunWords {
  title: string;
  /** One or two sentences under it, each its own line. */
  lines: string[];
  /** The one action: late pages first tomorrow, or today's pages. */
  action: { kind: 'first'; label: string; pages: number[] } | { kind: 'today'; label: string } | null;
}

/** Held together: a name and its days are never on two lines. */
const held = (text: string) => text.split(' ').join(NBSP);

type On = { on: (o: { date: string }) => string; tomorrow: () => string; today: () => string };
/** A day as a sentence: today, tomorrow, or by its date. */
function onDay(day: string, today: string, say: On): string {
  if (day <= today) return say.today();
  if (day === shiftDay(today, 1)) return say.tomorrow();
  return say.on({ date: held(dayAndMonth(day)) });
}

/** Whose words: a surah's or a page's, or a juz's (the same in English; in Arabic a juz is masculine). */
type Of = 'sun' | 'sun.ofJuz';

const comes = (next: string | null, today: string, of: Of = 'sun'): string =>
  next == null
    ? t(`${of}.notInPlan`)
    : onDay(next, today, { on: (o) => t(`${of}.comesOn`, o), tomorrow: () => t(`${of}.comesTomorrow`), today: () => t(`${of}.comesToday`) });

const rest = (by: string, today: string): string =>
  onDay(by, today, { on: (o) => t('sun.restBy', o), tomorrow: () => t('sun.restByTomorrow'), today: () => t('sun.restToday') });

/** "Luqman isn't in your plan. The others come round by 20 December."; null when the plan holds all of them. */
function outsidePlan(outside: readonly SunSurah[], of: number, by: string | null, today: string): string | null {
  if (by == null) return t('sun.noneInPlan');
  if (outside.length === 0) return null;
  const others = Math.max(1, of - outside.length);
  const who = outside.length === 1 ? t('sun.oneOutside', { surah: surahName(outside[0].surah) }) : t('sun.outside', { count: outside.length });
  const when = { on: (o: { date: string }) => t('sun.othersBy', { count: others, ...o }), tomorrow: () => t('sun.othersByTomorrow', { count: others }), today: () => t('sun.othersToday', { count: others }) };
  return `${who} ${onDay(by, today, when)}`;
}

/** Not away: something was revised today or yesterday (today isn't over), so what is on time is what to say, late turned round. */
export const isBack = (days: number | null): days is number => days != null && days <= 1;

export function sunWords(
  says: SunSays,
  {
    today,
    perDay,
    firstRoundUntil,
    todayLeft,
  }: {
    today: string;
    /** The pages the plan gives a day, about. */
    perDay: number;
    /** The last day of the account's first time round; null when it isn't known. */
    firstRoundUntil: string | null;
    /** Today has pages still to revise. */
    todayLeft: boolean;
  },
): SunWords {
  switch (says.kind) {
    case 'empty':
      return { title: t('sun.empty'), lines: [t('sun.emptyLine')], action: null };
    case 'away': {
      const title =
        says.days == null
          ? t('sun.nothingRevised')
          : isBack(says.days)
            ? t('sun.pagesOnTime', { count: says.of - says.late.length, of: says.of })
            : t('sun.daysSince', { count: says.days });
      const line =
        outsidePlan(says.outside, says.surahs.length, says.by, today) ??
        onDay(says.by!, today, {
          on: (o) => t('sun.everythingBy', o),
          tomorrow: () => t('sun.everythingByTomorrow'),
          today: () => t('sun.everythingToday'),
        });
      return { title, lines: [line], action: todayLeft ? { kind: 'today', label: t('sun.startToday') } : null };
    }
    case 'late': {
      const n = says.surahs.length;
      const one = n === 1 ? says.surahs[0] : null;
      const title = one ? t('sun.surahLate', { surah: surahName(one.surah) }) : t('sun.surahsLate', { count: n });
      const by =
        outsidePlan(says.outside, n, says.by, today) ??
        (one
          ? onDay(says.by!, today, { on: (o) => t('sun.oneBy', o), tomorrow: () => t('sun.oneByTomorrow'), today: () => t('sun.comesToday') })
          : onDay(says.by!, today, { on: (o) => t('sun.allBy', o), tomorrow: () => t('sun.allByTomorrow'), today: () => t('sun.allToday') }));
      const first = says.late.length <= Math.max(MOST_FIRST_DAYS * perDay, MOST_FIRST_PAGES);
      return {
        title,
        lines: [one ? revised(one) : lateList(says.surahs), one && says.by == null ? t('sun.notInPlan') : by],
        action: first ? { kind: 'first', label: t('sun.reviseFirst', { count: n }), pages: says.late } : null,
      };
    }
    case 'first': {
      const line =
        says.ends == null
          ? t('sun.noneInPlan')
          : firstRoundUntil != null && today <= firstRoundUntil
            ? onDay(says.ends, today, { on: (o) => t('sun.firstEnds', o), tomorrow: () => t('sun.firstEndsTomorrow'), today: () => t('sun.firstEndsToday') })
            : rest(says.ends, today);
      return { title: t('sun.soFar', { done: says.done, count: says.of }), lines: [line], action: null };
    }
    case 'onTime': {
      const { surah, days, next } = says.longest;
      // With no plan nothing can be late, and nobody can say that nothing is.
      const title = says.plan ? t('sun.onTime') : t('sun.noPlan');
      if (days === 0) return { title, lines: [t('sun.allRevisedToday')], action: null };
      const name = surahName(surah);
      const line = days == null ? t('sun.partNever', { surah: name }) : t('sun.longest', { count: days, surah: name, days: held(t('sun.days', { count: days })) });
      return { title, lines: says.plan ? [line, comes(next, today)] : [line], action: null };
    }
  }
}

/** This long at most, a name and its days are one piece; longer, a small phone at large text has no line for it. */
const ONE_PIECE = 20;

/** "Yusuf 37 days"; "Al-Munafiqun not revised yet" (never one piece, and its name always is). */
function surahDays({ surah, days, state }: SunSurah): string {
  const name = surahName(surah);
  const whole = days == null ? (state === 'never' ? t('sun.surahNever', { surah: name }) : t('sun.surahNotYet', { surah: name })) : t('sun.surahDays', { surah: name, count: days });
  if (whole.length <= ONE_PIECE || !whole.startsWith(`${name} `)) return held(whole);
  return `${name} ${held(whole.slice(name.length + 1))}`;
}

/** "Yusuf 37 days, Al-Anbiya 32 days and 2 more." */
function lateList(surahs: readonly SunSurah[]): string {
  const named = surahs.slice(0, MOST_NAMED);
  const more = surahs.length - MOST_NAMED;
  // All of them never revised: said once.
  if (named.every((x) => x.days == null && x.state === 'never')) {
    const names = named.map((x) => surahName(x.surah));
    const list = more > 0 ? names.join(t('sun.listSeparator')) : t('sun.listLast', { list: names.slice(0, -1).join(t('sun.listSeparator')), last: names[names.length - 1] });
    return more > 0 ? t('sun.allNeverMore', { list, count: more }) : t('sun.allNever', { list });
  }
  const each = named.map(surahDays).join(t('sun.listSeparator'));
  return more > 0 ? t('sun.andMore', { list: each, count: more }) : t('sun.listEnd', { list: each });
}

/** "Revised 37 days ago.", "Revised today."; as Last revised has it, "Not revised yet." or "Never revised." */
function revised({ days, state }: Pick<SunSurah, 'days' | 'state'>, of: Of = 'sun'): string {
  if (days == null) return state === 'never' ? t(`${of}.neverRevised`) : t(`${of}.notRevised`);
  return days === 0 ? t(`${of}.revisedToday`) : days === 1 ? t(`${of}.revisedYesterday`) : t(`${of}.revisedAgo`, { count: days });
}

/** A surah under a finger; `info` is null when none of it is memorized. */
export function surahWords(surah: number, info: SunSurah | null, today: string): Pick<SunWords, 'title' | 'lines'> {
  return { title: surahName(surah), lines: info ? [revised(info), comes(info.next, today)] : [t('sun.notMemorized')] };
}

/** What is lit (ACT-54): the juz's, surah's or page's name, and its Last revised row's days, in the words a surah has. */
export function unitWords(cut: SunCut, unit: number, row: LastRevisedRow | null, byPage: ReadonlyMap<number, SunPage>, today: string): Pick<SunWords, 'title' | 'lines'> {
  const of: Of = cut === 'juz' ? 'sun.ofJuz' : 'sun';
  return {
    title: rowName({ view: cut, number: unit }),
    lines: row ? [revised(dated(row), of), comes(byPage.get(row.oldest.page)?.next ?? null, today, of)] : [t(`${of}.notMemorized`)],
  };
}

const dated = ({ oldest }: LastRevisedRow): Pick<SunSurah, 'days' | 'state'> => ({ days: oldest.state === 'dated' ? oldest.wait : null, state: oldest.state });

/** VoiceOver's, with its place: "Al-Kahf, revised 10 days ago, 18 of 114". */
export function unitValue(row: LastRevisedRow, late: boolean, place: { n: number; of: number }): string {
  return t('sun.place', { what: valueOf(spokenText(rowName(row)), dated(row), late, row.view === 'juz' ? 'sun.ofJuz' : 'sun').replace(/\.$/, ''), ...place });
}

// ── The middle ───────────────────────────────────────────────────────────

export interface SunRounds {
  /** "3.5", "28%". */
  text: string;
  /** Under the number, the longest phrase first. */
  units: MiddleUnit[];
  /** Under one time round. */
  first: boolean;
  /** The share of the round in hand. */
  share: number;
}

/** Which plural the number takes: the whole of it ("3.5" as 3), but more than 1 is never "time round". */
const plural = (n: number, text: string) => (text === '1' ? 1 : Math.max(2, Math.floor(n)));

/** The times round everything memorized: "3.5" "times round", "28%" "of the first round" before the first is done. */
export function sunRounds(n: number): SunRounds {
  if (n < 0.995) {
    return {
      text: formatPercentage(Math.round(n * 100)),
      // Widths over the type size, rounded up (sunWords.test measures them).
      units: [
        { text: t('sun.ofFirst'), em: 7.9 },
        { text: t('sun.ofFirstShort'), em: 4.7 },
      ],
      first: true,
      share: n,
    };
  }
  const western = n < 10 ? n.toFixed(1).replace(/\.0$/, '') : String(Math.floor(n));
  const count = plural(n, western);
  return {
    text: formatNumeral(western),
    units: [
      { text: t('sun.timesRound', { count }), em: 5.6 },
      { text: t('sun.rounds', { count }), em: 3.3 },
    ],
    first: false,
    share: n - Math.floor(n + 1e-6),
  };
}

/** The middle under a finger: "3.5 times round", "All you've memorized, since 31 August." */
export function roundsWords(n: number, since: string | null): Pick<SunWords, 'title' | 'lines'> {
  return { title: roundsTitle(n), lines: since ? [t('sun.roundsSince', { date: held(dayAndMonth(since)) })] : [] };
}

function roundsTitle(n: number): string {
  const { text, first } = sunRounds(n);
  if (first) return t('sun.firstTitle', { share: text });
  return t('sun.roundsTitle', { count: plural(n, text), rounds: text });
}

// ── VoiceOver ────────────────────────────────────────────────────────────

/** "Your Qur'an, 3.5 times round". */
export const sunLabel = (n: number | null): string => (n == null ? t('sun.label') : t('sun.labelRounds', { rounds: roundsTitle(n) }));

/** "Yusuf, 37 days, late", "Al-Kahf, revised 10 days ago". */
export function surahValue(s: SunSurah, late: boolean): string {
  return valueOf(spokenText(surahName(s.surah)), s, late);
}

function valueOf(name: string, { days, state }: Pick<SunSurah, 'days' | 'state'>, late: boolean, of: Of = 'sun'): string {
  const what = revised({ days, state }, of);
  if (!late) return t('sun.value', { surah: name, what });
  return days == null ? t(`${of}.valueNeverLate`, { surah: name, what: what.replace(/\.$/, '') }) : t(`${of}.valueLate`, { surah: name, days: t('sun.days', { count: days }) });
}
