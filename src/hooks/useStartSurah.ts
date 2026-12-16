// Starting one of his surahs (SEAL-8), for Your surahs and Memorization's "Collect and seal" (MEM-21): a card chooses its surah, which
// is then the one he is memorizing, and the memorizing page opens at its first ayah not memorized. One memorized whole opens at its
// start, to read. Another surah while one is chosen asks first (Majd, Dec 5 2026: "clicking a different surah ... shouldn't
// automatically switch my surah there should be some confirmation pop up thing").

import { useCallback, useMemo } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useApp } from '../context/AppContext';
import { t } from '../i18n';
import { ayahKey, pageOfAyah } from '../lib/ayahKeys';
import { logger } from '../lib/logger';
import { memorizedAyahs } from '../lib/memorizedAyahs';
import { surahName } from '../lib/passages';
import type { SurahCard } from '../lib/surahSets/model';
import { firstOpenAyah } from '../lib/surahSets/start';
import type { HomeStackParamList } from '../navigation/MainNavigator';

/** `first` runs before it goes (a sheet closes). `current` is the surah he is memorizing now, `choose` Your surahs' own. */
export function useStartSurah({
  current,
  choose,
}: {
  current: SurahCard | null;
  choose: (surah: number) => Promise<void>;
}) {
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const { pages } = useApp();
  const memorized = useMemo(() => new Set(memorizedAyahs(pages)), [pages]);
  return useCallback(
    (card: SurahCard, first?: () => void) => {
      if (card.done) {
        first?.();
        navigation.navigate('QuranReader', { pageNumber: pageOfAyah(ayahKey(card.surah, 1)) });
        return;
      }
      const go = () => {
        first?.();
        choose(card.surah).catch((err) => logger.warn('Could not choose the surah to memorize', err));
        navigation.navigate('QuranReader', {
          pageNumber: pageOfAyah(firstOpenAyah(card.surah, memorized)),
          memorizing: true,
        });
      };
      if (!current || current.surah === card.surah) {
        go();
        return;
      }
      Alert.alert(
        t('surahSets.switchAsk.title', { surah: surahName(card.surah) }),
        t('surahSets.switchAsk.body', { surah: surahName(current.surah) }),
        [
          { text: t('surahSets.switchAsk.cancel'), style: 'cancel' },
          { text: t('surahSets.switchAsk.switch'), onPress: go },
        ],
      );
    },
    [navigation, memorized, current, choose],
  );
}
