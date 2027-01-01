import React, {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { BottomSheetModal, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlanSheet } from './PlanSheet';
import { ListPickerSheet, PickerItem, PickerTab } from './ListPickerSheet';
import { GroupedRow, GroupedSection } from './Grouped';
import { InlineStepper } from './InlineStepper';
import { DayRow, DAY_ROW_INSET } from './DayRow';
import { PillTabs } from '../v2/PillTabs';
import { Toggle } from '../v2/TopBar';
import { useHaptics } from '../../design/haptics';
import { spacing } from '../../theme/spacing';
import { layoutV2 } from '../../theme/v2';
import type { UserPage } from '../../types';
import {
  buildBalancedPlanFromStart,
  buildJuzPlanFromStart,
  PlanDirection,
  planStats,
  resolveStartPage,
} from '../../lib/planBuilder';
import {
  describeStartPage,
  memorizedJuzGroups,
  memorizedSurahGroups,
  pageCountLabel,
  unbroken,
} from '../../lib/planDisplay';
import { partlyMemorizedAyahs } from '../../lib/memorizedAyahs';
import { describePageRange, describePassage, spokenText } from '../../lib/passages';
import { getJuzForPage } from '../../lib/quranData';
import { useApp } from '../../context/AppContext';
import { useRevisionDay } from '../../hooks/useRevisionDay';
import { between, t } from '../../i18n';

export type BuilderMode = 'balanced' | 'juz' | 'weakest';

export interface PlanBuilderHandle {
  present: () => void;
  dismiss: () => void;
}

interface Props {
  memorizedPages: UserPage[];
  defaultPagesPerDay: number;
  defaultJuzPerDay: number;
  defaultStartPage: number | null;
  defaultDirection: PlanDirection;
  defaultMode: BuilderMode;
  /** When false, smart-tracking-only templates (Weakest First) are hidden. */
  smartTrackingEnabled: boolean;
  buildWeakest: (pagesPerDay: number) => number[][];
  onApply: (days: number[][], direction: PlanDirection) => void;
  longCycleDays: number;
}

const PREVIEW_DAYS = 4;
const MAX_PAGES_PER_DAY = 60;
const MAX_JUZ_PER_DAY = 5;

/**
 * "Build a plan" configure sheet. One place to generate a fresh cycle:
 * Balanced (auto-balance from a chosen start), By Juz, or Weakest First
 * (smart tracking only), with a live preview. Nothing is saved until the user
 * taps Save on the schedule screen.
 */
export const PlanBuilderSheet = forwardRef<PlanBuilderHandle, Props>(function PlanBuilderSheet(
  {
    memorizedPages,
    defaultPagesPerDay,
    defaultJuzPerDay,
    defaultStartPage,
    defaultDirection,
    defaultMode,
    smartTrackingEnabled,
    buildWeakest,
    onApply,
    longCycleDays,
  },
  ref,
) {
  const haptics = useHaptics();
  const insets = useSafeAreaInsets();
  const sheetRef = useRef<BottomSheetModal>(null);
  const startSheetRef = useRef<BottomSheetModal>(null);

  const memorizedNumbers = useMemo(
    () => memorizedPages.map((p) => p.pageNumber).sort((a, b) => a - b),
    [memorizedPages],
  );
  const total = memorizedNumbers.length;
  // A page two surahs share is listed under a surah only by its own memorized ayahs (MEM-24).
  const surahGroups = useMemo(() => memorizedSurahGroups(memorizedNumbers, partlyMemorizedAyahs(memorizedPages)), [memorizedNumbers, memorizedPages]);
  const juzGroups = useMemo(() => memorizedJuzGroups(memorizedNumbers), [memorizedNumbers]);

  const safeMode = (m: BuilderMode): BuilderMode =>
    m === 'weakest' && !smartTrackingEnabled ? 'balanced' : m;

  const [mode, setMode] = useState<BuilderMode>(safeMode(defaultMode));
  const [pagesPerDay, setPagesPerDay] = useState(defaultPagesPerDay);
  const [juzPerDay, setJuzPerDay] = useState(defaultJuzPerDay);
  const [direction, setDirection] = useState<PlanDirection>(defaultDirection);
  // The start point is kept as a key ("surah:2", "juz:3", "page:40") so a
  // surah/juz pick can re-resolve to its last page when order is reversed.
  const [startKey, setStartKey] = useState<string | null>(
    defaultStartPage != null ? `page:${defaultStartPage}` : null,
  );
  const [startTab, setStartTab] = useState('surah');

  const maxPages = Math.max(1, Math.min(MAX_PAGES_PER_DAY, total));
  const maxJuz = Math.max(1, Math.min(MAX_JUZ_PER_DAY, juzGroups.length));

  useImperativeHandle(ref, () => ({
    present: () => {
      setMode(safeMode(defaultMode));
      setPagesPerDay(Math.min(Math.max(1, defaultPagesPerDay), maxPages));
      setJuzPerDay(Math.min(Math.max(1, defaultJuzPerDay), maxJuz));
      setDirection(defaultDirection);
      setStartKey(defaultStartPage != null ? `page:${defaultStartPage}` : null);
      sheetRef.current?.present();
    },
    dismiss: () => sheetRef.current?.dismiss(),
  }));

  const startPage = useMemo(() => {
    if (!startKey) return null;
    const [kind, raw] = startKey.split(':');
    const n = Number(raw);
    const pick = (pages: number[] | undefined) =>
      pages && pages.length
        ? direction === 'reverse'
          ? pages[pages.length - 1]
          : pages[0]
        : null;
    if (kind === 'surah') return pick(surahGroups.find((g) => g.number === n)?.pages);
    if (kind === 'juz') return pick(juzGroups.find((g) => g.juz === n)?.pages);
    return n;
  }, [startKey, direction, surahGroups, juzGroups]);

  const resolvedStart = useMemo(
    () => resolveStartPage(memorizedNumbers, startPage, direction),
    [memorizedNumbers, startPage, direction],
  );

  const preview = useMemo<number[][]>(() => {
    if (total === 0) return [];
    if (mode === 'balanced') {
      return buildBalancedPlanFromStart(memorizedNumbers, {
        pagesPerDay,
        startPage: resolvedStart,
        direction,
      });
    }
    if (mode === 'juz') {
      return buildJuzPlanFromStart(memorizedPages, {
        juzPerDay,
        startPage: resolvedStart,
        direction,
      });
    }
    return buildWeakest(pagesPerDay);
  }, [
    total,
    mode,
    memorizedNumbers,
    memorizedPages,
    pagesPerDay,
    juzPerDay,
    resolvedStart,
    direction,
    buildWeakest,
  ]);

  const stats = planStats(preview);
  const { user } = useApp();
  const { date: today } = useRevisionDay(user);

  const apply = () => {
    if (preview.length === 0) return;
    haptics.success();
    onApply(preview, mode === 'weakest' ? 'forward' : direction);
    sheetRef.current?.dismiss();
  };

  const modeOptions = [
    { value: 'balanced' as BuilderMode, label: t('plan.builder.balanced') },
    { value: 'juz' as BuilderMode, label: t('plan.builder.byJuz') },
    ...(smartTrackingEnabled ? [{ value: 'weakest' as BuilderMode, label: t('plan.builder.weakest') }] : []),
  ];

  const modeFooter =
    mode === 'balanced'
      ? t('plan.builder.balancedFooter')
      : mode === 'juz'
        ? t('plan.builder.juzFooter')
        : t('plan.builder.weakestFooter');

  const perDayLabel =
    stats.minPerDay === stats.maxPerDay
      ? pageCountLabel(stats.maxPerDay)
      : t('plan.builder.pagesRange', { min: stats.minPerDay, max: stats.maxPerDay });
  const previewFooter =
    stats.dayCount === 0
      ? undefined
      : t('plan.builder.cycle', { count: stats.dayCount, perDay: perDayLabel });

  // By Juz, today starts where its juz does (the first of its pages memorized), whatever was picked inside it (SCHED-2).
  const startsOn = mode === 'juz' ? preview[0]?.[0] ?? resolvedStart : resolvedStart;
  const start = describeStartPage(startsOn);
  const startJuz = mode === 'juz' && startsOn != null ? getJuzForPage(startsOn) : null;

  // ---- Start-point picker --------------------------------------------------
  const startTabs = useMemo<PickerTab[]>(() => {
    const surahItems: PickerItem[] = surahGroups.map((g) => ({
      key: `surah:${g.number}`,
      index: String(g.number),
      title: g.name,
      subtitle:
        g.pages.length === g.totalPages
          ? pageCountLabel(g.pages.length)
          : t('plan.builder.ofPagesMemorized', { have: g.pages.length, total: g.totalPages }),
      trailing: g.nameArabic,
      search: `${g.number}`,
      checked: startKey === `surah:${g.number}`,
    }));
    const juzItems: PickerItem[] = juzGroups.map((g) => ({
      key: `juz:${g.juz}`,
      index: String(g.juz),
      title: t('common.juzN', { n: g.juz }),
      subtitle: `${describePassage(g.pages, { form: 'short', wholeJuz: false, max: 2 })}${between()}${unbroken(pageCountLabel(g.pages.length))}`,
      trailing: g.name,
      search: `${g.juz}`,
      checked: startJuz != null ? g.juz === startJuz : startKey === `juz:${g.juz}`,
    }));
    const pageItems: PickerItem[] = memorizedNumbers.map((p) => ({
      key: `page:${p}`,
      // Chosen by page (the Page tab): the number leads, the surah and juz follow.
      title: t('common.pageN', { n: p }),
      subtitle: describePageRange(p, p, { juz: true }),
      checked: startKey === `page:${p}`,
    }));
    return [
      { key: 'surah', label: t('common.surah'), items: surahItems },
      { key: 'juz', label: t('common.juz'), items: juzItems },
      { key: 'page', label: t('common.page'), items: pageItems },
    ];
  }, [surahGroups, juzGroups, memorizedNumbers, startKey, startJuz]);

  const openStartPicker = () => {
    if (mode === 'juz' || startKey?.startsWith('juz:')) setStartTab('juz');
    else if (startKey?.startsWith('page:')) setStartTab('page');
    else setStartTab('surah');
    startSheetRef.current?.present();
  };

  const onPickStart = useCallback((key: string) => {
    setStartKey(key);
    startSheetRef.current?.dismiss();
  }, []);

  const showStart = mode !== 'weakest';
  const showOrder = mode !== 'weakest';

  return (
    <>
      <PlanSheet
        ref={sheetRef}
        title={t('plan.builder.title')}
        leftLabel={t('common.cancel')}
        onLeft={() => sheetRef.current?.dismiss()}
        rightLabel={t('common.apply')}
        onRight={apply}
        rightDisabled={preview.length === 0}
        snapPoints={['90%']}
      >
        <BottomSheetScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}
          keyboardShouldPersistTaps="handled"
        >
          {modeOptions.length > 1 ? (
            <View style={styles.segmentV2}>
              <PillTabs<BuilderMode> options={modeOptions} value={mode} onChange={setMode} testID="builder-mode" />
            </View>
          ) : null}

          <GroupedSection footer={modeFooter}>
            {mode === 'juz' ? (
              <GroupedRow
                title={t('plan.builder.juzPerDay')}
                trailing={
                  <InlineStepper
                    value={juzPerDay}
                    min={1}
                    max={maxJuz}
                    onChange={setJuzPerDay}
                    label={t('plan.builder.juzPerDayLower')}
                  />
                }
              />
            ) : (
              <GroupedRow
                title={t('plan.builder.pagesPerDay')}
                trailing={
                  <InlineStepper
                    value={pagesPerDay}
                    min={1}
                    max={maxPages}
                    onChange={setPagesPerDay}
                    label={t('plan.builder.pagesPerDayLower')}
                  />
                }
              />
            )}
            {showStart ? (
              <GroupedRow
                title={t('plan.builder.todayStartsAt')}
                subtitle={start.subtitle || undefined}
                value={start.title}
                accessory="chevron"
                onPress={openStartPicker}
                accessibilityLabel={spokenText(t('plan.builder.todayStartsAtLabel', { title: start.title, subtitle: start.subtitle }))}
              />
            ) : null}
            {showOrder ? (
              <GroupedRow
                title={t('plan.builder.reverse')}
                subtitle={direction === 'reverse' ? t('plan.builder.reverseOn') : t('plan.builder.reverseOff')}
                trailing={
                  <Toggle
                    value={direction === 'reverse'}
                    onValueChange={(v) => {
                      haptics.selection();
                      setDirection(v ? 'reverse' : 'forward');
                    }}
                    accessibilityLabel={t('plan.builder.reverse')}
                    testID="builder-reverse"
                  />
                }
              />
            ) : null}
          </GroupedSection>

          {preview.length > 0 ? (
            <GroupedSection
              header={t('plan.builder.preview')}
              divider={false}
              footer={
                stats.dayCount > longCycleDays
                  ? t('plan.builder.longGap', { footer: previewFooter ?? '' })
                  : previewFooter
              }
              footerTone={stats.dayCount > longCycleDays ? 'warning' : 'default'}
              separatorInset={DAY_ROW_INSET}
            >
              {preview.slice(0, PREVIEW_DAYS).map((pages, i) => (
                <DayRow key={i} index={i} pages={pages} today={today} showChevron={false} />
              ))}
              {preview.length > PREVIEW_DAYS ? (
                <GroupedRow
                  title={t('plan.builder.moreDays', { count: preview.length - PREVIEW_DAYS })}
                  tone="muted"
                  style={styles.moreV2}
                />
              ) : null}
            </GroupedSection>
          ) : (
            <GroupedSection divider={false} footer={t('plan.builder.nothingYet')}>
              {null}
            </GroupedSection>
          )}
        </BottomSheetScrollView>
      </PlanSheet>

      <ListPickerSheet
        ref={startSheetRef}
        title={t('plan.builder.todayStartsAt')}
        tabs={startTabs}
        activeTab={startTab}
        onTabChange={setStartTab}
        onSelect={onPickStart}
        onLeft={() => startSheetRef.current?.dismiss()}
        searchPlaceholder={t('plan.builder.searchStart')}
        stackBehavior="push"
        footer={mode === 'juz' ? t('plan.builder.startFooterJuz') : t('plan.builder.startFooter')}
      />
    </>
  );
});

const styles = StyleSheet.create({
  segmentV2: { paddingHorizontal: layoutV2.gutter, paddingTop: 4, paddingBottom: 4 },
  // Lines up with the days' content, past the date column.
  moreV2: { paddingLeft: DAY_ROW_INSET },
});
