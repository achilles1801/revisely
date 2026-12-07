// Pace, "One number" (BEHAVIOUR.md ACT-65, Revisely Dev; one of the Pace versions in Settings › Testing). Majd, Dec 6 2026: "i rly just
// wanna how long it takes me to x on y thing in a simple manner". The way a map answers "how long to get there": what it's about in one
// pill (a page, a juz, a surah, all of it; the pill opens the magnifier), the time as one big number, and each way of doing it side by
// side with its own time, the one the number is of filled. No clock, no periods, no sentence to read. Majd, Dec 7 2026, picking it: all
// time, always ("shouldn't it just be all time always?"), so no line of days or dates under it; one screen, nothing to scroll ("let's
// remove the scrolling bar on there"); and a time spread from some pages says what it is for and what it comes from in two short lines
// ("i dont rly get the '8 of its 21 pages' line").

import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { formatNumber, t } from '../../i18n';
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
import type { PaceData } from './PacePage';

/** What each account looked at last, while the app runs: it opens there again. */
const lastAsked = new Map<string, { kind: TimeKind; thing: Thing }>();

const KIND_WORDS: Record<TimeKind, 'pace.revising' | 'pace.reading' | 'pace.memorizing'> = { revise: 'pace.revising', read: 'pace.reading', memorize: 'pace.memorizing' };

const whole = (n: number) => Math.max(1, Math.round(n));

export function OneNumberPace({ sources, today, from, memorized, partial, plan, counted, uid, finding = false, onFound }: PaceData & { finding?: boolean; onFound?: () => void }) {
  const { palette } = useTheme();
  const last = uid ? lastAsked.get(uid) : undefined;
  const [asked, setAsked] = useState<{ kind: TimeKind | null; thing: Thing | null }>({ kind: last?.kind ?? null, thing: last?.thing ?? null });
  const [sheet, setSheet] = useState<'find' | null>(null);
  const view = useMemo(() => oneNumber({ sources, today, from, memorized, plan, partial }, asked), [sources, today, from, memorized, plan, partial, asked]);
  const { kind, thing, answer: a, ways, can, places, kept } = view;
  useEffect(() => {
    if (uid && ways.length) lastAsked.set(uid, { kind, thing });
  }, [uid, ways.length, kind, thing]);

  const { width, height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const revo = useRevoFootprint();
  // The screen under the bar, less what the page's scroll view leaves at its foot (the tab bar, Revo's button, a row's gap: ActivitySection),
  // and a point for rounding: exactly one screen, so nothing scrolls.
  const page = height - top - BAR - useTabBarFootprint() - revo - layoutV2.rowPad - 1;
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

  // The lines under it. All of it: what a day of theirs takes. A juz or surah: what the time is for when it isn't plainly all of it (theirs
  // only in part, or spread from some of its pages), and then, quieter, what it was spread from.
  const lines: { text: string; quiet?: boolean }[] = [];
  if (thing.of === 'all' && plan && a.minutes != null) {
    lines.push({ text: t('pace.one.yourDay', { count: plan.perDay, n: formatNumber(plan.perDay), time: timeWords(atRate(a.minutes, plan.pages, plan.perDay).aDay) }) });
  }
  if ((thing.of === 'juz' || thing.of === 'surah') && a.pages) {
    const all = thing.of === 'juz' ? getPageCountForJuz(thing.n) : surahPages(thing.n);
    const have = whole(a.pages.have);
    // "for your 10 pages of it" when they have only some of it; "for all 21 pages" when the time is spread over the whole of it.
    const forOf = { count: have, n: formatNumber(have) };
    const partly = all >= 1 && have < whole(all);
    if (a.spread) {
      lines.push({ text: partly ? t('pace.one.forYours', forOf) : t('pace.one.forAll', forOf) });
      lines.push({ text: t('pace.one.basedOn', { count: whole(a.pages.timed), n: formatNumber(whole(a.pages.timed)) }), quiet: true });
    }
    else if (a.minutes == null) {
      lines.push({ text: a.pages.timed <= 0 ? t('pace.one.noneTimed', { count: have, n: formatNumber(have) }) : t('pace.onlySome', { count: have, n: formatNumber(whole(a.pages.timed)) }) });
    }
    else if (partly) lines.push({ text: t('pace.one.forYours', forOf) });
  }

  return (
    <View style={[styles.page, { minHeight: page }]} testID="pace-page">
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

      <View style={styles.middle} accessible accessibilityLabel={said == null ? (lines[0]?.text ?? spoken) : [spoken, ...lines.map((l) => l.text)].join(', ')} testID="pace-one-answer">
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
        {lines.map((l, i) => (
          <ChromeText key={l.text} style={[l.quiet ? typeV2.meta : typeV2.body, styles.center, i === 0 ? styles.line : styles.after, { color: palette.secondary }]} testID={l.quiet ? 'pace-one-from' : `pace-one-line-${i}`}>
            {l.text}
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
      </View>

      <FindSheet
        visible={finding || sheet === 'find'}
        items={items}
        extra={extra}
        onPick={({ of, number }) => setAsked((s) => ({ ...s, thing: { of, n: number } }))}
        onClose={() => (sheet === 'find' ? setSheet(null) : onFound?.())}
      />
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
  after: { paddingTop: 2 },
  foot: { paddingBottom: 8 },
  ways: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  way: { minHeight: 56, minWidth: 104, flexGrow: 1, flexBasis: 0, maxWidth: 200, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, justifyContent: 'center', gap: 2 },
  empty: { paddingHorizontal: 24, paddingTop: 24, alignItems: 'center' },
  emptyTitle: { ...typeV2.title, textAlign: 'center' },
  emptyLine: { textAlign: 'center', paddingTop: 8 },
});
