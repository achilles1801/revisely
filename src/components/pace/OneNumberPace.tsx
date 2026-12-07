// Pace, "One number" (BEHAVIOUR.md ACT-65, Revisely Dev; one of the Pace versions in Settings › Testing). Majd, Dec 6 2026: "i rly just
// wanna how long it takes me to x on y thing in a simple manner". The way a map answers "how long to get there": what it's about in one
// pill (a page, a juz, a surah, all of it; the pill opens the magnifier), the time as one big number, and each way of doing it side by
// side with its own time, the one the number is of filled. One quiet line says what it comes from and opens those days. No clock, no
// periods, no sentence to read: the last three months, always.

import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { dayMonth, formatNumber, t } from '../../i18n';
import { chevron } from '../../i18n/direction';
import type { TimeKind } from '../../lib/howLong/times';
import { timeWords } from '../../lib/howLong/words';
import { atRate, type Thing } from '../../lib/pace/answer';
import { askOf, bigTime, oneNumber } from '../../lib/pace/oneNumber';
import { minutesWords, saidOf, shortTime, spokenLine, thingWords, title } from '../../lib/pace/words';
import { getPageCountForJuz } from '../../lib/quranData';
import { surahPages } from '../../lib/howLong/parts';
import { surahName } from '../../lib/passages';
import { useRevoFootprint } from '../../lib/revo/presence';
import { useTabBarFootprint } from '../../navigation/TabBar';
import { layoutV2, typeV2 } from '../../theme/v2';
import { BAR } from '../activity/pageParts';
import { ChromeText } from '../activity/ChromeText';
import { FindSheet, type FindExtra, type FindItem } from '../activity/FindSheet';
import { shrinkToFit } from '../v2/shrinkToFit';
import { Tap } from '../v2/Tap';
import { PaceCalendar } from './PaceCalendar';
import type { PaceData } from './PacePage';

/** What each account looked at last, while the app runs: it opens there again. */
const lastAsked = new Map<string, { kind: TimeKind; thing: Thing }>();

const KIND_WORDS: Record<TimeKind, 'pace.revising' | 'pace.reading' | 'pace.memorizing'> = { revise: 'pace.revising', read: 'pace.reading', memorize: 'pace.memorizing' };

const day = (d: string) => {
  const [y, m, n] = d.split('-').map(Number);
  return new Date(y, m - 1, n);
};
const whole = (n: number) => Math.max(1, Math.round(n));

