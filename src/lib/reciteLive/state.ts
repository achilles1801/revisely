// What a live recitation check shows, from the checker's events (pure).
//
// Events may come twice (a dropped connection resumes and the server replays the take), so every one is applied as
// a snapshot or by id: a mark replaces the mark with its id, an unknown unmark does nothing, and the cursor, `said`
// and the score are whatever came last. The final answer (`done`) replaces every live mark.

import { settledUpTo, withoutVisit, withVisit, type WordVisit } from './wordLine';
import {
  countsAsMistake,
  isCorrected,
  isMistake,
  isUnclear,
  FinalResult,
  LiveEvent,
  LiveFailure,
  LiveScore,
  Mark,
  MarkKind,
} from './contract';
import type { QuranWords } from '../recite/quranWords';
import { checkerWord, placeMark } from './markPlace';
import { fixedStaysMistake } from '../release/fixedStaysMistake';

/**
 * idle: not started. connecting: waiting for the checker to be ready. listening: reciting.
 * checking: stopped, waiting for the final answer. done: the final answer is in. failed: the checker gave up.
 */
export type LiveStatus = 'idle' | 'connecting' | 'listening' | 'checking' | 'done' | 'failed';

export interface LiveState {
  status: LiveStatus;
  take: string | null;
  /** The word being recited. */
  cursor: number | null;
  /** Every word up to here is decided (hidden text shows up to here). */
  saidUpTo: number | null;
  /** Live marks by id (the final ones once done). */
  marks: Readonly<Record<string, Mark>>;
  /** Marks the person said weren't mistakes: not shown, whatever the server sends, unless put back. */
  dismissed: readonly string[];
  /** Those marks as they were, so "Put back" can restore them (the summary's Removed list, the card's Undo). */
  removed: Readonly<Record<string, Removed>>;
  score: LiveScore | null;
  /**
   * The checker's last score as it sent it (with what Not a mistake took off or Put back brought back since): `score` is
   * it with the kept take-backs (`held`) counted in, so one the checker marks again can leave the count (RECITE-5).
   */
  checkerScore?: LiveScore;
  final: FinalResult | null;
  failure: LiveFailure | null;
  /** The last ayah judged in full. */
  lastAyah: [number, number] | null;
  /**
   * Where the take started: its first word recited. Null while the checker looks for it (a take started anywhere on
   * the page, Majd's Nov 14 2026 change): no cursor, nothing revealed, nothing scored until it's found.
   */
  start: number | null;
  /** The take started anywhere on a page (`startBy`), not at a known word. */
  anywhere: boolean;
  /**
   * The checker is looking for where the reciter is (contract protocol 6): from the take's start until `locked`, and
   * again after a page turned by hand. No cursor meanwhile ("Listening…").
   */
  seeking: boolean;
  /** The first word of the page being searched: where a checker that doesn't look (protocol 5) starts instead. */
  seekFrom: number | null;
  /** The checker's protocol (`ready`); null until it's ready. Below 6 it doesn't look: the take starts at s:a. */
  protocol: number | null;
  /** The checker sends `said` as the reciter's voice stops (`ready.said: "voice"`). */
  voiceSaid?: boolean;
  /**
   * Something else is being said where word `w` goes (the checker's `off`, contract draft 7): the hidden view's red cover
   * on `w`. `from`: the cursor when it came, so going back clears it. Never a mark, never counted.
   */
  off: { w: number; from: number | null } | null;
  /**
   * The take has lost the reciter's place and is looking for it (the checker's `seek`, contract draft 17): from `seek on`
   * until `seek off`, a new `locked`, or an `at` that moves. `cursor`: where it was when the search opened.
   */
  lost?: { cursor: number | null } | null;
  /** This take's checker sends `word` frames (`ready.words`): the bar's line is drawn from `visits` (RECITE-29). */
  wordFrames?: boolean;
  /** The words said, each visit once, in the order said. */
  visits?: readonly WordVisit[];
  /** Which connection's numbering new visits are in (each `ready` starts one). */
  visitEpoch?: number;
  /** The checker's guess at where the reciter is, while it looks (protocol 9, `guess`); never a start or a cursor time. */
  guess?: number | null;
  /**
   * What the checker sent after the take settled unfinished (`settleUnfinished`): its late final answer among it, held
   * until the summary is next opened (`withLate`), never shown by itself (RECITE-11).
   */
  late?: readonly LiveEvent[];
  /**
   * Marks the checker took back because their word was then said right, kept (RECITE-33; Majd, Dec 9 2026: a word fixed
   * on the spot is a mistake). Its scores and final answer leave them out from then on, so the app counts them in.
   */
  held?: readonly string[];
  /** The take-backs in a row just received: a jump's own if the take locks somewhere else straight after (they go). */
  pending?: readonly string[];
  /**
   * The take-backs that went as the search's (taken back while the take looked for the reciter, or just before it locked
   * somewhere else). A resume's re-check sends the take again from its start, search and all: their marks aren't shown
   * again (`skipsReplayed`, RECITE-5).
   */
  searchTookBack?: readonly string[];
}

