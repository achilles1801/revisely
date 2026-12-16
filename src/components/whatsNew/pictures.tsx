// The cards' pictures (the approved mocks, whats-new/png): a window onto the part of the screen each
// card is about, its far edge fading into the page. Drawn by the app's own pieces in the account's
// theme and accent: the Overview month is Activity's own CalendarMonth, the + sheet's marks are the
// day blocks' marks. Demo data only, named by surahs and juz (NAME-1). Decoration: hidden from
// VoiceOver (the card's words say it all), never touched, and gone past 1.6× text (WhatsNewScreen).
// The words in them are the app's own, which pictures.test.ts checks against the screens they show.

import React, { useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../v2/Text';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { typeV2 } from '../../theme/v2';
import type { WhatsNewPicture } from '../../lib/help/whatsNew';
import { weekStart } from '../../lib/activityHeatmap';
import { BlockMark, RevisedMark } from '../activity/BlockMark';
import { CalendarMonth, type CalendarData } from '../activity/CalendarMonth';
import { GapsSection } from '../activity/GapsSection';
import { MarkBlock } from '../reciteLive/MarkCard';
import { SmallPill } from '../reciteLive/MarkParts';
import { markFill } from '../reciteLive/markColours';
import { PAST_OPACITY } from '../reciteMemory/RememberedLayers';
import { useQuranWordsWhen } from '../reciteMemory/TakeRows';
import { arabicFullV2 } from '../../theme/v2';
import { strictOffered } from '../../lib/reciteCheck/settings';
import type { QuranWords } from '../../lib/recite/quranWords';
import type { Mark, MarkKind } from '../../lib/reciteLive/contract';
import DEMO_TAKE from '../../data/whatsNewTake.json';
import { forwardIcon } from '../../i18n/direction';
import { t } from '../../i18n';
import { drawnArabic } from '../../lib/recite/drawn';
import { Ring } from '../home/feed/TodayRing';

/**
 * The words the pictures show: the screens' own (AddToDaySheet's for today, the take summary's button), in the app's
 * language (pictures.test.ts).
 */
export function pictureWords() {
  const today = t('activity.add.today');
  return {
    addTitle: t('activity.addMenu.title', { day: today }),
    rows: [
      [t('activity.elsewhere.title'), t('activity.addMenu.revisedSubtitle', { Day: `${today.charAt(0).toUpperCase()}${today.slice(1)}` })],
      [t('activity.day.memorized'), t('activity.addMenu.memorizedSubtitle', { day: today })],
      [t('activity.add.note'), t('activity.addMenu.noteSubtitle')],
    ] as const,
  };
}

const FADE = 56;
const nop = () => undefined;

function Fade({ edge }: { edge: 'top' | 'bottom' }) {
  const { palette } = useTheme();
  const id = `fade${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View pointerEvents="none" style={[styles.fade, edge === 'bottom' ? { bottom: 0 } : { top: 0 }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={palette.bg} stopOpacity={edge === 'bottom' ? 0 : 1} />
            <Stop offset="1" stopColor={palette.bg} stopOpacity={edge === 'bottom' ? 1 : 0} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** The window: the screen's part from its top (`top`) or its foot (`bottom`), the other edge fading. */
function Window({ anchor, children, testID }: { anchor: 'top' | 'bottom'; children: React.ReactNode; testID: string }) {
  const { palette } = useTheme();
  return (
    <View
      style={[styles.window, { borderColor: palette.outline, backgroundColor: palette.bg }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
    >
      <View style={[StyleSheet.absoluteFill, { justifyContent: anchor === 'top' ? 'flex-start' : 'flex-end' }]}>{children}</View>
      <Fade edge={anchor === 'top' ? 'bottom' : 'top'} />
    </View>
  );
}

// ------------------------------------------------------------------ 1. Activity's Overview month

const MONTH = '2026-10';
const TODAY = '2026-10-29';
const day = (d: number) => `${MONTH}-${String(d).padStart(2, '0')}`;
const range = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);

/** A month of revision, mostly every day, with a few days memorized, read and noted. */
function demoMonth(): CalendarData {
  const days = range(1, 29).filter((d) => d !== 6 && d !== 20);
  return {
    revised: days.map((d) => {
      const start = 542 + ((d * 20) % 60);
      const assigned = range(start, 20);
      const done = d % 9 === 4 ? assigned.slice(0, 12) : assigned;
      return { day: day(d), pages: done, assigned, minutes: 30 + (d % 5) * 4, countsFor: day(d) };
    }),
    memorized: [5, 12, 19, 26, 29].map((d) => ({ day: day(d), pages: [562] })),
    read: [3, 10, 17, 24].map((d) => ({ day: day(d), pages: range(1, 2), minutes: 15 })),
    noteDays: new Set([8, 15, 22, 29].map(day)),
  };
}

function ActivityPicture() {
  return (
    <View style={styles.screen}>
      <CalendarMonth
        month={MONTH}
        week={weekStart(TODAY)}
        span="month"
        onSpan={nop}
        today={TODAY}
        picked={TODAY}
        data={demoMonth()}
        onStep={nop}
        onPick={nop}
        onOpen={nop}
      />
    </View>
  );
}

// ------------------------------------------------------------------ 2. The day's + sheet

function ElsewherePicture() {
  const { palette } = useTheme();
  const marks = [
    <RevisedMark key="r" fraction={0.9} done={false} />,
    <BlockMark key="m" kind="memorized" />,
    <BlockMark key="n" kind="notes" />,
  ];
  return (
    <View style={styles.fill}>
      {/* The day behind, dimmed, taking whatever room the sheet leaves. */}
      <View style={StyleSheet.absoluteFill}>
        <Day />
      </View>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.overlay }]} />
      <View style={[styles.sheet, { backgroundColor: palette.sheet }]}>
        <View style={[styles.handle, { backgroundColor: palette.handle }]} />
        <Text style={[typeV2.sheetTitle, styles.center, { color: palette.text }]} maxFontSizeMultiplier={1}>
          {pictureWords().addTitle}
        </Text>
        {pictureWords().rows.map(([title, sub], i, rows) => (
          <View
            key={title}
            style={[styles.addRow, i < rows.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.separator }]}
          >
            {marks[i]}
            <View style={styles.flex}>
              <Text style={[styles.rowTitle, { color: palette.text }]} maxFontSizeMultiplier={1}>
                {title}
              </Text>
              <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={1} numberOfLines={1}>
                {sub}
              </Text>
            </View>
            <Ionicons name={forwardIcon()} size={18} color={palette.secondary} />
          </View>
        ))}
      </View>
    </View>
  );
}

// ------------------------------------------------------------------ 3. A day after a reader sitting

const BARS = [6, 10, 14, 9, 16, 12, 18, 11, 7, 15, 19, 13, 8, 12, 17, 10, 14, 9, 16, 11, 6, 13, 18, 12, 9, 15];

/** Today in Activity after a reader sitting: its Memorized block with the sitting and its recording. */
function Day() {
  const { palette } = useTheme();
  const text = (style: object, children: React.ReactNode) => (
    <Text style={style} maxFontSizeMultiplier={1} numberOfLines={1}>
      {children}
    </Text>
  );
  return (
    <View style={styles.screen}>
      <View style={styles.dayHeader}>
        {text([typeV2.barTitle, styles.center, { color: palette.text }], 'Today')}
        {text([typeV2.meta, styles.center, { color: palette.secondary }], 'Tuesday 3 November')}
      </View>
      <View style={styles.block}>
        <View style={styles.markCol}>
          <BlockMark kind="memorized" />
          <View style={[styles.thread, { backgroundColor: palette.separator }]} />
        </View>
        <View style={styles.flex}>
          <View style={styles.blockHead}>
            {text([typeV2.name, styles.flex, { color: palette.text }], 'Memorized')}
            {text([typeV2.name, { color: palette.text }], '20 ayahs')}
          </View>
          {text([typeV2.meta, { color: palette.secondary }], 'Al-Mulk 1–20 · 25 min')}
          <View style={[styles.chip, { backgroundColor: palette.bubble }]}>
            {text([typeV2.meta, { color: palette.text }], 'Al-Mulk 21–26 finishes the page')}
          </View>
          <View style={styles.item}>
            <Ionicons name="stopwatch-outline" size={18} color={palette.secondary} />
            {text([typeV2.body, styles.flex, { color: palette.text }], 'Al-Mulk, ayahs 1–26')}
            {text([typeV2.meta, { color: palette.secondary }], '41 min')}
          </View>
          <View style={[styles.voice, { backgroundColor: palette.bubble }]}>
            <View style={[styles.play, { backgroundColor: palette.fill }]}>
              <Ionicons name="play" size={16} color={palette.text} />
            </View>
            <View style={styles.bars}>
              {BARS.map((h, i) => (
                <View key={i} style={[styles.bar, { height: h, backgroundColor: palette.secondary }]} />
              ))}
            </View>
            {text([typeV2.meta, { color: palette.secondary }], '4:30')}
          </View>
        </View>
      </View>
    </View>
  );
}

function AyahPicture() {
  return <Day />;
}

// ------------------------------------------------------------------ 4–6. Recite (the mistake detection release)

/**
 * Al-Mulk 1–2 as a take sees it, from the app's own word data (never Arabic typed here): three marks, one of each
 * colour, the line being recited and the word being said. Each mark is placed by its word's position in its ayah.
 */
const RECITE_AT = { sura: 67, from: 1, to: 2 };
const DEMO_MARKS: { ayah: number; position: number; kind: MarkKind }[] = [
  { ayah: 1, position: 3, kind: 'word' },
  { ayah: 2, position: 2, kind: 'harakat' },
  { ayah: 2, position: 6, kind: 'tajweed' },
];

/** A take's demo: Al-Mulk 1–2 in the mushaf's own lines, its three marks and the word being said. */
export interface DemoTake {
  lines: { w: number; text: string }[][];
  marks: Mark[];
  cursor: number;
}

/**
 * The demo take from the word data. The pictures read its copy, src/data/whatsNewTake.json, so the first card draws at
 * once (the word data loads in the background, 3 MB); pictures.test keeps the copy equal to this
 * (`UPDATE_WHATS_NEW_TAKE=1` writes it).
 */
export function demoTakeOf(words: QuranWords): DemoTake {
  const [first] = words.verseRange(RECITE_AT.sura, RECITE_AT.from);
  const [, end] = words.verseRange(RECITE_AT.sura, RECITE_AT.to);
  const marks: Mark[] = DEMO_MARKS.map(({ ayah, position, kind }) => {
    const [a, b] = words.verseRange(RECITE_AT.sura, ayah);
    const w = Math.min(b - 1, a + position - 1);
    return { id: `${w}:${kind}:demo`, w, ayah: [RECITE_AT.sura, ayah], kind, sure: 'clear', ...(kind === 'tajweed' ? { rule: 'ghunnah' as const } : {}) };
  });
  // The mushaf's own lines (the 1405 print), in order.
  const lines: { w: number; text: string }[][] = [];
  for (let w = first; w < end; w++) {
    const last = lines[lines.length - 1];
    const word = { w, text: words.uthmani(w) };
    if (last && words.lineOf(last[0].w) === words.lineOf(w)) last.push(word);
    else lines.push([word]);
  }
  return { lines, marks, cursor: end - 2 };
}

export const TAKE = DEMO_TAKE as DemoTake;
/** The marks the cards show: no tajweed note where Strict isn't offered (Majd, Nov 17 2026: Strict waits). */
export const demoMarks = (): Mark[] => (strictOffered() ? TAKE.marks : TAKE.marks.filter((m) => m.kind !== 'tajweed'));
export const textOf = (w: number) => TAKE.lines.flat().find((x) => x.w === w)?.text ?? '';

/**
 * The ayahs' lines, right to left, each mark on its word; `live`: the line being recited and the word being said. Each
 * mushaf line stays one line, made smaller to fit when the picture is narrower than it (a word never wraps alone).
 */
export function TakeLines({
  live,
  past,
  cursor = TAKE.cursor,
  marks = demoMarks(),
}: {
  live: boolean;
  past: boolean;
  /** The word being said (the take's own by default; the moment moves it; null: none yet). */
  cursor?: number | null;
  /** The marks shown (the take's, `demoMarks()`, by default; the moment lands them one by one). */
  marks?: Mark[];
}) {
  const { palette, isDark } = useTheme();
  const [room, setRoom] = useState(0);
  const [wide, setWide] = useState(0);
  const { lines } = TAKE;
  const markOf = new Map(marks.map((m) => [m.w, m]));
  const fill = (w: number) => {
    const m = markOf.get(w);
    if (m) return past ? { backgroundColor: markFill(palette, m), opacity: isDark ? PAST_OPACITY.dark : PAST_OPACITY.light } : { backgroundColor: markFill(palette, m) };
    return live && w === cursor ? { backgroundColor: palette.highlight } : null;
  };
  const scale = room > 0 && wide > room ? room / wide : 1;
  return (
    <View style={styles.takeRoom} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <View
        style={[styles.takeLines, scale < 1 && { transform: [{ scale }] }]}
        onLayout={(e) => setWide(e.nativeEvent.layout.width)}
      >
        {lines.map((line) => {
          const here = live && cursor != null && line.some((x) => x.w === cursor);
          return (
            <View key={line[0].w} style={[styles.takeLine, here && { backgroundColor: palette.highlightSoft }]}>
              {line.map(({ w, text }) => (
                <View key={w} style={[styles.takeWord, fill(w)]}>
                  <Text style={[arabicFullV2(19, 1), { color: palette.text }]} maxFontSizeMultiplier={1}>
                    {drawnArabic(text)}
                  </Text>
                </View>
              ))}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const noop = () => undefined;

/** A mark's card, as a tap on a highlight opens it: what it is, what was expected, and its buttons. */
function MarksPicture() {
  const { palette } = useTheme();
  const words = useQuranWordsWhen(true);
  if (!words) return null;
  const [a] = words.verseRange(RECITE_AT.sura, 2);
  const mark: Mark = { id: `${a + 1}:skipped:demo`, w: a + 1, ayah: [RECITE_AT.sura, 2], kind: 'skipped', sure: 'clear' };
  return (
    <View style={styles.screen}>
      <View style={[styles.markCard, { backgroundColor: palette.sheet, borderColor: palette.outline }]}>
        <MarkBlock mark={mark} words={words} onDismiss={noop} first />
        <View style={styles.markActions}>
          <SmallPill icon="volume-high-outline" label={t('reciteLive.card.hear')} onPress={noop} />
          <SmallPill icon="person-outline" label={t('reciteLive.card.yours')} onPress={noop} />
        </View>
      </View>
    </View>
  );
}

/** The page after the take: the mistakes kept on it, lighter. */
function AgainPicture() {
  return (
    <View style={styles.reciteScreen}>
      <TakeLines live={false} past />
    </View>
  );
}

/** Insights' Gaps over the same demo month as Activity's picture. */
function GapsPicture() {
  const month = demoMonth();
  return (
    <View style={styles.screen}>
      <GapsSection
        revised={month.revised.map((r) => ({ day: r.day, pages: r.pages }))}
        today={TODAY}
        window={30}
        inWords="in 30 days"
        lastWords="last 30 days"
        firstDay={day(1)}
        knownSince={day(1)}
      />
    </View>
  );
}

/** Home's ring with a memorizing goal (HOME-11): the revision outside, today's memorizing filling the inner ring. */
function MemorizingPicture() {
  const { palette } = useTheme();
  return (
    <View style={[styles.screen, styles.ringScreen]}>
      <Ring state={{ kind: 'partial', done: 6, total: 20 }} inner={{ kind: 'arc', fraction: 2 / 3 }} opens />
      <Text style={[typeV2.meta, styles.center, { color: palette.secondary }]} maxFontSizeMultiplier={1.4}>
        {t('activity.memorizing.goal.title')}
      </Text>
    </View>
  );
}

export function pictureFor(picture: WhatsNewPicture): React.ReactNode {
  switch (picture) {
    case 'activity':
      return (
        <Window anchor="top" testID="whats-new-picture-activity">
          <ActivityPicture />
        </Window>
      );
    case 'elsewhere':
      return (
        <Window anchor="bottom" testID="whats-new-picture-elsewhere">
          <ElsewherePicture />
        </Window>
      );
    case 'ayah':
      return (
        <Window anchor="top" testID="whats-new-picture-ayah">
          <AyahPicture />
        </Window>
      );
    case 'marks':
      return (
        <Window anchor="top" testID="whats-new-picture-marks">
          <MarksPicture />
        </Window>
      );
    case 'again':
      return (
        <Window anchor="bottom" testID="whats-new-picture-again">
          <AgainPicture />
        </Window>
      );
    case 'gaps':
      return (
        <Window anchor="top" testID="whats-new-picture-gaps">
          <GapsPicture />
        </Window>
      );
    case 'memorizing':
      return (
        <Window anchor="top" testID="whats-new-picture-memorizing">
          <MemorizingPicture />
        </Window>
      );
  }
}

const styles = StyleSheet.create({
  window: { flex: 1, minHeight: 150, borderRadius: 24, borderWidth: 1, overflow: 'hidden' },
  fade: { position: 'absolute', left: 0, right: 0, height: FADE },
  screen: { paddingHorizontal: 16, paddingTop: 14 },
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  fill: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 16, paddingBottom: 10 },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginTop: 8, marginBottom: 12 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowTitle: { fontSize: 16, lineHeight: 20, fontWeight: '600', letterSpacing: -0.3 },
  dayHeader: { paddingBottom: 14 },
  block: { flexDirection: 'row', gap: 12 },
  markCol: { alignItems: 'center' },
  thread: { width: 2, flex: 1, marginTop: 6, borderRadius: 1 },
  blockHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { alignSelf: 'flex-start', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, marginTop: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  voice: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 26, padding: 6, paddingRight: 16, marginTop: 12 },
  play: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  bars: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 3, overflow: 'hidden' },
  bar: { width: 3, borderRadius: 1.5 },
  reciteScreen: { paddingHorizontal: 12, paddingTop: 14, paddingBottom: 12 },
  takeRoom: { alignItems: 'center' },
  takeLines: { gap: 4 },
  takeLine: { flexDirection: 'row-reverse', justifyContent: 'center', flexWrap: 'nowrap', borderRadius: 8, paddingVertical: 2 },
  takeWord: { borderRadius: 6, paddingHorizontal: 3 },
  reciteBar: { marginTop: 14 },
  markCard: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingVertical: 14 },
  markActions: { flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  // In the middle of the window where it has room, from its top where it hasn't (small phones, larger text).
  ringScreen: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: 12, paddingVertical: 22 },
});