export function OneNumberPace({ sources, today, from, memorized, plan, counted, uid, finding = false, onFound }: PaceData & { finding?: boolean; onFound?: () => void }) {
  const { palette } = useTheme();
  const last = uid ? lastAsked.get(uid) : undefined;
  const [asked, setAsked] = useState<{ kind: TimeKind | null; thing: Thing | null }>({ kind: last?.kind ?? null, thing: last?.thing ?? null });
  const [sheet, setSheet] = useState<'find' | 'days' | null>(null);
  const view = useMemo(() => oneNumber({ sources, today, from, memorized, plan }, asked), [sources, today, from, memorized, plan, asked]);
  const { kind, thing, answer: a, ways, can, places, kept } = view;
  useEffect(() => {
    if (uid && ways.length) lastAsked.set(uid, { kind, thing });
  }, [uid, ways.length, kind, thing]);

  const { width, height, fontScale } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const revo = useRevoFootprint();
  const page = height - top - BAR - useTabBarFootprint();
  const big = width >= 400 ? 88 : width >= 360 ? 78 : 66;

  const items: FindItem[] = useMemo(
    () =>
      [...places.juz.map((n) => ({ of: 'juz' as const, n })), ...places.surah.map((n) => ({ of: 'surah' as const, n }))].map(({ of, n }) => {
        const p = askOf(kept, { of, n }, plan);
        const name = of === 'juz' ? t('common.juzN', { n: formatNumber(n) }) : surahName(n);
        const value = p.minutes == null ? t('pace.one.notTimed') : shortTime(p);
        return { of, number: n, name, value, label: `${name}, ${p.minutes == null ? value : minutesWords(saidOf(p))}` };
      }),
    [places, kept, plan],
  );
  const extra: FindExtra[] = useMemo(() => {
    const out: FindExtra[] = [];
    const add = (key: string, th: Thing, name: string) => {
      const p = askOf(kept, th, plan);
      const value = p.minutes == null ? t('pace.one.notTimed') : shortTime(p);
      out.push({ key, name, value, label: `${name}, ${p.minutes == null ? value : minutesWords(saidOf(p))}`, onPress: () => setAsked((s) => ({ ...s, thing: th })) });
    };
    if (can.page) add('page', { of: 'page' }, t('pace.chipPage'));
    if (can.all && plan) add('all', { of: 'all' }, t('pace.chipAll', { count: plan.pages, n: formatNumber(plan.pages) }));
    return out;
  }, [can, kept, plan]);

  if (ways.length === 0) {
    return (
      <View style={styles.empty} testID="pace-page">
        <ChromeText style={[styles.emptyTitle, { color: palette.text }]}>{t('pace.empty')}</ChromeText>
        <ChromeText style={[typeV2.body, styles.emptyLine, { color: palette.secondary }]} testID="pace-empty-line">
          {counted ? t('pace.emptyLine') : t('howLong.notCounted')}
        </ChromeText>
      </View>
    );
  }

  const pill = thing.of === 'page' ? t('pace.chipPage') : thing.of === 'all' && plan ? t('pace.chipAll', { count: plan.pages, n: formatNumber(plan.pages) }) : thingWords(thing, plan);
  const said = a.minutes == null ? null : saidOf(a);
  const once = a.days.length === 1 && (thing.of === 'juz' || thing.of === 'surah');
  const over = said == null ? null : a.spread ? t('pace.one.about') : a.about ? (once ? t('pace.one.tookAbout') : t('pace.one.about')) : once ? t('pace.one.took') : null;
  const spoken = spokenLine(title(kind, thing, a, plan).flat());

  // The one line under it: how much of it the time is of (a juz or surah not all theirs), then the days; all of it, what a day of theirs takes.
  const lines: string[] = [];
  if (thing.of === 'all' && plan && a.minutes != null) {
    lines.push(t('pace.one.yourDay', { count: plan.perDay, n: formatNumber(plan.perDay), time: timeWords(atRate(a.minutes, plan.pages, plan.perDay).aDay) }));
  }
  if ((thing.of === 'juz' || thing.of === 'surah') && a.pages) {
    const all = thing.of === 'juz' ? getPageCountForJuz(thing.n) : surahPages(thing.n);
    if (a.spread) {
      // "of its" while they have all of it; "of your" when they have only some of it.
      const o = { count: whole(a.pages.have), n: formatNumber(whole(a.pages.timed)) };
      lines.push(whole(a.pages.have) < whole(all) ? t('pace.one.fromYours', o) : t('pace.one.fromSome', o));
    }
    else if (a.minutes == null) {
      lines.push(a.pages.timed <= 0 ? t('pace.one.noneTimed', { count: whole(a.pages.have), n: formatNumber(whole(a.pages.have)) }) : t('pace.onlySome', { count: whole(a.pages.have), n: formatNumber(whole(a.pages.timed)) }));
    }
    else if (all >= 1 && whole(a.pages.have) < whole(all)) lines.push(t('pace.someOf', { count: whole(all), n: formatNumber(whole(a.pages.have)) }));
  }
  const daysLine = a.days.length === 0 ? null : a.days.length === 1 ? t('pace.one.day', { day: dayMonth(day(a.days[0].day)) }) : t('pace.one.days', { count: a.days.length, n: formatNumber(a.days.length) });

  return (
    <View style={[styles.page, { minHeight: page - layoutV2.rowPad, paddingBottom: revo }]} testID="pace-page">
      <View style={styles.top}>
        <Tap
          onPress={() => setSheet('find')}
          accessibilityRole="button"
          accessibilityLabel={t('pace.one.pickLabel', { thing: pill })}
          accessibilityHint={t('pace.thingHint')}
          style={[styles.pill, { backgroundColor: palette.fill }]}
          testID="pace-one-pick"
        >
          <ChromeText style={[typeV2.name, { color: palette.text }]} numberOfLines={1}>
            {pill}
          </ChromeText>
          <Ionicons name="chevron-down" size={16} color={palette.secondary} />
        </Tap>
      </View>

      <View style={styles.middle} accessible accessibilityLabel={said == null ? (lines[0] ?? spoken) : a.spread ? `${spoken}, ${lines[lines.length - 1]}` : spoken} testID="pace-one-answer">
        {over ? (
          <ChromeText style={[typeV2.menu, styles.center, { color: palette.secondary }]} testID="pace-one-over">
            {over}
          </ChromeText>
        ) : null}
        {said == null ? (
          <ChromeText style={[styles.dash, styles.center, { color: palette.secondary }]} testID="pace-one-unknown">
            {'–' /* i18n-ignore (a dash, not words) */}
          </ChromeText>
        ) : (
          <ChromeText {...shrinkToFit([styles.center, { color: palette.text }])} numberOfLines={1} minimumFontScale={0.6} maxFontSizeMultiplier={1.15} testID="pace-one-number">
            {bigTime(said).map((p, i) => (
              <React.Fragment key={i}>
                {i > 0 ? ' ' : ''}
                {/* Centred too: ChromeText starts every text at the start edge, and on iOS a piece's own alignment wins over its line's. */}
                <ChromeText style={[styles.number, styles.center, typeV2.numeral, { fontSize: big, lineHeight: big * 1.1 }]}>{formatNumber(p.n)}</ChromeText>
                <ChromeText style={[styles.unit, styles.center, { fontSize: big * 0.36, color: palette.secondary }]}>{` ${t(p.unit === 'h' ? 'pace.hoursShort' : 'pace.minutesShort')}`}</ChromeText>
              </React.Fragment>
            ))}
          </ChromeText>
        )}
        {lines.map((l) => (
          <ChromeText key={l} style={[typeV2.body, styles.center, styles.line, { color: palette.secondary }]}>
            {l}
          </ChromeText>
        ))}
      </View>

      <View style={styles.foot}>
        <View style={styles.ways} accessibilityRole="tablist" accessibilityLabel={t('pace.kindsLabel')}>
          {ways.map((w) => {
            const on = w.kind === kind;
            const time = !w.can || w.answer.minutes == null ? t('pace.one.notTimed') : shortTime(w.answer);
            const spokenTime = !w.can || w.answer.minutes == null ? time : minutesWords(saidOf(w.answer));
            return (
              <Tap
                key={w.kind}
                onPress={() => setAsked((s) => ({ ...s, kind: w.kind }))}
                disabled={ways.length === 1}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t('pace.one.wayLabel', { kind: t(KIND_WORDS[w.kind]), time: spokenTime })}
                style={[styles.way, on ? { backgroundColor: palette.text } : { backgroundColor: palette.fill }]}
                testID={`pace-one-way-${w.kind}`}
              >
                <ChromeText style={[typeV2.meta, styles.center, { color: on ? palette.bg : palette.secondary }]} numberOfLines={1}>
                  {t(KIND_WORDS[w.kind])}
                </ChromeText>
                <ChromeText style={[typeV2.button, typeV2.numeral, styles.center, { color: on ? palette.bg : palette.text }]} numberOfLines={1}>
                  {time}
                </ChromeText>
              </Tap>
            );
          })}
        </View>
        {daysLine ? (
          <Tap onPress={() => setSheet('days')} accessibilityRole="button" accessibilityHint={t('pace.daysHint')} style={styles.daysTap} testID="pace-one-days">
            <ChromeText style={[typeV2.meta, styles.center, { color: palette.secondary }]}>{`${daysLine} ${chevron()}`}</ChromeText>
          </Tap>
        ) : null}
      </View>

      <FindSheet
        visible={finding || sheet === 'find'}
        items={items}
        extra={extra}
        onPick={({ of, number }) => setAsked((s) => ({ ...s, thing: { of, n: number } }))}
        onClose={() => (sheet === 'find' ? setSheet(null) : onFound?.())}
      />
      <PaceCalendar visible={sheet === 'days'} onClose={() => setSheet(null)} days={a.days} kind={kind} about={a.about} thing={thing.of === 'juz' || thing.of === 'surah' ? thingWords(thing, plan) : undefined} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'stretch', paddingHorizontal: 16 },
  top: { alignItems: 'center', paddingTop: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, borderRadius: 22, paddingHorizontal: 18, maxWidth: '100%' },
  middle: { flexGrow: 1, justifyContent: 'center', paddingVertical: 16 },
  center: { textAlign: 'center' },
  number: { fontWeight: '700', letterSpacing: -1 },
  unit: { fontWeight: '600' },
  dash: { fontSize: 64, lineHeight: 72, fontWeight: '300' },
  line: { paddingTop: 6 },
  foot: { gap: 4 },
  ways: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  way: { minHeight: 56, minWidth: 104, flexGrow: 1, flexBasis: 0, maxWidth: 200, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, justifyContent: 'center', gap: 2 },
  daysTap: { minHeight: 44, justifyContent: 'center' },
  empty: { paddingHorizontal: 24, paddingTop: 24, alignItems: 'center' },
  emptyTitle: { ...typeV2.title, textAlign: 'center' },
  emptyLine: { textAlign: 'center', paddingTop: 8 },
});
