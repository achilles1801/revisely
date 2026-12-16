// The moments (SEAL-6, Revisely Dev): what finishing just did, over whatever screen it happened on. A pick done: its card turns gold.
// A juz whole: its seal stamps down and joins the shelf, once for each juz, ever. The thirtieth: every seal comes into the Qur'an seal.
// Kept with the account: the juz shown sealed (`sealsSeen`), so a seal that goes and comes back never stamps again (Majd, Dec 4 2026).
// The surah he was memorizing, memorized whole, is no longer the one: none is chosen until he chooses the next (SEAL-3), which the
// moment's button asks him to do.

import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import { hapticOf } from '../../design/haptics';
import { useReduceMotion } from '../../design/motion';
import { useSurahSets } from '../../hooks/useSurahSets';
import { formatNumber, formatPercentage, t } from '../../i18n';
import { surahName } from '../../lib/passages';
import { nextMoment, type Moment } from '../../lib/surahSets/moments';
import type { SurahSets } from '../../lib/surahSets/model';
import { navigationRef } from '../../navigation/navigationRef';
import { typeV2 } from '../../theme/v2';
import { useModalTurn } from '../v2/modalTurn';
import { DISMISS_FALLBACK_MS } from '../v2/Sheet';
import { Tap } from '../v2/Tap';
import { Text } from '../v2/Text';
import { GOLD, QuranSeal, Seal } from './Seal';
import { SurahCardView } from './SurahCard';

