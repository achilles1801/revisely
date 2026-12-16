// Pace's own page (ACT-63; Revisely Dev's one Activity tab; Majd, Dec 1 2026: "A: a question, answered on a clock: Chosen", with "i don't
// think edit schedule should be here and also “day” sits awkwardly with juz/page/surah and so “everything” becomes unclear what it's
// for"; ~/Documents/revisely-today-mocks/meaning-dec1/time-a.html). A question in a sentence, its coloured words what can be changed, and
// the answer on a clock. Under it what can be asked: a page, a surah, a juz, all they have; for a juz or surah, a strip to go to any.
// Nothing is changed for them by it, and nothing says fast or slow.

import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { formatNumber, t } from '../../i18n';
import type { TimeKind, TimeSources } from '../../lib/howLong/times';
import { TIME_KINDS } from '../../lib/howLong/times';
import { anyOf, answer, keptIn, opening, rates, things, type PacePlan, type Thing } from '../../lib/pace/answer';
import { periodOf, periods } from '../../lib/pace/periods';
import { clockWords, minutesWords, periodWords, rateRow, saidOf, shortTime, thingWords, title, under, type Slot } from '../../lib/pace/words';
import { surahName, type PartialPages } from '../../lib/passages';
import { useRevoFootprint } from '../../lib/revo/presence';
import { useTabBarFootprint } from '../../navigation/TabBar';
import { layoutV2, typeV2 } from '../../theme/v2';
import { BAR } from '../activity/pageParts';
import { ChromeText } from '../activity/ChromeText';
import { FindSheet, type FindItem } from '../activity/FindSheet';
import { ActionSheet } from '../v2/ActionSheet';
import { Tap } from '../v2/Tap';
import { PaceCalendar } from './PaceCalendar';
import { CLOCK_SIDES, PaceClock } from './PaceClock';
import { PaceStrip, STRIP_HEIGHT } from './PaceStrip';
import { Sentence } from './Sentence';

export interface PaceData {
  sources: TimeSources;
  today: string;
  /** The first day that counts (ACT-31). */
  from: string | null;
  /** The pages memorized: revising's parts are what they have of each. */
  memorized: readonly number[];
  /** The partly memorized pages and their memorized ayahs: a page two surahs share is a surah's only by them (MEM-24). */
  partial?: PartialPages;
  /** Their plan, for all they have; null with none. */
  plan: PacePlan | null;
  /** Time is counted by itself, or as the store app does (SET-9); false: only the timer counts. */
  counted: boolean;
  uid?: string | null;
}

/** What each account looked at last, while the app runs: it opens there again. */
const lastAsked = new Map<string, { kind: TimeKind; thing: Thing }>();

const KIND_WORDS: Record<TimeKind, 'pace.revising' | 'pace.reading' | 'pace.memorizing'> = { revise: 'pace.revising', read: 'pace.reading', memorize: 'pace.memorizing' };

