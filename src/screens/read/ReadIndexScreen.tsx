import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../../components/v2/Text';
import { TopSafeAreaView } from '../../components/SafeAreaView';
// Gesture Handler's list, so a sideways swipe on it can move to the next tab
// (navigation/PagerTabs): over React Native's own, the swipe never started.
import { FlatList } from 'react-native-gesture-handler';
import { useNavigation, useFocusEffect, useScrollToTop } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { quranSearchEnabled, voiceSearchEnabled } from '../../lib/search/availability';
import { arabicFullV2, layoutV2, typeV2 } from '../../theme/v2';
import { Mark } from '../../components/v2/Mark';
import { Tap } from '../../components/v2/Tap';
import {
  getAllSurahs,
  getJuzForPage,
  getSurahDisplay,
  getSurahsForPage,
  SurahDisplay,
  SurahOnPage,
} from '../../lib/quranData';
import {
  getRecentReadingPages,
  ReadingHistoryEntry,
} from '../../lib/readingHistory';
import { useTabBarFootprint } from '../../navigation/TabBar';
import type { ReadStackParamList } from '../../navigation/MainNavigator';
import { partOfSurah, spokenText } from '../../lib/passages';
import { between, formatDate, t, formatNumber } from '../../i18n';

type NavigationProp = NativeStackNavigationProp<ReadStackParamList, 'ReadIndex'>;


function formatRelativeTime(iso: string): string {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const diffSec = Math.max(0, Math.round((now - then) / 1000));
  if (diffSec < 60) return diffSec <= 1 ? t('read.index.justNow') : t('read.index.secondsAgo', { count: diffSec });
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return t('read.index.minutesAgo', { count: diffMin });
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return t('read.index.hoursAgo', { count: diffHr });
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 7) return diffDay === 1 ? t('read.index.yesterday') : t('read.index.daysAgo', { count: diffDay });
  return formatDate(new Date(iso), {}, 'device');
}

interface SurahRow {
  key: string;
  number: number;
  nameDisplay: string;
  nameArabicVoweled: string;
  revelationPlace: string;
  ayahCount: number;
  startPage: number;
}

interface JuzGroup {
  juz: number;
  surahs: SurahRow[];
}

/** Makki or Madani, in the app's language. */
function placeWord(place: string): string {
  return place === 'Madani' ? t('read.index.madani') : t('read.index.makki');
}

function fallbackDisplay(name: string, nameArabic: string): SurahDisplay {
  return {
    nameDisplay: name,
    nameArabicVoweled: nameArabic,
    revelationPlace: 'Makki', // i18n-ignore (the data's value; shown through placeWord)
    ayahCount: 0,
  };
}

