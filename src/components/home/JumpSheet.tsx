import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../v2/Text';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { Sheet } from '../v2/Sheet';
import { PillTabs } from '../v2/PillTabs';
import { PillButton } from '../v2/PillButton';
import { Tap } from '../v2/Tap';
import { WheelPicker } from '../v2/WheelPicker';
import { layoutV2, typeV2 } from '../../theme/v2';
import { getAllSurahs, getJuzForPage, getPagesForJuz, getSurahDisplay, getSurahForPage } from '../../lib/quranData';
import { isJuzMode, jumpablePages, type JumpTarget, todayStartPage } from '../../lib/jump';
import { describePageRange, firstWordsOfPage, describePassage, spokenText } from '../../lib/passages';
import { FirstWords } from '../v2/FirstWords';
import type { User, UserPage } from '../../types';
import { t } from '../../i18n';

type Tab = 'juz' | 'surah' | 'page';

const surahName = (n: number, fallback: string) => getSurahDisplay(n)?.nameDisplay ?? fallback;
const juzOf = (pages: number[]) => {
  const a = getJuzForPage(pages[0]);
  const b = getJuzForPage(pages[pages.length - 1]);
  return a === b ? t('home.jump.juz', { n: a }) : t('home.jump.juzRange', { from: a, to: b });
};
const partOf = (have: number, size: number) => (have === size ? '' : t('home.jump.part', { have, size }));

/** "Juz 12", "Al-Kahf", "p. 222" (the Page tab chooses by page): what the button calls a target. */
export function targetLabel(target: JumpTarget): string {
  if (target.kind === 'juz') return t('common.juzN', { n: target.juz });
  if (target.kind === 'surah') return surahName(target.surah, t('common.surahN', { n: target.surah }));
  return t('common.pageShort', { n: target.page });
}

/**
 * "Jump to…" from Home: where today's revision starts, by juz, surah or page.
 * Only what the schedule goes through can be chosen (what's memorized, or in
 * the custom plan); where today starts now is marked. Juz a day picks a juz.
 * The days after carry on from the new start (lib/jump).
 */
