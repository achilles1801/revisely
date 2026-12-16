// Memorizing on Home's ring (HOME-11, Revisely Dev): the inner ring, and under the revision's lines the place, today against the
// goal, Memorize beside the revision's button, Timeline, and the hadith (HOME-14). Drawn only with a goal; without one none of this is
// there.

import React from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../v2/Text';
import { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { currentLanguage, t } from '../../i18n';
import { forwardIcon } from '../../i18n/direction';
import type { InnerRing, MemorizingToday } from '../../lib/memorizing/today';
import { NBSP } from '../../lib/todayLines';
import { SEAL_GOLD } from '../../theme/seal';
import { typeV2 } from '../../theme/v2';
import { AyahArabic } from '../home/feed/AyahArabic';
import { FirstWords } from '../v2/FirstWords';
import { PillButton } from '../v2/PillButton';
import { Tap } from '../v2/Tap';

/** The lines under the ring grow as the revision's do (TodayRing). */
const LINES_MAX_SCALE = 1.6;
/** Past this text size the memorizing card's button goes under its words (as Settings' rows, `useSettingsStacked`). */
const STACK_AT = 1.35;
/** The inner ring: its stroke, and how far its middle is from the ring's edge (the outer's stroke, a gap, half its own). */
export const INNER_STROKE = 8;
export const INNER_INSET = 9 + 6 + INNER_STROKE / 2;

/** A day worked on with nothing marked: a line along the track's middle. */
const LINE_STROKE = 2.6;

/** The inner circle, inside the ring's own drawing. Filled in ink, the revision's in the accent: two rings, never one colour. */
/** The inner ring (HOME-11): Home's at its size; a smaller ring (the day card's) gives its own inset and stroke. */
export function InnerCircle({ size, state, inset = INNER_INSET, stroke = INNER_STROKE }: { size: number; state: InnerRing; inset?: number; stroke?: number }) {
  const { palette } = useTheme();
  const mid = size / 2;
  const r = mid - inset;
  const c = 2 * Math.PI * r;
  const at = { cx: mid, cy: mid, r, fill: 'none' } as const;
  if (state.kind === 'rest') {
    return <Circle {...at} stroke={palette.secondary} strokeWidth={3} strokeDasharray="0.1 9" strokeLinecap="round" testID="today-inner-rest" />;
  }
  return (
    <>
      <Circle {...at} stroke={palette.track} strokeWidth={stroke} testID="today-inner-track" />
      {state.kind === 'arc' || state.kind === 'line' ? (
        <Circle
          {...at}
          stroke={palette.text}
          strokeWidth={state.kind === 'arc' ? stroke : Math.min(stroke, LINE_STROKE)}
          strokeDasharray={`${c * state.fraction} ${c}`}
          // A round end only while there is one to see.
          strokeLinecap={state.fraction < 1 ? 'round' : 'butt'}
          transform={`rotate(-90 ${mid} ${mid})`}
          testID={`today-inner-${state.kind}`}
        />
      ) : null}
    </>
  );
}

/** The place and today's words, read together by VoiceOver (the ring is a picture, HOME-10). */
export function MemorizingLines({ memorizing }: { memorizing: MemorizingToday }) {
  const { palette } = useTheme();
  return (
    <View style={styles.lines} accessible accessibilityLabel={memorizing.spoken} testID="memorizing-lines">
      <View style={styles.place}>
        <View style={[styles.glyph, { borderColor: palette.text }]} />
        {/* Whole: it wraps rather than shrinks, a page's place being what they came for. */}
        <Text style={[typeV2.name, styles.center, styles.shrink, { color: palette.text }]} maxFontSizeMultiplier={LINES_MAX_SCALE} testID="memorizing-place">
          {memorizing.place}
        </Text>
      </View>
      <Text style={[typeV2.meta, styles.center, { color: palette.secondary }]} maxFontSizeMultiplier={LINES_MAX_SCALE} testID="memorizing-status">
        {memorizing.status}
      </Text>
      {memorizing.words ? <FirstWords words={memorizing.words} style={styles.centred} testID="memorizing-words" /> : null}
    </View>
  );
}

/** The revision's button and Memorize, side by side, one under the other where they don't fit. */
export function TodayButtons({ revision, memorizing, onMemorize }: { revision: React.ReactNode; memorizing: MemorizingToday; onMemorize: (page: number) => void }) {
  return (
    <View style={styles.buttons} testID="today-buttons">
      {revision}
      <PillButton
        title={memorizing.button}
        variant="outline"
        onPress={() => onMemorize(memorizing.page)}
        accessibilityLabel={`${memorizing.button}, ${memorizing.spoken}`}
        style={styles.memorize}
        testID="today-memorize"
      />
    </View>
  );
}

export function TimelineLink({ onPress }: { onPress: () => void }) {
  const { palette } = useTheme();
  return (
    <Tap onPress={onPress} accessibilityRole="button" style={styles.timeline} testID="today-timeline">
      <Text style={[typeV2.name, { color: palette.link }]} maxFontSizeMultiplier={LINES_MAX_SCALE}>
        {t('home.memorizing.timeline')}
        {NBSP}
        <Ionicons name={forwardIcon()} size={13} color={palette.link} allowFontScaling />
      </Text>
    </Tap>
  );
}

/**
 * "Choose a surah" (SEAL-9, Revisely Dev's Your surahs): under Memorize while none is chosen, to Your surahs' What's next, where a card
 * makes one the surah he is memorizing.
 */
export function ChooseSurahLink({ onPress }: { onPress: () => void }) {
  const { palette } = useTheme();
  return (
    <Tap onPress={onPress} accessibilityRole="button" style={styles.timeline} testID="today-choose-surah">
      <Text style={[typeV2.name, { color: palette.link }]} maxFontSizeMultiplier={LINES_MAX_SCALE}>
        {t('home.memorizing.chooseSurah')}
        {NBSP}
        <Ionicons name={forwardIcon()} size={13} color={palette.link} allowFontScaling />
      </Text>
    </Tap>
  );
}

/** The surah he is memorizing, on Home (SEAL-9): what it is and how far along, at a glance. */
export interface ActiveSurahOnHome {
  /** The surah (its number), for a version of the card that writes its name its own way (Settings › Testing, HOME-17). */
  surah?: number;
  /** "Memorizing Al-Isra". */
  name: string;
  /** "7 of 111 ayahs · 104 left". */
  progress: string;
  /** 0 to 1; null: no bar (the card with no surah chosen). */
  fraction: number | null;
  /**
   * Today's memorizing goal in a few words, under the bar (HOME-16; Majd, Dec 7 2026): "Today's goal: 20 minutes · 2 days in a row".
   * Memorizing lives in this card alone: nothing of it under the ring. Absent: no such line.
   */
  goal?: string | null;
  /** The button's words, when they aren't Continue (on a break: "I'm back"). */
  button?: string | null;
  /** Your surahs, where it is tracked. */
  onOpen: () => void;
  /** The memorizing page where he stopped ("You stopped here", MEM-16). */
  onContinue: () => void;
}

/**
 * The memorize card (SEAL-9; Majd, Dec 4 2026: "i just want it to be clear what my active surah i'm memorizing is and it's easy to switch
 * and track"): its name, how far along and a thin gold bar, which open Your surahs (where Switch lives), and Continue, to the page where
 * he stopped (Dec 5: "i dont think the button should be "switch" cuz thats not what users are most likely gonna do").
 */
export function ActiveSurahLine({ active, style }: { active: ActiveSurahOnHome; style?: StyleProp<ViewStyle> }) {
  const { palette } = useTheme();
  // At large text the button goes under the words, as Settings' rows do (SET-6): beside them a surah's name ("Al-Muddaththir") was
  // wider than its room on an SE.
  const stacked = useWindowDimensions().fontScale > STACK_AT;
  return (
    <View style={[styles.active, stacked && styles.activeStacked, { backgroundColor: palette.fill }, style]} testID="today-active-surah">
      <Tap
        onPress={active.onOpen}
        accessibilityRole="button"
        accessibilityLabel={[active.name, active.progress, active.goal].filter(Boolean).join(', ')}
        style={styles.activeWords}
      >
        <Text style={[typeV2.name, { color: palette.text }]} maxFontSizeMultiplier={LINES_MAX_SCALE} testID="today-active-name">
          {active.name}
        </Text>
        <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={LINES_MAX_SCALE} testID="today-active-progress">
          {active.progress}
        </Text>
        {active.fraction != null ? (
          <View style={[styles.bar, { backgroundColor: palette.separator }]}>
            <View style={[styles.barFill, { width: `${Math.round(Math.max(0, Math.min(1, active.fraction)) * 100)}%`, backgroundColor: SEAL_GOLD.mid }]} />
          </View>
        ) : null}
        {active.goal ? (
          <Text style={[typeV2.meta, styles.goal, { color: palette.secondary }]} maxFontSizeMultiplier={LINES_MAX_SCALE} testID="today-active-goal">
            {active.goal}
          </Text>
        ) : null}
      </Tap>
      <Tap onPress={active.onContinue} accessibilityRole="button" hitSlop={8} style={[styles.continue, stacked && styles.continueStacked, { backgroundColor: palette.primary }]} testID="today-active-continue">
        <Text style={[typeV2.name, { color: palette.onPrimary }]} maxFontSizeMultiplier={LINES_MAX_SCALE}>
          {active.button ?? t('surahSets.continueShort')}
        </Text>
      </Tap>
    </View>
  );
}

/** The hadith's Arabic, as large as today's ayah on Home. */
const HADITH_ARABIC = 16;
/**
 * Its sides, inside the ring's body (24 pt). Up to the phone's largest text but for the accessibility sizes it has today's ayah's
 * column (HomeAyah's SIDE), clear of Revo's button where an SE shows it at rest. Past that nearly the whole width: "continuously,"
 * is then whole on a line at the largest text, on an SE with its display zoomed (320 pt) too.
 */
const HADITH_SIDE = { usual: 72 - 24, large: 14 - 24 };

/**
 * The hadith on small, steady deeds (HOME-14), last under the store app's ring, and in Revisely Dev in the goal's sheet and on the end
 * card (HOME-15): whole at any text size (no cap, no line limit), the Arabic in
 * Arabic's own font and room, the English as text. One element to VoiceOver, read in its own language.
 */
export function MemorizingHadith({ inline = false }: { inline?: boolean } = {}) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  // In a sheet or on the end card (HOME-15) it has the width it is given.
  const side = inline ? 0 : fontScale <= 1.36 ? HADITH_SIDE.usual : HADITH_SIDE.large;
  const arabic = currentLanguage() === 'ar';
  const words = t('home.memorizing.hadith');
  const reference = t('home.memorizing.hadithRef');
  return (
    <View style={[styles.hadith, { marginHorizontal: side }]} accessible accessibilityLanguage={arabic ? 'ar' : 'en'} accessibilityLabel={`${words}\n${reference}`} testID="memorizing-hadith">
      {arabic ? (
        <AyahArabic text={words} size={HADITH_ARABIC} style={[styles.center, { color: palette.text }]} testID="memorizing-hadith-words" />
      ) : (
        <Text style={[typeV2.meta, styles.center, { color: palette.text }]} testID="memorizing-hadith-words">
          {words}
        </Text>
      )}
      <Text style={[typeV2.meta, styles.center, { color: palette.secondary }]} testID="memorizing-hadith-reference">
        {reference}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  lines: { alignItems: 'center', alignSelf: 'stretch', marginTop: 10, gap: 1 },
  place: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  glyph: { width: 12, height: 12, borderRadius: 6, borderWidth: 3.5 },
  center: { textAlign: 'center' },
  shrink: { flexShrink: 1 },
  centred: { alignSelf: 'center' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 12, alignSelf: 'stretch' },
  memorize: { minHeight: 44, paddingHorizontal: 22 },
  timeline: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  active: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', gap: 12, marginTop: 14, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14 },
  activeWords: { flex: 1, minWidth: 0, gap: 2 },
  activeStacked: { flexDirection: 'column', alignItems: 'stretch' },
  continueStacked: { alignSelf: 'flex-start', minHeight: 44 },
  bar: { height: 4, borderRadius: 2, marginTop: 6, overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2 },
  goal: { marginTop: 6 },
  continue: { minHeight: 40, paddingHorizontal: 16, borderRadius: 20, justifyContent: 'center' },
  hadith: { alignSelf: 'stretch', marginTop: 8, paddingBottom: 12, gap: 2 },
});
