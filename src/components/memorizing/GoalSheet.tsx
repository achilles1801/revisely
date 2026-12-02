// The memorizing goal's sheet (MEM-17, Revisely Dev): an amount or a time each day, and the days it's for. No "None": a goal is
// taken away from Memorization's ⋯, and without one there is nothing of memorizing on Home.

import React, { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { useHaptics } from '../../design/haptics';
import { currentLanguage, t, weekdayLetters } from '../../i18n';
import { isRTLLanguage } from '../../i18n/direction';
import { AMOUNTS, amountWords, chipWords, FIRST_GOAL, sameGoal, TIMES, toggleDay, WEEK, weekdayWord, type MemorizingGoal, type Weekday } from '../../lib/memorizing/goal';
import { layoutV2, typeV2 } from '../../theme/v2';
import { ChromeText } from '../activity/ChromeText';
import { Segmented } from '../activity/AddSheetParts';
import { PillButton } from '../v2/PillButton';
import { Sheet } from '../v2/Sheet';
import { ringOpensEnabled } from '../../lib/release/ringOpens';
import { MemorizingHadith } from './HomeMemorizing';
import { Tap } from '../v2/Tap';

type Kind = 'amount' | 'time';
const kindOf = (goal: MemorizingGoal): Kind => (goal.kind === 'minutes' ? 'time' : 'amount');

/** Four choices on one line, or two lines of two where their words wouldn't fit a quarter of the sheet. */
export const chipsInTwos = (fontScale: number, rtl: boolean): boolean => fontScale > 1.1 || rtl;

export function GoalSheet({
  visible,
  onClose,
  goal,
  rest,
  onSave,
  onHidden,
  takes,
}: {
  visible: boolean;
  onClose: () => void;
  /** The goal kept now; null: none yet. */
  goal: MemorizingGoal | null;
  rest: readonly Weekday[];
  onSave: (goal: MemorizingGoal, rest: Weekday[]) => void;
  onHidden?: () => void;
  /** A line under the goal being chosen: for one in minutes, that time isn't counted (ACT-53); null for nothing. */
  takes?: (goal: MemorizingGoal) => string | null;
}) {
  const { palette } = useTheme();
  const haptics = useHaptics();
  const { fontScale } = useWindowDimensions();
  const twos = chipsInTwos(fontScale, isRTLLanguage(currentLanguage()));
  const [kind, setKind] = useState<Kind>('amount');
  // One choice for each tab: going to Time and back keeps the amount.
  const [amount, setAmount] = useState<MemorizingGoal>(FIRST_GOAL);
  const [time, setTime] = useState<MemorizingGoal>(TIMES[2]);
  const [off, setOff] = useState<Weekday[]>([]);
  // Each time it opens, it starts on what is kept.
  useEffect(() => {
    if (!visible) return;
    const kept = goal ?? FIRST_GOAL;
    setKind(kindOf(kept));
    setAmount(kindOf(kept) === 'amount' ? kept : FIRST_GOAL);
    setTime(kindOf(kept) === 'time' ? kept : TIMES[2]);
    setOff([...rest]);
    // Only when it opens: a change from another phone meanwhile doesn't move what is being chosen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const chosen = kind === 'amount' ? amount : time;
  const said = takes?.(chosen) ?? null;
  const options = kind === 'amount' ? AMOUNTS : TIMES;
  const letters = weekdayLetters();
  const chip = (o: MemorizingGoal) => {
    const on = sameGoal(o, chosen);
    return (
      <Tap
        key={`${o.kind}-${o.n}`}
        onPress={() => {
          if (on) return;
          haptics.selection();
          (kind === 'amount' ? setAmount : setTime)(o);
        }}
        accessibilityRole="radio"
        accessibilityLabel={amountWords(o)}
        accessibilityState={{ checked: on }}
        style={[styles.chip, on ? { backgroundColor: palette.primary } : { borderWidth: 1, borderColor: palette.outline }]}
        testID={`goal-${o.kind}-${o.n}`}
      >
        <ChromeText style={[typeV2.name, { color: on ? palette.onPrimary : palette.text }]} numberOfLines={1}>
          {chipWords(o)}
        </ChromeText>
      </Tap>
    );
  };
  const rows = twos ? [options.slice(0, 2), options.slice(2)] : [options];

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      onHidden={onHidden}
      title={t('activity.memorizing.goal.title')}
      headerRule="none"
      scroll
      pinned={
        <View style={styles.save}>
          <PillButton
            title={t('common.save')}
            size="lg"
            onPress={() => {
              onSave(chosen, off);
              onClose();
            }}
            testID="goal-save"
          />
        </View>
      }
      testID="goal-sheet"
    >
      <View style={styles.body}>
        <Segmented<Kind>
          options={[
            { value: 'amount', label: t('activity.memorizing.goal.amount') },
            { value: 'time', label: t('activity.memorizing.goal.time') },
          ]}
          value={kind}
          onChange={setKind}
          testID="goal-kind"
        />
        <ChromeText style={[typeV2.name, styles.label, { color: palette.text }]}>{t('activity.memorizing.goal.eachDay')}</ChromeText>
        <View style={styles.rows} accessibilityRole="radiogroup">
          {rows.map((row, i) => (
            <View key={i} style={styles.row}>
              {row.map(chip)}
            </View>
          ))}
        </View>
        {said ? (
          <ChromeText style={[typeV2.meta, styles.takes, { color: palette.secondary }]} testID="goal-takes">
            {said}
          </ChromeText>
        ) : null}
        <ChromeText style={[typeV2.name, styles.label, { color: palette.text }]}>{t('activity.memorizing.goal.on')}</ChromeText>
        <View style={styles.days}>
          {WEEK.map((d) => {
            const isOff = off.includes(d);
            return (
              <Tap
                key={d}
                onPress={() => {
                  haptics.selection();
                  setOff((o) => toggleDay(o, d));
                }}
                accessibilityRole="checkbox"
                accessibilityLabel={t(isOff ? 'activity.memorizing.goal.dayOff' : 'activity.memorizing.goal.dayOn', { day: weekdayWord(d) })}
                accessibilityState={{ checked: !isOff }}
                style={styles.day}
                testID={`goal-day-${d}`}
              >
                {/* On is solid, off outlined, as an amount chosen is and one not: a tint read as off. */}
                <View style={[styles.circle, isOff ? { borderWidth: 1, borderColor: palette.outline } : { backgroundColor: palette.primary }]}>
                  <ChromeText style={[typeV2.name, { color: isOff ? palette.text : palette.onPrimary }]} maxFontSizeMultiplier={1.2}>
                    {letters[d]}
                  </ChromeText>
                </View>
              </Tap>
            );
          })}
        </View>
        <ChromeText style={[typeV2.meta, styles.never, { color: palette.secondary }]}>{t('activity.memorizing.goal.never')}</ChromeText>
        {/* The hadith on small, steady deeds, off Home where the ring is the button (HOME-15, Revisely Dev): here, where the goal is chosen. */}
        {ringOpensEnabled() ? (
          <View style={styles.hadith}>
            <MemorizingHadith inline />
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  hadith: { marginTop: 18 },
  body: { paddingHorizontal: layoutV2.gutter, paddingBottom: 4 },
  label: { marginTop: 18, marginBottom: 8 },
  rows: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  // 44 to the touch: a row of its own, so a tap above or below still lands on it.
  chip: { flex: 1, minHeight: 44, borderRadius: 22, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  days: { flexDirection: 'row' },
  day: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  takes: { marginTop: 8 },
  never: { marginTop: 8 },
  save: { paddingHorizontal: layoutV2.gutter, paddingTop: 12 },
});