export function PacePage({ sources, today, from, memorized, partial, plan, counted, uid, finding = false, onFound }: PaceData & { finding?: boolean; onFound?: () => void }) {
  const { palette } = useTheme();
  const all = useMemo(() => periods(today, from), [today, from]);
  const [periodKey, setPeriodKey] = useState('3m');
  const period = periodOf(all, periodKey);
  // Only what they do: a kind with no minutes in three months isn't offered.
  const kinds = useMemo(() => TIME_KINDS.filter((k) => anyOf(keptIn(sources, k, all[0], memorized, partial).days, k)), [sources, all, memorized, partial]);
  const last = uid ? lastAsked.get(uid) : undefined;
  const [kind, setKind] = useState<TimeKind>(last?.kind && kinds.includes(last.kind) ? last.kind : (kinds[0] ?? 'revise'));
  const shown = kinds.includes(kind) ? kind : (kinds[0] ?? 'revise');
  const kept = useMemo(() => keptIn(sources, shown, period, memorized, partial), [sources, shown, period, memorized, partial]);
  const can = useMemo(() => things(kept, plan), [kept, plan]);
  const [asked, setAsked] = useState<Thing | null>(last?.thing ?? null);
  const thing = useMemo(() => {
    if (asked && (asked.of === 'page' || (asked.of === 'all' && can.all) || (asked.of !== 'all' && memoHas(kept, asked)))) return asked;
    return opening(kept, plan, asked);
  }, [asked, can.all, kept, plan]);
  useEffect(() => {
    if (uid) lastAsked.set(uid, { kind: shown, thing });
  }, [uid, shown, thing]);
  const [rate, setRate] = useState(plan?.perDay ?? 1);
  const [sheet, setSheet] = useState<'period' | 'days' | 'rate' | 'thing' | null>(null);
  const a = useMemo(() => answer(kept, thing, plan), [kept, thing, plan]);

  const { width, height, fontScale } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const revo = useRevoFootprint();
  const page = height - top - BAR - useTabBarFootprint();
  const scale = Math.min(Math.max(1, fontScale), 1.4);
  const size = width >= 400 ? 30 : width >= 360 ? 27 : 24;
  const strip = thing.of === 'juz' || thing.of === 'surah';
  const words = (size * 1.22 * 2 + 23 * 2 + 6) * scale;
  const room = page - revo - 44 * scale - words - 48 * scale - (strip ? STRIP_HEIGHT : 0) - 24 - layoutV2.rowPad;
  const clock = Math.floor(Math.max(200, Math.min(width - 2 * CLOCK_SIDES, 400, room)));

  const ask = (next: Thing) => setAsked(next);
  const onSlot = (slot: Slot) => setSheet(slot);
  const items: FindItem[] = useMemo(
    () => [
      ...can.juz.map((n) => ({ of: 'juz' as const, n })),
      ...[...can.surah].sort((x, y) => x - y).map((n) => ({ of: 'surah' as const, n })),
    ].map(({ of, n }) => {
      const p = answer(kept, { of, n }, plan);
      const name = of === 'juz' ? t('common.juzN', { n: formatNumber(n) }) : surahName(n);
      return { of, number: n, name, value: shortTime(p), label: `${name}, ${minutesWords(saidOf(p))}` };
    }),
    [can, kept, plan],
  );

  if (kinds.length === 0) {
    return (
      <View style={styles.empty} testID="pace-page">
        <ChromeText style={[styles.emptyTitle, { color: palette.text, fontSize: size }]}>{t('pace.empty')}</ChromeText>
        <ChromeText style={[typeV2.body, styles.emptyLine, { color: palette.secondary }]} testID="pace-empty-line">
          {counted ? t('pace.emptyLine') : t('howLong.notCounted')}
        </ChromeText>
      </View>
    );
  }

  const chips: { key: string; label: string; on: boolean; thing: Thing | null }[] = [
    { key: 'page', label: t('pace.chipPage'), on: thing.of === 'page', thing: can.page ? { of: 'page' } : null },
    { key: 'surah', label: t('pace.chipSurah'), on: thing.of === 'surah', thing: can.surah.length ? pick(kept, plan, 'surah', thing) : null },
    { key: 'juz', label: t('pace.chipJuz'), on: thing.of === 'juz', thing: can.juz.length ? pick(kept, plan, 'juz', thing) : null },
    ...(can.all && plan ? [{ key: 'all', label: t('pace.chipAll', { count: plan.pages, n: formatNumber(plan.pages) }), on: thing.of === 'all', thing: { of: 'all' } as Thing }] : []),
  ];
  const minutes = a.minutes == null ? null : saidOf(a);
  return (
    <View style={[styles.page, { minHeight: page - layoutV2.rowPad }]} testID="pace-page">
      <View style={styles.kinds} accessibilityRole="tablist" accessibilityLabel={t('pace.kindsLabel')}>
        {kinds.map((k) => (
          <Tap
            key={k}
            onPress={() => setKind(k)}
            disabled={kinds.length === 1}
            accessibilityRole="tab"
            accessibilityState={{ selected: k === shown }}
            style={styles.kind}
            testID={`pace-kind-${k}`}
          >
            <ChromeText style={[typeV2.menu, styles.kindText, { color: k === shown ? palette.text : palette.secondary }]}>{t(KIND_WORDS[k])}</ChromeText>
          </Tap>
        ))}
      </View>
      <View style={[styles.words, { minHeight: words }]}>
        <Sentence title={title(shown, thing, a, plan)} under={under(thing, a, { period, today, plan, rate })} size={size} onSlot={onSlot} />
      </View>
      <View style={styles.clock}>
        <PaceClock size={clock} minutes={minutes} number={a.minutes == null ? null : clockWords(a)} label={minutes == null ? thingWords(thing, plan) : t('pace.clockLabel', { time: minutesWords(minutes) })} />
      </View>
      <View style={[styles.foot, { paddingBottom: revo }]}>
        <View style={styles.chips}>
          {chips.map((c) =>
            c.thing ? (
              <Tap
                key={c.key}
                onPress={() => c.thing && ask(c.thing)}
                accessibilityRole="button"
                accessibilityState={{ selected: c.on }}
                style={[styles.chip, c.on ? { backgroundColor: palette.text } : null]}
                testID={`pace-chip-${c.key}`}
              >
                <ChromeText style={[typeV2.button, { color: c.on ? palette.bg : palette.secondary }]} numberOfLines={1}>
                  {c.label}
                </ChromeText>
              </Tap>
            ) : null,
          )}
        </View>
        {strip ? (
          <PaceStrip
            cut={thing.of as 'juz' | 'surah'}
            n={(thing as { n: number }).n}
            timed={thing.of === 'juz' ? can.juz : can.surah}
            value={`${thingWords(thing, plan)}, ${minutes == null ? t('pace.nothing') : minutesWords(minutes)}`}
            onPick={(n) => ask({ of: thing.of as 'juz' | 'surah', n })}
          />
        ) : null}
      </View>
      <FindSheet visible={finding || sheet === 'thing'} items={items} onPick={({ of, number }) => ask({ of, n: number })} onClose={() => (sheet === 'thing' ? setSheet(null) : onFound?.())} />
      <ActionSheet
        visible={sheet === 'period'}
        onClose={() => setSheet(null)}
        title={t('pace.periodTitle')}
        actions={all.map((p) => {
          const n = answer(keptIn(sources, shown, p, memorized, partial), thing, plan).days.length;
          return { key: p.key, label: periodWords(p, today, true), detail: n ? t('pace.days', { count: n, n: formatNumber(n) }) : t('pace.nothing'), selected: p.key === period.key, onPress: () => setPeriodKey(p.key) };
        })}
        testID="pace-period-sheet"
      />
      {plan && a.minutes != null && thing.of === 'all' ? (
        <ActionSheet
          visible={sheet === 'rate'}
          onClose={() => setSheet(null)}
          title={t('pace.rateTitle')}
          message={t('pace.rateNote')}
          actions={rates(plan).map((r) => ({ key: `rate-${r}`, ...rateRow(plan, r, a.minutes as number), selected: r === rate, onPress: () => setRate(r) }))}
          testID="pace-rate-sheet"
        />
      ) : null}
      <PaceCalendar visible={sheet === 'days'} onClose={() => setSheet(null)} days={a.days} kind={shown} about={a.about} thing={thing.of === 'juz' || thing.of === 'surah' ? thingWords(thing, plan) : undefined} />
    </View>
  );
}