export function JumpSheet({
  visible,
  onClose,
  user,
  memorized,
  revisionDate,
  onJump,
}: {
  visible: boolean;
  onClose: () => void;
  user: User;
  memorized: UserPage[];
  revisionDate: Date;
  onJump: (target: JumpTarget) => void;
}) {
  const { palette } = useTheme();
  const largeText = useWindowDimensions().fontScale > 1.35;
  const juzOnly = isJuzMode(user);
  const [tab, setTab] = useState<Tab>('juz');
  const [chosen, setChosen] = useState<JumpTarget | null>(null);

  const pages = useMemo(() => [...jumpablePages(user, memorized)].sort((a, b) => a - b), [user, memorized]);
  const current = useMemo(() => todayStartPage(user, revisionDate, memorized), [user, revisionDate, memorized]);
  const juzRows = useMemo(() => {
    const has = new Set(pages);
    return Array.from({ length: 30 }, (_, i) => i + 1)
      .map((juz) => ({ juz, pages: getPagesForJuz(juz).filter((p) => has.has(p)), size: getPagesForJuz(juz).length }))
      .filter((r) => r.pages.length > 0);
  }, [pages]);
  const surahRows = useMemo(() => {
    const has = new Set(pages);
    return getAllSurahs()
      .map((s) => ({
        surah: s.number,
        name: surahName(s.number, s.name),
        all: Array.from({ length: s.endPage - s.startPage + 1 }, (_, i) => s.startPage + i),
      }))
      .map((r) => ({ ...r, pages: r.all.filter((p) => has.has(p)) }))
      .filter((r) => r.pages.length > 0);
  }, [pages]);

  // Afresh each time it opens: nothing chosen, the page wheel on today's start.
  const [wheelKey, setWheelKey] = useState(0);
  useEffect(() => {
    if (!visible) return;
    setChosen(null);
    setTab('juz');
    setWheelKey((k) => k + 1);
  }, [visible]);

  const currentJuz = current != null ? getJuzForPage(current) : null;
  const currentSurah = current != null ? getSurahForPage(current).number : null;
  const pageIndex = Math.max(0, current != null ? pages.indexOf(current) : 0);
  const pageChosen = chosen?.kind === 'page' ? chosen.page : (pages[pageIndex] ?? null);

  const choose = (option: JumpTarget) => setChosen(option);
  const isChosen = (option: JumpTarget) =>
    chosen != null &&
    chosen.kind === option.kind &&
    (option.kind === 'juz'
      ? chosen.kind === 'juz' && chosen.juz === option.juz
      : option.kind === 'surah'
        ? chosen.kind === 'surah' && chosen.surah === option.surah
        : chosen.kind === 'page' && chosen.page === option.page);
  const target: JumpTarget | null = tab === 'page' && pageChosen != null ? { kind: 'page', page: pageChosen } : chosen;
  const ready = target != null && target.kind === tab;

  const row = (option: JumpTarget, label: string, meta: string, today: boolean, testID: string) => {
    const selected = isChosen(option);
    return (
      <Tap
        key={testID}
        onPress={() => choose(option)}
        style={[styles.row, { borderBottomColor: palette.separator }]}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        accessibilityLabel={t(today ? 'home.jump.rowLabelToday' : 'home.jump.rowLabel', { label, meta: spokenText(meta) })}
        testID={testID}
      >
        <View style={styles.rowText}>
          <Text style={[typeV2.body, styles.rowLabel, { color: palette.text }]} maxFontSizeMultiplier={1.4}>
            {label}
          </Text>
          <Text style={[typeV2.meta, typeV2.numeral, { color: palette.secondary }]} maxFontSizeMultiplier={1.4}>
            {meta}
          </Text>
        </View>
        {today ? (
          <Text style={[typeV2.meta, styles.today, { color: palette.accentText }]} maxFontSizeMultiplier={1.3}>
            {t('common.today')}
          </Text>
        ) : null}
        <View style={styles.check}>
          {selected ? <Ionicons name="checkmark" size={22} color={palette.accentText} /> : null}
        </View>
      </Tap>
    );
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('home.jump.title')}
      message={t('home.jump.body')}
      messageMaxScale={1.4}
      testID="jump-sheet"
    >
      <View style={styles.body}>
        {juzOnly ? null : (
          <View style={styles.tabs}>
            <PillTabs<Tab>
              options={[
                { value: 'juz', label: t('common.juz') },
                { value: 'surah', label: t('common.surah') },
                { value: 'page', label: t('common.page') },
              ]}
              value={tab}
              onChange={(next) => {
                setTab(next);
                setChosen(null);
              }}
              testID="jump-tabs"
            />
          </View>
        )}
        {tab === 'page' ? (
          // At large text on a small phone the page's words may not fit under the wheel: they scroll, the button stays.
          <ScrollView style={styles.pages} contentContainerStyle={styles.wheel} scrollEnabled={largeText} bounces={false} testID="jump-pages">
            {/* A row: the wheel fills it across (its height is its own). */}
            <View style={styles.wheelRow}>
              <WheelPicker
                key={wheelKey}
                items={pages.map((p) => ({ key: String(p), label: t('common.pageN', { n: p }) }))}
                index={pageIndex}
                onChange={(i) => setChosen({ kind: 'page', page: pages[i] })}
                label={t('common.page')}
                testID="jump-page-wheel"
              />
            </View>
            {pageChosen != null ? (
              <Text style={[typeV2.meta, styles.centred, { color: palette.secondary }]} maxFontSizeMultiplier={1.4} testID="jump-page-where">
                {pageChosen === current
                  ? t('home.jump.pageToday', { where: describePageRange(pageChosen, pageChosen, { juz: true }) })
                  : describePageRange(pageChosen, pageChosen, { juz: true })}
              </Text>
            ) : null}
            {pageChosen != null ? (
              <FirstWords words={firstWordsOfPage(pageChosen)} style={styles.firstWords} testID="jump-page-words" />
            ) : null}
          </ScrollView>
        ) : (
          <ScrollView style={styles.list} testID={tab === 'juz' ? 'jump-juz-list' : 'jump-surah-list'}>
            {tab === 'juz'
              ? juzRows.map((r) =>
                  row(
                    { kind: 'juz', juz: r.juz },
                    t('common.juzN', { n: r.juz }),
                    // What of it is in the schedule, by surah (surahs and juz first, CLAUDE.md).
                    `${describePassage(r.pages, { form: 'short', wholeJuz: false, max: 2 })}${partOf(r.pages.length, r.size)}`,
                    r.juz === currentJuz,
                    `jump-juz-${r.juz}`,
                  ),
                )
              : surahRows.map((r) =>
                  row(
                    { kind: 'surah', surah: r.surah },
                    r.name,
                    `${juzOf(r.all)}${partOf(r.pages.length, r.all.length)}`,
                    r.surah === currentSurah,
                    `jump-surah-${r.surah}`,
                  ),
                )}
          </ScrollView>
        )}
        <View style={styles.tabs}>
          <PillButton
            title={ready ? t('home.jump.start', { target: targetLabel(target!) }) : t('home.jump.choose')}
            size="lg"
            disabled={!ready}
            onPress={() => target && onJump(target)}
            testID="jump-go"
          />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  firstWords: { alignSelf: 'center' },
  // It gives way when the sheet is at its tallest, and the list in it: the button stays on screen (SHEET-3).
  body: { gap: 12, paddingBottom: 8, flexShrink: 1 },
  tabs: { paddingHorizontal: layoutV2.gutter },
  list: { maxHeight: 340, flexShrink: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: layoutV2.gutter,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1, minWidth: 0 },
  rowLabel: { fontWeight: '600' },
  today: { fontWeight: '600', marginRight: 8 },
  check: { width: 24, alignItems: 'flex-end' },
  pages: { flexGrow: 0, flexShrink: 1 },
  wheel: { gap: 8, paddingHorizontal: layoutV2.gutter },
  wheelRow: { flexDirection: 'row' },
  centred: { textAlign: 'center' },
});