export function SurahSetsMoments() {
  const { on, model, seen, saveSeen, active, clearActive } = useSurahSets();
  // Whether the account has ever kept its shown seals (useSurahSets reads them as a list, empty when none).
  const { user } = useApp();
  const before = useRef<SurahSets | null>(null);
  const [moment, setMoment] = useState<{ m: Moment; after: SurahSets; before: SurahSets | null } | null>(null);
  const kept = user?.sealsSeen === undefined ? undefined : seen;
  useEffect(() => {
    if (!on || !user) {
      before.current = null;
      return;
    }
    const step = nextMoment(before.current, model, kept);
    if (step.seen) saveSeen(step.seen).catch(() => undefined);
    if (step.moment) setMoment({ m: step.moment, after: model, before: before.current });
    before.current = model;
    // Only a change of what is memorized (or of the account) is a step; `kept` follows from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, model, user?.id]);
  // Finished, however it was marked (here, offline, on another phone): none is chosen now.
  const finished = on && active != null && model.wholeSurahs.includes(active);
  useEffect(() => {
    if (finished) clearActive().catch(() => undefined);
  }, [finished, clearActive]);
  if (!moment) return null;
  return <MomentModal moment={moment.m} after={moment.after} before={moment.before} onClose={() => setMoment(null)} />;
}

function MomentModal({ moment, after, before, onClose }: { moment: Moment; after: SurahSets; before: SurahSets | null; onClose: () => void }) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const still = useReduceMotion();
  const [visible, setVisible] = useState(true);
  const { turn, release } = useModalTurn(visible);
  useEffect(() => {
    if (turn) return;
    if (Platform.OS !== 'ios') {
      release();
      return;
    }
    const timer = setTimeout(release, DISMISS_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [turn, release]);
  const scale = useSharedValue(still ? 1 : 2.4);
  const turnY = useSharedValue(still ? 0 : 90);
  const fade = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!turn) return;
    hapticOf('success').catch(() => undefined);
    if (still) return;
    scale.value = withSequence(withTiming(0.92, { duration: 420, easing: Easing.out(Easing.cubic) }), withSpring(1, { damping: 9 }));
    turnY.value = withTiming(0, { duration: 520, easing: Easing.out(Easing.back(1.4)) });
    fade.value = withDelay(300, withTiming(1, { duration: 400 }));
  }, [turn, still, scale, turnY, fade]);
  const stamp = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const flip = useAnimatedStyle(() => ({ transform: [{ perspective: 800 }, { rotateY: `${turnY.value}deg` }] }));
  const words = useAnimatedStyle(() => ({ opacity: fade.value }));
  const close = (next?: boolean) => {
    setVisible(false);
    onClose();
    // To choose the next surah, unless he is memorizing one still (another pick finished).
    if (next && navigationRef.isReady()) navigationRef.navigate('ActivityTab', { screen: 'SurahSets', params: after.current ? undefined : { choose: true } });
  };
  let body: React.ReactNode;
  if (moment.kind === 'surah') {
    const card = after.cards.find((c) => c.surah === moment.surah)!;
    const set = after.sets.find((s) => s.cards.some((c) => c.surah === moment.surah))!;
    const j = after.juz[set.juz - 1];
    const was = before?.juz[set.juz - 1];
    body = (
      <>
        <Animated.View style={flip}>
          <SurahCardView card={card} width={170} />
        </Animated.View>
        <Animated.View style={[styles.words, words]}>
          <Text style={[typeV2.largeTitle, styles.center, { color: GOLD.lo }]}>{t('surahSets.moment.surahDone', { surah: surahName(card.surah) })}</Text>
          <Text style={[typeV2.body, styles.center, { color: palette.text }]}>{t('surahSets.moment.inSet', { done: formatNumber(set.cards.filter((c) => c.done).length), count: formatNumber(set.cards.length), juz: formatNumber(set.juz) })}</Text>
          {was ? <Text style={[typeV2.body, styles.center, styles.strong, { color: GOLD.lo }]}>{t('surahSets.moment.juzNow', { juz: formatNumber(set.juz), from: formatPercentage((was.memorized / was.pages) * 100), to: formatPercentage((j.memorized / j.pages) * 100) })}</Text> : null}
        </Animated.View>
      </>
    );
  } else if (moment.kind === 'juz') {
    const finished = before ? after.cards.find((c) => c.done && !before.cards.find((b) => b.surah === c.surah)?.done) : null;
    body = (
      <>
        <Animated.View style={stamp}>
          <Seal juz={moment.juz} size={132} state="gold" testID="surah-moment-seal" />
        </Animated.View>
        <Animated.View style={[styles.words, words]}>
          <Text style={[typeV2.largeTitle, styles.center, { color: GOLD.lo }]}>{t('surahSets.moment.sealed', { juz: formatNumber(moment.juz) })}</Text>
          {finished ? <Text style={[typeV2.body, styles.center, { color: palette.text }]}>{t('surahSets.moment.finished', { surah: surahName(finished.surah), count: formatNumber(after.sealed.length) })}</Text> : null}
          <View style={styles.shelf}>{after.sealed.map((j) => <Seal key={j} juz={j} size={40} state="gold" />)}</View>
        </Animated.View>
      </>
    );
  } else {
    body = (
      <>
        <Animated.View style={stamp}>
          <QuranSeal size={150} on testID="surah-moment-quran" />
        </Animated.View>
        <Animated.View style={[styles.words, words]}>
          <Text style={[typeV2.largeTitle, styles.center, { color: GOLD.lo }]}>{t('surahSets.moment.quran')}</Text>
          <Text style={[typeV2.body, styles.center, { color: palette.text }]}>{t('surahSets.moment.quranSub')}</Text>
          <Text style={[typeV2.meta, styles.center, styles.strong, { color: GOLD.lo }]}>{t('surahSets.moment.quranFoot')}</Text>
        </Animated.View>
      </>
    );
  }
  return (
    <Modal visible={turn} transparent animationType="fade" onRequestClose={() => close()} onDismiss={release}>
      <View style={[styles.root, { backgroundColor: palette.bg, paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 }]} testID={`surah-moment-${moment.kind}`}>
        <View style={styles.middle}>{body}</View>
        <View style={styles.buttons}>
          {moment.kind !== 'quran' ? (
            <Tap onPress={() => close(true)} accessibilityRole="button" style={[styles.button, { backgroundColor: palette.primary }]} testID="surah-moment-next">
              <Text style={[typeV2.body, styles.strong, { color: palette.onPrimary }]} maxFontSizeMultiplier={1.4}>{t('surahSets.moment.next')}</Text>
            </Tap>
          ) : null}
          <Tap onPress={() => close()} accessibilityRole="button" style={styles.done} testID="surah-moment-done">
            <Text style={[typeV2.body, styles.strong, { color: palette.accentText }]} maxFontSizeMultiplier={1.4}>{t('surahSets.moment.close')}</Text>
          </Tap>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22 },
  words: { alignItems: 'center', gap: 6 },
  center: { textAlign: 'center' },
  strong: { fontWeight: '600' },
  shelf: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, paddingTop: 14 },
  buttons: { alignItems: 'center', gap: 12 },
  button: { minHeight: 46, paddingHorizontal: 24, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  done: { minHeight: 44, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
});
