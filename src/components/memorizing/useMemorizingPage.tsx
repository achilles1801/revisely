// The memorizing page (MEM-16, Revisely Dev): the reader as it is everywhere, with Mark in its header. While it is open a timer
// started here holds its time for what is marked; leaving without marking saves it as the timed reading it would have been.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { useApp } from '../../context/AppContext';
import { useReadingTimer } from '../../context/ReadingTimerContext';
import { useLatestEntries } from '../../hooks/useLatestEntries';
import { formatNumber, t } from '../../i18n';
import { ayahsOnPage } from '../../lib/ayahKeys';
import { logger } from '../../lib/logger';
import { memorizedAyahs } from '../../lib/memorizedAyahs';
import { chosenAyahs, leftOffAyah } from '../../lib/memorizedPick';
import { markAyahs } from '../../lib/memorizing/mark';
import { say } from '../../lib/memorizing/said';
import { heldMs, listenedTo, minutesOf, pauseDraft, resumeDraft, seePage, signOfLife, startDraft, type SessionDraft } from '../../lib/memorizing/session';
import { dropSession, endSession, keepDraft } from '../../lib/memorizing/sessionStore';
import { memorizingPageOpened, onTimedHeld } from '../../lib/memorizing/timed';
import { counting } from '../../lib/release/countTime';
import { autoId } from '../../lib/offline/apply';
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
  focused,
  listening,
  reciter,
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
  /** The page is the screen in front. */
  focused: boolean;
  /** The recitation started here is playing, and whose it is ('<reciter>:<style>'). */
  listening: boolean;
  reciter: string | null;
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
  const pageNow = useRef(page);
  pageNow.current = page;
  // Whether time is counted by itself (SET-9), as it is when a session starts.
  const countsNow = useRef<boolean | undefined>(undefined);
  countsNow.current = counting(user) === 'before' ? undefined : counting(user) === 'on';

  useEffect(() => {
    if (!on || !uid) return;
    const closed = memorizingPageOpened();
    const quiet = onTimedHeld((seconds) =>
      setNote(t('activity.memorizing.page.held', { count: Math.max(1, Math.round(seconds / 60)), n: formatNumber(Math.max(1, Math.round(seconds / 60))) })),
    );
    return () => {
      quiet();
      closed();
    };
  }, [on, uid]);

  // The session (MEM-19): from the page opening to Mark, or to leaving it. Kept on the phone as it goes.
  const draft = useRef<SessionDraft | null>(null);
  const change = (next: SessionDraft | null) => {
    draft.current = next;
    if (next && uid) void keepDraft(uid, next);
  };
  // What is playing now, and since when: counted when it stops, and when the session ends while it still plays.
  const playing = useRef<{ from: number; reciter: string | null } | null>(null);
  const heard = (d: SessionDraft): SessionDraft => {
    const p = playing.current;
    if (!p) return d;
    const now = Date.now();
    playing.current = { ...p, from: now };
    return listenedTo(d, now - p.from, p.reciter, now);
  };
  const changeRef = useRef(change);
  changeRef.current = change;
  useEffect(() => {
    if (!on || !uid || !day) return;
    changeRef.current(startDraft(autoId(), day, pageNow.current, Date.now(), countsNow.current));
    return () => {
      const left = draft.current && heard(draft.current);
      draft.current = null;
      if (!left) return;
      // Left without marking: worked on, when there was anything to it.
      endSession(uid, left, [], Date.now())
        .then((session) => {
          if (!session) return;
          // Nothing timed and nothing counted (SET-9): that they worked on it, and no minutes.
          const minutes = minutesOf(session);
          const text = minutes > 0 ? t('activity.memorizing.page.kept', { count: minutes, n: formatNumber(minutes) }) : t('activity.memorizing.page.keptUntimed');
          say({ uid, day: session.day, text, undo: () => dropSession(uid, session.id) });
        })
        .catch((err) => logger.warn('Could not keep the memorizing session', err));
    };
    // The day it began on stays its day, past midnight too.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, uid, day != null]);
  useEffect(() => {
    if (draft.current && focused) changeRef.current(seePage(draft.current, page, Date.now()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);
  // Under another screen, or with the app away, nothing is held; nor paused by hand, from the clock on the page (SESS-16).
  const [paused, setPaused] = useState(false);
  const [front, setFront] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setFront(s === 'active'));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!draft.current) return;
    changeRef.current(focused && front && !paused ? resumeDraft(draft.current, Date.now()) : pauseDraft(draft.current, Date.now()));
  }, [focused, front, paused]);
  // Kept as it goes, so an app that is closed on it loses half a minute at most.
  useEffect(() => {
    if (!on || !focused || !front) return;
    const timer = setInterval(() => {
      if (!draft.current) return;
      // Reciting, recording or listening needs no touch: someone is there.
      const d = soundNow.current ? signOfLife(draft.current, Date.now()) : draft.current;
      changeRef.current({ ...d, seenAt: Date.now() });
    }, 30_000);
    return () => clearInterval(timer);
  }, [on, focused, front]);
  const soundNow = useRef(false);
  soundNow.current = busy || listening;
  /** A touch on the page: someone is there (SESS-10). */
  const touched = useCallback(() => {
    if (draft.current) draft.current = signOfLife(draft.current, Date.now());
  }, []);
  // A sound starting or ending is one too.
  useEffect(() => touched(), [busy, listening, touched]);
  // Listening: while the recitation this page started plays.
  useEffect(() => {
    if (!on || !listening) return;
    playing.current = { from: Date.now(), reciter };
    return () => {
      if (draft.current) changeRef.current(heard(draft.current));
      playing.current = null;
    };
  }, [on, listening, reciter]);

  const memorized = useMemo(() => new Set(on ? memorizedAyahs(pages) : []), [on, pages]);
  const latest = useLatestEntries();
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
        end: async (marked, timed) => {
          const d = draft.current && heard(draft.current);
          draft.current = null;
          if (d) await endSession(uid, d, marked, Date.now(), timed);
          // Still here (a recording or a take is on): what comes next is a session of its own, counting.
          if (busy && day) {
            change(startDraft(autoId(), day, pageNow.current, Date.now(), countsNow.current));
            setPaused(false);
          }
        },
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
    touched,
    /** The session's clock, for the clock on the page (SESS-16). */
    clock: { ms: () => (draft.current ? heldMs(draft.current, Date.now()) : 0), paused, toggle: () => setPaused((p) => !p) },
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
            { key: 'nothing', label: t('activity.memorizing.page.nothing'), subtitle: t('activity.memorizing.page.nothingDetail'), icon: 'ellipse-outline', onPress: onLeave },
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
          leftOff={leftOffAyah(pages, memorized, latest)}
          held={null}
          only={null}
        />
        <UndoToast visible={note != null} message={note ?? ''} duration={4000} onDismiss={() => setNote(null)} bottomInset={bottomInset} />
      </>
    ),
  };
}
