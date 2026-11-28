import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { OnboardingStackParamList } from '../../navigation/OnboardingNavigator';
import { BEGINNER_QUESTIONS, QuestionScreen } from '../../components/onboarding/QuestionScreen';
import { ShortSurahList, SURAH_ROW_MAX_SCALE } from '../../components/beginner/ShortSurahList';
import { useAyahChoice } from '../../components/beginner/useAyahChoice';
import { MemorizationBrowser } from '../../components/MemorizationBrowser';
import { PillButton } from '../../components/v2/PillButton';
import { Sheet } from '../../components/v2/Sheet';
import { Tap } from '../../components/v2/Tap';
import { useTheme } from '../../context/ThemeContext';
import { useHaptics } from '../../design/haptics';
import { ayahCount, pageOfAyah } from '../../lib/ayahKeys';
import { choiceChanges } from '../../lib/beginner/choice';
import { saveSurahAyahs } from '../../lib/beginner/save';
import { BEGINNER_DAILY_PAGES, PICKER_SURAHS } from '../../lib/beginner/surahs';
import type { PageStatus } from '../../lib/memorizationChanges';
import { NBSP } from '../../lib/passages';
import { logger } from '../../lib/logger';
import { layoutV2, typeV2 } from '../../theme/v2';
import { formatNumber, t } from '../../i18n';
import { useOnboardingAccess } from './onboardingAccess';

type NavigationProp = NativeStackNavigationProp<OnboardingStackParamList, 'BeginnerSurahs'>;

const ON_THE_LIST = new Set(PICKER_SURAHS);
const QURAN_SURAHS = 114;
/** The classic picker marks by the ayah here: its page drafts are never used. */
const NO_PAGE_DRAFTS = new Map<number, PageStatus>();
const ignore = () => undefined;

/** The line under the list: what's chosen (or "Know another surah?") and the way to the classic picker, one button. */
function MoreLine({ lead, action, strong, onPress }: { lead: string; action: string; strong: boolean; onPress: () => void }) {
  const { palette } = useTheme();
  return (
    <Tap
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`${lead} ${action}`}
      accessibilityLiveRegion="polite"
      style={styles.more}
      testID="beginner-more"
    >
      {/* The theme's colour on the whole line: the dot between its parts is the line's own text (in dark it was drawn
          black on black). */}
      <Text
        style={[typeV2.body, styles.center, { color: strong ? palette.text : palette.secondary }]}
        maxFontSizeMultiplier={SURAH_ROW_MAX_SCALE}
        testID="beginner-more-line"
      >
        <Text testID="beginner-surahs-summary">{lead}</Text>
        {strong ? `${NBSP}·${NBSP}` : NBSP}
        {/* Held together, so the action never starts a line alone. */}
        <Text style={[styles.action, { color: palette.accentText }]} testID="beginner-more-action">
          {action.split(' ').join(NBSP)}
        </Text>
      </Text>
    </Tap>
  );
}

/**
 * The beginner path's second question (BEGIN-1, BEGIN-9; Revisely Dev; Majd, Nov 28 2026: "it should only show
 * fatiha->fil with an option at the bottom mentioning if they wanna choose something else or if they don't know any to
 * just continue"). Al-Fatihah, then An-Nas back to Al-Fil. With nothing ticked the button is "I don't know any yet", and it
 * goes on all the same (Home then starts them on Al-Fatihah, BEGIN-2); with something chosen, "Continue". "Choose from all
 * 114" opens the classic picker (MemorizationBrowser: surahs, juz, hizb; "since maybe they just know random stuff") on
 * the same choice, by the ayah, so a pick in either shows in both; what it adds beyond the eleven is listed under "Also
 * chosen". The choice is saved by the ayah (MEM-1), not logged (as setup's juz are), and the rest of setup is the day's
 * start and the reminder.
 */
