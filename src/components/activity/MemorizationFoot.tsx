// The foot of Memorization's page in its versions (MEM-20): what is memorized in all ("102 pages · 17% of the Quran"), the seals
// (Your surahs' own, opening Your seals) and ✎ (Edit memorized pages). At large text the figure has a line of its own, the seals
// and ✎ under it (an SE at the largest size cut the share to "17…"). Week bars draws it; any version may.

import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTheme } from '../../context/ThemeContext';
import { useSurahSets } from '../../hooks/useSurahSets';
import { between } from '../../i18n/between';
import { formatNumber, t } from '../../i18n';
import type { HomeStackParamList } from '../../navigation/MainNavigator';
import { typeV2 } from '../../theme/v2';
import { Seal } from '../surahSets/Seal';
import { IconButton } from '../v2/TopBar';
import { Tap } from '../v2/Tap';
import { ChromeText, STACK_AT_SCALE } from './ChromeText';

export function MemorizationFoot({ pages, share, onEditMemorized }: { pages: number; share: string | null; onEditMemorized?: () => void }) {
  const { palette } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const stacked = useWindowDimensions().fontScale >= STACK_AT_SCALE;
  const surahSets = useSurahSets();
  return (
    <View style={[styles.foot, stacked && styles.footStacked]} testID="weeks-foot">
      <View style={[styles.figure, stacked && styles.figureStacked]} accessible testID="weeks-figure">
        <ChromeText style={[styles.big, { color: palette.text }]} numberOfLines={1}>
          {formatNumber(pages)}
        </ChromeText>
        <ChromeText style={[typeV2.body, styles.shrink, { color: palette.secondary }]} numberOfLines={stacked ? undefined : 1}>
          {[t('activity.insights.pagesWord', { count: pages }), share].filter(Boolean).join(between())}
        </ChromeText>
      </View>
      <View style={styles.footEnd}>
        {surahSets.on && surahSets.model.sealed.length > 0 ? (
          <Tap
            onPress={() => navigation.navigate('SurahSets', { view: 'seals' })}
            accessibilityRole="button"
            accessibilityLabel={t('surahSets.row.a11ySeals', { count: surahSets.model.sealed.length })}
            style={styles.seals}
            testID="weeks-seals"
          >
            {surahSets.model.sealed.slice(0, 5).map((j) => (
              <Seal key={j} juz={j} size={28} state="gold" />
            ))}
          </Tap>
        ) : null}
        {onEditMemorized ? <IconButton icon="create-outline" onPress={onEditMemorized} label={t('activity.insights.editMemorized')} testID="weeks-edit" /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1, minWidth: 0 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18 },
  footStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 4 },
  figure: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  figureStacked: { flex: 0, flexWrap: 'wrap' },
  footEnd: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  big: { fontSize: 28, lineHeight: 32, fontWeight: '700', letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  seals: { flexDirection: 'row', gap: 4, minHeight: 44, alignItems: 'center' },
});