/** A mark taken off with "Not a mistake": the mark, and what it had counted in the score (taken off with it). */
export interface Removed {
  mark: Mark;
  counted: 'mistakes' | 'unclear' | 'corrected' | 'tajweed' | null;
}

export const LIVE_IDLE: LiveState = {
  status: 'idle',
  take: null,
  cursor: null,
  saidUpTo: null,
  marks: {},
  dismissed: [],
  removed: {},
  score: null,
  final: null,
  failure: null,
  lastAyah: null,
  start: null,
  anywhere: false,
  seeking: false,
  seekFrom: null,
  protocol: null,
  off: null,
};

/**
 * Starting afresh (a new take): at a known word (`start`), or anywhere on a page (`anywhereFrom`, the page's first
 * word: the checker finds the start, or a server that doesn't look starts there).
 */
export function liveConnecting(from: { start: number } | { anywhereFrom: number } | null = null): LiveState {
  if (from && 'start' in from) return { ...LIVE_IDLE, status: 'connecting', start: from.start };
  if (from) return { ...LIVE_IDLE, status: 'connecting', anywhere: true, seeking: true, seekFrom: from.anywhereFrom };
  return { ...LIVE_IDLE, status: 'connecting' };
}

/** The first protocol whose checker looks for where the reciter started (contract: start anywhere on the page). */
export const LOOKS_FOR_START = 6;

/** Whether the checker is looking for where the reciter is: no cursor meanwhile. */
export function findingStart(state: LiveState): boolean {
  return state.seeking;
}

/** A take started anywhere on the page whose checker never found where: it ends with no summary (Majd: silently). */
export function startNotFound(state: LiveState): boolean {
  return state.anywhere && state.start == null;
}

/** Whether the checker looks for where the reciter is (protocol 6, or not ready yet: a page turn then asks it to). */
export function checkerLooks(state: LiveState): boolean {
  return state.protocol == null || state.protocol >= LOOKS_FOR_START;
}

/**
 * A page turned by hand during a take: the checker looks for the reciter on that page (`w`, its first word), as at the
 * take's start. The cursor goes until it's found; what was decided stays.
 */
export function seekOnPage(state: LiveState, w: number): LiveState {
  return { ...state, seeking: true, seekFrom: w, cursor: null, off: null, guess: null };
}

/**
 * What clears the red cover: the word reached (`at` on it or past it) or decided (`said`), the reciter going back (`at`
 * before where it was when `off` came), or a mark on the word, or an extra word marked just before it (the same stray
 * speech, decided).
 */
function offAfter(off: LiveState['off'], e: LiveEvent): LiveState['off'] {
  if (!off) return off;
  if (e.type === 'at') return e.w >= off.w || (off.from != null && e.w < off.from) ? null : off;
  if (e.type === 'said') return e.upTo >= off.w ? null : off;
  if (e.type === 'mark') return e.mark.w === off.w || (e.mark.kind === 'added' && e.mark.w === off.w - 1) ? null : off;
  return off;
}

/** The checker's cursor came without `locked` (a checker that doesn't look): it began at the searched page's top. */
function startedUnlocked(state: LiveState): LiveState {
  return { ...state, seeking: false, start: state.start ?? state.seekFrom };
}

/** A word mark the take's start leaves out: nothing before where the reciter started is skipped. */
const beforeStart = (m: Mark, start: number | null) => start != null && m.kind === 'skipped' && m.w < start;

/**
 * A take that ends without the checker's final answer (long takes, Nov 20 2026; Majd's take of Nov 19 spun on Stop until
 * he left, and was lost): Stop's answer is late, or the connection failed after the start was found. What the take
 * found stands as its result, marked unfinished, so Stop always ends in a summary and the take is kept. A final answer
 * that comes afterwards is held, not shown (`late`): the take is kept with it at once, and the screen shows it when the
 * summary is next opened (`withLate`; RECITE-11). A take whose start was never found has nothing to keep.
 */
export function settleUnfinished(state: LiveState, secs: number): LiveState {
  if (state.status === 'done' || state.status === 'idle' || state.start == null) return state;
  const last = Math.max(furthestWord(state) ?? state.start, state.start);
  const final: FinalResult = {
    v: 2,
    take: state.take,
    from: state.start,
    to: last + 1,
    secs: Math.round(secs),
    marks: Object.values(state.marks),
    score: state.score,
    start: state.start,
    unfinished: true,
  };
  return { ...state, status: 'done', final, failure: null, off: null, seeking: false };
}

/** The take's result is what it found before the end, not the checker's final answer (`settleUnfinished`). */
export function isUnfinished(state: LiveState): boolean {
  return state.status === 'done' && state.final?.unfinished === true;
}

/** The first protocol whose final answer keeps every mark shown live (contract draft 10): the app needn't merge them. */
export const FINAL_KEEPS_LIVE = 8;

/** Whether the take's checker keeps the live marks in its final answer itself (RECITE-14). */
export function finalKeepsLive(state: LiveState): boolean {
  return state.protocol != null && state.protocol >= FINAL_KEEPS_LIVE;
}

