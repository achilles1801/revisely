import { devAreaOn } from '../../lib/release/devFeatures';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Text } from '../v2/Text';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import { useHaptics } from '../../design/haptics';
import { copyText } from '../../lib/clipboard';
import { shiftDay } from '../../lib/journal';
import { logger } from '../../lib/logger';
import { revoBackAt } from '../../lib/revo/availability';
import { REVO_MESSAGES, RevoError, revoBackend } from '../../lib/revo/backend';
import { greetingState, type GreetingOpens } from '../../lib/revo/greeting';
import { placeFacts, revoOpener } from '../../lib/revo/openers';
import { ramadanOpener } from '../../lib/revo/ramadan';
import { ramadanPhase } from '../../lib/ramadanDates';
import { useRamadanDecor } from '../ramadan/quiet';
import { prepare } from '../../lib/revo/facts';
import type { RevoPlace } from '../../lib/revo/place';
import { useRevoContext } from '../../lib/revo/useRevoContext';
import { REVO_DAILY_QUESTIONS, type RevoAction, type RevoAttachment, type RevoMessage, type RevoRefusal, type TafsirBook } from '../../lib/revo/types';
import { booksInWords, DEFAULT_TAFSIR_BOOKS } from '../../lib/revo/tafsirBooks';
import { atListEnd } from '../../lib/revo/sheetFit';
import { carryForTomorrow } from '../../lib/weakSpotActions';
import { greetingName } from '../../lib/displayName';
import { auth } from '../../lib/firebase';
import { ChartCard, PlanCard } from './RevoCards';
import { knownAction } from '../../lib/revo/screens';
import { refreshRevoRelease, useRevoTafsirOn } from '../../lib/revo/release';
import { RevoComposer } from './RevoComposer';
import { TafsirSources } from './TafsirSources';
import { Chips, ContextChip, FeedbackRow, LimitCard, ReviewRow, RevoHeader, RevoText, Typing, UserBubble } from './RevoParts';
import { pageScope, type RevoQuranOpen } from '../../lib/revo/open';
import { describePassage, plainText } from '../../lib/passages';
import { t } from '../../i18n';

/**
 * A conversation with Revo. A new one opens on a line written from today's data as it is now (no
 * call; REVO-34), copy and thumbs, today's Day in review as a row until it is opened, suggestions,
 * and the composer. A question shows at once with Revo thinking;
 * the answer comes with at most one small chart and one suggested action, which waits for a
 * tap. When the day's questions are used, the composer greys out and says when Revo is back.
 */
