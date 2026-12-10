import { onNextWord } from '../../lib/reciteLive/markPlace';
import React from 'react';
import { AccessibilityInfo, Alert, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../v2/Text';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { arabicFullV2, layoutV2, typeV2 } from '../../theme/v2';
import { Sheet } from '../v2/Sheet';
import { ActionSheet } from '../v2/ActionSheet';
import { PillButton } from '../v2/PillButton';
import { Tap } from '../v2/Tap';
import { describeAyahs, pageNameOfAyah, spokenText } from '../../lib/passages';
import { ayahKey } from '../../lib/ayahKeys';
import type { QuranWords } from '../../lib/recite/quranWords';
import type { Mark, MarkInto } from '../../lib/reciteLive/contract';
import { isCorrected, isMistake, isUnclear } from '../../lib/reciteLive/contract';
import { markFill, shownGroup } from './markColours';
import { expectedPhrase, findingNote, intoLine, intoMarks, markTitle, recitedLabel, recitedPhrase, spokenIntoLine } from '../../lib/reciteLive/describe';
import { Phrase, Row } from './MarkParts';
import { titledKind } from '../../lib/reciteLive/titledKind';
import type { ScoreLevel } from '../../lib/reciteLive/score';
import { mistakesLabel, perPageLabel } from '../../lib/reciteLive/score';
import { CheckMark } from './ReciteMic';
import { Sparkline } from '../reciteMemory/AccuracyChart';
import { peekedLine } from '../../lib/reciteLive/peeked';
import type { HistoryRow } from '../../lib/reciteMemory/history';
import type { SpotTestRecord } from '../../lib/reciteMemory/record';
import { spotTestLine } from '../../lib/reciteLive/testMe';
import { between, t } from '../../i18n';
import { chevron, forwardIcon } from '../../i18n/direction';
import { drawnArabic } from '../../lib/recite/drawn';
import { gradedCount, type MarkVerdict, type TakeTruth, verdictOf } from '../../lib/reciteMemory/truth';
import { TruthPair } from './TruthPair';
import { TakeChecking, TakeCheckingActions } from './TakeChecking';
import { TakeStrip } from './TakeStrip';
import { summarySteps, type SummaryStep } from '../../lib/reciteLive/summarySteps';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** "1 minute 42 seconds", for VoiceOver. */
const spokenClock = (s: number) => {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const parts = [m ? `${m} ${m === 1 ? 'minute' : 'minutes'}` : '', sec || !m ? `${sec} ${sec === 1 ? 'second' : 'seconds'}` : ''];
  return parts.filter(Boolean).join(' ');
};

/** Chrome text stops growing here (CLAUDE.md, UI traps); the Arabic word, as in the mark card, at 1.6. */
const CHROME_MAX = 1.4;
const ARABIC_MAX = 1.6;
/** From this text size a finding's Arabic word goes under its title, so it never squeezes the title away. */
export const STACK_FINDINGS_AT = 1.3;

/** Where a finding is, by its page: "An-Naml, 3rd page". The word itself is on its row. */
export function findingPlace(mark: Mark): string {
  return pageNameOfAyah(ayahKey(mark.ayah[0], mark.ayah[1]));
}

/** "An-Naml, ayahs 23–31" for the words of a take. */
export function passageOf(words: QuranWords, from: number, to: number): string {
  const keys: number[] = [];
  for (let w = from; w <= to; ) {
    const r = words.ref(w);
    keys.push(ayahKey(r.sura, r.ayah));
    w = words.verseRange(r.sura, r.ayah)[1];
  }
  return describeAyahs(keys);
}

/** Right and Wrong as a finding row's VoiceOver actions (RECITE-39). */
const TRUTH_ACTIONS = () => [
  { name: 'right', label: t('reciteLive.truth.right') },
  { name: 'wrong', label: t('reciteLive.truth.wrong') },
];

/** "1 marked not a mistake": the Removed list's line. */
export const removedLine = (n: number) => t('reciteLive.summary.removed', { count: n });

/**
 * "1 wrong word, 1 wrong haraka, 1 wrong letter, 1 corrected, 2 not clear, 1 tajweed note (Beta)": the mistakes by kind (a
 * wrong haraka or letter is a mistake, Majd, Nov 22 2026), then what never counts: words corrected straight away
 * (RECITE-33), Not clear, tajweed notes.
 */
export function findingsLine(marks: Mark[]): string {
  // Counted as they are named on the rows below (a vowel heard as dropped: a wrong haraka).
  const n = (kinds: Mark['kind'][]) => marks.filter((m) => kinds.includes(titledKind(m)) && !isUnclear(m) && !isCorrected(m)).length;
  const parts: string[] = [];
  const wrong = n(['word']);
  const skipped = n(['skipped']);
  // An extra word on the word reached for is a hesitation there; one past the end stays an extra word.
  const hesitated = marks.filter((m) => onNextWord(m) && !isUnclear(m) && !isCorrected(m)).length;
  const added = n(['added']) - hesitated;
  const harakat = n(['harakat']);
  const letters = n(['letter']);
  const tajweed = n(['tajweed']);
  const corrected = marks.filter(isCorrected).length;
  const unclear = marks.filter(isUnclear).length;
  if (wrong) parts.push(t('reciteLive.summary.wrong', { count: wrong }));
  if (skipped) parts.push(t('reciteLive.summary.skipped', { count: skipped }));
  if (hesitated) parts.push(t('reciteLive.summary.hesitated', { count: hesitated }));
  if (added) parts.push(t('reciteLive.summary.extra', { count: added }));
  if (harakat) parts.push(t('reciteLive.summary.harakat', { count: harakat }));
  if (letters) parts.push(t('reciteLive.summary.letters', { count: letters }));
  if (corrected) parts.push(t('reciteLive.summary.corrected', { count: corrected }));
  if (unclear) parts.push(t('reciteLive.summary.unclear', { count: unclear }));
  if (tajweed) parts.push(t('reciteLive.summary.tajweed', { count: tajweed }));
  return parts.join(', ');
}

/**
 * The end of a take. Check: the score (by the page), the passage and time, each finding (a tap shows it on the page),
 * Recite again and Done. Recite (following along): the passage and time, and for an account without Check, one quiet
 * way to it. No line about test data or Premium (Majd, Nov 21 2026: nothing in the face after a take).
 */
/** A take kept without the checker's final answer: what its summary says (RECITE-11). */
export function unfinishedLine(): string {
  return t('reciteLive.summary.unfinished');
}

export function TakeSummarySheet({
  visible,
  check,
  words,
  from,
  to,
  seconds,
  marks,
  score,
  byMistakes = false,
  onePage = false,
  removed = [],
  onPutBack,
  checkOwned,
  onFinding,
  onInto,
  onCheck,
  onAgain,
  againLabel,
  spotTest = null,
  memory = null,
  onProgress,
  history = [],
  onPastTake,
  peeked = [],
  onPeeked,
  onDone,
  onShown,
  onDelete,
  onRecited,
  onAskRevo,
  when = null,
  recitedToday = true,
  unfinished = false,
  serverLine = null,
  during = false,
  truth = null,
  onVerdict,
  checking = null,
  onSkip,
}: {
  /**
   * Stop was pressed and the take's answer is on its way (RECITE-11, Revisely Dev): "Checking your recitation…", a line
   * filling over Stop's wait (`since`, `budgetMs`), and Skip. The sheet becomes the summary when this goes. Absent: none.
   */
  checking?: { since: number; budgetMs: number } | null;
  /** Skip, or the sheet closed, while checking: the summary waits in the bar and in its day's Recited. */
  onSkip?: () => void;
  /**
   * Revisely Dev's Testing (RECITE-39): Majd's answers on the take's marks so far, and how to give one. With `onVerdict`, each
   * finding has Right and Wrong, and the head says how many are graded and how to note a missed one. Absent: none of it.
   */
  truth?: TakeTruth | null;
  onVerdict?: (id: string, v: MarkVerdict | null) => void;
  /**
   * Revisely Dev: the take was checked on the server instead of the phone, and why (ONDEV-5; lib/reciteLive/whereLine):
   * "Checked on the server: the model is still downloading to this phone." Absent: no such line.
   */
  serverLine?: string | null;
  /**
   * No final answer came (late, or the connection was lost; lib/reciteLive/state `settleUnfinished`): the summary is what
   * the take found before its end, and says so in one line.
   */
  unfinished?: boolean;
  /**
   * Opened from the score during the take (Majd, Nov 21 2026: "the percentage score should be clickable throughout"):
   * what it has found so far, with Done only. The take goes on; nothing is spoken (the microphone is on).
   */
  during?: boolean;
  visible: boolean;
  check: boolean;
  words: QuranWords | null;
  from: number | null;
  to: number | null;
  seconds: number;
  marks: Mark[];
  score: { text: string; level: ScoreLevel } | null;
  /**
   * Shown by its mistakes (RECITE-40, Revisely Dev; Settings → Testing "Takes by their mistakes"): the head says how many,
   * large, in ink ("No mistakes" in the clean colour), with "3.6 a page" from a page; never the percentage, coloured like a
   * mistake.
   */
  byMistakes?: boolean;
  /**
   * The summary on one page (RECITE-44, Revisely Dev; Settings → Testing "Summary on one page"): the take drawn as a strip with
   * its findings as dots, one finding at a time (‹ ›, or a tap on its dot), the passage's history behind its line, Done the
   * one button and the rest in ⋯.
   */
  onePage?: boolean;
  /** Marks taken off with "Not a mistake" during or after the take: listed under Removed, each with Put back. */
  removed?: Mark[];
  onPutBack?: (id: string) => void;
  checkOwned: boolean;
  onFinding: (mark: Mark) => void;
  /** Where a slip went (`into`): that ayah in the reader. Without it, no such lines. */
  onInto?: (into: MarkInto) => void;
  onCheck: () => void;
  /** Recite again (the same mode, at once). Absent for a past take's summary (RMEM-8): no such button. */
  onAgain?: () => void;
  /** The Again button's words, when it isn't Recite again (a spot test's: Test me again). */
  againLabel?: string;
  /** The take was a spot test (RECITE-8): its length, and whether it finished or was stopped early. */
  spotTest?: SpotTestRecord | null;
  /**
   * Recite's memory (lib/reciteMemory; agreed with Recite UI): the words this take cleared from the page (said right on
   * a second day), and its passage's trend (accuracy over its takes, oldest first, with the line saying it).
   */
  memory?: { cleared: string[]; trend: number[]; line: string | null } | null;
  /** "Your progress here": the passage's progress sheet. */
  onProgress?: () => void;
  /**
   * This passage's takes before this one, newest first, at most 5 (lib/reciteMemory/history; RMEM-7, Revisely Dev): "This
   * passage: your last 3 takes", each row its day, score and mistakes. None: no section.
   */
  history?: HistoryRow[];
  /** A row of the history was tapped: that take, shown on its page as past takes are. */
  onPastTake?: (take: HistoryRow['take']) => void;
  /** Words shown by hand during the take, by ayah (Majd, Nov 15 2026): "3 words peeked", a row per ayah. */
  peeked?: { ayah: [number, number]; words: number[] }[];
  /** A peeked row was tapped: its first word, to show on the page. */
  onPeeked?: (w: number) => void;
  onDone: () => void;
  /** The sheet is on screen (its modal has been presented). */
  onShown?: () => void;
  /** "Delete this take" in the header's ⋯ (RMEM-6: a take is no recording, so no note offers Undo): after a confirm. */
  onDelete?: () => void;
  /** "In today's Recited ›": the take's day in Activity, its Recited open (where a kept take lives, RMEM-6). */
  onRecited?: () => void;
  /**
   * "Ask Revo about this take", the summary's last row (REVO-25; Majd, Nov 25 2026: the reader stays free of Revo, and
   * this is the one way to it from there): absent where Revo isn't on for the account, and while the take still runs.
   */
  onAskRevo?: () => void;
  /**
   * A finished take's summary opened again from its card (RMEM-8, Revisely Dev): when it was ("Yesterday, 9:41 PM · page
   * hidden"), first in the head. Absent right after a take.
   */
  when?: string | null;
  /** The take's day is today: its link says "In today's Recited", else "Its day in Activity". */
  recitedToday?: boolean;
}) {
  const { palette } = useTheme();
  const stacked = useWindowDimensions().fontScale >= STACK_FINDINGS_AT;
  // Removed (Majd, Nov 15 2026; Tarteel keeps one too): closed until tapped, so the findings stay first.
  const [removedOpen, setRemovedOpen] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);
  // One page (RECITE-44): the finding shown, by its id (the first until one is picked).
  const [picked, setPicked] = React.useState<string | null>(null);
  const confirmDelete = () =>
    Alert.alert(t('reciteLive.summary.deleteTitle'), t('reciteLive.summary.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: onDelete },
    ]);
  const passage = words && from != null && to != null && to >= from ? passageOf(words, from, to) : '';
  // "Not clear" marks (Majd, Nov 15 2026) and words corrected straight away (RECITE-33) never count, so they come last.
  const mistakes = marks.filter(isMistake).length;
  // A long take (one that touches 2 pages or more) says its mistakes per page beside the count, where a % alone hides how many there
  // were (RECITE-24; Tarteel's "N /pg"; Majd, Nov 22 2026: "we should aim to keep it clean": the summary only, never the
  // bar).
  const perPage = check && words && from != null && to != null ? perPageLabel(mistakes, { from, to }, words) : null;
  const mistakesNote = perPage ? t('reciteLive.mistakesPerPage', { mistakes: mistakesLabel(mistakes), perPage }) : mistakesLabel(mistakes);
  const findings = [...marks.filter((m) => !isUnclear(m) && !isCorrected(m)), ...marks.filter(isCorrected), ...marks.filter(isUnclear)];
  // One page: the step on show and where it is among them, in the strip's order (the page's: word by word). Marks taken
  // off and words peeked are steps too, with the findings (RECITE-44).
  const inOrder = [...findings].sort((a, b) => a.w - b.w);
  const paged = onePage && check && !during;
  const steps: SummaryStep[] = paged ? summarySteps(inOrder, onPutBack ? removed : [], words ? peeked : []) : [];
  // One page: the words this take cleared are named in the passage's line, never in a row of their own.
  const clearedInLine = paged && memory != null && memory.cleared.length > 0 && memory.line != null && onProgress != null;
  // The first finding at the start (a peek or a mark taken off before it waits its turn), then the one picked.
  const pickedAt = steps.findIndex((x) => x.id === picked);
  const shownAt = pickedAt >= 0 ? pickedAt : Math.max(0, steps.findIndex((x) => x.type === 'finding'));
  const shownStep = steps[shownAt] ?? null;
  const peekedCount = peeked.reduce((n, p) => n + p.words.length, 0);
  // Grading the checker (RECITE-39): only once the take is over.
  const grading = onVerdict != null && !during;
  // Something to recite again: a mistake (not a tajweed note), or a word peeked.
  const scoreColor = score?.level === 'good' ? palette.good : score?.level === 'warn' ? palette.warn : palette.onRedSubtle;
  // Once, when the summary is on screen: what was recited, how long, and (Check) the score. Nothing is spoken while
  // the microphone is on, where it would be recorded with the recitation.
  const spokenSummary = [
    t('reciteLive.summary.title'),
    when ? spokenText(when) : '',
    passage ? spokenText(passage) : '',
    spokenClock(seconds),
    check && score ? (byMistakes ? mistakesNote : `${score.text}, ${mistakesLabel(mistakes)}`) : '', // i18n-ignore (two texts joined as a list)
    peekedCount ? peekedLine(peekedCount) : '',
    unfinished ? unfinishedLine() : '',
    serverLine ?? '',
  ]
    .filter(Boolean)
    .join('. ');
  const gradedLine = grading && check
    ? [
        marks.length ? t('reciteLive.truth.graded', { done: gradedCount(truth, marks.map((m) => m.id)), count: marks.length }) : '',
        truth?.missed.length ? t('reciteLive.truth.missedCount', { count: truth.missed.length }) : '',
        t('reciteLive.truth.missedHint'),
      ]
        .filter(Boolean)
        .join(between())
    : '';
  // One page: the head's notes in one paragraph, by how much they change the reading of the rest (RECITE-44).
  const notes = paged
    ? [
        unfinished ? { id: 'take-summary-unfinished', text: unfinishedLine() } : null,
        serverLine ? { id: 'take-summary-server', text: serverLine } : null,
        gradedLine ? { id: 'take-summary-graded', text: gradedLine } : null,
      ].filter((n): n is { id: string; text: string } => n != null)
    : [];
  const shown = () => {
    if (checking) {
      // Said once as the sheet comes up; the summary is said when it takes its place.
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibilityWithOptions(t('reciteLive.checking.title'), { queue: true });
      else AccessibilityInfo.announceForAccessibility(t('reciteLive.checking.title'));
      return;
    }
    if (during) return;
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibilityWithOptions(spokenSummary, { queue: true });
    else AccessibilityInfo.announceForAccessibility(spokenSummary);
    onShown?.();
  };
  // The checking sheet became the summary, on screen all along: said, and the Stop trace ends, as on its own showing.
  const wasChecking = React.useRef(checking != null);
  React.useEffect(() => {
    const was = wasChecking.current;
    wasChecking.current = checking != null;
    if (was && checking == null && visible) shown();
    // Only when checking ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checking != null]);
  // A slip into a similar ayah, or a swapped ending (the checker's `into`): where it went, a tap away. Under its finding on
  // one page (RECITE-44), else above the findings.
  const intoRow = (m: Mark & { into: MarkInto }, first: boolean) => (
    <Tap
      key={`into-${m.id}`}
      onPress={() => onInto?.(m.into)}
      style={[styles.row, { borderTopColor: palette.separator }, first && styles.firstRow]}
      accessibilityRole="button"
      accessibilityLabel={t('reciteLive.summary.intoLabel', { line: spokenIntoLine(m) })}
      testID="take-summary-into"
    >
      <Ionicons name={m.into.ending ? 'return-down-back-outline' : 'git-compare-outline'} size={20} color={palette.secondary} />
      <Text style={[typeV2.body, styles.rowText, { color: palette.text }]} maxFontSizeMultiplier={CHROME_MAX}>
        {drawnArabic(intoLine(m))}
      </Text>
      <Ionicons name="chevron-forward" size={16} color={palette.secondary} />
    </Tap>
  );
  // A mark taken off with Not a mistake, and Put back. As the step on show (one page) it says what was done to it.
  const removedRow = (m: Mark, asStep: boolean) => (
    <View key={m.id} style={[styles.row, asStep ? null : styles.removedRow, { borderTopColor: palette.separator }]} testID={`take-summary-removed-${m.kind}`}>
      <View style={styles.rowText}>
        <View style={styles.titleRow}>
          <View style={[styles.swatch, { backgroundColor: markFill(palette, m) }]} />
          <Text style={[typeV2.name, styles.title, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX}>
            {t('reciteLive.summary.findingTitle', { title: markTitle(m), place: findingPlace(m) })}
          </Text>
        </View>
        {asStep ? (
          <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX} testID="take-summary-removed-note">
            {t('reciteLive.layer.marked')}
          </Text>
        ) : null}
      </View>
      <Tap
        onPress={() => onPutBack?.(m.id)}
        hitSlop={6}
        style={[styles.putBack, { borderColor: palette.outline }]}
        accessibilityRole="button"
        accessibilityLabel={t('reciteLive.summary.putBackLabel', { title: markTitle(m), place: spokenText(findingPlace(m)) })}
        testID="take-summary-put-back"
      >
        <Text style={[styles.putBackText, { color: palette.text }]} maxFontSizeMultiplier={CHROME_MAX}>
          {t('reciteLive.summary.putBack')}
        </Text>
      </Tap>
    </View>
  );
  // Words shown by hand during the take, an ayah's at a time: a tap shows them on the page.
  const peekedRow = (p: { ayah: [number, number]; words: number[] }, first: boolean) => {
    if (!words) return null;
    const place = pageNameOfAyah(ayahKey(p.ayah[0], p.ayah[1]));
    const arabic = p.words.map((w) => words.uthmani(w)).join(' ');
    return (
      <Tap
        key={`peeked-${p.ayah.join(':')}`}
        onPress={() => onPeeked?.(p.words[0])}
        style={[styles.row, { borderTopColor: palette.separator }, first && styles.firstRow]}
        accessibilityRole="button"
        accessibilityLabel={t('reciteLive.summary.peekedLabel', { place: spokenText(place), arabic })}
        testID="take-summary-peeked-row"
      >
        <View style={styles.rowText}>
          <Text style={[typeV2.name, styles.title, { color: palette.text }]} maxFontSizeMultiplier={CHROME_MAX}>
            {t('reciteLive.summary.peekedTitle', { place })}
          </Text>
          {stacked ? (
            <Text style={[arabicFullV2(21, ARABIC_MAX), { color: palette.secondary }]} maxFontSizeMultiplier={ARABIC_MAX} accessibilityLanguage="ar">
              {drawnArabic(arabic)}
            </Text>
          ) : null}
        </View>
        {stacked ? null : (
          <Text style={[arabicFullV2(21, ARABIC_MAX), styles.peekedArabic, { color: palette.secondary }]} numberOfLines={1} maxFontSizeMultiplier={ARABIC_MAX} accessibilityLanguage="ar">
            {drawnArabic(arabic)}
          </Text>
        )}
      </Tap>
    );
  };
  // Pinned under the findings, always on screen (at the largest text on an SE, or with many findings, they sat at the
  // end of a long scroll).
  const actions = during ? (
    <View style={styles.buttons}>
      <PillButton title={t('common.done')} size="lg" variant="outline" onPress={onDone} testID="take-summary-done" />
    </View>
  ) : onePage ? (
    // One page (RECITE-44): Done is the one button; Recite again, Ask Revo and In today's Recited are in ⋯.
    <View style={styles.buttons}>
      <PillButton title={t('common.done')} size="lg" onPress={onDone} testID="take-summary-done" />
    </View>
  ) : (
    <View style={styles.buttons}>
      {onAgain ? (
        <PillButton
          title={againLabel ?? t('reciteLive.summary.again')}
          size="lg"
          onPress={onAgain}
          testID="take-summary-again"
        />
      ) : null}
      {/* Done is the main button when nothing else is (a past take). */}
      <PillButton title={t('common.done')} size="lg" variant={onAgain ? 'outline' : undefined} onPress={onDone} testID="take-summary-done" />
      {onRecited ? (
        <Tap
          onPress={onRecited}
          hitSlop={8}
          style={styles.recited}
          accessibilityRole="link"
          accessibilityLabel={t(recitedToday ? 'reciteLive.summary.recitedLabel' : 'reciteLive.summary.recitedDayLabel')}
          testID="take-summary-recited"
        >
          <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={1.4}>
            {`${t(recitedToday ? 'reciteLive.summary.recited' : 'reciteLive.summary.recitedDay')} ${chevron()}`}
          </Text>
        </Tap>
      ) : null}
    </View>
  );
  if (checking) {
    return (
      <Sheet
        visible={visible}
        onClose={() => onSkip?.()}
        onShow={shown}
        title={t('reciteLive.summary.title')}
        scroll
        pinned={<TakeCheckingActions onSkip={() => onSkip?.()} />}
        testID="take-summary"
      >
        <TakeChecking passage={[passage, clock(seconds)].filter(Boolean).join(between())} since={checking.since} budgetMs={checking.budgetMs} />
      </Sheet>
    );
  }
  return (
    <Sheet
      visible={visible}
      onClose={onDone}
      onShow={shown}
      title={t('reciteLive.summary.title')}
      right={
        (onDelete || (onePage && (onAgain || onAskRevo || onRecited))) && !during
          ? { label: t('common.more'), icon: 'ellipsis-horizontal', onPress: () => setMenuOpen(true), testID: 'take-summary-more' }
          : undefined
      }
      scroll
      pinned={actions}
      testID="take-summary"
    >
      {onDelete || onePage ? (
        <ActionSheet
          visible={menuOpen}
          onClose={() => setMenuOpen(false)}
          title={t('reciteLive.summary.title')}
          actions={[
            ...(onePage && onAgain ? [{ key: 'again', label: againLabel ?? t('reciteLive.summary.again'), icon: 'refresh' as const, onPress: onAgain }] : []),
            ...(onePage && onAskRevo ? [{ key: 'revo', label: t('reciteLive.summary.askRevo'), icon: 'sparkles-outline' as const, onPress: onAskRevo }] : []),
            ...(onePage && onRecited
              ? [{ key: 'recited', label: t(recitedToday ? 'reciteLive.summary.recited' : 'reciteLive.summary.recitedDay'), icon: 'calendar-outline' as const, onPress: onRecited }]
              : []),
            ...(onDelete ? [{ key: 'delete', label: t('reciteLive.summary.deleteTake'), icon: 'trash-outline' as const, destructive: true, onPress: confirmDelete }] : []),
          ]}
          testID="take-summary-menu"
        />
      ) : null}
      <View style={styles.head}>
        {when ? (
          <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX} testID="take-summary-when">
            {when}
          </Text>
        ) : null}
        {check && score && byMistakes ? (
          // The mistakes first (RECITE-40): how many, large, in ink; none in the clean colour. Per page beside them from a page.
          <View style={styles.scoreRow} accessible accessibilityLabel={mistakesNote}>
            <Text
              style={[styles.mistakesHero, { color: mistakes > 0 ? palette.text : palette.good }]}
              maxFontSizeMultiplier={1.3}
              testID="take-summary-score"
            >
              {mistakesLabel(mistakes)}
            </Text>
            {perPage ? (
              <Text style={[typeV2.meta, styles.scoreNote, { color: palette.secondary }]} maxFontSizeMultiplier={1.3} testID="take-summary-mistakes">
                {perPage}
              </Text>
            ) : null}
          </View>
        ) : check && score ? (
          <View style={styles.scoreRow} accessible accessibilityLabel={t('reciteLive.summary.score', { score: score.text, mistakes: mistakesNote })}>
            <Text style={[styles.score, typeV2.numeral, { color: scoreColor }]} maxFontSizeMultiplier={1.3} testID="take-summary-score">
              {score.text}
            </Text>
            <Text style={[typeV2.meta, styles.scoreNote, { color: palette.secondary }]} maxFontSizeMultiplier={1.3} testID="take-summary-mistakes">
              {mistakesNote}
            </Text>
          </View>
        ) : null}
        <Text
          style={[check ? typeV2.body : typeV2.name, { color: palette.text }]}
          maxFontSizeMultiplier={CHROME_MAX}
          accessibilityLabel={[passage ? spokenText(passage) : '', spokenClock(seconds)].filter(Boolean).join(', ')}
          testID="take-summary-passage"
        >
          {[passage, clock(seconds)].filter(Boolean).join(between())}
        </Text>
        {paged ? (
          // One page (RECITE-44): two lines at most under the passage. The take's (a test's length, then its findings by
          // kind), then its notes as one paragraph, the one that changes how the rest reads first: unfinished, where it was
          // checked (ONDEV-5), grading (RECITE-39). Words peeked are on the strip.
          <>
            {spotTest || (check && marks.length) ? (
              <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX} testID="take-summary-line">
                {spotTest ? <Text testID="take-summary-spot-test">{spotTestLine(spotTest.pages, spotTest.finished)}</Text> : null}
                {spotTest && check && marks.length ? between() : null}
                {check && marks.length ? findingsLine(marks) : null}
              </Text>
            ) : null}
            {notes.length ? (
              <Text style={[typeV2.meta, styles.notes, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX} testID="take-summary-notes">
                {notes.flatMap((n, i) => [
                  ...(i > 0 ? [' '] : []),
                  <Text key={n.id} testID={n.id}>
                    {n.text}
                  </Text>,
                ])}
              </Text>
            ) : null}
          </>
        ) : (
          <>
            {spotTest ? (
              <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX} testID="take-summary-spot-test">
                {spotTestLine(spotTest.pages, spotTest.finished)}
              </Text>
            ) : null}
            {check && marks.length ? (
              <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX}>
                {findingsLine(marks)}
              </Text>
            ) : null}
            {grading && check ? (
              <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX} testID="take-summary-graded">
                {gradedLine}
              </Text>
            ) : null}
            {peekedCount ? (
              <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX} testID="take-summary-peeked">
                {peekedLine(peekedCount)}
              </Text>
            ) : null}
            {unfinished ? (
              <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX} testID="take-summary-unfinished">
                {unfinishedLine()}
              </Text>
            ) : null}
            {serverLine ? (
              <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX} testID="take-summary-server">
                {serverLine}
              </Text>
            ) : null}
          </>
        )}
        {/* One page (RECITE-44): the take drawn as a strip, its findings as dots; a tap shows one. */}
        {paged && words && from != null && to != null ? (
          <TakeStrip words={words} from={from} to={to} steps={steps} selected={shownStep?.id ?? null} onSelect={setPicked} />
        ) : null}
      </View>
      {paged && steps.length > 1 ? (
        <View style={[styles.stepper, { borderTopColor: palette.separator }]} testID="take-summary-stepper">
          <Tap
            onPress={() => setPicked(steps[(shownAt - 1 + steps.length) % steps.length].id)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('reciteLive.strip.previous')}
            testID="take-summary-step-previous"
          >
            {/* The strip runs right to left in every language, so the stepper does too: back points right, on the right. */}
            <Ionicons name="chevron-forward" size={20} color={palette.text} />
          </Tap>
          <Text style={[typeV2.meta, typeV2.numeral, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX} testID="take-summary-step">
            {t('reciteLive.strip.step', { n: shownAt + 1, count: steps.length })}
          </Text>
          <Tap
            onPress={() => setPicked(steps[(shownAt + 1) % steps.length].id)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('reciteLive.strip.next')}
            testID="take-summary-step-next"
          >
            <Ionicons name="chevron-back" size={20} color={palette.text} />
          </Tap>
        </View>
      ) : null}
      {/* One page: on its finding's card instead (RECITE-44). */}
      {check && onInto && !paged ? intoMarks(marks).map((m, i) => intoRow(m, i === 0)) : null}
      {check && words
        ? (paged ? (shownStep?.type === 'finding' ? [shownStep.mark] : []) : findings).map((m, i) => {
            // The page's highlight (Majd, Nov 15 2026: no red text or round marks): a flat swatch by the kind's name, and
            // the word in ink on its colour.
            const fill = markFill(palette, m);
            const place = findingPlace(m);
            // A wrong word, haraka or letter with what was heard: Expected and Recited, each the phrase around it, as the
            // mark's card shows them (RECITE-24; Tarteel's two lines; Majd, Nov 22 2026: "recommended is fine").
            const recited = (m.kind === 'word' || m.kind === 'harakat' || m.kind === 'letter') && !isUnclear(m) ? recitedPhrase(words, m) : null;
            const arabic = (
              <View style={[styles.arWrap, { backgroundColor: fill }, stacked && styles.arStacked]} testID="take-summary-finding-highlight">
                <Text style={[arabicFullV2(21, ARABIC_MAX), { color: palette.text }]} maxFontSizeMultiplier={ARABIC_MAX} testID="take-summary-finding-arabic">
                  {drawnArabic(words.uthmani(m.w))}
                </Text>
              </View>
            );
            const into = paged && onInto && m.into ? intoRow(m as Mark & { into: MarkInto }, false) : null;
            const card = (
              <Tap
                key={m.id}
                onPress={() => onFinding(m)}
                style={[styles.row, { borderTopColor: palette.separator }, i === 0 && styles.firstRow]}
                accessibilityRole="button"
                accessibilityLabel={t('reciteLive.summary.findingLabel', { title: markTitle(m), place: spokenText(place) })}
                // The row is one button to VoiceOver, so Right and Wrong are its actions too (RECITE-39).
                accessibilityActions={grading ? TRUTH_ACTIONS() : undefined}
                onAccessibilityAction={
                  grading
                    ? (e) => {
                        const v = e.nativeEvent.actionName === 'right' ? 'right' : e.nativeEvent.actionName === 'wrong' ? 'wrong' : null;
                        if (v) onVerdict?.(m.id, verdictOf(truth, m.id) === v ? null : v);
                      }
                    : undefined
                }
                testID={`take-summary-finding-${m.kind}`}
              >
                <View style={styles.rowText} testID="take-summary-finding-text">
                  <View style={styles.titleRow}>
                    <View style={[styles.swatch, { backgroundColor: fill }]} testID={`take-summary-swatch-${shownGroup(m)}`} />
                    <Text style={[typeV2.name, styles.title, { color: palette.text }]} maxFontSizeMultiplier={CHROME_MAX} testID="take-summary-finding-title">
                      {t('reciteLive.summary.findingTitle', { title: markTitle(m), place })}
                    </Text>
                  </View>
                  {recited ? (
                    <View testID="take-summary-finding-diff">
                      <Row label={t('reciteLive.card.expected')} first>
                        <Phrase parts={expectedPhrase(words, m)} fill={fill} />
                      </Row>
                      <Row label={recitedLabel(m)}>
                        <Phrase parts={recited} fill={fill} />
                      </Row>
                    </View>
                  ) : findingNote(m) ? (
                    <Text style={[typeV2.meta, { color: palette.secondary }]} numberOfLines={stacked ? 4 : 2} maxFontSizeMultiplier={CHROME_MAX}>
                      {findingNote(m)}
                    </Text>
                  ) : null}
                  {stacked && !recited ? arabic : null}
                  {grading ? (
                    <TruthPair mark={m} verdict={verdictOf(truth, m.id)} onVerdict={(v) => onVerdict?.(m.id, v)} testID="take-summary-truth" />
                  ) : null}
                </View>
                {stacked || recited ? null : arabic}
              </Tap>
            );
            return into ? (
              <React.Fragment key={m.id}>
                {card}
                {into}
              </React.Fragment>
            ) : (
              card
            );
          })
        : null}
      {/* One page: a mark taken off, or a peek, as the step on show (RECITE-44). */}
      {paged && shownStep?.type === 'removed' && onPutBack ? removedRow(shownStep.mark, true) : null}
      {paged && shownStep?.type === 'peeked' && words ? peekedRow(shownStep, true) : null}
      {words && !paged ? peeked.map((p, i) => peekedRow(p, i === 0 && findings.length === 0)) : null}
      {check && removed.length && onPutBack && !paged ? (
        <View testID="take-summary-removed">
          <Tap
            onPress={() => setRemovedOpen((o) => !o)}
            style={[styles.row, styles.removedHead, { borderTopColor: palette.separator }]}
            accessibilityRole="button"
            accessibilityState={{ expanded: removedOpen }}
            accessibilityLabel={t(removedOpen ? 'reciteLive.summary.removedHide' : 'reciteLive.summary.removedShow', { line: removedLine(removed.length) })}
            testID="take-summary-removed-toggle"
          >
            <Text style={[typeV2.meta, styles.rowText, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX}>
              {removedLine(removed.length)}
            </Text>
            <Ionicons name={removedOpen ? 'chevron-up' : 'chevron-down'} size={16} color={palette.secondary} />
          </Tap>
          {removedOpen ? removed.map((m) => removedRow(m, false)) : null}
        </View>
      ) : null}
      {check && memory && memory.cleared.length > 0 && !clearedInLine ? (
        <View style={[styles.row, { borderTopColor: palette.separator }]} accessible testID="take-summary-cleared">
          <View style={styles.rowText}>
            <Text style={[typeV2.name, { color: palette.text }]} maxFontSizeMultiplier={CHROME_MAX}>
              {t('reciteLive.summary.cleared', { count: memory.cleared.length })}
            </Text>
            <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX}>
              {t('reciteLive.summary.clearedSub')}
            </Text>
          </View>
          <Text style={[arabicFullV2(20, ARABIC_MAX), styles.cleared, { color: palette.text }]} maxFontSizeMultiplier={ARABIC_MAX} numberOfLines={2}>
            {drawnArabic(memory.cleared.join(' '))}
          </Text>
        </View>
      ) : null}
      {check && !during && !onePage && history.length > 0 ? (
        <View testID="take-summary-history">
          <Text
            style={[typeV2.name, styles.historyTitle, { color: palette.text, borderTopColor: palette.separator }]}
            maxFontSizeMultiplier={CHROME_MAX}
            accessibilityRole="header"
          >
            {t('reciteLive.summary.history', { count: history.length })}
          </Text>
          {history.map((row) => {
            // Shown by its mistakes (RECITE-40): ink, or the clean colour with none; else the score's colours.
            const color = row.tone
              ? row.tone === 'clean'
                ? palette.good
                : palette.text
              : row.level === 'good'
                ? palette.good
                : row.level === 'warn'
                  ? palette.warn
                  : palette.onRedSubtle;
            return (
              <Tap
                key={row.take.id}
                onPress={() => onPastTake?.(row.take)}
                disabled={!onPastTake}
                style={styles.historyRow}
                accessibilityRole="button"
                accessibilityLabel={row.label}
                testID="take-summary-history-row"
              >
                <View style={styles.rowText}>
                  <Text style={[typeV2.body, { color: palette.text }]} maxFontSizeMultiplier={CHROME_MAX}>
                    {row.when}
                  </Text>
                  <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX}>
                    {row.detail}
                  </Text>
                </View>
                <Text style={[typeV2.button, typeV2.numeral, { color }]} maxFontSizeMultiplier={1.3} testID="take-summary-history-score">
                  {row.score}
                </Text>
                {onPastTake ? <Ionicons name="chevron-forward" size={15} color={palette.secondary} /> : null}
              </Tap>
            );
          })}
        </View>
      ) : null}
      {check && !during && memory?.line && onProgress ? (
        <Tap
          onPress={onProgress}
          style={[styles.row, { borderTopColor: palette.separator }]}
          accessibilityRole="button"
          accessibilityLabel={t('reciteLive.summary.progressLabel', {
            line: clearedInLine ? [memory.line, t('reciteLive.summary.cleared', { count: memory.cleared.length }), memory.cleared.join(' ')].join('. ') : memory.line, // i18n-ignore (sentences joined)
          })}
          testID="take-summary-progress"
        >
          <View style={styles.rowText}>
            <Text style={[typeV2.name, { color: palette.text }]} maxFontSizeMultiplier={CHROME_MAX}>
              {t('reciteLive.summary.progress')}
            </Text>
            <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX}>
              {memory.line}
            </Text>
            {/* One page: the words this take cleared, named under the trend (RMEM-4, RECITE-44). */}
            {clearedInLine ? (
              <View style={styles.clearedLine} testID="take-summary-progress-cleared">
                <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX}>
                  {t('reciteLive.summary.cleared', { count: memory.cleared.length })}
                </Text>
                <Text style={[arabicFullV2(18, ARABIC_MAX), styles.clearedWords, { color: palette.text }]} maxFontSizeMultiplier={ARABIC_MAX} numberOfLines={2} accessibilityLanguage="ar">
                  {drawnArabic(memory.cleared.join(' '))}
                </Text>
              </View>
            ) : null}
          </View>
          <Sparkline values={memory.trend} />
          <Ionicons name="chevron-forward" size={16} color={palette.secondary} />
        </Tap>
      ) : null}
      {onAskRevo && !during && !onePage ? (
        <Tap
          onPress={onAskRevo}
          style={[styles.row, { borderTopColor: palette.separator }]}
          accessibilityRole="button"
          accessibilityLabel={t('reciteLive.summary.askRevo')}
          testID="take-summary-ask-revo"
        >
          <View style={[styles.revoMark, { backgroundColor: palette.fill }]}>
            <Ionicons name="sparkles-outline" size={18} color={palette.accentText} />
          </View>
          <View style={styles.rowText}>
            <Text style={[typeV2.name, { color: palette.text }]} maxFontSizeMultiplier={CHROME_MAX}>
              {t('reciteLive.summary.askRevo')}
            </Text>
          </View>
          <Ionicons name={forwardIcon()} size={16} color={palette.secondary} />
        </Tap>
      ) : null}
      {!check && !checkOwned && !during ? (
        <Tap
          onPress={onCheck}
          style={[styles.row, styles.firstRow, { borderTopColor: palette.separator }]}
          accessibilityRole="button"
          accessibilityLabel={t('reciteLive.summary.seeLabel')}
          testID="take-summary-check"
        >
          <CheckMark size={36} locked />
          <View style={styles.rowText}>
            <Text style={[typeV2.name, { color: palette.premium[0] }]} maxFontSizeMultiplier={CHROME_MAX}>
              {t('reciteLive.summary.see')}
            </Text>
            <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX}>
              {t('reciteLive.summary.seeSub')}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={palette.secondary} />
        </Tap>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: layoutV2.gutter, paddingTop: 16, paddingBottom: 12, gap: 2 },
  scoreRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginBottom: 4 },
  score: { fontSize: 44, lineHeight: 50, fontWeight: '300', letterSpacing: -1 },
  // The mistakes as the head (RECITE-40): words, so smaller than the score's figure; light, as it is.
  mistakesHero: { fontSize: 32, lineHeight: 38, fontWeight: '300', letterSpacing: -0.5, flexShrink: 1 },
  scoreNote: { paddingBottom: 8 },
  revoMark: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: layoutV2.markGap,
    paddingHorizontal: layoutV2.gutter,
    paddingVertical: 12,
    borderTopWidth: layoutV2.hairline,
  },
  firstRow: {},
  rowText: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flexShrink: 1 },
  /** A flat swatch of the mark's colour, beside its name (never a round mark). */
  swatch: { width: 12, height: 12, borderRadius: 3 },
  arWrap: { borderRadius: 7, paddingHorizontal: 6 },
  peekedArabic: { flexShrink: 1, maxWidth: '55%', writingDirection: 'rtl' },
  removedHead: { paddingVertical: 10 },
  removedRow: { paddingVertical: 8 },
  putBack: { height: 32, paddingHorizontal: 13, borderRadius: 16, borderWidth: 1, justifyContent: 'center' },
  putBackText: { fontSize: 14, fontWeight: '600' },
  arStacked: { alignSelf: 'flex-end', marginTop: 4 },
  cleared: { writingDirection: 'rtl', textAlign: 'right', maxWidth: '45%' },
  notes: { marginTop: 2 },
  clearedLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, marginTop: 2 },
  clearedWords: { writingDirection: 'rtl', flexShrink: 1 },
  // Right to left whatever the language, as the strip: previous on the right, next on the left.
  stepper: { flexDirection: 'row', direction: 'rtl', alignItems: 'center', justifyContent: 'center', gap: 24, paddingVertical: 8, borderTopWidth: layoutV2.hairline },
  historyTitle: { paddingHorizontal: layoutV2.gutter, paddingTop: 12, paddingBottom: 2, borderTopWidth: layoutV2.hairline },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: layoutV2.gutter, paddingVertical: 8 },
  buttons: { paddingHorizontal: layoutV2.gutter, paddingTop: 16, gap: 10 },
  recited: { alignSelf: 'center', paddingVertical: 4 },
});
