// One section of Activity on a page of its own (ACT-35, version A): its name and the range chip at the top, then the section
// as Insights drew it (Consistency's days, Pace's chart, and so on). Coverage is the sun (ACT-47), which has no range. Opened
// from its row on the one Activity tab.

import React, { useRef } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
// Gesture Handler's, as Activity's own: the tab pager's swipe must be able to start (CLAUDE.md, UI traps).
import { ScrollView } from 'react-native-gesture-handler';
import { TopSafeAreaView } from '../../components/SafeAreaView';
import { BarTitle, IconButton, TopBar } from '../../components/v2/TopBar';
import { t } from '../../i18n';
import { backIcon } from '../../i18n/direction';
import { ActivityBlocksViews } from '../../components/activity/ActivityBlocksViews';
import { InsightsRangeChip } from '../../components/activity/InsightsRangeChip';
import { HelpButton } from '../../components/help/HelpButton';
import { useTabBarFootprint } from '../../navigation/TabBar';
import { useRevoFootprint } from '../../lib/revo/presence';
import { SECTION_LABELS, sectionBar } from '../../lib/activitySections';
import { journalFirstDay } from '../../lib/journal';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import { layoutV2 } from '../../theme/v2';
import type { HomeStackParamList } from '../../navigation/MainNavigator';
import { MemorizedToast } from '../../components/memorizing/MemorizedToast';
import { useGoalMenu } from '../../components/memorizing/useGoalMenu';
import { onePage, useHowLong } from '../../lib/release/howLong';
import { pageCutOffered } from '../../lib/sunCut';
import { useSunCut } from '../../lib/sunCutPref';
import { revisablePages } from '../../lib/memorizedAyahs';
import { memorizingEnabled } from '../../lib/release/memorizing';
import { useInsightsActions } from './useInsightsActions';

/** The sun's list button opens Last revised as the sun is cut (ACT-54). */
const LISTS = { surah: 'sun.list', juz: 'sun.listJuz', page: 'sun.listPage' } as const;

export default function ActivitySectionScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList, 'ActivitySection'>>();
  const { section, weeks = false } = useRoute<RouteProp<HomeStackParamList, 'ActivitySection'>>().params;
  const { user, pages } = useApp();
  const { palette } = useTheme();
  const bottom = useTabBarFootprint() + useRevoFootprint();
  const { props, toast } = useInsightsActions(bottom);
  const refresh = useRef<(() => Promise<unknown>) | null>(null);
  const { width, fontScale } = useWindowDimensions();
  const bar = sectionBar(width, fontScale);
  // Memorization with the timeline has no range (MEM-14): ⋯ has the chip's place, once there is a goal (MEM-17).
  const timeline = section === 'memorization' && memorizingEnabled();
  const goal = useGoalMenu(props.today, bottom);
  // Coverage is the sun (ACT-47): no range, and the list of every surah and its date in the chip's place.
  const sun = section === 'coverage';
  const [cut] = useSunCut(user?.id ?? null, pageCutOffered(revisablePages([...(pages ?? [])]).length));
  // How long things take (ACT-51, ACT-52, Revisely Dev's Testing): no range either; the rings' list button is Consistency as it is.
  const how = useHowLong();
  const rings = section === 'consistency' && onePage(how) && !weeks;
  const time = rings && how === 'time';
  const hour = section === 'pace' && how === 'hour';
  const plain = sun || rings || hour;
  const chip = timeline || plain ? null : <InsightsRangeChip firstDay={journalFirstDay(user, [])} testID="section-range" />;
  return (
    <TopSafeAreaView style={[styles.container, { backgroundColor: palette.bg }]} testID="activity-section">
      {/* Back and help on one side, the range on the other, so the name has the middle: with both on the right (sides of
          150 pt) it had 70 pt on a 402 pt iPhone and every name was cut ("Memo…", "Cover…"; the iOS E2E shots, Nov 28).
          With large text the range goes to the top of the page instead (sectionBar). */}
      <TopBar
        center={<BarTitle title={hour ? t('common.today') : SECTION_LABELS.insights[section]} fit />}
        left={
          <>
            <IconButton icon={backIcon()} onPress={() => navigation.goBack()} label={t('common.back')} size={26} testID="back" />
            <HelpButton screen="insights" />
          </>
        }
        right={
          sun ? (
            <IconButton icon="list" onPress={() => navigation.navigate('LastRevised', { sort: 'waiting', view: cut })} label={t(LISTS[cut])} size={25} testID="sun-list" />
          ) : rings ? (
            <IconButton icon="list" onPress={() => navigation.push('ActivitySection', { section: 'consistency', weeks: true })} label={t('howLong.weeks')} size={25} testID="how-long-weeks" />
          ) : timeline ? (
            goal.button ?? undefined
          ) : bar.chipInBar ? (
            chip
          ) : undefined
        }
        sideWidth={plain ? 84 : bar.side}
        separator={!plain}
      />
      <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: bottom + layoutV2.rowPad }} contentInsetAdjustmentBehavior="never">
        {bar.chipInBar || timeline || plain ? null : (
          <View style={styles.chipRow} testID="section-range-row">
            {chip}
          </View>
        )}
        <ActivityBlocksViews
          {...props}
          section={section}
          weeks={weeks}
          noteDays={new Set()}
          onOpenDay={(date) => navigation.navigate('ActivityDay', { date })}
          // Consistency's figure and a gap (ACT-23, ACT-28): the full calendar, at that month, the gap marked.
          onOpenCalendar={(month, gap) => navigation.navigate('ActivityMonth', { calendarAt: { month, ...(gap ? { gap } : {}) } })}
          refreshRef={refresh}
          onStartToday={() => navigation.navigate('ActiveRevision')}
          onSetGoal={time ? goal.edit : timeline ? goal.open : undefined}
          onEditSchedule={time ? () => navigation.navigate('PlanEdit') : undefined}
          // Pick up, and a juz's Continue, open the memorizing page once there is a goal (MEM-16); before, the reader as ever.
          onPickUp={goal.on ? (pageNumber) => navigation.navigate('QuranReader', { pageNumber, memorizing: true }) : undefined}
        />
      </ScrollView>
      {toast}
      {timeline || time ? goal.sheets : null}
      {goal.on ? <MemorizedToast bottomInset={bottom} onView={(date) => navigation.navigate('ActivityDay', { date })} /> : null}
    </TopSafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
  // The range chip where the bar has no room for it (large text): the top of the page, at its end.
  chipRow: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: layoutV2.gutter, paddingTop: 10 },
});