export function RevoChat({
  uid,
  chatId,
  onChatId,
  usage,
  attachments,
  onAttachments,
  quran = null,
  onQuran,
  tafsirBooks = DEFAULT_TAFSIR_BOOKS,
  onAdd,
  onHistory,
  onMemory,
  onExpand,
  onAction,
  onOpenDay,
  onOff,
  review = null,
  onOpenReview,
  opening = null,
  place = null,
}: {
  uid: string;
  chatId: string | null;
  onChatId: (id: string) => void;
  usage: { day: string; count: number };
  /** What + attached to the next question (several at most REVO_MAX_ATTACHMENTS). */
  attachments: RevoAttachment[];
  onAttachments: (list: RevoAttachment[]) => void;
  /** Opened from the mushaf (REVO-45): the page or ayah the questions are about, answered from the tafsir (REVO-44). */
  quran?: RevoQuranOpen | null;
  onQuran?: (q: RevoQuranOpen | null) => void;
  /** The books Revo answers about the Qur'an from (Settings → Revo AI → Tafsir, REVO-47), named in its line from the mushaf. */
  tafsirBooks?: readonly TafsirBook[];
  /** Opens Add to chat. */
  onAdd: () => void;
  onHistory: () => void;
  onMemory: () => void;
  onExpand: () => void;
  /** Open a page or today's session (the sheet closes first). */
  onAction: (action: RevoAction) => void;
  /** A chart's day, in Activity (the sheet closes first). */
  onOpenDay?: (day: string) => void;
  /** The server says Revo is off for this account: show the opt-in (with what was asked kept for after). */
  onOff?: () => void;
  /** Today's Day in review, not opened yet: when it was written. A new conversation offers it under the greeting. */
  review?: { at: number } | null;
  onOpenReview?: () => void;
  /** This open of a new conversation, counted on the phone (RevoHost): a second open with nothing changed says something else (REVO-35). */
  opening?: GreetingOpens | null;
  /** Where it was opened from: its first line is about that (REVO-38). */
  place?: RevoPlace | null;
}) {
  const { palette } = useTheme();
  const haptics = useHaptics();
  const { user, saveUser } = useApp();
  const { day, context, extras, build, sources } = useRevoContext();
  const backend = revoBackend();
  const [messages, setMessages] = useState<RevoMessage[]>([]);
  // A question sent and not answered yet (shown with Revo thinking).
  const [pending, setPending] = useState<{ text: string; attached: { kind: string; label: string }[] } | null>(null);
  // The pending question's answer so far, while it is written (Revisely Dev, an answer from the tafsir: REVO-44).
  const [streamed, setStreamed] = useState('');
  const [refusal, setRefusal] = useState<{ kind: RevoRefusal; message: string; retry?: string } | null>(null);
  const scroll = useRef<ScrollView>(null);
  // Whether the list shows its end. A list that gets shorter (the keyboard coming up, the sheet
  // fitting above it) keeps its end in view, as one that grows does: its plan card was left below
  // the list after an answer (flow 09 on Android, Nov 7 2026), as onContentSizeChange doesn't fire
  // for a change of the list's own height.
  const atEnd = useRef(true);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    atEnd.current = atListEnd(contentOffset.y, layoutMeasurement.height, contentSize.height);
  };

  // A chat just asked in: its question and answer, shown until its stored messages arrive.
  const seeded = useRef<{ chatId: string; messages: RevoMessage[] } | null>(null);
  useEffect(() => {
    const seed = seeded.current?.chatId === chatId ? seeded.current.messages : [];
    setMessages(seed);
    if (!chatId) return;
    return backend.watchMessages(uid, chatId, (stored) => setMessages(stored.length === 0 && seed.length > 0 ? seed : stored));
  }, [backend, uid, chatId]);

  const usedToday = usage.day === day ? usage.count : 0;
  const left = Math.max(0, REVO_DAILY_QUESTIONS - usedToday);
  const capped = refusal?.kind === 'monthly';
  const resting = refusal?.kind === 'resting';
  const outOfQuestions = left === 0 || refusal?.kind === 'daily';
  const back = revoBackAt(user, new Date());
  const name = greetingName(user?.name, auth.currentUser?.displayName ?? null) || null;
  // How many times today's greeting opened in this state before (0 once anything changed).
  const open = context && opening && opening.day === day && opening.state === greetingState(context) ? opening.n : 0;
  // What the line says about where Revo was opened (REVO-38), from the sources + attaches from.
  const strength = extras?.strength !== false;
  const facts = useMemo(() => {
    const src = context && place ? sources() : null;
    if (!src || !context) return null;
    try {
      return placeFacts(place, prepare(src), context, strength);
    } catch (err) {
      // Home's line rather than none.
      logger.warn('Revo: no line for where it was opened', { place: place?.kind, err });
      return null;
    }
  }, [context, place, sources, strength]);
  // In Ramadan with the theme showing (THEME-8): "Ramadan Kareem" first, and from Home the Ramadan suggestions.
  const ramadanShows = useRamadanDecor();
  const phase = ramadanShows ? ramadanPhase(day) : null;
  const phaseKey = phase?.kind ?? null;
  const opener = useMemo(
    () => (context ? ramadanOpener(revoOpener(name, context, facts, open, extras), name, phase, facts != null) : null),
    [context, name, facts, open, extras, phaseKey], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // From the mushaf, a new conversation is about the page or ayah (REVO-45): its own line and starters.
  const fromMushaf = quran != null && !chatId;
  // Revisely Dev (REVO-46): while today isn't done, the greeting offers the tafsir of the next page to revise; not while
  // answers from the tafsir are switched off (REVO-48).
  const tafsirOn = useRevoTafsirOn();
  const nextPage = !fromMushaf && !chatId && (place == null || place.kind === 'home') && devAreaOn('revoQuran') && tafsirOn && context && !context.today.done ? (context.today.nextPages[0] ?? null) : null;
  const nextOffer: RevoQuranOpen | null = nextPage ? { scope: pageScope(nextPage), label: plainText(describePassage([nextPage])), kind: 'page' } : null;
  const greeting = fromMushaf
    ? t(quran.kind === 'page' ? 'revo.tafsir.greetingPage' : 'revo.tafsir.greetingAyah', { books: booksInWords(tafsirBooks) })
    : opener?.text && nextOffer
      ? `${opener.text} ${t('revo.tafsir.nextOffer', { place: nextOffer.label })}`
      : (opener?.text ?? null);
  const lastRevo = [...messages].reverse().find((m) => m.role === 'revo');
  // REVO-47: the chosen books said nothing, and another book does: its view is the one starter, until it's taken.
  const offer = chatId && lastRevo?.offer && messages[messages.length - 1]?.id === lastRevo.id ? lastRevo.offer : null;
  const offerChip = offer ? t('revo.tafsir.offerButton', { book: t(`revo.tafsir.bookIn.${offer}`) }) : null;
  const chips = offerChip
    ? [offerChip]
    : chatId
    ? (lastRevo?.chips ?? [])
    : fromMushaf
      ? quran.kind === 'page'
        ? [t('revo.tafsir.startPage1'), t('revo.tafsir.startPage2'), t('revo.tafsir.startPage3')]
        : [t('revo.tafsir.startAyah1'), t('revo.tafsir.startAyah2'), t('revo.tafsir.startAyah3')]
      : nextOffer
        ? // Three starters in all, but Ramadan's three suggestions from Home all stay (THEME-8).
          [t('revo.tafsir.nextChip'), ...(opener?.chips ?? [])].slice(0, phase?.kind === 'during' && facts == null ? 4 : 3)
        : (opener?.chips ?? []);

  const ask = async (question: string, fromBook: TafsirBook | null = null) => {
    const ctx = build();
    if (!ctx) return;
    const sent = attachments;
    setRefusal(null);
    // The greeting's offer (REVO-46) asks about the next page; otherwise the page or ayah from the mushaf, if any.
    const about = nextOffer && question === t('revo.tafsir.nextChip') ? nextOffer : quran;
    setPending({
      text: question,
      attached: [...(about && !chatId ? [{ kind: 'quran', label: about.label }] : []), ...sent.map((a) => ({ kind: a.kind, label: a.label }))],
    });
    onAttachments([]);
    onExpand();
    try {
      // One goes as `attach`, as every server takes it; several as `attachments` (from Nov 7 2026).
      const result = await backend.ask({
        chatId,
        day,
        question,
        // REVO-43: opened from Edit schedule (Revisely Dev, and the store app from 1.0.5: `full`), where Revo can draft a schedule.
        context: place?.kind === 'schedule' && (ctx.app === 'dev' || ctx.full === true) ? { ...ctx, place: 'schedule' } : ctx,
        attach: sent.length === 1 ? sent[0] : null,
        ...(sent.length > 1 ? { attachments: sent } : {}),
        ...(about ? { quran: about.scope } : {}),
        ...(fromBook ? { tafsirBook: fromBook } : {}),
      }, devAreaOn('revoQuran') ? { onText: setStreamed } : undefined);
      // Checked by the backend, and read here, never inside a state update: React throws an
      // updater's error again while rendering, outside this try (REACT-NATIVE-10).
      const { question: asked, reply } = result;
      if (!chatId || result.chatId !== chatId) {
        seeded.current = { chatId: result.chatId, messages: [asked, reply] };
        onChatId(result.chatId);
      } else {
        setMessages((list) => (list.some((m) => m.id === reply.id) ? list : [...list.filter((m) => m.id !== asked.id), asked, reply]));
      }
    } catch (err) {
      const e = err instanceof RevoError ? err : new RevoError('unavailable', REVO_MESSAGES.unavailable);
      logger.warn('Revo ask failed', { refusal: e.refusal });
      const retry = e.refusal === 'unavailable' || e.refusal === 'offline' ? question : undefined;
      setRefusal({ kind: e.refusal, message: e.message, retry });
      // Off on the server (turned off on another phone, or not on yet): the opt-in, not a dead end.
      if (e.refusal === 'off' && onOff) onOff();
      // Paused, or no longer open to this account (REVO-37): the switch is read again, so the button goes.
      if (e.refusal === 'paused') void refreshRevoRelease(true);
      if (sent.length > 0) onAttachments(sent);
    } finally {
      setPending(null);
      setStreamed('');
    }
  };

  // Once the stored question arrives, the pending one is gone (no flicker of both).
  useEffect(() => {
    scroll.current?.scrollToEnd({ animated: true });
  }, [messages.length, pending, refusal]);

  const copy = (text: string) => {
    copyText(text);
    haptics.light();
  };

  // A chart's "Revise first tomorrow": those pages lead tomorrow's revision, as a plan card's do.
  const reviseFirst = async (pages: number[]) => {
    if (!user) return;
    await saveUser({ ...user, carryOver: carryForTomorrow(shiftDay(day, 1), pages, user.carryOver) });
    haptics.success();
  };

  const act = async (m: RevoMessage) => {
    if (!m.action || !chatId) return;
    const a = m.action;
    if (a.kind === 'reviseFirst') {
      if (!user) return;
      try {
        await saveUser({ ...user, carryOver: carryForTomorrow(shiftDay(day, 1), a.pages, user.carryOver) });
        await backend.setActionState(uid, chatId, m.id, 'added');
        haptics.success();
      } catch (err) {
        logger.warn('Revo plan not added', err);
      }
      return;
    }
    await backend.setActionState(uid, chatId, m.id, 'added').catch(() => undefined);
    onAction(a);
  };

  return (
    <View style={styles.fill}>
      <View style={styles.gutter}>
        <RevoHeader onHistory={onHistory} onMemory={onMemory} />
      </View>
      <ScrollView
        ref={scroll}
        style={styles.fill}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        // The newest message in view once it has laid out: an answer's chart and plan card grow the
        // list after it arrives, and a scroll at arrival stopped above them (flow 09 on Android).
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        onLayout={() => {
          if (atEnd.current) scroll.current?.scrollToEnd({ animated: false });
        }}
        onScroll={onScroll}
        scrollEventThrottle={64}
        testID="revo-messages"
      >
        {!chatId && greeting ? (
          <View style={styles.revo}>
            <RevoText text={greeting} greeting testID="revo-greeting" />
            <FeedbackRow onCopy={() => copy(greeting)} testID="revo-greeting" />
            {review && onOpenReview ? <ReviewRow at={review.at} onOpen={onOpenReview} /> : null}
          </View>
        ) : null}
        {messages.map((m) =>
          m.role === 'user' ? (
            <UserBubble key={m.id} text={m.text} attached={m.attachments ?? (m.attach ? [m.attach] : [])} testID="revo-question" />
          ) : (
            <View key={m.id} style={styles.revo} testID="revo-answer">
              <RevoText text={m.text} />
              {m.visual ?? m.chart ? (
                <ChartCard
                  chart={(m.visual ?? m.chart)!}
                  day={day}
                  sources={sources}
                  onOpenDay={onOpenDay}
                  onOpenPage={(page) => onAction({ kind: 'openPage', title: '', detail: '', page })}
                  onReviseFirst={reviseFirst}
                />
              ) : null}
              {m.textAfter ? <RevoText text={m.textAfter} /> : null}
              {m.sources?.length ? <TafsirSources sources={m.sources} /> : null}
              {m.offer ? <RevoText text={t('revo.tafsir.offer', { book: t(`revo.tafsir.book.${m.offer}`) })} testID="revo-tafsir-offer" /> : null}
              {knownAction(m.action) ? (
                <PlanCard
                  action={m.action}
                  state={m.actionState}
                  onDo={() => void act(m)}
                  onDismiss={() => chatId && void backend.setActionState(uid, chatId, m.id, 'dismissed')}
                />
              ) : null}
              {/* (Revisely Dev, REVO-50) A second place the answer names: a second card that just opens it. */}
              {m.also && m.also.kind === 'openScreen' && knownAction(m.also) ? (
                <PlanCard action={m.also} onDo={() => onAction(m.also!)} testID="revo-also" />
              ) : null}
              <FeedbackRow
                feedback={m.feedback}
                onCopy={() => copy([m.text, m.textAfter].filter(Boolean).join('\n\n'))}
                onFeedback={(f) => chatId && void backend.setFeedback(uid, chatId, m.id, f)}
                testID="revo-answer"
              />
            </View>
          ),
        )}
        {pending ? (
          <>
            <UserBubble text={pending.text} attached={pending.attached} testID="revo-question" />
            {streamed ? (
              // The answer as it is written; the finished one, with the books' words under it, takes its place.
              <View style={styles.revo} testID="revo-streaming">
                <RevoText text={streamed} />
              </View>
            ) : (
              <Typing />
            )}
          </>
        ) : null}
        {refusal && refusal.kind !== 'daily' && refusal.kind !== 'monthly' && refusal.kind !== 'resting' ? (
          <Text style={[styles.error, { color: palette.secondary }]} testID="revo-error" accessibilityLiveRegion="polite">
            {refusalText(refusal)}
            {refusal.retry ? (
              <Text style={{ color: palette.link }} onPress={() => void ask(refusal.retry!)} suppressHighlighting>
                {'  '}
                {t('common.tryAgain')}
              </Text>
            ) : null}
          </Text>
        ) : null}
      </ScrollView>
      <View style={[styles.gutter, styles.foot]}>
        {capped ? (
          <LimitCard title={t('revo.chat.resting')} body={t('revo.chat.capped')} />
        ) : resting ? (
          <LimitCard title={t('revo.chat.resting')} body={t('revo.chat.restingBody', { message: refusal?.message ?? '' })} />
        ) : outOfQuestions ? (
          <LimitCard
            title={t('revo.chat.dailyTitle', { n: REVO_DAILY_QUESTIONS })}
            body={t('revo.chat.dailyBody', { back: back.long })}
          />
        ) : (
          <Chips
            chips={chips}
            onPick={(c) => void (offer && c === offerChip ? ask(t('revo.tafsir.offerAsk', { book: t(`revo.tafsir.bookIn.${offer}`) }), offer) : ask(c))}
            disabled={pending != null}
          />
        )}
        {fromMushaf ? (
          <View style={styles.quranChip}>
            <ContextChip label={quran.label} kind="quran" onRemove={onQuran ? () => onQuran(null) : undefined} />
          </View>
        ) : null}
        <RevoComposer
          onSend={(question) => void ask(question)}
          onAdd={onAdd}
          attachments={attachments}
          onRemoveAttach={(i) => onAttachments(attachments.filter((_, j) => j !== i))}
          disabled={outOfQuestions || capped || resting}
          disabledText={capped ? t('revo.chat.backNextMonth') : resting ? t('revo.chat.backLater') : back.short}
          busy={pending != null}
          onFocus={onExpand}
        />
      </View>
    </View>
  );
}

/** What the sheet says for a refused or failed question (the limits have their own card). */
export function refusalText(r: { kind: RevoRefusal; message: string }): string {
  if (r.kind === 'offline') return REVO_MESSAGES.offline;
  return r.message || REVO_MESSAGES.unavailable;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gutter: { paddingHorizontal: 16 },
  list: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12, gap: 20 },
  revo: { gap: 14 },
  foot: { gap: 12, paddingTop: 8 },
  quranChip: { flexDirection: 'row' },
  error: { fontSize: 15, lineHeight: 21 },
});
