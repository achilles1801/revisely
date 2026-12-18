import { devAreaOn } from '../../lib/release/devFeatures';
import React, { Profiler, useCallback, useEffect, useRef, useState } from 'react';
import { onProf } from '../../lib/probeProf';
import { Animated, Keyboard, Modal, Platform, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import { greetingName } from '../../lib/displayName';
import { loadRevoMomentSeen, markRevoMomentSeen, revoMomentSeen } from '../../lib/revo/momentSeen';
import { RevoMoment } from '../whatsNew/RevoMoment';
import { auth } from '../../lib/firebase';
import { logger } from '../../lib/logger';
import { navigationRef, navigateToActivityDay } from '../../navigation/navigationRef';
import { useBottomGap, useTabBarHeight } from '../../navigation/TabBar';
import { fade, front, useReveal, type Front } from '../../navigation/tabReveal';
import { MINI_PLAYER_GAP, MINI_PLAYER_HEIGHT } from '../player/MiniPlayer';
import { useMiniPlayer } from '../../lib/nowPlaying';
import { refreshRevoRelease, useRevoTafsirOn } from '../../lib/revo/release';
import { REVO_BUTTON_NO_TAB_BAR, REVO_BUTTON_ROUTES, useRevoAvailable } from '../../lib/revo/availability';
import { useRevoButtonSide } from '../../lib/revo/buttonSide';
import { revoBackend } from '../../lib/revo/backend';
import { dayHadActivity } from '../../lib/revo/context';
import { greetingState, nextPlaceOpens, readPlaceOpens, type GreetingOpens, type PlaceOpens } from '../../lib/revo/greeting';
import { onRevoOpen, type RevoOpenRequest, type RevoQuranOpen } from '../../lib/revo/open';
import { HOME, placeKey, revoPlaceOf, type RevoPlace } from '../../lib/revo/place';
import { dayAttachment, dayLabel } from '../../lib/revo/attachments';
import { prepare } from '../../lib/revo/facts';
import { shiftDay } from '../../lib/journal';
import { smartTrackingOn } from '../../lib/smartTracking';
import { listRecordings } from '../../lib/recordings';
import { openScreen } from '../../lib/revo/screens';
import { setRevoButtonRoute, setRevoInMushaf, setRevoPresent } from '../../lib/revo/presence';
import type { RevoAction, RevoAttachment, RevoSettings } from '../../lib/revo/types';
import { useRevoContext } from '../../lib/revo/useRevoContext';
import { RevoBoundary } from './RevoBoundary';
import { REVO_BUTTON_GAP, RevoButton } from './RevoButton';
import { RevoChat } from './RevoChat';
import { RevoHistory, RevoMemory, RevoOptIn } from './RevoPages';
import { RevoAddSheet } from './RevoAddSheet';
import { RevoSheetFrame } from './RevoSheetFrame';
import { useModalHold } from '../v2/modalTurn';
import { t } from '../../i18n';

type View_ = { name: 'chat' } | { name: 'history' } | { name: 'memory' } | { name: 'optin' } | { name: 'add' };

/** A tap before the account's switch is read waits for it this long, then opens with what is known. */
export const SETTINGS_WAIT_MS = 2000;

/** From this hour (local) the day's review is written, once, if the day had activity. */
export const REVIEW_FROM_HOUR = 19;
const reviewAskedKey = (uid: string, day: string) => `@revo_review_asked:${uid}:${day}`;
const reviewSeenKey = (uid: string) => `@revo_review_seen:${uid}`;
/** How many times today's greeting has opened from each place, and in which state (lib/revo/greeting nextPlaceOpens). */
const greetingOpensKey = (uid: string) => `@revo_greeting_opens:${uid}`;

/** The focused route (its name and key), following navigation. */
function useFrontRoute(): Front | null {
  const [at, setAt] = useState<Front | null>(null);
  useEffect(() => {
    const read = () => {
      const r = navigationRef.isReady() ? navigationRef.getCurrentRoute() : undefined;
      // The same route keeps the same object, so a state change elsewhere renders nothing here.
      setAt((prev) => (!r ? null : prev && prev.key === r.key && prev.name === r.name ? prev : { name: r.name, key: r.key }));
    };
    read();
    const unsub = navigationRef.addListener('state', read);
    const id = setInterval(() => {
      if (navigationRef.isReady()) {
        read();
        clearInterval(id);
      }
    }, 300);
    return () => {
      unsub();
      clearInterval(id);
    };
  }, []);
  return at;
}

function useKeyboardUp(): boolean {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setUp(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return up;
}

/**
 * Revo in the app (the accounts its release opens it to: config/app.revo, REVO-37): its button on
 * the main screens and its sheet. The first tap opens the opt-in, after Revo's moment the first time
 * on this phone (REVO-39); after that, every open is a new
 * conversation on a greeting written then (REVO-34). An earlier one shows only when picked: in History, or today's Day in review from
 * its row under the greeting, which the button's dot points to until it is opened. Each evening
 * with something done, the day's review is written once (it never counts toward the day's questions).
 */
export function RevoHost() {
  const { user } = useApp();
  const available = useRevoAvailable(user);
  // An open sheet stays until it is closed, even when Revo is paused meanwhile (REVO-37): it says why,
  // and only the button goes at once.
  const [sheetOpen, setSheetOpen] = useState(false);
  if (!user || (!available && !sheetOpen)) return null;
  return (
    <Profiler id="revo" onRender={onProf}>
      <RevoHostInner available={available} onOpenChange={setSheetOpen} />
    </Profiler>
  );
}

function RevoHostInner({ available, onOpenChange }: { available: boolean; onOpenChange: (open: boolean) => void }) {
  const uid = auth.currentUser?.uid ?? '';
  // The corner its button sits in, kept per account on this phone (REVO-41).
  const { side: buttonSide, setSide: setButtonSide } = useRevoButtonSide(uid);
  const { user } = useApp();
  useEffect(() => {
    setRevoPresent(true);
    return () => setRevoPresent(false);
  }, []);
  const backend = revoBackend();
  // The screen in front, or the one a back swipe is bringing back, from its first moment (navigation/tabReveal, TAB-3):
  // the button is there with it, fading in as the swipe reveals it, not after the swipe has ended.
  const stackAt = useFrontRoute();
  const reveal = useReveal();
  const route = front(stackAt, reveal)?.name ?? null;
  const fading = fade(stackAt, reveal, (name) => REVO_BUTTON_ROUTES.has(name));
  const keyboard = useKeyboardUp();
  const tabBar = useTabBarHeight();
  const bottomGap = useBottomGap();
  // The mini player's room while a recitation goes on: it shows on every screen the button does (TAB-3).
  const { active: miniPlayer } = useMiniPlayer();
  const { day, build, sources } = useRevoContext();

  const [settings, setSettings] = useState<RevoSettings | null>(null);
  // Revo in the mushaf (REVO-45): Revisely Dev only, Revo on, the switch on (on unless turned off), and answers from the
  // tafsir not switched off for everyone (REVO-48).
  const tafsirOn = useRevoTafsirOn();
  useEffect(() => {
    setRevoInMushaf(devAreaOn('revoQuran') && tafsirOn && settings?.optIn === true && settings.mushafOn !== false);
    return () => setRevoInMushaf(false);
  }, [settings, tafsirOn]);
  const [usage, setUsage] = useState({ day: '', count: 0 });
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [view, setView] = useState<View_>({ name: 'chat' });
  const [chatId, setChatId] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<RevoAttachment[]>([]);
  // Opened from the mushaf: the page or ayah the next questions are about (REVO-45).
  const [quran, setQuran] = useState<RevoQuranOpen | null>(null);
  // The sheet's height before Add to chat took it to full height: back to it after (mock a7).
  const fullBeforeAdd = useRef(false);
  const [optInBusy, setOptInBusy] = useState(false);
  const [optInError, setOptInError] = useState<string | null>(null);
  // REVO-39: the first open while Revo is off plays its moment, then the opt-in. Seen on this phone,
  // per account, once played or skipped anywhere (What's new, here, Settings).
  const { palette } = useTheme();
  const [momentSeen, setMomentSeen] = useState<boolean | undefined>(() => (uid ? revoMomentSeen(uid) : undefined));
  const [intro, setIntro] = useState(false);
  // Revo's moment is a modal too: sheets wait for it (v2/modalTurn).
  useModalHold(intro);
  const optInAfterIntro = useRef(false);
  useEffect(() => {
    if (!uid) return;
    let live = true;
    void loadRevoMomentSeen(uid).then((v) => live && setMomentSeen(v));
    return () => {
      live = false;
    };
  }, [uid]);

  useEffect(() => (uid ? backend.watchSettings(uid, setSettings) : undefined), [backend, uid]);
  useEffect(() => (uid ? backend.watchUsage(uid, setUsage) : undefined), [backend, uid]);

  // Today's review, and whether the user has opened it: when its first message was written, while
  // it hasn't been. The day it was last opened is state, so a later write to the review (a
  // follow-up asked in it) can't offer it again; before Nov 7 2026 a listener kept the day it had
  // read at its start and put the review back on the button after every change to it.
  const reviewId = `review-${day}`;
  const [reviewAt, setReviewAt] = useState<number | null>(null);
  const [seenDay, setSeenDay] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setSeenDay(undefined);
    if (uid) {
      void AsyncStorage.getItem(reviewSeenKey(uid))
        .catch(() => null)
        .then((seen) => live && setSeenDay(seen));
    }
    return () => {
      live = false;
    };
  }, [uid]);
  useEffect(() => {
    setReviewAt(null);
    if (!uid || !settings?.optIn) return;
    return backend.watchMessages(uid, reviewId, (messages) => setReviewAt(messages[0]?.at ?? null));
  }, [backend, uid, settings?.optIn, reviewId]);
  const reviewWaiting = reviewAt != null && seenDay !== undefined && seenDay !== day;
  const markReviewSeen = useCallback(() => {
    setSeenDay(day);
    void AsyncStorage.setItem(reviewSeenKey(uid), day).catch(() => undefined);
  }, [uid, day]);
  // Where this conversation was opened from (REVO-38): its first line is about it.
  const [place, setPlace] = useState<RevoPlace>(HOME);
  const placeRef = useRef<RevoPlace>(HOME);
  // Each new conversation counts one open of today's greeting from its place, in the state the day is
  // in, kept on the phone so a restart doesn't say "done" again (REVO-35, REVO-38).
  const opens = useRef<PlaceOpens | null>(null);
  const [opening, setOpening] = useState<GreetingOpens | null>(null);
  useEffect(() => {
    let live = true;
    if (uid) {
      void AsyncStorage.getItem(greetingOpensKey(uid))
        .catch(() => null)
        .then((raw) => {
          if (!live || opens.current) return;
          try {
            opens.current = raw ? readPlaceOpens(JSON.parse(raw)) : null;
          } catch {
            // A record that can't be read starts again.
          }
        });
    }
    return () => {
      live = false;
    };
  }, [uid]);
  const countOpen = useCallback(
    (at: RevoPlace) => {
      const ctx = build();
      if (!ctx) return setOpening(null);
      const state = greetingState(ctx);
      const key = placeKey(at, day);
      const rec = nextPlaceOpens(opens.current, day, key, state);
      opens.current = rec;
      setOpening({ day, state, n: rec.places[key].n });
      void AsyncStorage.setItem(greetingOpensKey(uid), JSON.stringify(rec)).catch(() => undefined);
    },
    [build, day, uid],
  );
  // Revo turned off (here, in Settings or on another phone): turned on again, it starts afresh.
  useEffect(() => {
    if (!uid || settings == null || settings.optIn) return;
    opens.current = null;
    void AsyncStorage.removeItem(greetingOpensKey(uid)).catch(() => undefined);
  }, [uid, settings]);

  // Today's review as it was when this conversation opened: a review written while the sheet is up
  // waits for the next open (its dot) rather than appearing under the greeting being read.
  const [reviewOffer, setReviewOffer] = useState<number | null>(null);
  const reviewNow = useRef<number | null>(null);
  reviewNow.current = reviewWaiting ? reviewAt : null;

  /** A new conversation: the greeting, written now (REVO-34), for where it was opened (REVO-38). */
  const startFresh = useCallback(
    (at: RevoPlace = placeRef.current) => {
      placeRef.current = at;
      setPlace(at);
      setView({ name: 'chat' });
      setChatId(null);
      setQuran(null);
      setReviewOffer(reviewNow.current);
      countOpen(at);
    },
    [countOpen],
  );

  // The day Revo was opened from goes with the next question, as + would attach it (REVO-38): at
  // once with what its screen loaded, then with this phone's recordings of it once they are read.
  const attachDay = useCallback(
    (at: Extract<RevoPlace, { kind: 'day' }>) => {
      const src = sources();
      if (!src || at.day > day) return;
      const prepared = prepare(src);
      const label = dayLabel(at.day, day, shiftDay(day, -1));
      const extras = at.extras ?? {};
      const first = dayAttachment(at.day, label, prepared, extras);
      setAttachments([first]);
      void listRecordings()
        .then((recordings) =>
          setAttachments((list) => (list.length === 1 && list[0] === first ? [dayAttachment(at.day, label, prepared, { ...extras, recordings })] : list)),
        )
        .catch(() => undefined);
    },
    [sources, day],
  );

  // A conversation the user picked: its messages, at full height; today's review is then opened.
  const openChat = useCallback(
    (id: string) => {
      setChatId(id);
      setView({ name: 'chat' });
      setFull(true);
      if (id === reviewId) {
        markReviewSeen();
        setReviewOffer(null);
      }
    },
    [reviewId, markReviewSeen],
  );

  // In the evening, write today's review once (if the day had activity).
  const askedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!uid || !settings?.optIn) return;
    if (new Date().getHours() < REVIEW_FROM_HOUR || askedRef.current === day) return;
    askedRef.current = day;
    void (async () => {
      const key = reviewAskedKey(uid, day);
      if ((await AsyncStorage.getItem(key).catch(() => null)) != null) return;
      const ctx = build();
      if (!ctx || !dayHadActivity(ctx)) return;
      await AsyncStorage.setItem(key, '1').catch(() => undefined);
      await backend.dayInReview({ day, context: ctx }).catch((err) => logger.warn('Revo: no day in review', { refusal: err?.refusal }));
    })();
  }, [backend, uid, settings?.optIn, day, build, route]);

  // A tap before the switch is read (just after launch) waits for it, so the sheet opens on the
  // opt-in or on the chat, never the opt-in for an account that has Revo on.
  const waiting = useRef<{ request: RevoOpenRequest; timer: ReturnType<typeof setTimeout> } | null>(null);
  const show = useCallback(
    (request: RevoOpenRequest = {}, known = settings != null) => {
      if (!known) {
        if (waiting.current) clearTimeout(waiting.current.timer);
        const timer = setTimeout(() => {
          const w = waiting.current;
          waiting.current = null;
          if (w) showRef.current(w.request, true);
        }, SETTINGS_WAIT_MS);
        waiting.current = { request, timer };
        return;
      }
      setOptInError(null);
      // The screen in front, unless the request names its own place (a juz sheet, Weak spots).
      const at = request.place ?? (navigationRef.isReady() ? revoPlaceOf(navigationRef.getCurrentRoute()) : HOME);
      placeRef.current = at;
      if (!settings?.optIn) {
        // Unread yet (just after launch): straight to the opt-in, as before.
        if (uid && momentSeen === false) {
          setIntro(true);
          return;
        }
        setView({ name: 'optin' });
        setFull(true);
      } else if (request.view === 'memory') {
        setView({ name: 'memory' });
        setFull(true);
      } else if (request.chatId) {
        openChat(request.chatId);
      } else {
        // A new conversation, its greeting written now (REVO-34), whatever was open before.
        startFresh(at);
        setFull(false);
        setQuran(request.quran ?? null);
        if (request.attach) setAttachments([request.attach]);
        else if (at.kind === 'day') attachDay(at);
      }
      setOpen(true);
    },
    [settings, openChat, startFresh, attachDay, uid, momentSeen],
  );
  const showRef = useRef(show);
  showRef.current = show;
  useEffect(() => onRevoOpen(show), [show]);
  useEffect(() => {
    const w = waiting.current;
    if (!settings || !w) return;
    clearTimeout(w.timer);
    waiting.current = null;
    show(w.request);
  }, [settings, show]);
  useEffect(() => () => waiting.current?.timer && clearTimeout(waiting.current.timer), []);

  const close = () => {
    setOpen(false);
    Keyboard.dismiss();
  };

  // The moment has played (or been skipped): the opt-in, once its modal has gone (iOS can't present
  // the sheet's modal while another is leaving), never skipped or shortened.
  const openOptInAfterIntro = useCallback(() => {
    if (!optInAfterIntro.current) return;
    optInAfterIntro.current = false;
    setView({ name: 'optin' });
    setFull(true);
    setOpen(true);
  }, []);
  const finishIntro = useCallback(
    (thenOptIn: boolean) => {
      if (uid) markRevoMomentSeen(uid);
      setMomentSeen(true);
      optInAfterIntro.current = thenOptIn;
      setIntro(false);
      // Android has no onDismiss; iOS gets a fallback in case it never comes.
      setTimeout(openOptInAfterIntro, Platform.OS === 'ios' ? 700 : 0);
    },
    [uid, openOptInAfterIntro],
  );
  useEffect(() => onOpenChange(open), [open, onOpenChange]);

  const turnOn = async () => {
    setOptInBusy(true);
    setOptInError(null);
    try {
      // The server's answer is the switch now: the account's settings follow a moment later, and a
      // sheet closed and opened again before they do must open the chat, not the opt-in again.
      setSettings(await backend.setOptions({ optIn: true }));
      startFresh();
      setFull(false);
      if (placeRef.current.kind === 'day') attachDay(placeRef.current);
    } catch (err) {
      setOptInError((err as Error)?.message ?? 'Revo isn’t available on this account.');
      // Paused, or not open to this account (REVO-37): the switch is read again, so the button goes.
      if ((err as { refusal?: string })?.refusal === 'paused') void refreshRevoRelease(true);
    } finally {
      setOptInBusy(false);
    }
  };

  const doAction = (action: RevoAction) => {
    close();
    if (!navigationRef.isReady()) return;
    if (action.kind === 'openPage') {
      navigationRef.navigate('Read', { screen: 'QuranReader', params: { pageNumber: action.page } });
    } else if (action.kind === 'draftSchedule') {
      // REVO-43: Edit schedule filled in with the draft, not saved; Home stays beneath, so Back comes home.
      const { mode, perDay, restDays, reverse } = action;
      navigationRef.navigate('Home', { screen: 'PlanEdit', params: { draft: { mode, perDay, restDays, reverse } }, initial: false });
    } else if (action.kind === 'startRevision') {
      navigationRef.navigate('Home', { screen: 'ActiveRevision', params: undefined, initial: false });
    } else if (action.kind === 'openScreen') {
      openScreen((name, params) => (navigationRef.navigate as (n: string, p: object) => void)(name, params), action, day);
    }
  };

  const buttonRoute = route != null && REVO_BUTTON_ROUTES.has(route);
  useEffect(() => {
    setRevoButtonRoute(buttonRoute);
    return () => setRevoButtonRoute(false);
  }, [buttonRoute]);
  const buttonShown = available && buttonRoute && !open && !keyboard;
  // Above the tab bar and the mini player; on Edit schedule, which has neither, just above the bottom edge.
  const bottom =
    route != null && REVO_BUTTON_NO_TAB_BAR.has(route)
      ? bottomGap + REVO_BUTTON_GAP
      : tabBar + (miniPlayer ? MINI_PLAYER_HEIGHT + MINI_PLAYER_GAP : 0) + REVO_BUTTON_GAP;

  return (
    <>
      {buttonShown && buttonSide ? (
        <Animated.View pointerEvents={fading ? 'none' : 'box-none'} style={[StyleSheet.absoluteFill, fading ? { opacity: fading } : null]}>
          <Profiler id="revo:button" onRender={onProf}>
          <RevoButton bottom={bottom} dot={reviewWaiting} onPress={() => show()} side={buttonSide} onSide={setButtonSide} />
          </Profiler>
        </Animated.View>
      ) : null}
      <Modal
        visible={intro}
        animationType="fade"
        presentationStyle="fullScreen"
        onRequestClose={() => finishIntro(false)}
        onDismiss={openOptInAfterIntro}
        statusBarTranslucent
      >
        <View style={{ flex: 1, backgroundColor: palette.bg }} testID="revo-intro">
          <RevoMoment
            mode="intro"
            title={t('revo.meet')}
            text=""
            firstName={greetingName(user?.name, auth.currentUser?.displayName ?? null).split(' ')[0]}
            smartTracking={smartTrackingOn(user)}
            closable={false}
            onNext={() => finishIntro(true)}
            onEnded={() => finishIntro(true)}
          />
        </View>
      </Modal>
      <Profiler id="revo:sheet" onRender={onProf}>
      <RevoSheetFrame visible={open} onClose={close} full={full} onFullChange={setFull}>
        <RevoBoundary resetKey={open}>
          {view.name === 'optin' ? (
            <RevoOptIn onTurnOn={() => void turnOn()} onNotNow={close} busy={optInBusy} error={optInError} smartTracking={smartTrackingOn(user)} />
          ) : view.name === 'history' ? (
            <RevoHistory
              uid={uid}
              onBack={() => setView({ name: 'chat' })}
              onOpen={openChat}
              onNew={() => startFresh()}
            />
          ) : view.name === 'memory' && settings ? (
            <RevoMemory uid={uid} settings={settings} today={day} onBack={() => setView({ name: 'chat' })} />
          ) : view.name === 'add' ? (
            <RevoAddSheet
              initial={attachments}
              onCancel={() => {
                setView({ name: 'chat' });
                setFull(fullBeforeAdd.current);
              }}
              onAdd={(list) => {
                setAttachments(list);
                setView({ name: 'chat' });
                setFull(fullBeforeAdd.current);
              }}
            />
          ) : (
            <RevoChat
              uid={uid}
              chatId={chatId}
              onChatId={setChatId}
              usage={usage}
              attachments={attachments}
              onAttachments={setAttachments}
              quran={quran}
              onQuran={setQuran}
              tafsirBooks={settings?.tafsirBooks}
              onAdd={() => {
                fullBeforeAdd.current = full;
                setView({ name: 'add' });
                setFull(true);
              }}
              onHistory={() => {
                setView({ name: 'history' });
                setFull(true);
              }}
              onMemory={() => {
                setView({ name: 'memory' });
                setFull(true);
              }}
              onExpand={() => setFull(true)}
              onAction={doAction}
              onOpenDay={(date) => {
                close();
                // In Activity's tab (TAB-2).
                navigateToActivityDay(date);
              }}
              onOff={() => {
                setView({ name: 'optin' });
                setFull(true);
              }}
              review={reviewWaiting && reviewOffer != null ? { at: reviewOffer } : null}
              opening={opening}
              place={place}
              onOpenReview={() => openChat(reviewId)}
            />
          )}
        </RevoBoundary>
      </RevoSheetFrame>
      </Profiler>
    </>
  );
}