/** Stop was tapped: the live marks stay while the final answer comes. */
export function liveStopping(state: LiveState): LiveState {
  return state.status === 'listening' || state.status === 'connecting' ? { ...state, status: 'checking', off: null } : state;
}

/** The event with its marks as shown: an extra word on the word it was reaching for (lib/reciteLive/markPlace). */
function placed(e: LiveEvent): LiveEvent {
  if (e.type === 'mark') return { ...e, mark: placeMark(e.mark) };
  if (e.type === 'done') return { ...e, result: { ...e.result, marks: e.result.marks.map((m) => placeMark(m)) } };
  return e;
}

/**
 * How long the search must have been open before the bar says "Finding your place…" (RECITE-46). Phone engine's counts on
 * Dev 0.2.5's 401 reference takes (Dec 9 2026): find-again's search opens 2.5 times every 10 minutes of clean recitation
 * (median 1 s open) and 4.4–5.7 with mistakes or off-script speech, so saying it at every opening would flash all the time.
 * Open 3 s, it caught all 6 real lost places (0.5–4 s before the jump) with about one false showing per 20 minutes of clean
 * recitation. The app's to change, not the engine's.
 */
export const LOST_SHOW_MS = 3000;
/**
 * How long a search open says how to help (RECITE-46): a page turned by hand is looked on at once (RECITE-1), where on real
 * long recitation an open search took a median 27 to 38 s to find the place by itself (Follow-along, Dec 9 2026).
 */
export const LOST_HELP_MS = 10000;

/**
 * The checker's score with the marks it took back as said right and the app kept (`held`, RECITE-33): it left them out
 * of `mistakes` and the accuracy (1 − mistakes ÷ reached), so they count in both again.
 */
function withHeld(score: LiveScore, state: LiveState): LiveScore {
  const n = (state.held ?? []).filter((id) => state.marks[id] && isMistake(state.marks[id])).length;
  if (!n) return score;
  const accuracy = score.reached > 0 ? score.accuracy - n / score.reached : score.accuracy;
  return { ...score, mistakes: score.mistakes + n, accuracy: Math.min(1, Math.max(0, accuracy)) };
}

/**
 * The score again from the checker's last, once a kept take-back is the checker's own again (it marked the word again,
 * RECITE-33): from its next score, as any mark is. Kept, it had been counted in on top of the checker's score; left
 * there, a resume that replays the take (an older score, then that mark, then the take-back again) ended with the
 * take-back counted in a score the checker sent before it was even marked (RECITE-5).
 */
function recount(state: LiveState): LiveState {
  return state.checkerScore ? { ...state, score: withHeld(state.checkerScore, state) } : state;
}

/**
 * The take-backs that came just before the take locked somewhere else (a find-again jump: the checker heard those words
 * against the wrong place, and they were never said there) go, as they always did (RECITE-33).
 */
function jumpTookBack(state: LiveState): LiveState {
  const gone = new Set(state.pending ?? []);
  const marks = Object.fromEntries(Object.entries(state.marks).filter(([id]) => !gone.has(id)));
  const searchTookBack = [...(state.searchTookBack ?? []), ...[...gone].filter((id) => !state.searchTookBack?.includes(id))];
  return { ...state, marks, held: heldLeft((state.held ?? []).filter((id) => !gone.has(id))), pending: undefined, searchTookBack };
}

/** None left is none at all, as before any was kept: a resume that replays the take ends where it was (RECITE-5). */
function heldLeft(held: readonly string[]): readonly string[] | undefined {
  return held.length ? held : undefined;
}

/**
 * What a re-check sends again from the take's start (a resume the checker didn't hold: another instance, `ready.from`
 * behind what the page shows): its cursor and what follows it, ignored until the re-check passes where the page was
 * (the checker session's ask, Nov 20 2026). Marks still apply, by id.
 */
const REPLAYED = new Set<LiveEvent['type']>(['at', 'said', 'off', 'ayah', 'score', 'locked', 'word', 'unword']);

/**
 * Whether the take leaves out an event a resume's re-check sends again (components/reciteLive/useLiveRecitation, while
 * it catches up on audio already checked): the cursor and what follows it (a `locked` once the take has its start), and a
 * mark its search took back, with its take-back (RECITE-5). That mark went as the search's; sent again once the take is
 * found, it would read as a word fixed on the spot (RECITE-33) and come back as a mistake. Live, the same word marked
 * again is the reciter's: it stays as it is, and the search's old take-back, sent again, isn't its own (read as one, the
 * app counted the mistake on top of the checker, which counts it too).
 */
export function skipsReplayed(state: LiveState, e: LiveEvent): boolean {
  if (REPLAYED.has(e.type)) return e.type !== 'locked' || state.start != null;
  const id = e.type === 'mark' ? e.mark.id : e.type === 'unmark' ? e.id : null;
  return id != null && !!state.searchTookBack?.includes(id);
}

/** A place found or moving, as far as the search goes: it is over. For an `at` that leaves the cursor shown as it is. */
export const SEARCH_OVER: LiveEvent = { type: 'seek', on: false };

