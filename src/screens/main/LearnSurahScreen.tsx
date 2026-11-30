import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { TopSafeAreaView } from '../../components/SafeAreaView';
import { PillButton } from '../../components/v2/PillButton';
import { Tap } from '../../components/v2/Tap';
import { IconButton, TopBar } from '../../components/v2/TopBar';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import { useHaptics } from '../../design/haptics';
import { useReduceMotion } from '../../design/motion';
import { currentLanguage, t } from '../../i18n';
import { backIcon, forwardIcon } from '../../i18n/direction';
import { ayahCount } from '../../lib/ayahKeys';
import {
  ayahMark,
  LEARN_STEPS,
  LEARN_VOICE,
  learnOptions,
  meaningCredit,
  meaningOf,
  meaningSource,
  surahText,
  withoutPauseMarks,
  type LearnStep,
  type Meaning,
} from '../../lib/beginner/learn';
import { MeaningText } from '../../components/beginner/MeaningText';
import { AyahArabic } from '../../components/home/feed/AyahArabic';
import { saveSurahAyahs } from '../../lib/beginner/save';
import { BEGINNER_SURAHS, knownSurahs, nextSurahOnPath, surahChoiceChanges } from '../../lib/beginner/surahs';
import { useBeginnerHome } from '../../hooks/useBeginnerHome';
import { getRevisionDayForUser } from '../../lib/fajrBoundary';
import { logger } from '../../lib/logger';
import { setPresenting } from '../../lib/nowPlaying';
import { openWebPage } from '../../lib/openWebPage';
import { surahNameIn } from '../../lib/passages';
import { getRecitation, resolveVoice, STYLE_INFO, type RecitationState } from '../../lib/recitation';
import { getSaheehVerse, peekSaheehVerse } from '../../lib/saheeh';
import type { HomeStackParamList } from '../../navigation/MainNavigator';
import { layoutV2, typeV2 } from '../../theme/v2';

type Nav = NativeStackNavigationProp<HomeStackParamList, 'LearnSurah'>;
type Route = RouteProp<HomeStackParamList, 'LearnSurah'>;

/** The recitation this screen starts (lib/recitation's owner), so it reacts only to its own. */
const OWNER = 'learn-surah';
/** The ayah's Arabic: large, reading text (it grows with Dynamic Type and wraps). */
const ARABIC = 28;
/** Above and below the chosen ayah, in its card, and the others: a pause mark on an ayah's first line reaches into it. */
const CARD_PAD = 18;
const OTHER_PAD = 12;
const PLAY = 64;
/** Beside "I can recite it", as tall as it: on a short phone the foot is then no taller than the button by itself. */
const PLAY_COMPACT = 48;
/** Shorter than this (an SE is 667) a screen has less room, and text past this is larger than most: both want the compact foot. */
const ROOMY_HEIGHT = 700;
const LARGER_TEXT = 1.4;

/**
 * Each ayah's meaning (BEGIN-7): Saheeh International's English, in English, every verse (its footnote numbers raised, its
 * footnotes kept), "loading" until its surah is read from the phone or fetched, "offline" when it can't be (not on the
 * phone and no connection), and null in another language (no English shown there).
 */
type MeaningState = Meaning | 'loading' | 'offline' | null;