export default function BeginnerSurahsScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { palette } = useTheme();
  const haptics = useHaptics();
  const { height } = useWindowDimensions();
  const { pages, updatePages } = useOnboardingAccess();
  const { choice, bySurah, toggleSurah, byAyah } = useAyahChoice(pages);
  const [all, setAll] = useState(false);
  const [saving, setSaving] = useState(false);

  // Whole surahs ticked; surahs partly chosen (a juz's part of one, from the classic picker) with how much.
  const whole = useMemo(() => new Set([...bySurah].filter(([s, n]) => n >= ayahCount(s)).map(([s]) => s)), [bySurah]);
  const part = useMemo(() => new Map([...bySurah].filter(([s, n]) => n < ayahCount(s))), [bySurah]);

  // Beyond the eleven: what's chosen, and what was when the classic picker last closed (so a row unticked here stays put
  // until then). What the account already knows counts from the start (setting up again).
  const chosenBeyond = useMemo(() => [...bySurah.keys()].filter((s) => !ON_THE_LIST.has(s)), [bySurah]);
  const [listed, setListed] = useState<number[]>([]);
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || pages.length === 0) return;
    seeded.current = true;
    setListed(chosenBeyond);
  }, [pages, chosenBeyond]);
  const beyond = useMemo(() => [...new Set([...listed, ...chosenBeyond])].sort((a, b) => a - b), [listed, chosenBeyond]);

  const closeAll = () => {
    setAll(false);
    setListed(chosenBeyond);
  };

  // An ayah chosen on a page the phone hasn't loaded yet (a new account's pages arrive in two batches): saving now would
  // leave it out, so Continue waits for it (as ONBOARD-1's juz do).
  const loaded = useMemo(() => new Set(pages.map((p) => p.pageNumber)), [pages]);
  const waiting = useMemo(() => [...choice.added].some((k) => !loaded.has(pageOfAyah(k))), [choice, loaded]);

  const toggle = (sura: number) => {
    haptics.selection();
    toggleSurah(sura);
  };

  const onContinue = async () => {
    if (saving || waiting) return;
    setSaving(true);
    try {
      await saveSurahAyahs({ pages, updatePages }, choiceChanges(choice), { now: new Date().toISOString(), logDay: null });
      navigation.navigate('DayStart', {
        journeyStage: 'in_progress',
        scheduleMode: 'pages',
        dailyCapacity: BEGINNER_DAILY_PAGES,
        dailyJuzCount: 1,
        path: 'beginner',
      });
    } catch (err) {
      logger.error('Onboarding: saving the beginner’s surahs failed', err);
    } finally {
      setSaving(false);
    }
  };

  // Every surah with any ayah chosen counts (a part of one too: its row says how much).
  const count = bySurah.size;
  const chosenLine = t('beginner.surahs.chosen', { count });
  const total = formatNumber(QURAN_SURAHS);

  return (
    <QuestionScreen
      step={2}
      total={BEGINNER_QUESTIONS}
      title={t('beginner.surahs.title')}
      subtitle={t('beginner.surahs.subtitle')}
      onBack={() => navigation.goBack()}
      testID="beginner-surahs"
      foot={
        <>
          <MoreLine
            lead={count > 0 ? chosenLine : t('beginner.surahs.moreLead')}
            action={count > 0 ? t('beginner.surahs.another') : t('beginner.surahs.more', { n: total })}
            strong={count > 0}
            onPress={() => setAll(true)}
          />
          <PillButton
            title={waiting ? t('onboarding.juz.loading') : count > 0 ? t('onboarding.continue') : t('beginner.surahs.noneYet')}
            size="lg"
            onPress={onContinue}
            disabled={waiting}
            busy={saving}
            testID="beginner-surahs-continue"
          />
        </>
      }
    >
      <ShortSurahList surahs={PICKER_SURAHS} chosen={whole} partial={part} onToggle={toggle} testID="beginner-surah" />
      {beyond.length > 0 ? (
        <>
          <Text style={[typeV2.meta, styles.also, { color: palette.secondary }]} maxFontSizeMultiplier={SURAH_ROW_MAX_SCALE} testID="beginner-also-title">
            {t('beginner.surahs.also')}
          </Text>
          <ShortSurahList surahs={beyond} chosen={whole} partial={part} onToggle={toggle} testID="beginner-also" />
        </>
      ) : null}

      {/* The classic picker (the store app's surahs, juz and hizb), on the same choice, by the ayah. */}
      <Sheet
        visible={all}
        onClose={closeAll}
        title={t('beginner.surahs.allTitle', { n: total })}
        pinned={
          <View style={styles.sheetFoot}>
            {count > 0 ? (
              <Text
                style={[typeV2.meta, styles.center, { color: palette.secondary }]}
                maxFontSizeMultiplier={SURAH_ROW_MAX_SCALE}
                testID="beginner-all-summary"
              >
                {chosenLine}
              </Text>
            ) : null}
            <PillButton title={t('common.done')} size="lg" onPress={closeAll} testID="beginner-all-done" />
          </View>
        }
        testID="beginner-all-sheet"
      >
        {/* Out over the sheet's gutter: the list's rows bring their own. */}
        <View style={styles.sheetList}>
          <ScrollView style={{ maxHeight: height * 0.62 }} testID="beginner-all-scroll">
            <MemorizationBrowser
              pages={pages}
              pendingChanges={NO_PAGE_DRAFTS}
              onChange={ignore}
              byAyah={byAyah}
              markMode
              hideMarkToggle
            />
          </ScrollView>
        </View>
      </Sheet>
    </QuestionScreen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  more: { alignSelf: 'stretch', minHeight: 44, justifyContent: 'center' },
  action: { fontWeight: '600' },
  also: { marginTop: 24, marginBottom: 8 },
  sheetList: { marginHorizontal: -layoutV2.gutter },
  sheetFoot: { paddingTop: 8, gap: 10 },
});