/**
 * An event a resume's re-check sends again, as the take applies it: nothing it shows changes (RECITE-5).
 * - One it leaves out (`skipsReplayed`) still ends what it ended live, or a word fixed on the spot is taken for the
 *   search's own and its mistake goes missing (RECITE-33): a place found or moving ends the search (`lost`), and anything
 *   ends the take-backs in a row (`pending`).
 * - A mark is known to be sent again (`again`): the score, whose own are left out, stays as it is.
 */
export function asReplayed(state: LiveState, e: LiveEvent): LiveEvent {
  if (!skipsReplayed(state, e)) return e.type === 'mark' ? { ...e, again: true } : e;
  return e.type === 'at' || e.type === 'locked' ? SEARCH_OVER : { type: 'beat', t: 0 };
}

/**
 * Whether the re-check has reached what the page showed (`until`, seconds of the take) with this event: it and what
 * follows are new. A jump's `locked` counts: the take-backs just before it are its own only if it is taken.
 */
export function replayedUpTo(until: number, e: LiveEvent): boolean {
  const t = e.type === 'at' || e.type === 'beat' || e.type === 'locked' ? e.t : undefined;
  return t != null && t >= until - 0.5;
}

export function applyEvent(state: LiveState, raw: LiveEvent): LiveState {
  // A take whose summary shows what it found, unfinished: whatever the checker sends now waits, its late final answer
  // included (RECITE-11; Majd, Nov 30 2026: "a word marked wrong then gets corrected on its own later shows as a leak and
  // fosters distrust to the user"). A heartbeat or a failure changes nothing: not even the take-backs just received
  // (`pending`), which a late lock elsewhere still takes away when the summary opens again.
  if (isUnfinished(state)) return raw.type === 'beat' || raw.type === 'error' ? state : { ...state, late: [...(state.late ?? []), raw] };
  return applyNow(state, raw);
}

/**
 * The take with what its checker sent after its unfinished summary (`late`), applied as it would have been as it came:
 * when the reciter opens the summary again, never while it shows (RECITE-11). Recite's memory keeps it at once.
 */
export function withLate(state: LiveState): LiveState {
  if (!state.late?.length) return state;
  const { late, ...shown } = state;
  return late.reduce(applyNow, shown);
}