function useMeanings(sura: number, ayahs: number): MeaningState[] {
  const english = currentLanguage() === 'en';
  const read = useCallback(
    (failed: boolean): MeaningState[] =>
      Array.from({ length: ayahs }, (_, i) => {
        if (!english) return null;
        return meaningOf(peekSaheehVerse(sura, i + 1)) ?? (failed ? 'offline' : 'loading');
      }),
    [english, sura, ayahs],
  );
  const [meanings, setMeanings] = useState(() => read(false));
  useEffect(() => {
    if (!english) return undefined;
    let live = true;
    setMeanings(read(false));
    Promise.all(Array.from({ length: ayahs }, (_, i) => getSaheehVerse(sura, i + 1).then(() => true, () => false)))
      .then((got) => {
        if (live) setMeanings(read(got.some((ok) => !ok)));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [english, sura, ayahs, read]);
  return meanings;
}


/**
 * Learn (BEGIN-7, Revisely Dev), from a beginner's Home: a whole surah, its ayahs in order and numbered, one of them
 * chosen. Listen plays it three times, slowly, in Al-Husary's Mu'allim recitation; Repeat adds a pause after each play to
 * say it back; Without looking hides the ayahs until "Show the ayah". Its meaning is under it (Saheeh International, in
 * English). The player is at the foot with "I can recite it" (Majd, Nov 29 2026, board 8), which memorizes the surah by the
 * ayah and logs it on today (BEGIN-8); then Learned names the next surah on the path.
 */
export default function LearnSurahScreen() {
  const navigation = useNavigation<Nav>();
  const { sura } = useRoute<Route>().params;
  // Capture-only: opened on an ayah.
  const startAt = (useRoute().params as { ayah?: number }).ayah ?? 1;
  const { palette } = useTheme();
  const haptics = useHaptics();
  const { user, pages, updatePages } = useApp();
  const total = ayahCount(sura);
  const name = surahNameIn(sura);

  const [index, setIndex] = useState(startAt - 1);
  const [step, setStep] = useState<LearnStep>('listen');
  const [shown, setShown] = useState(false);
  const [text, setText] = useState<string[] | 'loading' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [learned, setLearned] = useState(false);
  const meanings = useMeanings(sura, total);
  // Whether Home was a beginner's when this opened: Learned says it changed only when it did (BEGIN-10).
  const beginner = useBeginnerHome();
  const [homeWas] = useState(beginner.on);

  useEffect(() => {
    let live = true;
    setText('loading');
    surahText(sura, total)
      .then((ayahs) => live && setText(ayahs))
      .catch((err) => {
        logger.warn('Learn: the surah’s text did not load', err);
        if (live) setText('failed');
      });
    return () => {
      live = false;
    };
  }, [sura, total, attempt]);

  // The one player: set for Learn while it plays here, and given back as it was (the reader's Audio Options) after.
  const recitation = getRecitation();
  const [playback, setPlayback] = useState<RecitationState>(recitation.getState());
  useEffect(() => recitation.subscribe(setPlayback), [recitation]);
  useEffect(() => {
    const before = { options: recitation.getOptions(), voice: recitation.getVoice() };
    return () => {
      recitation.stop(OWNER);
      recitation.setOptions(before.options);
      recitation.setVoice(before.voice);
      setPresenting(OWNER, false);
    };
  }, [recitation]);
  const mine = playback.owner === OWNER && playback.status !== 'idle';
  const playing = mine && (playback.status === 'playing' || playback.status === 'loading');
  // While it plays here, the mini player steps aside.
  useEffect(() => setPresenting(OWNER, mine), [mine]);

  // Less room: the foot is one row, the player beside the button (under each other when the words don't fit).
  const { height, fontScale } = useWindowDimensions();
  const larger = fontScale > LARGER_TEXT;
  const compact = larger || height < ROOMY_HEIGHT;

  // The ayah chosen comes to the top; again as its meaning or another step moves it, until they scroll themselves.
  // Choosing an ayah draws it anew, so it is laid out (onAyahLayout) after everything above it.
  const scroll = useRef<ScrollView>(null);
  const following = useRef(startAt > 1);
  const still = useReduceMotion();
  // The surah is under the steps: a line there, or its words are cut off under nothing.
  const [under, setUnder] = useState(false);
  const choose = (i: number) => {
    const next = Math.max(0, Math.min(total - 1, i));
    if (next === index) return;
    following.current = true;
    setIndex(next);
  };
  const chooseStep = (next: LearnStep) => {
    following.current = true;
    setStep(next);
  };
  const onAyahLayout = (y: number) => {
    if (following.current) scroll.current?.scrollTo({ y: index === 0 ? 0 : y, animated: !still });
    // Capture-only: again once everything is laid out.
    if (startAt > 1) setTimeout(() => scroll.current?.scrollTo({ y, animated: false }), 1200);
  };

  // Another ayah or step: what was playing stops, and a hidden ayah is hidden again.
  useEffect(() => {
    recitation.stop(OWNER);
    setShown(false);
  }, [index, step, recitation]);

  const onPlay = () => {
    haptics.selection();
    if (playing) {
      recitation.pause();
      return;
    }
    if (mine && playback.status === 'paused') {
      recitation.resume();
      return;
    }
    recitation.setVoice(LEARN_VOICE);
    recitation.setOptions(learnOptions(step));
    // This ayah alone: Learn moves on when they do.
    recitation.play({ sura, ayah: index + 1 }, () => null, OWNER);
  };

  const onRecite = async () => {
    if (saving || !user) return;
    setSaving(true);
    try {
      recitation.stop(OWNER);
      const known = knownSurahs(pages);
      await saveSurahAyahs({ pages, updatePages }, surahChoiceChanges(known, new Set([...known, sura]), false), {
        now: new Date().toISOString(),
        logDay: getRevisionDayForUser(user),
      });
      haptics.success();
      setLearned(true);
    } catch (err) {
      logger.error('Learn: saving the surah failed', err);
      Alert.alert(t('beginner.learn.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  if (learned) return <Learned sura={sura} homeWas={homeWas} onDone={() => navigation.goBack()} onNext={(next) => navigation.replace('LearnSurah', { sura: next })} />;

  const hint = step === 'listen' ? t('beginner.learn.listenHint') : step === 'repeat' ? t('beginner.learn.repeatHint') : t('beginner.learn.recallHint');
  const hidden = step === 'recall' && !shown;
  const current = meanings[index];
  const ayahs = Array.isArray(text) ? text : null;
  // A meaning on screen, whose version the credit names: one file holds a surah, so they are the same one.
  const found = (m: MeaningState): m is Meaning => m !== null && typeof m === 'object';
  const credit = hidden ? null : step === 'recall' ? (found(current) ? current : null) : (meanings.find(found) ?? null);

  const voice = resolveVoice(LEARN_VOICE);
  const voiceLine = (
    <Text style={[typeV2.meta, styles.center, { color: palette.secondary }]} maxFontSizeMultiplier={1.6} testID="learn-voice">
      {t('beginner.learn.voice', { voice: `${voice.reciter.short} · ${STYLE_INFO[voice.style].label}` })}
    </Text>
  );
  // Alone (Without looking), between right-to-left marks: with no word beside it, its brackets would face outwards.
  const mark = (i: number, alone = false) => (
    <Text style={{ color: palette.secondary }}>{alone ? `\u200f${ayahMark(i + 1)}\u200f` : ayahMark(i + 1)}</Text>
  );

  // VoiceOver and TalkBack are given the words and the number, without the pause marks.
  const spoken = (i: number) => `${withoutPauseMarks(ayahs?.[i] ?? '')} ${ayahMark(i + 1)}`;

  return (
    <TopSafeAreaView style={[styles.container, { backgroundColor: palette.bg }]}>
      <TopBar title={name} onBack={() => navigation.goBack()} separator />
      {/* Over the surah at every text size: scrolled with it, getting back to them took five screens at the largest. */}
      <View style={[styles.steps, larger && styles.stepsLarger, { borderBottomColor: under ? palette.separator : 'transparent' }]} testID="learn-steps-bar">
        <StepChips value={step} onChange={chooseStep} tight={larger} />
      </View>
      <ScrollView
        ref={scroll}
        style={styles.scroll}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={styles.content}
        onScrollBeginDrag={() => {
          following.current = false;
        }}
        onScroll={(e) => setUnder(e.nativeEvent.contentOffset.y > HINT_TOP)}
        scrollEventThrottle={16}
        testID="learn-surah"
      >
        <Text style={[typeV2.meta, styles.center, styles.hint, { color: palette.secondary }]} maxFontSizeMultiplier={1.6} testID="learn-hint">
          {t('beginner.learn.ayahOf', { n: index + 1, total })}
          {' · '}
          {hint}
        </Text>

        {/* The whole surah in order, the ayah chosen large and highlighted. */}
        {Array.from({ length: ayahs ? total : 1 }, (_, row) => {
          const i = ayahs ? row : index;
          if (i === index) {
            return (
              <View
                key={`chosen-${i}`}
                style={[styles.card, { backgroundColor: palette.highlight }]}
                onLayout={(e) => onAyahLayout(e.nativeEvent.layout.y)}
                testID="learn-ayah"
              >
                {text === 'loading' ? (
                  <ActivityIndicator color={palette.secondary} testID="learn-loading" />
                ) : text === 'failed' ? (
                  <View style={styles.failed}>
                    <Text style={[typeV2.body, styles.center, { color: palette.secondary }]}>{t('beginner.learn.loadFailed')}</Text>
                    <PillButton title={t('common.tryAgain')} variant="outline" onPress={() => setAttempt((n) => n + 1)} testID="learn-retry" />
                  </View>
                ) : hidden ? (
                  <>
                    <AyahArabic text="" size={ARABIC} style={styles.center}>
                      {mark(i, true)}
                    </AyahArabic>
                    <PillButton title={t('beginner.learn.show')} variant="outline" onPress={() => setShown(true)} testID="learn-show" />
                  </>
                ) : (
                  <>
                    <AyahArabic
                      text={ayahs?.[i] ?? ''}
                      size={ARABIC}
                      space={CARD_PAD}
                      style={[styles.center, { color: palette.text }]}
                      accessibilityLabel={spoken(i)}
                      testID="learn-arabic"
                    >
                      {'\u00a0'}
                      {mark(i)}
                    </AyahArabic>
                    {current === 'loading' || current === 'offline' ? (
                      // Never a silent blank: while it loads, or offline before its surah is on the phone, it says so.
                      <Text style={[typeV2.meta, styles.center, styles.meaning, { color: palette.secondary }]} testID={`learn-meaning-${current}`}>
                        {current === 'loading' ? t('beginner.learn.meaningLoading') : t('beginner.learn.meaningOffline')}
                      </Text>
                    ) : current ? (
                      <MeaningText
                        meaning={current}
                        style={[typeV2.menu, styles.center, styles.meaning, { color: palette.text }]}
                        testID="learn-meaning"
                      />
                    ) : null}
                  </>
                )}
              </View>
            );
          }
          // Another ayah, quieter: a tap chooses it.
          const meaning = meanings[i];
          return (
            <Tap
              key={i}
              onPress={() => choose(i)}
              accessibilityRole="button"
              accessibilityLabel={t('beginner.learn.ayahOf', { n: i + 1, total })}
              style={[styles.other, { borderTopColor: palette.separator }]}
              testID={`learn-ayah-${i + 1}`}
            >
              <AyahArabic text={step === 'recall' ? '' : (ayahs?.[i] ?? '')} size={20} space={OTHER_PAD} style={[styles.center, { color: palette.secondary }]}>
                {step === 'recall' ? null : '\u00a0'}
                {mark(i, step === 'recall')}
              </AyahArabic>
              {step !== 'recall' && meaning && typeof meaning === 'object' ? (
                <MeaningText meaning={meaning} style={[typeV2.body, styles.center, { color: palette.secondary }]} testID={`learn-ayah-${i + 1}-meaning`} />
              ) : null}
            </Tap>
          );
        })}
        {/* What QuranEnc asks to be named, once for the surah, with the meanings on screen (TRANS-2). */}
        {ayahs && credit ? (
          <View style={styles.credit}>
            <MeaningCredit meaning={credit} />
          </View>
        ) : null}
        {compact ? <View style={styles.voiceEnd}>{voiceLine}</View> : null}
      </ScrollView>
      <View style={[styles.foot, compact && styles.footCompact, { borderTopColor: palette.separator, backgroundColor: palette.bg }]} testID="learn-foot">
        <View style={[styles.player, compact && styles.playerCompact]} testID="learn-player">
          <IconButton icon={backIcon()} label={t('beginner.learn.previous')} onPress={() => choose(index - 1)} testID="learn-previous" />
          {step === 'recall' ? (
            // Nothing to play without looking: the arrows stay where they are.
            <View style={compact ? styles.playCompact : styles.play} />
          ) : (
            <Tap
              onPress={onPlay}
              accessibilityRole="button"
              accessibilityLabel={playing ? t('beginner.learn.pause') : t('beginner.learn.play')}
              style={[compact ? styles.playCompact : styles.play, { backgroundColor: palette.primary }]}
              testID="learn-play"
            >
              <Ionicons name={playing ? 'pause' : 'play'} size={compact ? 24 : 30} color={palette.onPrimary} style={playing ? undefined : styles.playGlyph} />
            </Tap>
          )}
          <IconButton icon={forwardIcon()} label={t('beginner.learn.nextAyah')} onPress={() => choose(index + 1)} testID="learn-next-ayah" />
        </View>
        {compact ? null : voiceLine}
        <PillButton
          title={t('beginner.learn.recite')}
          size="lg"
          onPress={onRecite}
          busy={saving}
          style={compact ? styles.reciteCompact : undefined}
          testID="learn-recite"
        />
      </View>
    </TopSafeAreaView>
  );
}

/** What QuranEnc's terms ask to be named with its text (TRANS-2), as under the reader's, its name a link to the page. */
function MeaningCredit({ meaning }: { meaning: Meaning }) {
  const { palette } = useTheme();
  const source = meaningSource();
  return (
    <Text style={[typeV2.meta, styles.center, { color: palette.secondary }]} maxFontSizeMultiplier={1.6} testID="learn-credit">
      {meaningCredit(meaning)}
      {' · '}
      <Text
        style={{ color: palette.link }}
        onPress={() => void openWebPage(source.url)}
        accessibilityRole="link"
        accessibilityLabel={t('verse.sheet.opensWebsite', { name: source.label })}
        testID="learn-credit-link"
      >
        {source.label}
      </Text>
    </Text>
  );
}

/**
 * The three steps as chips that wrap onto a second line rather than clip ("Without looking" is too long for a third of an
 * SE's width): the chosen one in ink. `tight`, at larger text: closer together, so an SE still has them on one.
 */
function StepChips({ value, onChange, tight }: { value: LearnStep; onChange: (step: LearnStep) => void; tight: boolean }) {
  const { palette } = useTheme();
  const haptics = useHaptics();
  const label = (s: LearnStep) => (s === 'listen' ? t('beginner.learn.listen') : s === 'repeat' ? t('beginner.learn.repeat') : t('beginner.learn.recall'));
  return (
    <View style={[styles.chips, tight && styles.chipsTight]} accessibilityRole="tablist" testID="learn-steps">
      {LEARN_STEPS.map((s) => {
        const selected = s === value;
        return (
          <Tap
            key={s}
            onPress={() => {
              if (selected) return;
              haptics.selection();
              onChange(s);
            }}
            accessibilityRole="tab"
            accessibilityLabel={label(s)}
            accessibilityState={{ selected }}
            style={[styles.chip, tight && styles.chipTight, selected ? { backgroundColor: palette.text } : { borderWidth: 1, borderColor: palette.outline }]}
            testID={`learn-step-${s}`}
          >
            <Text style={[typeV2.name, styles.center, { color: selected ? palette.bg : palette.text }]} maxFontSizeMultiplier={1.4}>
              {label(s)}
            </Text>
          </Tap>
        );
      })}
    </View>
  );
}

/**
 * Learned (BEGIN-8): it's memorized and part of the revision, how many they know, and the next surah on the path. With
 * the path done, Home goes on as today's (BEGIN-10): when it switched just now (`homeWas`: a beginner's when Learn opened),
 * it says so, and where "Learn new surahs" brings it back.
 */
function Learned({ sura, homeWas, onDone, onNext }: { sura: number; homeWas: boolean; onDone: () => void; onNext: (sura: number) => void }) {
  const { palette } = useTheme();
  const { pages } = useApp();
  const known = useMemo(() => knownSurahs(pages), [pages]);
  const next = nextSurahOnPath(known);
  const home = useBeginnerHome();
  const onPath = BEGINNER_SURAHS.filter((s) => known.has(s)).length;
  return (
    <TopSafeAreaView style={[styles.container, { backgroundColor: palette.bg }]}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.learned} testID="learn-learned">
        <View style={[styles.done, { backgroundColor: palette.accentSubtle }]}>
          <Ionicons name="checkmark" size={50} color={palette.accentText} />
        </View>
        <Text style={[styles.learnedTitle, styles.center, { color: palette.text }]} accessibilityRole="header" maxFontSizeMultiplier={1.6} testID="learn-learned-title">
          {t('beginner.learn.learnedTitle', { surah: surahNameIn(sura) })}
        </Text>
        <Text style={[typeV2.body, styles.center, { color: palette.secondary }]} maxFontSizeMultiplier={1.6} testID="learn-learned-body">
          {t('beginner.learn.learnedBody', { count: known.size })}
        </Text>
        <Text style={[typeV2.meta, styles.center, { color: palette.secondary }]} maxFontSizeMultiplier={1.6} testID="learn-learned-path">
          {t('beginner.learn.learned', { count: onPath, total: BEGINNER_SURAHS.length })}
        </Text>
        {next != null ? (
          <Tap
            onPress={() => onNext(next)}
            accessibilityRole="button"
            accessibilityLabel={`${t('beginner.learn.nextOnPath')}: ${t('beginner.learn.nextLabel', { surah: surahNameIn(next), ayahs: t('beginner.surahs.ayahs', { count: ayahCount(next) }) })}`}
            style={[styles.nextRow, { borderColor: palette.separator }]}
            testID="learn-learned-next"
          >
            <View style={styles.flex}>
              <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={1.6}>
                {t('beginner.learn.nextOnPath')}
              </Text>
              <Text style={[typeV2.barTitle, { color: palette.text }]} maxFontSizeMultiplier={1.6} testID="learn-learned-next-name">
                {surahNameIn(next)}
                {' · '}
                {t('beginner.surahs.ayahs', { count: ayahCount(next) })}
              </Text>
            </View>
            <Ionicons name={forwardIcon()} size={18} color={palette.secondary} />
          </Tap>
        ) : (
          <Text style={[typeV2.body, styles.center, { color: palette.text }]} maxFontSizeMultiplier={1.6} testID="learn-learned-all">
            {homeWas && !home.on ? t('beginner.learn.allDoneHome', { setting: t('beginner.setting.title') }) : t('beginner.learn.allDone')}
          </Text>
        )}
      </ScrollView>
      <View style={[styles.foot, { borderTopColor: palette.separator }]}>
        <PillButton title={t('beginner.learn.done')} size="lg" onPress={onDone} testID="learn-done" />
      </View>
    </TopSafeAreaView>
  );
}

/** The space over the hint, the surah's first words: scrolled further than this, words are under the steps. */
const HINT_TOP = 4;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  scroll: { flex: 1 },
  content: { paddingBottom: 24 },
  steps: { paddingHorizontal: layoutV2.gutter, paddingTop: layoutV2.rowPad, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  center: { textAlign: 'center' },
  flex: { flex: 1, minWidth: 0 },
  stepsLarger: { paddingTop: 8 },
  hint: { marginTop: HINT_TOP, marginBottom: 16, paddingHorizontal: layoutV2.gutter },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  chip: { minHeight: 32, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6, alignItems: 'center', justifyContent: 'center' },
  chipsTight: { gap: 4 },
  chipTight: { paddingHorizontal: 8 },
  card: { paddingHorizontal: 20, paddingVertical: CARD_PAD, gap: 6, minHeight: 120, justifyContent: 'center', alignItems: 'stretch' },
  meaning: { marginTop: 4 },
  failed: { gap: 12, alignItems: 'center' },
  player: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28 },
  playerCompact: { gap: 16 },
  play: { width: PLAY, height: PLAY, borderRadius: PLAY / 2, alignItems: 'center', justifyContent: 'center' },
  playCompact: { width: PLAY_COMPACT, height: PLAY_COMPACT, borderRadius: PLAY_COMPACT / 2, alignItems: 'center', justifyContent: 'center' },
  // The play triangle's weight sits to the left of its box: nudged so it looks centred.
  playGlyph: { marginStart: 4 },
  credit: { paddingTop: 12, paddingHorizontal: layoutV2.gutter },
  voiceEnd: { paddingTop: 16, paddingHorizontal: layoutV2.gutter },
  other: { paddingHorizontal: 20, paddingVertical: OTHER_PAD, gap: 2, borderTopWidth: StyleSheet.hairlineWidth, opacity: 0.75 },
  foot: { paddingHorizontal: layoutV2.gutter, paddingTop: 10, paddingBottom: 16, gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
  footCompact: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 16, rowGap: 8 },
  // Beside the player, taking what is left of the row; under it, the whole row, when its words don't fit beside.
  reciteCompact: { alignSelf: 'auto', flexGrow: 1, flexShrink: 0 },
  learned: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 28, paddingVertical: 32, gap: 10 },
  done: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 10 },
  learnedTitle: { fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.5 },
  nextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 18,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