export default function ReadIndexScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { isDark, palette: v2Palette } = useTheme();
  const { user } = useApp();
  // Search the Qur'an: typed for everyone, recited too on an iPhone that can listen.
  const searchOn = quranSearchEnabled(user);
  const voiceSearch = searchOn && voiceSearchEnabled(user);
  // Room for the tab bar (and the mini player). Revo's button isn't on the Read tab (REVO-25).
  const tabFootprint = useTabBarFootprint();

  const [recent, setRecent] = useState<ReadingHistoryEntry[]>([]);
  // Tapping the Read tab while on it scrolls the index back to the top.
  const listRef = useRef<FlatList<JuzGroup>>(null);
  useScrollToTop(listRef);

  const refreshRecent = useCallback(async () => {
    const entries = await getRecentReadingPages(3);
    setRecent(entries);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshRecent();
    }, [refreshRecent]),
  );

  useEffect(() => {
    refreshRecent();
  }, [refreshRecent]);

  // Stable, so the surah rows below (memo) don't render again when only the header changes.
  const openPage = useCallback(
    (pageNumber: number) => {
      navigation.navigate('QuranReader', { pageNumber, source: 'index' });
    },
    [navigation],
  );

  const juzGroups = useMemo<JuzGroup[]>(() => {
    const groups = new Map<number, JuzGroup>();
    for (const s of getAllSurahs()) {
      const juz = getJuzForPage(s.startPage);
      const display = getSurahDisplay(s.number) ?? fallbackDisplay(s.name, s.nameArabic);
      let group = groups.get(juz);
      if (!group) {
        group = { juz, surahs: [] };
        groups.set(juz, group);
      }
      group.surahs.push({
        key: `surah-${s.number}`,
        number: s.number,
        nameDisplay: display.nameDisplay,
        nameArabicVoweled: display.nameArabicVoweled,
        revelationPlace: display.revelationPlace,
        ayahCount: display.ayahCount,
        startPage: s.startPage,
      });
    }
    return Array.from(groups.values()).sort((a, b) => a.juz - b.juz);
  }, []);

  // A large title, then flat rows on hairlines under a bold header per juz. A
  // surah's number sits in its mark, its Arabic name (in Amiri) at the end.
  const headerV2 = (
    <View>
      <View style={v2.titleBlock}>
        <Text style={[typeV2.largeTitle, { color: v2Palette.text }]} accessibilityRole="header" maxFontSizeMultiplier={1.4}>
          {t('read.index.title')}
        </Text>
      </View>
      {searchOn ? (
        <View style={v2.searchRow}>
          <Tap
            onPress={() => navigation.navigate('QuranSearch')}
            accessibilityRole="button"
            accessibilityLabel={t('read.search.label')}
            style={[v2.searchField, { backgroundColor: v2Palette.fill }]}
            testID="read-search"
          >
            <Ionicons name="search" size={18} color={v2Palette.secondary} />
            <Text style={[typeV2.body, { color: v2Palette.secondary }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
              {t('read.search.label')}
            </Text>
          </Tap>
          {voiceSearch ? (
            <Tap
              onPress={() => navigation.navigate('QuranSearch', { listen: true })}
              accessibilityRole="button"
              accessibilityLabel={t('read.search.voice')}
              hitSlop={6}
              style={[v2.searchMic, { backgroundColor: v2Palette.primary }]}
              testID="read-search-voice"
            >
              <Ionicons name="mic" size={20} color={v2Palette.onPrimary} />
            </Tap>
          ) : null}
        </View>
      ) : null}
      {recent.length > 0 && (
        <View testID="read-recent">
          <SectionTitleV2 title={t('read.index.recent')} />
          {recent.map((entry) => (
            <RecentRowV2
              key={`recent-${entry.pageNumber}-${entry.lastReadAt}`}
              entry={entry}
              onPress={() => openPage(entry.pageNumber)}
            />
          ))}
        </View>
      )}
    </View>
  );
  // Each focus reads the recent pages again (their "5 minutes ago"), which renders this screen: only the header changes,
  // so the juz groups are memo and this is stable. Before, every tap on Read rendered all of the list's surahs again, about
  // half a second of the JavaScript thread on Android while the tabs slid (BEHAVIOUR.md TAB-5, Dec 18 2026).
  const renderJuz = useCallback(({ item }: { item: JuzGroup }) => <JuzGroupV2 group={item} onOpen={openPage} />, [openPage]);

  return (
    <TopSafeAreaView style={[styles.container, { backgroundColor: v2Palette.bg }]}>
      <FlatList
        ref={listRef}
        data={juzGroups}
        // Long list: keep the scroll indicator visible, in a colour that
        // reads on both the black and white grounds.
        showsVerticalScrollIndicator
        indicatorStyle={isDark ? 'white' : 'black'}
        keyExtractor={(item) => `juz-group-${item.juz}`}
        ListHeaderComponent={headerV2}
        contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingBottom: tabFootprint + layoutV2.rowPad }}
        renderItem={renderJuz}
        testID="read-index-v2"
      />
    </TopSafeAreaView>
  );
}

/** A juz's header and its surahs. Memo: it renders again only when the theme or the language does (READ-1's rows). */
const JuzGroupV2 = React.memo(function JuzGroupV2({ group, onOpen }: { group: JuzGroup; onOpen: (page: number) => void }) {
  return (
    <View testID={`read-juz-${group.juz}`}>
      <SectionTitleV2 title={t('read.index.juzSection', { n: group.juz })} />
      {group.surahs.map((s) => (
        <SurahRowV2 key={s.key} row={s} onOpen={onOpen} />
      ))}
    </View>
  );
});

function getFirstSurahOnPage(pageNumber: number): SurahOnPage | undefined {
  return getSurahsForPage(pageNumber)[0];
}

/** Large text (READ-4): a name stops growing at 1.6 times, what's under it at 1.4, the Arabic at 1.3. */
const NAME_SCALE = 1.6;
const META_SCALE = 1.4;
const ARABIC_SCALE = 1.3;

/** A name is one line, two at large text: on an SE every one fits, on a zoomed display the longest wrap rather than cut. */
function useNameLines(): number {
  return useWindowDimensions().fontScale > 1.35 ? 2 : 1;
}

