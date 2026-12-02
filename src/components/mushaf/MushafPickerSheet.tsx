import React, { useMemo, useState } from 'react';
import { Alert, Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import { Text } from '../v2/Text';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { getReadPalette } from '../../theme/readPalette';
import { layoutV2, typeV2 } from '../../theme/v2';
import { Sheet } from '../v2/Sheet';
import { Tap } from '../v2/Tap';
import {
  MUSHAF_EDITION_ORDER,
  MUSHAF_EDITIONS,
  MushafEditionId,
  mushafCredits,
  setMushafEdition,
  useMushafEdition,
} from '../../lib/mushafEdition';
import { otherEditionsOnPhone, removeOtherEditionPages } from '../../lib/mushafOffline';
import { pageSizeTable } from '../../lib/pageCache';
import { formatMegabytes, useMushafOffline } from '../../lib/mushafOfflineUi';
import { t } from '../../i18n';

/** Names and lines grow with Dynamic Type only this far (chrome). */
const CHROME_TEXT_SCALE = 1.4;
/** The thumbnail's width; its height follows the page. */
const THUMB_WIDTH = 44;

// The top of page 582 (An-Naba') in each print, from the pages themselves
// (scripts/build-mushaf-1441.py --thumbs).
const THUMBS: Record<MushafEditionId, ImageSourcePropType> = {
  madani1405: require('../../../assets/mushaf/thumb-madani1405.png'),
  madani1441: require('../../../assets/mushaf/thumb-madani1441.png'),
};
/** The thumbnails' width / height. */
const THUMB_ASPECT = 3 / 4;

function editionBytes(id: MushafEditionId): number {
  return pageSizeTable(id).reduce((a, b) => a + b, 0);
}

/**
 * Settings → Mushaf: the prints of the Madani mushaf the pages can show, each a
 * thumbnail, its name and what is on the phone, then the publisher's credit. No
 * explanations (the owner's rule). Page numbers are the same in each, so
 * choosing one changes nothing else (lib/mushafEdition). The one chosen
 * downloads in the background like the offline mushaf; the other's pages stay
 * until removed here.
 */
export function MushafPickerSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { palette, isDark } = useTheme();
  const read = getReadPalette(isDark);
  const current = useMushafEdition();
  const offline = useMushafOffline();
  // What else is on the phone: read when the sheet opens and after a change.
  const [tick, setTick] = useState(0);
  const others = useMemo(
    () => (visible ? otherEditionsOnPhone() : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visible, current, tick, offline.pages],
  );

  const choose = (id: MushafEditionId) => {
    if (id === current) return;
    void setMushafEdition(id).then(() => setTick((n) => n + 1));
  };

  const status = (id: MushafEditionId): string => {
    if (id === current && offline.phase === 'complete') return t('mushaf.onPhone');
    const pages = id === current ? offline.pages : (others.find((o) => o.edition === id)?.pages ?? 0);
    if (pages >= offline.total) return t('mushaf.onPhone');
    if (pages > 0) return t('mushaf.pagesOnPhone', { pages, total: offline.total });
    return t('mushaf.toDownload', { size: formatMegabytes(editionBytes(id)) });
  };

  const remove = (id: MushafEditionId, bytes: number) =>
    Alert.alert(t('mushaf.removeTitle', { name: MUSHAF_EDITIONS[id].name }), t('mushaf.removeBody', { size: formatMegabytes(bytes) }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.remove'),
        style: 'destructive',
        onPress: () => {
          removeOtherEditionPages(id);
          setTick((n) => n + 1);
        },
      },
    ]);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('mushaf.title')}
      right={{ label: t('common.done'), onPress: onClose, strong: true, testID: 'mushaf-picker-done' }}
      scroll
      testID="mushaf-picker"
    >
      {MUSHAF_EDITION_ORDER.map((id) => {
        const e = MUSHAF_EDITIONS[id];
        const selected = id === current;
        return (
          <Tap
            key={id}
            onPress={() => choose(id)}
            style={[styles.row, { borderBottomColor: palette.separator }]}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={e.name}
            accessibilityHint={status(id)}
            testID={`mushaf-edition-${id}`}
          >
            <View style={[styles.thumb, { backgroundColor: read.pageBg, borderColor: palette.outline }]}>
              <Image
                source={THUMBS[id]}
                style={[styles.thumbImage, read.pageTint != null && { tintColor: read.pageTint }]}
                resizeMode="cover"
                accessibilityIgnoresInvertColors
              />
            </View>
            <View style={styles.text}>
              <Text style={[typeV2.name, { color: palette.text }]} maxFontSizeMultiplier={CHROME_TEXT_SCALE}>
                {e.name}
              </Text>
              <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_TEXT_SCALE}>
                {status(id)}
              </Text>
            </View>
            {selected ? <Ionicons name="checkmark" size={22} color={palette.text} /> : <View style={styles.check} />}
          </Tap>
        );
      })}
      {others.map((o) => (
        <Tap
          key={`remove-${o.edition}`}
          onPress={() => remove(o.edition, o.bytes)}
          style={[styles.removeRow, { borderBottomColor: palette.separator }]}
          accessibilityRole="button"
          accessibilityLabel={t('mushaf.removeLabel', { name: MUSHAF_EDITIONS[o.edition].name, size: formatMegabytes(o.bytes) })}
          testID={`mushaf-remove-${o.edition}`}
        >
          <Ionicons name="trash-outline" size={22} color={palette.red} />
          <Text style={[typeV2.body, styles.removeText, { color: palette.red }]} maxFontSizeMultiplier={CHROME_TEXT_SCALE}>
            {t('mushaf.removeRow', { name: MUSHAF_EDITIONS[o.edition].name })}
          </Text>
          <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_TEXT_SCALE}>
            {formatMegabytes(o.bytes)}
          </Text>
        </Tap>
      ))}
      {mushafCredits().map((line) => (
        <Text
          key={line}
          style={[typeV2.meta, styles.credit, { color: palette.secondary }]}
          maxFontSizeMultiplier={CHROME_TEXT_SCALE}
          testID="mushaf-credit"
        >
          {line}
        </Text>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: layoutV2.gutter,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  thumb: {
    width: THUMB_WIDTH,
    height: THUMB_WIDTH / THUMB_ASPECT,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  thumbImage: { width: '100%', height: '100%' },
  text: { flex: 1, gap: 2 },
  check: { width: 22 },
  removeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: layoutV2.gutter,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  removeText: { flex: 1 },
  credit: { paddingHorizontal: layoutV2.gutter, paddingTop: 14 },
});