function applyNow(state: LiveState, raw: LiveEvent): LiveState {
  if (state.pending?.length && raw.type !== 'unmark') state = raw.type === 'locked' ? jumpTookBack(state) : { ...state, pending: undefined };
  const off = offAfter(state.off, raw);
  if (off !== state.off) state = { ...state, off };
  const e = placed(raw);
  switch (e.type) {
    case 'ready': {
      const protocol = e.protocol ?? 5;
      const ready: LiveState = {
        ...state,
        status: state.status === 'checking' || state.status === 'done' ? state.status : 'listening',
        take: e.take ?? state.take,
        failure: null,
        protocol,
        voiceSaid: e.said === 'voice',
        // A checker that doesn't send them (a rollback, an older phone engine): today's bar, for this connection.
        ...(e.words || state.wordFrames ? { wordFrames: e.words === true } : {}),
        ...(state.visits?.length ? { visitEpoch: (state.visitEpoch ?? 0) + 1 } : {}),
      };
      // A checker that doesn't look for the start begins at the page's first ayah, as before: no waiting.
      return ready.seeking && protocol < LOOKS_FOR_START ? startedUnlocked(ready) : ready;
    }
    case 'guess':
      // Shown as the cursor until the checker is sure (draft 11); ignored once it is, or from a checker before protocol 9.
      if (!state.seeking || state.cursor != null || (state.protocol ?? 0) < GUESS_PROTOCOL) return state;
      return state.guess === e.w ? state : { ...state, guess: e.w };
    case 'locked': {
      // Found where the reciter is: the cursor shows there (and the page turns to it). The first lock is the start.
      const start = state.start ?? e.w;
      return {
        ...state,
        start,
        seeking: false,
        off: null,
        guess: null,
        lost: null,
        cursor: e.w,
        marks: Object.fromEntries(Object.entries(state.marks).filter(([, m]) => !beforeStart(m, start))),
      };
    }
    case 'at':
      // A cursor with no `locked` first: a checker that doesn't look began at the searched page's first word.
      if (state.seeking) return { ...startedUnlocked(state), cursor: e.w };
      // A place that moves has been found again (RECITE-46): the search is over.
      return state.cursor === e.w ? state : { ...state, cursor: e.w, ...(state.lost ? { lost: null } : {}) };
    case 'seek':
      // Only once the reciter has been found (a place to lose), while reciting or while the rest is checked after Stop (a
      // take-back then is still the search's or not, RECITE-33); a search before that is the start's own.
      if ((state.status !== 'listening' && state.status !== 'checking') || state.seeking || state.cursor == null) return state;
      if (e.on) return state.lost ? state : { ...state, lost: { cursor: state.cursor } };
      return state.lost ? { ...state, lost: null } : state;
    case 'said':
      if (state.saidUpTo === e.upTo) return state;
      return { ...state, saidUpTo: e.upTo, ...(state.visits ? { visits: settledUpTo(state.visits, e.upTo) } : {}) };
    case 'word':
      return state.wordFrames ? { ...state, visits: withVisit(state.visits ?? [], e, state.visitEpoch ?? 0) } : state;
    case 'unword':
      return state.visits ? { ...state, visits: withoutVisit(state.visits, e.v, state.visitEpoch ?? 0) } : state;
    case 'mark': {
      if (state.status === 'done' || state.dismissed.includes(e.mark.id) || beforeStart(e.mark, state.start)) return state;
      // A kept take-back sent again as a mark (RECITE-33) is the checker's to count again.
      const marked: LiveState = { ...state, marks: { ...state.marks, [e.mark.id]: e.mark } };
      if (!state.held?.includes(e.mark.id)) return marked;
      const counted: LiveState = { ...marked, held: heldLeft(state.held.filter((id) => id !== e.mark.id)) };
      return e.again ? counted : recount(counted);
    }
    case 'unmark': {
      // After the final answer nothing is taken back; an unfinished take's late events (RECITE-11) can only keep a mark.
      if (!state.marks[e.id] || (state.status === 'done' && !isUnfinished(state))) return state;
      // A word fixed on the spot stays a mistake (RECITE-33; Majd, Dec 9 2026: "i think tarteel keeps it as a mistake even
      // if the user goes back in the same take to correct themselves"): taken back as the reciter went on, its mark stays,
      // shown and counted (`held`). Taken back while the take looks for the reciter, or just before it locks somewhere
      // else (`pending`), it was that search's: those words were never said there, and it goes as before (remembered, for
      // a resume's re-check: `skipsReplayed`).
      const search = e.why === 'corrected' && (state.lost != null || state.seeking);
      if (e.why === 'corrected' && !search && fixedStaysMistake()) {
        // A resume sends it again: kept already, and a jump's own still if its lock follows.
        const held = state.held?.includes(e.id) ? state.held : [...(state.held ?? []), e.id];
        return state.pending?.includes(e.id) ? state : { ...state, held, pending: [...(state.pending ?? []), e.id] };
      }
      if (state.status === 'done') return state;
      const marks = { ...state.marks };
      delete marks[e.id];
      return search && !state.searchTookBack?.includes(e.id) ? { ...state, marks, searchTookBack: [...(state.searchTookBack ?? []), e.id] } : { ...state, marks };
    }
    case 'off':
      // Only while reciting, once the reciter is found, and for a word not reached yet (a resume replays it).
      if (state.status !== 'listening' || state.seeking || (state.cursor != null && state.cursor >= e.w)) return state;
      if (state.saidUpTo != null && state.saidUpTo >= e.w) return state;
      return state.off?.w === e.w ? state : { ...state, off: { w: e.w, from: state.cursor } };
    case 'ayah':
      return { ...state, lastAyah: [e.s, e.a] };
    case 'score':
      return { ...state, checkerScore: e.score, score: withHeld(e.score, state) };
    case 'done': {
      const start = state.start ?? e.result.start ?? null;
      const marks: Record<string, Mark> = {};
      for (const m of e.result.marks) if (!state.dismissed.includes(m.id) && !beforeStart(m, start)) marks[m.id] = m;
      // A mark shown during the take stays (Majd, Nov 20 2026: "As soon as a mistake is made, the color should be
      // highlighted immediately and should stay that way"; RECITE-14). One the final answer dropped stays as it was
      // shown, and counts as it did, unless the final answer judged that word itself (its mark there replaces it).
      // A checker from protocol 8 (contract draft 10) keeps them in its final answer itself, and counts them: its marks are
      // the take's.
      // By the checker's own places (an extra word on the word it came after), as it judged them.
      const judged = new Set(Object.values(marks).map((m) => checkerWord(m)));
      const kept = { mistakes: 0, unclear: 0, corrected: 0, tajweed: 0 };
      // A mark kept though the checker took it back as said right (RECITE-33) is never in its final answer: it stays too.
      // Another mark the answer has on that word (a haraka heard on the second saying) doesn't replace it; one of its own
      // kind there does (the same mistake, its detail judged again: ids are word:kind:detail), so it counts once.
      const held = new Set(state.held ?? []);
      const sameKind = new Set(Object.values(marks).map((m) => `${checkerWord(m)}:${m.kind}`));
      const replaced = (m: Mark) => (held.has(m.id) ? sameKind.has(`${checkerWord(m)}:${m.kind}`) : judged.has(checkerWord(m)));
      for (const m of Object.values(state.marks).filter((x) => !finalKeepsLive(state) || held.has(x.id))) {
        if (marks[m.id] || replaced(m) || state.dismissed.includes(m.id) || beforeStart(m, start)) continue;
        marks[m.id] = m;
        if (isUnclear(m)) kept.unclear++;
        else if (isCorrected(m)) kept.corrected++;
        else if (countsAsMistake(m)) kept.mistakes++;
        else if (m.kind === 'tajweed') kept.tajweed++;
      }
      // A mark taken off keeps its final version (the final answer holds dismissed marks too), so Put back restores
      // that; one the checker dropped in the end has nothing to put back.
      // The checker's final score leaves out what was dismissed during the take, so putting one back counts it again.
      const answered = e.result.score ?? state.score;
      const finalScore: LiveScore | null =
        answered && (kept.mistakes || kept.unclear || kept.corrected || kept.tajweed)
          ? {
              ...answered,
              mistakes: answered.mistakes + kept.mistakes,
              tajweed: answered.tajweed + kept.tajweed,
              ...(answered.unclear != null ? { unclear: answered.unclear + kept.unclear } : {}),
              ...(answered.corrected != null ? { corrected: answered.corrected + kept.corrected } : {}),
              accuracy: answered.reached > 0 ? Math.max(0, 1 - (answered.mistakes + kept.mistakes) / answered.reached) : 1,
            }
          : answered;
      const removed: Record<string, Removed> = {};
      for (const m of e.result.marks) {
        if (!state.removed[m.id]) continue;
        const counted: Removed['counted'] = !finalScore
          ? null
          : isUnclear(m)
            ? finalScore.unclear != null ? 'unclear' : 'mistakes'
            : isCorrected(m)
              ? finalScore.corrected != null ? 'corrected' : 'mistakes'
              : countsAsMistake(m)
                ? 'mistakes'
                : 'tajweed';
        removed[m.id] = { mark: m, counted };
      }
      return {
        ...state,
        removed,
        start,
        seeking: false,
        off: null,
        status: 'done',
        take: e.result.take ?? state.take,
        marks,
        score: finalScore,
        final: e.result,
      };
    }
    case 'into': {
      // The names that came after the final answer (contract draft 8): each joins its mark by id, wherever it is (shown,
      // taken off, or in the final answer), so Put back and the kept take have it too.
      if (state.status !== 'done' || !e.names.length) return state;
      const byId = new Map(e.names.map((n) => [n.id, n.into]));
      const named = (m: Mark): Mark => (byId.has(m.id) ? { ...m, into: byId.get(m.id) } : m);
      const marks: Record<string, Mark> = {};
      for (const [id, m] of Object.entries(state.marks)) marks[id] = named(m);
      const removed: Record<string, Removed> = {};
      for (const [id, r] of Object.entries(state.removed)) removed[id] = { ...r, mark: named(r.mark) };
      return {
        ...state,
        marks,
        removed,
        final: state.final ? { ...state.final, marks: state.final.marks.map(named) } : state.final,
      };
    }
    case 'beat':
      // The checker's heartbeat: for the connection (lib/reciteLive/socket) and the take's numbers, not the page.
      return state;
    case 'error':
      // A take that has its final answer keeps it; otherwise what was shown stays, marked as failed.
      return state.status === 'done' ? state : { ...state, status: 'failed', failure: e.reason, off: null };
  }
}

