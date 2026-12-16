// What Pace says (ACT-63; the strings: src/i18n/en/pace.ts). A sentence whose coloured words are what can be changed: the thing, the
// days it comes from, the period, the amount a day. Never anything of fast or slow.

import { dayMonth, formatNumber, formatNumeral, monthName, t } from '../../i18n';
import { saidMinutes, type TimeKind } from '../howLong/times';
import { timeLabels, timeWords } from '../howLong/words';
import { surahPages } from '../howLong/parts';
import { NBSP, surahName } from '../passages';
import { getPageCountForJuz } from '../quranData';
import { atRate, type Answer, type PacePlan, type Thing } from './answer';
import type { Period } from './periods';

/** A word of a sentence that can be changed, by what it changes. */
export type Slot = 'thing' | 'days' | 'period' | 'rate';
/** A line as it is drawn: plain words, and the coloured ones. */
export type Piece = { text: string; slot?: Slot };
export type Line = Piece[];

const held = (text: string) => text.split(' ').join(NBSP);
const MARK: Record<Slot, string> = { thing: '\u0001', days: '\u0002', period: '\u0003', rate: '\u0004' };
const SLOTS = Object.keys(MARK) as Slot[];
/** A slot's place in a sentence, filled when it is cut into pieces. */
const slot = (s: Slot) => MARK[s];

/** A sentence cut where its coloured words are. Plain words are one each, so a line breaks between any two of them. */
function pieces(sentence: string, words: Partial<Record<Slot, string>>): Line {
  const out: Line = [];
  for (const part of sentence.split(/([\u0001-\u0004])/)) {
    const s = SLOTS.find((x) => MARK[x] === part);
    if (s) out.push({ text: words[s] ?? '', slot: s });
    else for (const word of part.split(' ')) if (word !== '') out.push({ text: word });
  }
  return out;
}

/** The whole of it as one piece, for VoiceOver. */
export const spokenLine = (line: Line): string => line.map((p) => p.text.split(NBSP).join(' ')).join(' ').replace(/ ([.,])/g, '$1');

/** Minutes already said (saidOf), in words: "50 minutes", "1 hour 5 minutes". */
export function minutesWords(said: number): string {
  const [h, m] = [Math.floor(said / 60), said % 60];
  if (h === 0) return t('howLong.minutes', { count: m });
  const hours = t('howLong.hour', { count: h });
  return m === 0 ? hours : t('howLong.both', { hours, minutes: t('howLong.minutes', { count: m }) });
}

/**
 * The minutes that are said, and that the clock draws. One day's own is as it was kept; else to 5 minutes, and a division of three hours
 * or more to the hour: what it is made of is no finer.
 */
export function saidOf({ minutes, about, days }: Pick<Answer, 'minutes' | 'about'> & { days?: readonly unknown[] }): number {
  const m = minutes ?? 0;
  if (!about && days?.length === 1) return Math.max(1, Math.round(m));
  return saidMinutes(about && m >= 180 ? 60 * Math.round(m / 60) : m);
}

const day = (d: string) => {
  const [y, m, n] = d.split('-').map(Number);
  return new Date(y, m - 1, n);
};

export function thingWords(thing: Thing, plan: PacePlan | null): string {
  if (thing.of === 'page') return t('pace.aPage');
  if (thing.of === 'all') return t('pace.allPages', { count: plan?.pages ?? 0, n: formatNumber(plan?.pages ?? 0) });
  return thing.of === 'juz' ? t('common.juzN', { n: formatNumber(thing.n) }) : surahName(thing.n);
}

/** "the last 3 months", "this week", "November"; with its year when that isn't this one. `alone`: as a menu lists it. */
export function periodWords(p: Period, today: string, alone = false): string {
  if (p.key === '3m') return t(alone ? 'pace.period.months' : 'pace.in.months');
  if (p.key === 'week') return t(alone ? 'pace.period.week' : 'pace.in.week');
  if (p.key === 'lastWeek') return t(alone ? 'pace.period.lastWeek' : 'pace.in.lastWeek');
  const month = monthName(day(`${p.key}-01`));
  return p.key.slice(0, 4) === today.slice(0, 4) ? month : t('pace.monthOf', { month, year: formatNumeral(p.key.slice(0, 4)) });
}

const daysWords = (n: number) => t('pace.days', { count: n, n: formatNumber(n) });
const pagesOf = (n: number) => Math.max(1, Math.round(n));

/** The question and its answer: "Revising Juz 30" over "takes about 50 minutes". */
export function title(kind: TimeKind, thing: Thing, a: Answer, plan: PacePlan | null): Line[] {
  const words = { thing: held(thingWords(thing, plan)) };
  const once = a.days.length === 1 && thing.of !== 'all' && thing.of !== 'page';
  const o = { thing: slot('thing'), time: a.minutes == null ? '' : held(minutesWords(saidOf(a))) };
  const key = a.minutes == null ? 'none' : a.about ? (once ? 'tookAbout' : 'about') : once ? 'took' : 'takes';
  const sentence = kind === 'revise' ? t(`pace.revise.${key}`, o) : kind === 'read' ? t(`pace.read.${key}`, o) : t(`pace.memorize.${key}`, o);
  return sentence.split('\n').map((l) => pieces(l, words));
}

