// A day's Memorized entry, edited (MEM-15): the Memorized sheet's page preview and picker (MEM-8) on what the entry holds,
// and its minutes. Save gives the ayahs back; what that does to the entry and to what is memorized is
// useMemorizedEntryEdit's. With nothing left chosen, Save is Delete (ACT-7) and asks as it does.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { Sheet } from '../v2/Sheet';
import { useApp } from '../../context/AppContext';
import { describeAyahs } from '../../lib/passages';
import { pageOfAyah, sortedAyahs, type AyahKey } from '../../lib/ayahKeys';
import { ayahsOfItem, memorizedAyahs } from '../../lib/memorizedAyahs';
import { onePart, pagesOfAyahs, pickName } from '../../lib/memorizedPick';
import { t } from '../../i18n';
import type { UserPage } from '../../types';
import { BlockMark } from './BlockMark';
import { MemorizedPagePicker } from './MemorizedPagePicker';
import { MemorizedPreview } from './MemorizedPreview';
import { DismissArea, FormLabel, InfoLine, MinutesField } from './AddSheetParts';

/** Throwaway: the board's pages. */
export const BOARD_PAGES: { current: UserPage[] | null } = { current: null };
/** The most minutes a day's item may have (firestore.rules, isValidJournalMinutes). */
const MINUTES_MAX = 1440;
const NOTHING: ReadonlySet<AyahKey> = new Set();

/** A day's Memorized entry, as the day shows it. */
export interface MemorizedEntry {
  id: string;
  day: string;
  pages: number[];
  verses?: number[];
  minutes?: number | null;
}

export function EditMemorizedSheet({
  entry,
  dayName,
  onClose,
  onSave,
  onEmptied,
}: {
  /** The entry being edited; null: closed. */
  entry: MemorizedEntry | null;
  /** The day, under the sheet's title. */
  dayName: string;
  onClose: () => void;
  onSave: (ayahs: AyahKey[], minutes: number | null) => Promise<void>;
  /** Saved with nothing chosen. */
  onEmptied: (entry: MemorizedEntry) => void;
}) {
  const boardPages = BOARD_PAGES.current;
  const pages = boardPages ?? useApp().pages;
  // Kept while the sheet slides away.
  const last = useRef<MemorizedEntry | null>(entry);
  if (entry) last.current = entry;
  const shown = entry ?? last.current;
  const [chosen, setChosen] = useState<ReadonlySet<AyahKey>>(NOTHING);
  const [minutes, setMinutes] = useState('');
  const [pickerPage, setPickerPage] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const had = useMemo(() => (shown ? ayahsOfItem(shown) : []), [shown]);
  // What is memorized outside the entry: faded, and not for it to take (MEM-8).
  const elsewhere = useMemo(() => {
    const own = new Set(had);
    return new Set(memorizedAyahs(pages ?? []).filter((k) => !own.has(k)));
  }, [pages, had]);
  useEffect(() => {
    if (!entry) return;
    setChosen(new Set(ayahsOfItem(entry)));
    setMinutes(entry.minutes != null && entry.minutes > 0 ? String(entry.minutes) : '');
    setPickerPage(null);
    setSaving(false);
    // Each time it opens on an entry.
  }, [entry]);

  const ayahs = useMemo(() => sortedAyahs(chosen), [chosen]);
  const preview = useMemo(() => pagesOfAyahs(ayahs), [ayahs]);
  const name =
    ayahs.length === 0 ? t('activity.entry.nothing') : onePart(ayahs, elsewhere) ? pickName(ayahs) : describeAyahs(ayahs, { form: 'compact' });
  const value = minutes.trim() === '' ? 0 : Number(minutes);
  const minutesOk = Number.isInteger(value) && value >= 0 && value <= MINUTES_MAX;

  const openPicker = (page?: number) => {
    Keyboard.dismiss();
    setPickerPage(page ?? pageOfAyah(ayahs[ayahs.length - 1] ?? had[0] ?? 1001));
  };
  const save = async () => {
    if (!entry || saving) return;
    Keyboard.dismiss();
    if (ayahs.length === 0) {
      onEmptied(entry);
      return;
    }
    setSaving(true);
    try {
      await onSave(ayahs, value > 0 ? value : null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible={entry != null}
      onClose={onClose}
      title={t('activity.day.memorized')}
      message={dayName}
      messageMaxScale={1.2}
      titleMark={<BlockMark kind="memorized" size={24} />}
      headerRule="full"
      left={{ label: t('common.cancel'), onPress: onClose, testID: 'edit-memorized-cancel' }}
      right={{ label: saving ? t('common.saving') : t('common.save'), onPress: () => void save(), strong: true, accent: true, disabled: !minutesOk || saving, testID: 'edit-memorized-save' }}
      keyboard
      scroll
      testID="edit-memorized-sheet"
    >
      <View style={styles.body}>
        <FormLabel text={t('activity.add.whatLabel')} />
        <View style={styles.fields}>
          <MemorizedPreview pages={preview} ayahs={ayahs} memorized={elsewhere} name={name} empty={t('activity.entry.nothingSub')} onOpen={openPicker} onChange={() => openPicker()} />
        </View>
        <DismissArea>
          <FormLabel text={t('activity.add.minutesLabel')} />
          <MinutesField value={minutes} onChange={setMinutes} testID="edit-memorized-minutes" />
          <InfoLine text={t('activity.entry.foot')} />
        </DismissArea>
      </View>
      <MemorizedPagePicker
        visible={entry != null && pickerPage != null}
        onClose={() => setPickerPage(null)}
        onDone={() => undefined}
        entry={{ ayahs: chosen, onDone: setChosen }}
        pick={null}
        openPage={pickerPage ?? 1}
        memorized={elsewhere}
        leftOff={null}
        held={null}
        only={null}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingBottom: 8 },
  fields: { marginTop: 10 },
});