/** "Not a mistake": the mark goes at once (and the score with it, until the server's next score); it can be put back. */
export function dismissMark(state: LiveState, id: string): LiveState {
  const mark = state.marks[id];
  if (!mark || state.dismissed.includes(id)) return state;
  const marks = { ...state.marks };
  delete marks[id];
  const { score, counted } = state.score ? takenOff(state.score, mark) : { score: null, counted: null };
  return {
    ...state,
    marks,
    score,
    ...checkersToo(state, id, (s) => takenOff(s, mark).score),
    dismissed: [...state.dismissed, id],
    removed: { ...state.removed, [id]: { mark, counted } },
  };
}

/** A score with `mark` taken off, and what it had counted there. */
function takenOff(score: LiveScore, mark: Mark): { score: LiveScore; counted: Removed['counted'] } {
  if (score.unclear != null && isUnclear(mark)) {
    return { score: { ...score, unclear: Math.max(0, score.unclear - 1) }, counted: score.unclear > 0 ? 'unclear' : null };
  }
  if (score.corrected != null && isCorrected(mark)) {
    return { score: { ...score, corrected: Math.max(0, score.corrected - 1) }, counted: score.corrected > 0 ? 'corrected' : null };
  }
  if (countsAsMistake(mark) && score.mistakes > 0) {
    const mistakes = score.mistakes - 1;
    return { score: { ...score, mistakes, accuracy: score.reached > 0 ? 1 - mistakes / score.reached : 1 }, counted: 'mistakes' };
  }
  if (mark.kind === 'tajweed' && score.tajweed > 0) return { score: { ...score, tajweed: score.tajweed - 1 }, counted: 'tajweed' };
  return { score, counted: null };
}

/** A score with what a mark taken off had counted there counted again. */
function putBack(score: LiveScore, counted: Removed['counted']): LiveScore {
  if (counted === 'unclear' && score.unclear != null) return { ...score, unclear: score.unclear + 1 };
  if (counted === 'corrected' && score.corrected != null) return { ...score, corrected: score.corrected + 1 };
  if (counted === 'mistakes') {
    const mistakes = score.mistakes + 1;
    return { ...score, mistakes, accuracy: score.reached > 0 ? 1 - mistakes / score.reached : 1 };
  }
  if (counted === 'tajweed') return { ...score, tajweed: score.tajweed + 1 };
  return score;
}