/** A surah's Arabic name on its own side of the row: one line, as wide as it is, nothing under it (READ-4). */
function ArabicName({ name }: { name: string }) {
  const { palette } = useTheme();
  return (
    <Text
      style={[arabicFullV2(20, ARABIC_SCALE), v2.arabic, { color: palette.text }]}
      accessibilityLanguage="ar"
      numberOfLines={1}
      maxFontSizeMultiplier={ARABIC_SCALE}
    >
      {name}
    </Text>
  );
}

function SectionTitleV2({ title }: { title: string }) {
  const { palette } = useTheme();
  return (
    <View style={v2.sectionTitle}>
      <Text style={[typeV2.name, { color: palette.text }]} accessibilityRole="header" maxFontSizeMultiplier={NAME_SCALE}>
        {title}
      </Text>
    </View>
  );
}

function RecentRowV2({ entry, onPress }: { entry: ReadingHistoryEntry; onPress: () => void }) {
  const { palette } = useTheme();
  const nameLines = useNameLines();
  const surah = getFirstSurahOnPage(entry.pageNumber);
  const display = surah
    ? getSurahDisplay(surah.number) ?? fallbackDisplay(surah.name, surah.nameArabic)
    : null;
  const name = display?.nameDisplay ?? t('common.pageN', { n: entry.pageNumber });
  const when = formatRelativeTime(entry.lastReadAt);
  // The surah's ayahs on that page first, the page number a quiet detail (surahs and juz first, CLAUDE.md).
  const ayahs = surah ? partOfSurah(surah.number, [entry.pageNumber]) : '';
  const meta = [ayahs, t('common.pageShort', { n: entry.pageNumber }), when].filter(Boolean).join(between());
  return (
    <Tap
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        ayahs
          ? t('read.index.recentLabel', { name, ayahs: spokenText(ayahs), page: entry.pageNumber, when })
          : t('read.index.recentLabelNoAyahs', { name, page: entry.pageNumber, when })
      }
      style={[v2.row, { borderBottomColor: palette.separator }]}
      testID={`recent-${entry.pageNumber}`}
    >
      <Mark size="reply" icon="time-outline" />
      <View style={v2.main}>
        <Text style={[typeV2.name, { color: palette.text }]} numberOfLines={nameLines} maxFontSizeMultiplier={NAME_SCALE}>
          {name}
        </Text>
        <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={META_SCALE}>
          {meta}
        </Text>
      </View>
      {display?.nameArabicVoweled ? (
        <ArabicName name={display.nameArabicVoweled} />
      ) : null}
    </Tap>
  );
}

function SurahRowV2({ row, onOpen }: { row: SurahRow; onOpen: (page: number) => void }) {
  const { palette } = useTheme();
  const nameLines = useNameLines();
  const place = placeWord(row.revelationPlace);
  const meta =
    row.ayahCount > 0
      ? t('read.index.surahMeta', { place, count: row.ayahCount, page: row.startPage })
      : t('read.index.surahMetaNoVerses', { place, page: row.startPage });
  return (
    <Tap
      onPress={() => onOpen(row.startPage)}
      accessibilityRole="button"
      accessibilityLabel={`${formatNumber(row.number)}. ${row.nameDisplay}, ${spokenText(meta)}`}
      style={[v2.row, { borderBottomColor: palette.separator }]}
      testID={`surah-${row.number}`}
    >
      <Mark size="reply" label={formatNumber(row.number)} />
      <View style={v2.main}>
        <Text style={[typeV2.name, { color: palette.text }]} numberOfLines={nameLines} maxFontSizeMultiplier={NAME_SCALE}>
          {row.nameDisplay}
        </Text>
        <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={META_SCALE}>
          {meta}
        </Text>
      </View>
      <ArabicName name={row.nameArabicVoweled} />
    </Tap>
  );
}

const v2 = StyleSheet.create({
  titleBlock: { paddingHorizontal: layoutV2.gutter, paddingTop: 12, paddingBottom: 4 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: layoutV2.gutter, paddingTop: 8, paddingBottom: 4 },
  searchField: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, borderRadius: 999, paddingHorizontal: 12 },
  searchMic: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { paddingHorizontal: layoutV2.gutter, paddingTop: layoutV2.rowPad + 8, paddingBottom: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: layoutV2.markGap,
    minHeight: 64,
    paddingVertical: 10,
    paddingHorizontal: layoutV2.gutter,
    borderBottomWidth: layoutV2.hairline,
  },
  main: { flex: 1, minWidth: 0 },
  arabic: { flexShrink: 0, textAlign: 'right' },
});

const styles = StyleSheet.create({
  container: { flex: 1 },
});
