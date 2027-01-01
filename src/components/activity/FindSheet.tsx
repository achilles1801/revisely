// The magnifier of Coverage and Pace (ACT-61): any juz or surah there is something to say of, straight away. The thirty juz, then every
// surah with what the page says of it in two words; typing finds one by name or number. What they don't have isn't in the list, and of
// the juz it is faded.

import React, { useEffect, useMemo } from 'react';
import { StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { Text } from '../v2/Text';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useSearchText } from '../../hooks/useSearchText';
import { formatNumber, t } from '../../i18n';
import { startInput } from '../../i18n/direction';
import { findPlaces, type Place } from '../../lib/shelf/find';
import { radiusV2, typeV2 } from '../../theme/v2';
import { juzCellSize } from '../onboarding/JuzGrid';
import { NameValue } from '../v2/NameValue';
import { Sheet } from '../v2/Sheet';
import { PickTap } from '../v2/PickTap';
import { ChromeText } from './ChromeText';

export interface FindItem extends Place {
  name: string;
  /** What is said of it, beside its name: "9 days ago". */
  value: string;
  /** VoiceOver's: "Juz 18, revised 40 days ago, late". */
  label: string;
}

const COLUMNS = 6;

/** A choice above the juz that isn't a juz or a surah (Pace "One number": a page, all of it). */
export interface FindExtra {
  key: string;
  name: string;
  value: string;
  label: string;
  onPress: () => void;
}

export function FindSheet({ visible, items, onPick, onClose, extra = [] }: { visible: boolean; items: readonly FindItem[]; onPick: (place: Place) => void; onClose: () => void; extra?: readonly FindExtra[] }) {
  const { palette } = useTheme();
  const { width } = useWindowDimensions();
  const { text: query, setText: setQuery, field: searchField } = useSearchText();
  useEffect(() => {
    if (visible) setQuery('');
  }, [visible, setQuery]);
  const found = useMemo(() => findPlaces(query, items), [query, items]);
  const pick = ({ of, number }: Place) => {
    onPick({ of, number });
    onClose();
  };
  const juz = new Map(items.filter((i) => i.of === 'juz').map((i) => [i.number, i]));
  const typed = query.trim() !== '';
  const listed = typed ? found : found.filter((i) => i.of === 'surah');
  const cell = juzCellSize(width);
  return (
    <Sheet visible={visible} onClose={onClose} title={t('shelf.find.title')} headerRule="full" scroll keyboard testID="find-sheet">
      <View style={styles.body}>
        <View style={[styles.search, { backgroundColor: palette.fill }]}>
          <Ionicons name="search" size={18} color={palette.secondary} />
          <TextInput
            {...searchField}
            placeholder={t('shelf.find.search')}
            placeholderTextColor={palette.secondary}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            accessibilityLabel={t('shelf.find.search')}
            maxFontSizeMultiplier={1.4}
            style={[typeV2.body, styles.input, startInput(), { color: palette.text }]}
            testID="find-input"
          />
          {query ? (
            <PickTap onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel={t('activity.picker.clearSearch')} hitSlop={12} testID="find-clear">
              <Ionicons name="close-circle" size={18} color={palette.secondary} />
            </PickTap>
          ) : null}
        </View>
        {typed
          ? null
          : extra.map((e, i) => (
              <PickTap
                key={e.key}
                onPress={() => {
                  e.onPress();
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityLabel={e.label}
                style={[styles.item, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.separator } : null]}
                testID={`find-extra-${e.key}`}
              >
                <NameValue gap={12}>
                  <ChromeText style={[typeV2.body, { color: palette.text }]}>{e.name}</ChromeText>
                  <ChromeText style={[typeV2.body, { color: palette.secondary }]}>{e.value}</ChromeText>
                </NameValue>
              </PickTap>
            ))}
        {typed ? null : (
          <View style={styles.grid} testID="find-juz">
            {Array.from({ length: 30 / COLUMNS }, (_, r) => (
              <View key={r} style={styles.row}>
                {Array.from({ length: COLUMNS }, (_, c) => {
                  const n = r * COLUMNS + c + 1;
                  const item = juz.get(n);
                  return (
                    <PickTap
                      key={n}
                      onPress={() => item && pick(item)}
                      disabled={!item}
                      accessibilityRole="button"
                      accessibilityLabel={item?.label ?? t('common.juzN', { n })}
                      accessibilityState={{ disabled: !item }}
                      style={[styles.cell, { width: cell, height: cell, backgroundColor: palette.fill }, item ? null : styles.off]}
                      testID={`find-juz-${n}`}
                    >
                      <Text style={[typeV2.button, typeV2.numeral, { color: palette.text }]} maxFontSizeMultiplier={1.2}>
                        {formatNumber(n)}
                      </Text>
                    </PickTap>
                  );
                })}
              </View>
            ))}
          </View>
        )}
        {listed.map((item, i) => (
          <PickTap
            key={`${item.of}-${item.number}`}
            onPress={() => pick(item)}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            style={[styles.item, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.separator } : null]}
            testID={`find-${item.of}-row-${item.number}`}
          >
            <NameValue gap={12}>
              <ChromeText style={[typeV2.body, { color: palette.text }]}>{item.name}</ChromeText>
              <ChromeText style={[typeV2.body, { color: palette.secondary }]}>{item.value}</ChromeText>
            </NameValue>
          </PickTap>
        ))}
        {listed.length === 0 && typed ? (
          <ChromeText style={[typeV2.body, styles.none, { color: palette.secondary }]} testID="find-none">
            {t('shelf.find.none')}
          </ChromeText>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingTop: 12, paddingBottom: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderRadius: radiusV2.media, paddingHorizontal: 12 },
  input: { flex: 1, paddingVertical: 8 },
  grid: { gap: 6, paddingTop: 14, paddingBottom: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  cell: { borderRadius: radiusV2.media, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.32 },
  item: { minHeight: 48, paddingVertical: 12, justifyContent: 'center' },
  none: { marginTop: 16 },
});