/**
 * The checker's own score changed as the shown one was, for a mark it counts: one it took back and the app keeps (`held`)
 * isn't in it (the shown score counts it from the marks), so a later recount neither brings a taken-off mark back nor
 * counts a put-back one twice.
 */
function checkersToo(state: LiveState, id: string, change: (s: LiveScore) => LiveScore): Partial<Pick<LiveState, 'checkerScore'>> {
  return state.checkerScore && !state.held?.includes(id) ? { checkerScore: change(state.checkerScore) } : {};
}

/**
 * "Put back" (or Undo): a mark taken off by mistake comes back as it was, and so does what it counted in the score
 * (Majd, Nov 15 2026; Tarteel keeps a Removed list the same way). The checker is told too (`undismiss`), so the lab
 * doesn't keep a wrong label.
 */
export function restoreMark(state: LiveState, id: string): LiveState {
  const r = state.removed[id];
  if (!r) return state;
  const removed = { ...state.removed };
  delete removed[id];
  return {
    ...state,
    marks: { ...state.marks, [id]: r.mark },
    score: state.score ? putBack(state.score, r.counted) : state.score,
    ...checkersToo(state, id, (s) => putBack(s, r.counted)),
    dismissed: state.dismissed.filter((d) => d !== id),
    removed,
  };
}

/** The marks taken off, in mushaf order (the summary's Removed list). */
export function removedMarks(state: LiveState): Mark[] {
  return Object.values(state.removed)
    .map((r) => r.mark)
    .sort((a, b) => a.w - b.w);
}

const KIND_ORDER: Record<MarkKind, number> = { word: 0, skipped: 1, added: 2, harakat: 3, letter: 4, tajweed: 5 };

/** The marks in mushaf order (a word's own marks before a tajweed note on it). */
export function marksInOrder(state: Pick<LiveState, 'marks'>): Mark[] {
  return Object.values(state.marks).sort((a, b) => a.w - b.w || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
}

/** The marks on one page (an extra word is on the word it was reaching for: lib/reciteLive/markPlace). */
export function marksOnPage(state: Pick<LiveState, 'marks'>, words: QuranWords, page: number): Mark[] {
  const [from, to] = words.pageRange(page);
  return marksInOrder(state).filter((m) => m.w >= from && m.w < to);
}

/**
 * Mistakes so far: the server's count when it has sent one, else the marks shown. "Not clear" marks (RECITE-3) and
 * corrected ones (RECITE-33) never count: a checker that sends `unclear` or `corrected` has left them out already; from
 * one that doesn't, the ones shown are taken out.
 */
export function mistakeCount(state: LiveState): number {
  const marks = Object.values(state.marks);
  if (state.score) {
    let n = state.score.mistakes;
    if (state.score.unclear == null) n -= marks.filter(isUnclear).length;
    if (state.score.corrected == null) n -= marks.filter(isCorrected).length;
    return Math.max(0, n);
  }
  return marks.filter(isMistake).length;
}

/** Corrected marks so far (RECITE-33): the server's count when it sends one, else the marks shown. */
export function correctedCount(state: LiveState): number {
  return state.score?.corrected ?? Object.values(state.marks).filter(isCorrected).length;
}

/**
 * The furthest word a hidden page may show (RECITE-6; Majd, Nov 21 2026: "we shouldn't be showing the full word until the
 * user maybe either starts the next word or we get a full match"). While the take runs: what the checker has decided
 * (`said`, its full match), or the word before the cursor once the next word has begun, never the word being said.
 * Once it has stopped: the furthest word reached.
 */
export function revealedUpTo(state: LiveState): number | null {
  if (state.status !== 'listening' && state.status !== 'connecting') return furthestWord(state);
  const xs = [state.saidUpTo, state.cursor != null ? state.cursor - 1 : null].filter((x): x is number => x != null);
  return xs.length ? Math.max(...xs) : null;
}

/**
 * The furthest word the take's bar names (RECITE-28; Majd, Nov 23 2026: "it shows me the whole word already ... as if i
 * already said it"). The cursor lands on a word as it begins, so while the take runs that word waits until the cursor
 * has moved on, `said` reaches it, or it has been there as long as a hidden page waits (`held`, the screen's timer): at a
 * pause `said` often doesn't reach it for seconds, and the line mustn't look stuck. A `said` further on is from before
 * the reciter went back: it says nothing of this word. Once the take has stopped, the word it stopped on.
 */
export function barUpTo(state: LiveState, held: number | null = null): number | null {
  if (state.cursor == null) return null;
  if (state.status !== 'listening' && state.status !== 'connecting') return state.cursor;
  return state.saidUpTo === state.cursor || held === state.cursor ? state.cursor : state.cursor - 1;
}

/**
 * How long the word under the cursor waits before a hidden page shows it, while the take listens (ms): Majd, Nov 22
 * 2026, "i recite a word and honestly it should be under one second max that it shows up". The cursor reaches a word
 * while it is being said (p95 0.13 s before its end), so this shows it about as it ends, not as it begins.
 */
export const REVEAL_AFTER_MS = 700;
/** The longest the word under the cursor waits (ms), whatever its length. */
export const REVEAL_MAX_MS = 2500;

/**
 * A word's length for its timing: its letters, a madd sign (ٓ, or آ) counting two more (a held vowel is about three letters
 * long). The checker's bench (Nov 22 2026): a held madd outlasts a flat 0.7 s, so a flat wait would show a word mid-madd.
 */
export function wordLetters(text: string): number {
  let n = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c === 0x0622) n += 3; // آ: an alif with its madd
    else if ((c >= 0x0621 && c <= 0x064a) || c === 0x0671) n += 1;
    else if (c === 0x0653) n += 2;
  }
  return Math.max(1, n);
}

