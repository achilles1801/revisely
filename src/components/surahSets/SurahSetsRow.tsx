// Your surahs' way in (SEAL-7, Revisely Dev): on Memorization's page, under where they left off. What it says: the surah he is memorizing,
// else the juz his picks are closest to sealing, or how many surahs are in his sets, or an invitation with none; and his seals, small,
// the juz he is memorizing in dashed after them (SEAL-4).

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTheme } from '../../context/ThemeContext';
import { useSurahSets } from '../../hooks/useSurahSets';
import { formatNumber, t } from '../../i18n';
import { surahName } from '../../lib/passages';
import { forwardIcon } from '../../i18n/direction';
import type { HomeStackParamList } from '../../navigation/MainNavigator';
import { typeV2 } from '../../theme/v2';
import { Tap } from '../v2/Tap';
import { Text } from '../v2/Text';
import { GOLD, Seal } from './Seal';

export function SurahSetsRow() {
  const { palette } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const { on, picks, model } = useSurahSets();
  if (!on) return null;
  const next = model.sets.filter((s) => model.juz[s.juz - 1].sealable).sort((a, b) => a.left - b.left)[0];
  const now = model.currentJuz != null && !model.juz[model.currentJuz - 1].sealed ? model.juz[model.currentJuz - 1] : null;
  const dashed = now ? { juz: now.juz, frac: now.pages > 0 ? now.memorized / now.pages : 0 } : next ? { juz: next.juz, frac: 0 } : null;
  const line = picks.length === 0
    ? t('surahSets.row.none')
    : model.current
      ? t('surahSets.row.memorizing', { surah: surahName(model.current.surah) })
      : next
        ? t('surahSets.row.sealsLeft', { count: next.cards.filter((c) => !c.done).length, juz: formatNumber(next.juz) })
        : t('surahSets.row.sets', { count: picks.length });
  return (
    <Tap
      onPress={() => navigation.navigate('SurahSets')}
      accessibilityRole="button"
      accessibilityLabel={[t('surahSets.title'), line, ...(model.current ? [t('surahSets.progress', { done: formatNumber(model.current.memorizedAyahs), count: formatNumber(model.current.ayahs), left: formatNumber(model.current.ayahs - model.current.memorizedAyahs) })] : []), t('surahSets.row.a11ySeals', { count: model.sealed.length })].join(', ')}
      style={[styles.row, { backgroundColor: palette.fill, borderColor: GOLD.rowEdge }]}
      testID="surah-sets-row"
    >
      <View style={styles.top}>
        <View style={styles.flex}>
          <Text style={[typeV2.body, styles.strong, { color: palette.text }]}>{t('surahSets.title')}</Text>
          <Text style={[typeV2.meta, styles.strong, { color: palette.accentText }]}>{line}</Text>
          {model.current ? (
            <Text style={[typeV2.meta, { color: palette.secondary }]} testID="surah-sets-row-progress">
              {t('surahSets.progress', { done: formatNumber(model.current.memorizedAyahs), count: formatNumber(model.current.ayahs), left: formatNumber(model.current.ayahs - model.current.memorizedAyahs) })}
            </Text>
          ) : null}
        </View>
        <Ionicons name={forwardIcon()} size={16} color={palette.secondary} />
      </View>
      {model.sealed.length || dashed ? (
        <View style={styles.seals} accessible={false}>
          {model.sealed.map((j) => <Seal key={j} juz={j} size={26} state="gold" />)}
          {dashed ? <Seal juz={dashed.juz} size={26} state="next" frac={dashed.frac} /> : null}
        </View>
      ) : null}
      <View style={[styles.edge, { borderColor: GOLD.lo }]} pointerEvents="none" />
    </Tap>
  );
}

const styles = StyleSheet.create({
  row: { borderRadius: 14, padding: 14, marginBottom: 14, borderWidth: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1, minWidth: 0 },
  strong: { fontWeight: '600' },
  seals: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 10 },
  edge: { ...StyleSheet.absoluteFillObject, borderRadius: 14, borderWidth: 0, opacity: 0 },
});