const memoHas = (kept: ReturnType<typeof keptIn>, thing: { of: 'juz' | 'surah'; n: number }): boolean => kept.parts[thing.of].has(thing.n);

/** The juz or surah a chip asks: the one asked already, its own, or the one it opens on. */
function pick(kept: ReturnType<typeof keptIn>, plan: PacePlan | null, of: 'juz' | 'surah', now: Thing): Thing {
  if (now.of === of) return now;
  const open = opening(kept, plan, null);
  if (open.of === of) return open;
  const first = [...kept.parts[of].keys()][0];
  return { of, n: first };
}

const styles = StyleSheet.create({
  page: { alignItems: 'stretch' },
  kinds: { flexDirection: 'row', justifyContent: 'center', columnGap: 22, flexWrap: 'wrap' },
  kind: { minHeight: 44, justifyContent: 'center' },
  kindText: { fontWeight: '600' },
  words: { paddingHorizontal: 18, justifyContent: 'flex-start' },
  clock: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  foot: { paddingTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4, paddingHorizontal: 10 },
  chip: { minHeight: 44, borderRadius: 22, paddingHorizontal: 11, justifyContent: 'center' },
  empty: { paddingHorizontal: 24, paddingTop: 24, alignItems: 'center' },
  emptyTitle: { fontWeight: '700', textAlign: 'center' },
  emptyLine: { textAlign: 'center', paddingTop: 8 },
});