/**
 * How long the word under the cursor waits before a hidden page shows it (ms): its length at the reciter's own pace
 * (`msPerLetter`, the median of this take's word-to-word times per letter), with a little to spare, between
 * REVEAL_AFTER_MS and REVEAL_MAX_MS. Before the take has a pace, about 0.7 s for five letters.
 */
export function revealDelay(letters: number, msPerLetter: number | null, backstop = false): number {
  const perLetter = msPerLetter != null && msPerLetter > 0 ? msPerLetter : REVEAL_AFTER_MS / 5;
  if (backstop) return Math.round(Math.min(BACKSTOP_MAX_MS, Math.max(BACKSTOP_MIN_MS, 2.5 * perLetter * letters)));
  return Math.round(Math.min(REVEAL_MAX_MS, Math.max(REVEAL_AFTER_MS, 1.15 * perLetter * letters)));
}

/**
 * A checker that sends `said` as the reciter's voice stops says so in `ready` (`said: "voice"`; recite-check-00115 and
 * later, Nov 22 2026: 0.4–0.7 s after a word's end before a pause). The protocol alone can't tell: the checker's rollback
 * revisions report protocol 9 without it. With it the wait above is only a late backstop (`backstop`): voicing never fires
 * in babble, so a word before a pause in a noisy room would otherwise wait for the next word. 2.5 times the word's length
 * at the reciter's pace, between 1.5 s and 4 s, late enough that waqf lengthening isn't shown early (the checker's bench:
 * 127 early before a pause at ×2.5, against 578 at ×1.15).
 */
export const BACKSTOP_MIN_MS = 1500;
export const BACKSTOP_MAX_MS = 4000;

/** The checker this far behind what was recorded (s), and growing, shows "Slow connection"; it clears below SLOW_CLEAR_S. */
export const SLOW_AT_S = 3;
export const SLOW_CLEAR_S = 2;

/**
 * Whether the bar says the connection is slow, after a `beat` (Nov 22 2026, the checker's bad-network test: below about
 * 256 kbit/s the take's audio falls further behind every second). `behind`: seconds recorded minus the checker's `rx`;
 * `before`: the last beat's. On once 3 s behind and still falling behind; off again below 2 s.
 *
 * `catchingUp`: a resume's re-check, where the checker has the take again from its start and is behind by the whole take
 * while the held audio goes out. That isn't a slow connection, so it's never on then; the phone starts measuring again
 * once it has caught up (`before` null). Before, a resume onto another instance said "Slow connection" in the words'
 * place for the whole catch-up (E2E flow 20, Nov 22 2026).
 */
export function slowAfterBeat(was: boolean, behind: number, before: number | null, catchingUp = false): boolean {
  if (catchingUp) return false;
  if (was) return behind >= SLOW_CLEAR_S;
  return behind >= SLOW_AT_S && before != null && behind > before;
}

/**
 * What a hidden page shows (RECITE-6): `revealedUpTo`, and the word under the cursor once it has been there
 * REVEAL_AFTER_MS (`held`: that word, given by the screen's timer), while the take listens.
 */
export function shownUpTo(state: LiveState, held: number | null): number | null {
  const upTo = revealedUpTo(state);
  if (held == null || held !== state.cursor || state.status !== 'listening') return upTo;
  return Math.max(upTo ?? -1, held);
}

/** The first protocol whose checker sends `guess` before `locked` (contract draft 11). */
export const GUESS_PROTOCOL = 9;

/**
 * Where the page shown draws the cursor before the checker is sure (draft 11; Majd's A2 lock request): its guess, while it
 * still looks and has no cursor. A hidden page shows nothing for it (it would give a word away).
 */
export function guessCursor(state: LiveState): number | null {
  return state.status === 'listening' && state.seeking && state.cursor == null ? state.guess ?? null : null;
}

/** The furthest word reached (the cursor or what's decided). */
export function furthestWord(state: LiveState): number | null {
  const xs = [state.cursor, state.saidUpTo].filter((x): x is number => x != null);
  return xs.length ? Math.max(...xs) : null;
}
