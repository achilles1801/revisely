import React, { useRef, useState } from 'react';
import { ActivityIndicator, LayoutChangeEvent, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../v2/Text';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { TakeClock, useTakeSeconds } from '../../lib/reciteLive/takeClock';
import { typeV2 } from '../../theme/v2';
import { Tap } from '../v2/Tap';
import type { BarWord } from '../../lib/reciteLive/view';
import type { ScoreLevel } from '../../lib/reciteLive/score';
import { CAPSULE_HEIGHT } from '../reader/PlayerCapsule';
import { t } from '../../i18n';
import { chevron } from '../../i18n/direction';
import { BarWords, Measure } from './BarWords';

/**
 * The one limit the bar's texts grow to. React Native keeps one measurement for the same words and style whatever their
 * limit, so a text measured or drawn under two of them can get the other's width. Where a text is drawn at its 1x size, or
 * smaller, its points are divided by `growth` instead.
 */
const MAX_SCALE = 1.2;
const growthOf = (fontScale: number) => Math.min(Math.max(fontScale, 1), MAX_SCALE);

/** The gap between the time and what the bar says beside it. */
const MIDDLE_GAP = 10;
/** Until they are measured: less room than this is Undo's alone (its button, 58 pt, and "Removed", 57, with the gap between). */
const UNDO_ROOM = 123;
/** The amber line's dot and its gap where the time stepped aside (tightDot, tightNote). */
const NOTE_TIGHT = 11;
/**
 * The least room a word can be read in beside the time (RECITE-34): three in four of the Qur'an's words are no wider in
 * barWords (Amiri 20: half are under 30 pt, the widest is 83). With less, the time steps aside for the word. With the
 * page hidden and a score, an SE has 3 pt beside the time, a Pro 31 (36 at "100%", 5 pt narrower than "98.5%"), a Pixel 6
 * 51 (43 past ten minutes) and a Pro Max 69: each on one side of it, whatever the score. With 46 the widest word of the
 * Qur'an (83 pt at 20) is 11 pt beside the time, the least; with 40, 40 of its 77,429 words were smaller (RECITE-35).
 */
export const WORD_ROOM = 46;

/** The size a label is drawn at to be whole in `room`: its own, or as much smaller as it takes (never under `min`). */
export function fitSize(room: number, width: number, full: number, min: number): number {
  if (room <= 0 || width <= 0 || width <= room) return full;
  return Math.max(min, Math.floor(2 * full * (room / width)) / 2);
}

/** The smallest Undo and the status are drawn where they are all the middle holds (a 360 pt phone at the largest text: 34 pt). */
const LABEL_MIN_SIZE = 9;
/** The least "Slow connection" is drawn at; smaller than that it isn't drawn at all. */
const SLOW_MIN_SIZE = 11;
/** The amber line's dot and its gap beside the time (noteDot, note). */
const NOTE_LOOSE = 15;
/** The amber line's first words: the two lines it has show no more, and none of them may be broken in two. */
const NOTE_WORDS = 3;
/** Between Undo and what it undoes (styles.undo), and the button's sides (styles.pill). */
const UNDO_GAP = 8;
const PILL_SIDES = 22;

/**
 * Whether Undo stands alone: "Removed" is beside it only where it fits whole (a cut text is worse than none). `word` and
 * `undo` are their widths as drawn; not measured (null), the bar's usual limit is used.
 */
export function undoStandsAlone(middle: number, word: number | null, undo: number | null): boolean {
  if (middle <= 0) return false;
  if (word == null || undo == null) return middle < UNDO_ROOM;
  return middle < word + UNDO_GAP + undo + PILL_SIDES;
}

/** Whether the amber line's words fit beside the time: `need` is the widest of its first words, drawn. */
export function noteFitsBeside(middle: number, time: number, need: number): boolean {
  return middle - time - MIDDLE_GAP - NOTE_LOOSE >= need;
}

/** The time steps aside: beside it there's no room for a word. Unmeasured (0), it stays. */
export function clockAside(middle: number, time: number): boolean {
  return middle > 0 && time > 0 && middle - time - MIDDLE_GAP < WORD_ROOM;
}

/** Between two words of a line at 13 pt (SF's space is 3.6 pt): a little over, so a line said to fit does. */
const NOTE_SPACE = 4;
/** Between the bar's parts (styles.capsule's gap): what the score frees with its own width when it steps aside. */
const CAPSULE_GAP = 6;
/** How the score was drawn when the bar's middle was laid out: whole, as its count alone (RECITE-47), or stepped aside. */
type ScoreAs = 'whole' | 'short' | 'away';

/**
 * How many lines words this wide take in `room`, each line as full as it goes, broken only between words: a word wider
 * than the room is a word broken in two (Infinity).
 */
export function linesFor(widths: number[], room: number, space: number): number {
  if (room <= 0) return Infinity;
  let lines = 0;
  let used = 0;
  for (const w of widths) {
    if (w > room) return Infinity;
    if (lines === 0 || used + space + w > room) {
      lines += 1;
      used = w;
    } else used += space + w;
  }
  return lines;
}

/**
 * Where a line meant to be read whole goes (RECITE-49): beside the time, in the time's place, or in the score's place
 * too, the first that holds it in its two lines, never a word broken in two. `widths`: its words as drawn at the bar's
 * size (grown with the text size by `growth`); `middle`: the room between the score and Pause with the score there;
 * `score`: the score's width (0: none). Unmeasured, it stays beside the time, as a line always did.
 */
export function wholeLinePlace(widths: (number | undefined)[], middle: number, time: number, score: number, growth: number): 'beside' | 'aside' | 'score' {
  if (middle <= 0 || time <= 0 || widths.length === 0 || widths.some((w) => w == null)) return 'beside';
  const drawn = widths as number[];
  if (linesFor(drawn, middle - time - MIDDLE_GAP - NOTE_LOOSE, NOTE_SPACE * growth) <= 2) return 'beside';
  // In the time's place a line is drawn at its 1x size (NoteLine's tight).
  const tight = drawn.map((w) => w / growth);
  if (linesFor(tight, middle - NOTE_TIGHT, NOTE_SPACE) <= 2 || score <= 0) return 'aside';
  return 'score';
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** A round icon button on the bar; `active` fills it (the eye while the page is hidden). */
export function BarButton({
  icon,
  label,
  onPress,
  active,
  disabled,
  testID,
  children,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
  testID?: string;
  children?: React.ReactNode;
}) {
  const { palette } = useTheme();
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={[styles.round, active && { backgroundColor: palette.done }, disabled && styles.disabled]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={active != null ? { selected: active, disabled } : { disabled }}
      testID={testID}
    >
      {children ?? (icon ? <Ionicons name={icon} size={active ? 20 : 22} color={active ? palette.onDone : palette.text} /> : null)}
    </Tap>
  );
}

/** ‹‹: two chevrons, overlapping. */
function DoubleChevron({ color }: { color: string }) {
  return (
    <View style={styles.double}>
      <Ionicons name="chevron-back" size={18} color={color} />
      <Ionicons name="chevron-back" size={18} color={color} style={styles.second} />
    </View>
  );
}

/** The eye; while the page is hidden, with ‹ (the next word) and ‹‹ (the whole ayah) beside it, in one pill. */
export function EyeGroup({
  hidden,
  onToggle,
  onNextWord,
  onWholeAyah,
}: {
  hidden: boolean;
  onToggle: () => void;
  onNextWord: () => void;
  onWholeAyah: () => void;
}) {
  const { palette } = useTheme();
  if (!hidden) {
    return <BarButton icon="eye-off-outline" label={t('reciteLive.bar.hide')} onPress={onToggle} testID="recite-eye" />;
  }
  return (
    <View style={[styles.group, { backgroundColor: palette.bubble }]} testID="recite-eye-group">
      <BarButton icon="eye-outline" label={t('reciteLive.bar.show')} onPress={onToggle} active testID="recite-eye" />
      <BarButton icon="chevron-back" label={t('reciteLive.bar.nextWord')} onPress={onNextWord} testID="recite-next-word" />
      <BarButton label={t('reciteLive.bar.wholeAyah')} onPress={onWholeAyah} testID="recite-whole-ayah">
        <DoubleChevron color={palette.text} />
      </BarButton>
    </View>
  );
}

export function ScorePill({ text, level }: { text: string; level: ScoreLevel }) {
  const { palette } = useTheme();
  // `ink`: a count of mistakes (RECITE-47), in the bar's own grey, never a mistake's colour.
  const fg = level === 'good' ? palette.good : level === 'warn' ? palette.warn : level === 'ink' ? palette.text : palette.onRedSubtle;
  const bg = level === 'good' ? palette.goodSubtle : level === 'warn' ? palette.warnSubtle : level === 'ink' ? palette.bubble : palette.redSubtle;
  return (
    <View style={[styles.pill, { backgroundColor: bg }]} testID="recite-score">
      <Text style={[styles.pillText, typeV2.numeral, { color: fg }]} maxFontSizeMultiplier={1.2}>
        {text}
      </Text>
    </View>
  );
}

/**
 * The reader's bar while reciting (Revisely Dev), in the player's place: the eye (with ‹ and ‹‹ while hidden), the
 * score (Check), then the time with the last words heard to its right, then Stop. After Stop: a spinner until the
 * checker's final answer; then ✕ closes.
 */
/** A word in the bar as a screen reader reads it: "وَأُوهِيَتْ, wrong word", "…, wrong haraka". */
export function spokenBarWord(w: { text: string; tone: string; part?: 'harakat' | 'letter' }): string {
  const mark =
    w.tone === 'wrong'
      ? t('reciteLive.bar.wrong')
      : w.tone === 'slip'
        ? w.part === 'letter'
          ? t('reciteLive.bar.wrongLetter')
          : t('reciteLive.bar.wrongHaraka')
        : w.tone === 'tajweed'
          ? t('reciteLive.bar.tajweed')
          : w.tone === 'corrected'
            ? t('reciteLive.bar.corrected')
            : '';
  return mark ? t('reciteLive.bar.wordWithMark', { word: w.text, mark }) : w.text;
}

/**
 * The line that explains, with its dot; a button when a tap opens the whole sentence. VoiceOver reads all of it here.
 * `room`: where the time stepped aside for it (RECITE-34), what it has; there it is drawn a little tighter, and on one line
 * when its first word doesn't fit, as two lines would break the word itself.
 */
function NoteLine({ note, room }: { note: { text: string; colour: string; onPress?: () => void; open?: boolean; hint?: string; label?: string }; room?: number }) {
  const { palette } = useTheme();
  const tight = room != null;
  const growth = growthOf(useWindowDimensions().fontScale);
  const [first, setFirst] = useState({ text: '', width: 0 });
  const word = note.text.split(' ')[0];
  const breaks = tight && first.text === word && first.width / growth > room - NOTE_TIGHT;
  const line = (
    <>
      {tight ? <Measure text={word} style={typeV2.meta} maxScale={MAX_SCALE} onWidth={(text, width) => setFirst((f) => (f.text === text && f.width === width ? f : { text, width }))} /> : null}
      <View style={[styles.noteDot, tight && styles.tightDot, { backgroundColor: note.colour }]} />
      <Text style={[typeV2.meta, styles.noteText, { color: palette.text }, tight ? { fontSize: (typeV2.meta.fontSize as number) / growth, lineHeight: styles.noteText.lineHeight / growth } : null]} numberOfLines={breaks ? 1 : 2} maxFontSizeMultiplier={MAX_SCALE}>
        {note.text}
      </Text>
    </>
  );
  // The whole height of the bar takes the tap, and not a point beside it: the score's and Pause's touches are theirs.
  return note.onPress ? (
    <Tap
      onPress={note.onPress}
      style={[styles.note, tight && styles.tightNote, styles.tall]}
      accessibilityRole="button"
      accessibilityLabel={note.label ?? note.text}
      accessibilityHint={note.hint}
      // Only a line whose tap opens its sentence expands: one that opens a mark (RECITE-43) says so in its hint.
      accessibilityState={note.open === undefined ? undefined : { expanded: note.open }}
      testID="recite-note"
    >
      {line}
    </Tap>
  ) : (
    <View style={[styles.note, tight && styles.tightNote]} testID="recite-note">
      {line}
    </View>
  );
}

export function ReciteBar({
  hidden,
  onToggleHidden,
  onNextWord,
  onWholeAyah,
  score,
  seconds,
  clock: takeClock,
  recording,
  words,
  status,
  phase,
  paused = false,
  slow = false,
  onPause,
  onResume,
  onStop,
  onClose,
  surface,
  onScore,
  result = null,
  undo = null,
  note = null,
}: {
  hidden: boolean;
  onToggleHidden: () => void;
  onNextWord: () => void;
  onWholeAyah: () => void;
  /** `spoken`: VoiceOver's words for it, where they aren't "Score …" (RECITE-47: the take's mistakes). */
  score: { text: string; level: ScoreLevel; spoken?: string; /** The count alone, where "2 mistakes" leaves no room (RECITE-47). */ short?: string } | null;
  /** The take's time, given as a number (What's new's moment), or its clock (a take: only the bar re-renders each second). */
  seconds?: number;
  clock?: TakeClock | null;
  /** A recording is being kept (the red dot). */
  recording: boolean;
  words: BarWord[];
  /** Shown in the words' place while there are none ("Listening…"). */
  status: string;
  /** live: reciting; checking: stopped, the final answer coming; done: finished (✕). */
  phase: 'live' | 'checking' | 'done';
  /** The take is paused (the microphone off, the take open). */
  paused?: boolean;
  /** The checker has fallen behind a slow connection: a quiet line in the words' place (Nov 22 2026). */
  slow?: boolean;
  /** Pause and resume the take (shown while it's live). */
  onPause?: () => void;
  onResume?: () => void;
  onStop: () => void;
  onClose: () => void;
  surface: { background: string; border: string };
  /** The score was tapped: what the take has found so far, or its summary once it's done (Majd, Nov 21 2026). */
  onScore?: () => void;
  /**
   * Once the take is done: its result in the words' place ("96% · 1 mistake ›", or "Done ›"), and a tap on it opens the
   * summary. Nothing opens by itself after Stop (Majd, Nov 22 2026: "nothing pops up in my face at any time").
   */
  result?: { text: string; /** Its mistakes alone ("2 mistakes"), where the score's pill says the rest. */ short?: string; onPress: () => void } | null;
  /**
   * A mark just called Not a mistake: "Marked not a mistake" and Undo in the words' place for a few seconds, the bar's
   * buttons staying (RECITE-25). It used to be a note above the bar, over the page's last lines.
   */
  undo?: { text: string; onUndo: () => void } | null;
  /**
   * A line that explains, once, in the words' place for a few seconds (RECITE-31: what the first amber mark means), with
   * a dot in the colour it explains. Quiet, as the slow line is: never a sound or speech over the recitation. The bar has
   * room for its start only: with `onPress`, a tap on it opens the whole sentence (BarNotePopup), `open` while that shows.
   * A mistake marked on a page not on screen says so here too (RECITE-43): its tap opens the mark (`hint` says so), never
   * a sentence, so it has no `open`. `whole`: a line read whole, not opened as a sentence (RECITE-49: where the
   * look-alike ayah is, a mistake on another page, Finding your place…): where it has no room for its two lines in the
   * time's place, the score steps aside for it too while it shows.
   */
  note?: { text: string; colour: string; onPress?: () => void; open?: boolean; hint?: string; label?: string; whole?: boolean } | null;
}) {
  const { palette } = useTheme();
  const ticking = useTakeSeconds(takeClock);
  const secs = takeClock ? ticking : seconds ?? 0;
  // Each word as VoiceOver and TalkBack read it, its mark said in words: in the bar a mistake is a colour behind the
  // word, and colour must never be the only signal.
  const spoken = words.map(spokenBarWord).join(' ');
  const slowNow = slow && !paused && phase === 'live';
  const shownWords = paused || slowNow ? [] : words;
  const shownStatus = paused ? t('reciteLive.bar.paused') : slowNow ? t('reciteLive.bar.slow') : status;
  const noteNow = note && !undo && phase !== 'done' ? note : null;
  // The time steps aside where there's no room for a word beside it (RECITE-34). Its width is kept while it's away, so it
  // comes back when there is room again (the page shown, the score gone).
  // The score's width is kept too, while it steps aside for a line (RECITE-49), and the middle's measure says whether the
  // score was there when it was laid out: so the room with the score is known either way, and nothing goes back and forth.
  // The score drawn whole, as its count alone (RECITE-47) or stepped aside (RECITE-49), when the middle was laid out.
  const [room, setRoom] = useState<{ middle: number; time: number; score: number; scoreAs: ScoreAs }>({ middle: 0, time: 0, score: 0, scoreAs: 'whole' });
  const shownScore = useRef<ScoreAs>('whole');
  const measure = (part: 'middle' | 'time' | 'score') => (e: LayoutChangeEvent) => {
    const { width } = e.nativeEvent.layout;
    const as = shownScore.current;
    // The score's place is the whole pill's: measured only while that shows.
    if (width <= 0 || (part === 'score' && as !== 'whole')) return;
    setRoom((r) =>
      Math.abs(r[part] - width) < 0.5 && (part !== 'middle' || r.scoreAs === as) ? r : { ...r, [part]: width, ...(part === 'middle' ? { scoreAs: as } : {}) },
    );
  };
  // A finished take's result has room to be read, or the time goes (it lay over the score on an SE, Nov 29 2026).
  const resultText = phase === 'done' && result ? `${result.text}\u00a0${chevron()}` : null;
  const [drawn, setDrawn] = useState({ text: '', width: 0 });
  const onDrawn = (text: string, width: number) => setDrawn((d) => (d.text === text && d.width === width ? d : { text, width }));
  // What the line, Undo and the status need to be whole, as this phone draws them.
  const [widths, setWidths] = useState<Record<string, number>>({});
  const drawnWidth = (what: string) => (text: string, width: number) =>
    setWidths((all) => (width > 0 && Math.abs((all[`${what}|${text}`] ?? 0) - width) >= 0.5 ? { ...all, [`${what}|${text}`]: width } : all));
  const growth = growthOf(useWindowDimensions().fontScale);
  // A line meant to be read whole (RECITE-49) is measured word by word; the amber line by its first words, its sentence a
  // tap away (RECITE-31).
  const whole = noteNow?.whole === true;
  const noteWords = noteNow ? (whole ? noteNow.text.split(' ') : noteNow.text.split(' ').slice(0, NOTE_WORDS)) : [];
  const noteWidths = noteWords.map((w) => widths[`note|${w}`]);
  // The score's place, whole and as its count alone (RECITE-47's "2 mistakes" and "2"), each with the gap beside it: as
  // the phone draws their texts where they are measured, else the whole as laid out.
  const pillRoom = (text: string | undefined) => {
    const drawn = text != null ? widths[`pill|${text}`] : undefined;
    return drawn != null && drawn > 0 ? drawn + PILL_SIDES + CAPSULE_GAP : 0;
  };
  const wholeRoom = !score ? 0 : pillRoom(score.short != null ? score.text : undefined) || (room.score > 0 ? room.score + CAPSULE_GAP : 0);
  const shortRoom = score?.short != null ? pillRoom(score.short) : 0;
  // The room between the score and Pause with no score at all, from the middle as it was laid out.
  const middleBare = room.middle + (room.scoreAs === 'whole' ? wholeRoom : room.scoreAs === 'short' ? shortRoom || wholeRoom : 0);
  // The count alone where the whole pill would leave no room for a word (RECITE-47: "No mistakes" is 37 pt wider than
  // "98.5%", and an SE with the page hidden had 19 pt left). While the take runs the time keeps its place, so the word
  // must fit beside it too (RECITE-34; Majd, Dec 11 2026: "I can't actually see the time that's being elapsed").
  const keepsTime = phase === 'live' && room.time > 0;
  const short =
    shortRoom > 0 && wholeRoom > 0 && room.middle > 0 && middleBare - wholeRoom - (keepsTime ? room.time + MIDDLE_GAP : 0) < WORD_ROOM;
  const scoreRoom = short ? shortRoom : wholeRoom;
  // The room between the score and Pause with the score there.
  const middleWithScore = middleBare - scoreRoom;
  const place = whole ? wholeLinePlace(noteWidths, middleWithScore, room.time, scoreRoom, growth) : 'beside';
  // The score steps aside for a whole line that has no room otherwise, while it shows (RECITE-49).
  const scoreAway = place === 'score';
  shownScore.current = scoreAway ? 'away' : short ? 'short' : 'whole';
  // The middle as this render lays it out.
  const middleNow = scoreAway ? middleBare : middleWithScore;
  // Beside the time, the line's words are whole; a word wider than its room would be broken in two.
  const noteTooWide = whole
    ? place !== 'beside'
    : noteWords.length > 0 && noteWidths.every((w) => w != null) && middleNow > 0 && room.time > 0 && !noteFitsBeside(middleNow, room.time, Math.max(...(noteWidths as number[])));
  // The status ("Paused", "Listening…") beside the time, where nothing else is: the time steps aside when it doesn't fit.
  const statusOnly = !undo && !noteNow && resultText == null && shownWords.length === 0;
  const drawnStatus = slowNow ? t('reciteLive.bar.slowShort') : shownStatus;
  const statusAlone = (widths[`statusWide|${drawnStatus}`] ?? 0) / growth;
  const statusTooWide =
    statusOnly && middleNow > 0 && room.time > 0 && (widths[`statusWide|${drawnStatus}`] ?? 0) > middleNow - room.time - MIDDLE_GAP;
  // "Slow connection" that doesn't fit even alone at its least size isn't drawn: the time has the place, if it fits.
  const slowNone = slowNow && statusOnly && middleNow > 0 && (statusAlone * SLOW_MIN_SIZE) / (typeV2.meta.fontSize as number) > middleNow;
  // A result whose score the pill already shows is the mistakes alone where both don't fit (RECITE-34).
  const resultShort = phase === 'done' && result?.short && score ? `${result.short}\u00a0${chevron()}` : null;
  const shortResult = resultText != null && resultShort != null && middleNow > 0 && drawn.text === resultText && drawn.width > middleNow;
  const resultDrawn = shortResult ? resultShort : resultText;
  // Until the short one is measured it counts as the whole: the time never lies over it, not for a frame.
  const resultWidth = shortResult ? widths[`result|${resultShort}`] ?? drawn.width : drawn.text === resultText ? drawn.width : 0;
  const aside =
    resultText != null
      ? middleNow > 0 && room.time > 0 && resultWidth > 0 && middleNow - room.time - MIDDLE_GAP < resultWidth
      : slowNone
        ? room.time > middleNow + 1 // A point over isn't seen: there are 6 to each side.
        : // While the take runs the time stays for its words, which have what is left beside it (RECITE-34; Majd, Dec 11
          // 2026); a line or "Paused" that fits nowhere else still has its place for their seconds.
          ((phase !== 'live' || noteNow != null) && clockAside(middleNow, room.time)) || noteTooWide || statusTooWide;
  // Undo, where it has no room for what it undoes as well: the button alone, a little tighter. Its label says it all.
  const undoLabel = t('common.undo');
  const undoWord = t('reciteLive.bar.removed');
  const undoAlone =
    undo != null && undoStandsAlone(middleNow, widths[`undoWord|${undoWord}`] ?? null, widths[`undoLabel|${undoLabel}`] ?? null);
  const undoSize = undoAlone ? fitSize(middleNow - 4, (widths[`undoLabel|${undoLabel}`] ?? 0) / growth, styles.pillText.fontSize, LABEL_MIN_SIZE) / growth : styles.pillText.fontSize;
  const statusSize = aside ? fitSize(middleNow, statusAlone, typeV2.meta.fontSize as number, slowNow ? SLOW_MIN_SIZE : LABEL_MIN_SIZE) : undefined;
  return (
    <View
      style={[styles.capsule, { backgroundColor: surface.background, borderColor: surface.border }]}
      testID="recite-bar"
    >
      <EyeGroup hidden={hidden} onToggle={onToggleHidden} onNextWord={onNextWord} onWholeAyah={onWholeAyah} />
      {score ? (
        // Measured while it shows, and kept: it steps aside while a line that has no room otherwise shows (RECITE-49).
        <View style={scoreAway ? styles.away : undefined} onLayout={measure('score')} testID="recite-score-place">
          {/* Takes by their mistakes: how wide its pill's texts are drawn, whole and as the count alone (RECITE-47). */}
          {score.short != null ? (
            <>
              <Measure text={score.text} style={PILL_MEASURED} maxScale={MAX_SCALE} onWidth={drawnWidth('pill')} testID="recite-measure-pill" />
              <Measure text={score.short} style={PILL_MEASURED} maxScale={MAX_SCALE} onWidth={drawnWidth('pill')} testID="recite-measure-pill" />
            </>
          ) : null}
          {onScore ? (
            <Tap
              onPress={onScore}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={score.spoken ?? t('reciteLive.bar.scoreLabel', { score: score.text })}
              testID="recite-score-tap"
            >
              <ScorePill text={short && score.short != null ? score.short : score.text} level={score.level} />
            </Tap>
          ) : (
            <ScorePill text={short && score.short != null ? score.short : score.text} level={score.level} />
          )}
        </View>
      ) : null}
      {/* Not a live region: its clock changes every second, and TalkBack would speak each one over the recitation, where
          the microphone hears it. VoiceOver reads it when focused; the summary is spoken once when it shows. */}
      <View style={[styles.middle, phase !== 'done' && styles.still, noteNow?.onPress && styles.tall]} onLayout={measure('middle')} accessible={!(phase === 'done' && result) && !undo && !noteNow?.onPress} accessibilityLabel={`${clock(secs)}${recording && phase === 'live' && !paused ? ', recording' : ''}. ${paused || slowNow ? shownStatus : noteNow ? noteNow.label ?? noteNow.text : spoken || status}`} testID="recite-middle">
        {undo ? (
          <View style={styles.undo} accessibilityLiveRegion="polite" testID="recite-undo-note">
            {/* How wide the first word of what it undoes and the button are, drawn: whether they fit together. */}
            <Measure text={undoWord} style={typeV2.meta} maxScale={1.2} onWidth={drawnWidth('undoWord')} testID="recite-measure-undo-word" />
            <Measure text={undoLabel} style={styles.pillText} maxScale={1.2} onWidth={drawnWidth('undoLabel')} testID="recite-measure-undo-label" />
            {undoAlone ? null : (
              <Text style={[typeV2.meta, styles.undoText, { color: palette.text }]} numberOfLines={1} maxFontSizeMultiplier={1.2} accessibilityLabel={undo.text} testID="recite-undo-text">
                {undoWord}
              </Text>
            )}
            <Tap
              onPress={undo.onUndo}
              hitSlop={8}
              style={[styles.pill, undoAlone && styles.tightPill, { backgroundColor: palette.fill }]}
              accessibilityRole="button"
              accessibilityLabel={t('reciteLive.bar.undoLabel', { text: undo.text })}
              testID="recite-undo"
            >
              <Text style={[styles.pillText, { color: palette.text, fontSize: undoSize }]} numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE}>
                {t('common.undo')}
              </Text>
            </Tap>
          </View>
        ) : null}
        <View style={[styles.time, (undo || aside) && styles.away]} onLayout={measure('time')} testID="recite-clock">
          {recording && phase === 'live' && !paused ? (
            <View style={[styles.dot, { backgroundColor: palette.red }]} testID="recite-recording" />
          ) : null}
          <Text style={[styles.timeText, typeV2.numeral, { color: palette.secondary }]} maxFontSizeMultiplier={1.2} testID="recite-time">
            {clock(secs)}
          </Text>
        </View>
        {undo ? null : noteNow ? (
          <>
            {noteWords.map((w) => (
              <Measure key={w} text={w} style={typeV2.meta} maxScale={1.2} onWidth={drawnWidth('note')} testID="recite-measure-note" />
            ))}
          <NoteLine note={noteNow} room={aside ? middleNow : undefined} />
          </>
        ) : resultText != null && result ? (
          <>
            <Measure text={resultText} style={typeV2.meta} maxScale={1.2} onWidth={onDrawn} />
            {resultShort ? <Measure text={resultShort} style={typeV2.meta} maxScale={1.2} onWidth={drawnWidth('result')} testID="recite-measure-result-short" /> : null}
            <Tap
              onPress={result.onPress}
              hitSlop={8}
              style={styles.result}
              accessibilityRole="button"
              accessibilityLabel={t('reciteLive.bar.resultLabel', { result: result.text })}
              testID="recite-result"
            >
              <Text style={[typeV2.meta, { color: palette.text }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {resultDrawn}
              </Text>
            </Tap>
          </>
        ) : shownWords.length ? (
          <BarWords words={shownWords} room={middleNow > 0 && room.time > 0 ? Math.max(0, middleNow - (aside ? 0 : room.time + MIDDLE_GAP)) : 0} />
        ) : (
          <>
            <Measure text={drawnStatus} style={typeV2.meta} maxScale={1.2} onWidth={drawnWidth('statusWide')} testID="recite-measure-status-wide" />
            {slowNone ? null : (
              <Text style={[typeV2.meta, { color: palette.secondary }, statusSize ? { fontSize: statusSize / growth } : null]} numberOfLines={1} maxFontSizeMultiplier={MAX_SCALE} testID="recite-status">
                {drawnStatus}
              </Text>
            )}
          </>
        )}
      </View>
      {phase === 'live' && onPause && onResume ? (
        paused ? (
          <BarButton icon="play" label={t('reciteLive.bar.resume')} onPress={onResume} testID="recite-resume" />
        ) : (
          <BarButton icon="pause" label={t('reciteLive.bar.pause')} onPress={onPause} testID="recite-pause" />
        )
      ) : null}
      {phase === 'done' ? (
        <BarButton icon="close" label={t('common.close')} onPress={onClose} testID="recite-close" />
      ) : (
        <Tap
          onPress={onStop}
          disabled={phase === 'checking'}
          hitSlop={6}
          style={[styles.stop, { backgroundColor: palette.primary }]}
          accessibilityRole="button"
          accessibilityLabel={phase === 'checking' ? t('reciteLive.bar.checking') : t('reciteLive.bar.stop')}
          accessibilityState={{ busy: phase === 'checking' }}
          testID="recite-stop"
        >
          {phase === 'checking' ? (
            <ActivityIndicator size="small" color={palette.onPrimary} />
          ) : (
            <View style={[styles.square, { backgroundColor: palette.onPrimary }]} />
          )}
        </Tap>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  capsule: {
    height: CAPSULE_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 6,
    borderRadius: CAPSULE_HEIGHT / 2,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  group: { flexDirection: 'row', alignItems: 'center', borderRadius: 20, padding: 2 },
  double: { flexDirection: 'row', alignItems: 'center' },
  second: { marginLeft: -10 },
  pill: { height: 30, paddingHorizontal: 11, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontSize: 14, fontWeight: '600' },
  middle: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: MIDDLE_GAP },
  // While words come the time keeps its place by the score, whatever is beside it.
  still: { justifyContent: 'flex-start' },
  // As tall as the bar.
  tall: { alignSelf: 'stretch' },
  undo: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  undoText: { flexShrink: 1 },
  tightPill: { paddingHorizontal: 2 },
  // Cut with "…" rather than drawn over the score or ✕.
  result: { flexShrink: 1 },
  note: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  noteDot: { width: 9, height: 9, borderRadius: 4.5, flexShrink: 0 },
  noteText: { flexShrink: 1, lineHeight: 16 },
  tightNote: { gap: 4 },
  tightDot: { width: 7, height: 7, borderRadius: 3.5 },
  // The time steps aside while Undo has the words' place, or no word fits beside it (it keeps its clock running).
  away: { display: 'none' },
  time: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 0 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  timeText: { fontSize: 14, fontWeight: '600' },
  stop: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  square: { width: 13, height: 13, borderRadius: 3.5 },
});

/** The score's text as ScorePill draws it, to measure. */
const PILL_MEASURED = { ...styles.pillText, ...typeV2.numeral };
