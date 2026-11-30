// The memorizing page (MEM-16, Revisely Dev): the reader as it is everywhere, with Mark in its header. While it is open a timer
// started here holds its time for what is marked; leaving without marking saves it as the timed reading it would have been.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useApp } from '../../context/AppContext';
import { useReadingTimer } from '../../context/ReadingTimerContext';
import { formatNumber, t } from '../../i18n';
import { ayahsOnPage } from '../../lib/ayahKeys';
import { logger } from '../../lib/logger';
import { memorizedAyahs } from '../../lib/memorizedAyahs';
import { chosenAyahs, leftOffAyah } from '../../lib/memorizedPick';
import { markAyahs } from '../../lib/memorizing/mark';
import { say } from '../../lib/memorizing/said';
import { memorizingPageOpened, onTimedHeld, saveHeld } from '../../lib/memorizing/timed';
import { describeAyahs } from '../../lib/passages';
import { MemorizedPagePicker } from '../activity/MemorizedPagePicker';
import { ActionSheet } from '../v2/ActionSheet';
import { PillButton } from '../v2/PillButton';
import { UndoToast } from '../revision/UndoToast';

/** Mark takes the title's room: on a small screen or at large text the header says the surah and the page and juz, and no more. */
export const headerIsTight = (width: number, fontScale: number): boolean => width < 400 || fontScale > 1.15;
/** Mark's side padding: with it, the widest name and line fit beside it (headerFit.test). */
export const MARK_PADDING = 14;

export function useMemorizingPage({
  on,
  page,
  day,
  busy,
  onLeave,
  bottomInset,
}: {
  /** The reader was opened to memorize. */
  on: boolean;
  /** The page on screen. */
  page: number;
  day: string | null;
  /** A recording or a take is on: a mark stays here rather than stop it. */
  busy: boolean;
  onLeave: () => void;
  bottomInset: number;
}) {
  const { user, pages, updatePages, saveUser } = useApp();
  const { timer, finish } = useReadingTimer();
  const uid = user?.id ?? null;
  const [menu, setMenu] = useState(false);
  const [picking, setPicking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const now = useRef({ user, pages });
  now.current = { user, pages };

  useEffect(() => {
    if (!on || !uid) return;
    const closed = memorizingPageOpened();
    const quiet = onTimedHeld((seconds) =>
      setNote(t('activity.memorizing.page.held', { count: Math.max(1, Math.round(seconds / 60)), n: formatNumber(Math.max(1, Math.round(seconds / 60))) })),
    );
    return () => {
      quiet();
      closed();
      // Nothing marked since: it is a timed reading, as it always was.
      void saveHeld(uid);
    };
  }, [on, uid]);

  const memorized = useMemo(() => new Set(on ? memorizedAyahs(pages) : []), [on, pages]);
  const open = useMemo(() => (on ? ayahsOnPage(page).filter((k) => !memorized.has(k)) : []), [on, page, memorized]);
  const marking = useRef(false);
  const mark = async (ayahs: readonly number[]) => {
    if (!uid || !day || marking.current) return;
    marking.current = true;
    try {
      // Its time ends with it, whatever was timing it here.
      if (timer?.purpose === 'memorizing') await finish();
      const done = await markAyahs(ayahs, {
        uid,
        day,
        pages: () => now.current.pages,
        user: () => now.current.user,
        updatePages,
        saveUser,
      });
      if (!done) return;
      setNote(null);
      say({ uid, text: t('activity.memorizing.page.marked', { ayahs: describeAyahs(done.ayahs) }), day, undo: done.undo });
      if (!busy) onLeave();
    } catch (err) {
      logger.warn('Could not mark what was memorized', err);
      Alert.alert(t('activity.memorizing.page.markFailed'), t('common.pleaseTryAgain'));
    } finally {
      marking.current = false;
    }
  };

  if (!on) return null;
  return {
    button: <PillButton title={t('activity.memorizing.page.mark')} onPress={() => setMenu(true)} style={{ minHeight: 44, paddingHorizontal: MARK_PADDING }} testID="memorizing-mark" />,
    sheets: (
      <>
        <ActionSheet
          visible={menu}
          onClose={() => setMenu(false)}
          title={t('activity.memorizing.page.howFar')}
          actions={[
            { key: 'reached', label: t('activity.memorizing.page.reached'), icon: 'locate-outline', onPress: () => setPicking(true) },
            {
              key: 'whole',
              label: t('activity.memorizing.page.whole'),
              subtitle: open.length === 0 ? t('activity.memorizing.page.already') : undefined,
              icon: 'document-text-outline',
              disabled: open.length === 0,
              onPress: () => void mark(open),
            },
          ]}
          testID="memorizing-how-far"
        />
        <MemorizedPagePicker
          visible={picking}
          onClose={() => setPicking(false)}
          onDone={(pick) => void mark(chosenAyahs(pick, memorized, null))}
          pick={null}
          openPage={page}
          memorized={memorized}
          leftOff={leftOffAyah(pages, memorized)}
          held={null}
          only={null}
        />
        <UndoToast visible={note != null} message={note ?? ''} duration={4000} onDismiss={() => setNote(null)} bottomInset={bottomInset} />
      </>
    ),
  };
}