export interface Under {
  period: Period;
  today: string;
  plan: PacePlan | null;
  /** The amount a day looked at: theirs, or another. */
  rate: number;
}

/** Under it, where it comes from: "on 24 days in the last 3 months"; all of it, what it asks of a day. */
export function under(thing: Thing, a: Answer, o: Under): Line[] {
  const period = held(periodWords(o.period, o.today));
  if (thing.of === 'all' && a.minutes != null && o.plan) {
    const { aDay, days } = atRate(a.minutes, o.plan.pages, o.rate);
    const each = { time: held(timeWords(aDay)), count: days, n: formatNumber(days) };
    return [
      pieces(t('pace.atRate', { rate: slot('rate') }), { rate: held(t('pace.rate', { count: o.rate, n: formatNumber(o.rate) })) }),
      pieces(o.rate === o.plan.perDay ? t('pace.aDayFor', each) : t('pace.wouldBe', each), {}),
    ];
  }
  if (a.days.length === 0) return [pieces(t('pace.inPeriod', { period: slot('period') }), { period })];
  const days = a.days.length === 1 ? held(dayMonth(day(a.days[0].day))) : held(daysWords(a.days.length));
  const words = { days, period };
  const slots = { days: slot('days'), period: slot('period') };
  if (thing.of === 'page' || thing.of === 'all' || a.pages == null) return [pieces(t(a.days.length === 1 ? 'pace.onDay' : 'pace.onDays', slots), words)];
  const all = thing.of === 'juz' ? getPageCountForJuz(thing.n) : surahPages(thing.n);
  const some = (n: number, of: number) => ({ count: pagesOf(of), n: formatNumber(pagesOf(n)) });
  const where = pieces(t(a.days.length === 1 ? 'pace.onDay' : 'pace.onDays', slots), words);
  // Not known: under half of it was timed.
  if (a.minutes == null) return [pieces(t('pace.onlySome', some(a.pages.timed, a.pages.have)), {}), where];
  if (all >= 1 && pagesOf(a.pages.have) < pagesOf(all)) return [pieces(t('pace.someOf', some(a.pages.have, all)), {}), where];
  return [where];
}

/** The number in the clock: "50" over "minutes"; from an hour "1" "h" over "5" "min". */
export function clockWords(a: Pick<Answer, 'minutes' | 'about' | 'days'>): { hours: string | null; minutes: string | null; unit: string | null } {
  const said = saidOf(a);
  const [hours, m] = [Math.floor(said / 60), said % 60];
  if (hours === 0) return { hours: null, minutes: formatNumber(m), unit: t('pace.minutes', { count: m }) };
  return { hours: formatNumber(hours), minutes: m === 0 ? null : formatNumber(m), unit: null };
}

/** At 12, 3, 6 and 9: the hour's minutes, or the hours. */
export function faceLabels(full: 60 | 720 | 1440): string[] {
  if (full === 60) return [t('pace.faceMinutes', { n: formatNumber(60) }), ...[15, 30, 45].map((n) => formatNumber(n))];
  const h = full / 60;
  return [h, h / 4, h / 2, (3 * h) / 4].map((n) => t('pace.faceHours', { n: formatNumber(n) }));
}

/** A thing's time in two words, beside its name: "50 min", "1 h 5 min". */
export const shortTime = (a: Pick<Answer, 'minutes' | 'about'> & { days?: readonly unknown[] }): string => timeLabels(saidOf(a))[0];

/** Another amount, as its menu lists it: "Your 20 pages a day", "45 min a day, 30 days". */
export function rateRow(plan: PacePlan, rate: number, minutes: number): { label: string; detail: string } {
  const { aDay, days } = atRate(minutes, plan.pages, rate);
  const n = formatNumber(rate);
  return {
    label: rate === plan.perDay ? t('pace.yourRate', { count: rate, n }) : t('pace.rate', { count: rate, n }),
    detail: t('pace.rateDetail', { time: shortTime({ minutes: aDay, about: true }), days: daysWords(days) }),
  };
}

/** The calendar's foot: "3 hours revising in November". */
export function monthTotal(kind: TimeKind, minutes: number, month: string, thing?: string): string {
  const o = { time: minutesWords(minutes), month: monthName(day(`${month}-01`)), thing: thing ?? '' };
  if (thing) return kind === 'revise' ? t('pace.monthReviseThing', o) : kind === 'read' ? t('pace.monthReadThing', o) : t('pace.monthMemorizeThing', o);
  return kind === 'revise' ? t('pace.monthRevise', o) : kind === 'read' ? t('pace.monthRead', o) : t('pace.monthMemorize', o);
}
