import React, { useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { isDevVariant } from '../../lib/variant';
import { devAreaOn } from '../../lib/release/devFeatures';
import { Text } from '../v2/Text';
import { startInput } from '../../i18n/direction';
import { Ionicons } from '@expo/vector-icons';
import { PressableScale } from '../PressableScale';
import { summarizeRevisedPages } from '../../lib/journal';
import { formatDuration, formatPageRanges, parsePageRanges } from '../../lib/readingTimer';
import { ThemeColors } from '../../theme/v2';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { radius } from '../../theme/radius';
import type { ReadingSession } from '../../types';
import { Sheet } from '../v2/Sheet';
import { between, formatDate, t } from '../../i18n';

/** Assign pages to a session: free-form ranges plus a one-tap suggestion. */
export function ReadingPagesSheet({
  session,
  onClose,
  onSave,
  onDelete,
  theme,
}: {
  session: ReadingSession | null;
  onClose: () => void;
  /** Its pages, and in Revisely Dev its minutes, edited (ACT-64): null when they stay as they were. */
  onSave: (session: ReadingSession, pages: number[], minutes: number | null) => void;
  onDelete: (session: ReadingSession) => void;
  theme: ThemeColors;
}) {
  const styles = useMemo(() => makeSheetStyles(theme), [theme]);
  const [text, setText] = useState('');
  const [minutesText, setMinutesText] = useState('');
  const [lastId, setLastId] = useState<string | null>(null);
  const editsTime = devAreaOn('countTime');

  // Reset the fields whenever a different session is opened.
  if (session && session.id !== lastId) {
    setLastId(session.id);
    setText(formatPageRanges(session.pages));
    setMinutesText(String(Math.round(session.durationSeconds / 60)));
  }
  if (!session && lastId !== null) setLastId(null);

  const parsed = parsePageRanges(text);
  const suggestion = session ? formatPageRanges(session.pagesVisited) : '';
  const typed = /^\d{1,4}$/.test(minutesText.trim()) ? Number(minutesText.trim()) : null;
  const minutesOk = !editsTime || (typed != null && typed >= 1 && typed <= MAX_MINUTES);
  const minutes = session && editsTime && typed != null && typed !== Math.round(session.durationSeconds / 60) ? typed : null;

  const save = () => session && parsed && minutesOk && onSave(session, parsed, minutes);
  const body = session ? (
    <>
      <Text style={styles.meta}>
        {formatDuration(session.durationSeconds)}
        {between()}
        {formatDate(new Date(session.startedAt), {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }, 'device')}
      </Text>

      {editsTime ? (
        <View style={styles.minutesRow}>
          <Text style={styles.minutesLabel}>{t('activity.readingPages.minutes')}</Text>
          <TextInput
            value={minutesText}
            onChangeText={setMinutesText}
            keyboardType="number-pad"
            maxLength={4}
            style={[styles.minutesInput, !minutesOk && { color: theme.error }]}
            accessibilityLabel={t('activity.readingPages.minutes')}
            testID="reading-minutes"
          />
        </View>
      ) : null}

      <View style={styles.inputWrap}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t('activity.readingPages.placeholder')}
          placeholderTextColor={theme.textMuted}
          keyboardType="numbers-and-punctuation"
          autoFocus={session.pages.length === 0 && session.pagesVisited.length === 0}
          style={[styles.input, startInput()]}
          returnKeyType="done"
          onSubmitEditing={save}
        />
        {text.length > 0 && (
          <PressableScale onPress={() => setText('')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={theme.textMuted} />
          </PressableScale>
        )}
      </View>
      <Text style={[styles.help, !parsed && { color: theme.error }]}>
        {!parsed
          ? t('activity.readingPages.hintInvalid')
          : parsed.length > 0
            ? summarizeRevisedPages(parsed)
            : t('activity.readingPages.hintEmpty')}
      </Text>

      {suggestion !== '' && suggestion !== formatPageRanges(parsed ?? []) && (
        <PressableScale
          onPress={() => setText(suggestion)}
          style={styles.suggestion}
        >
          <Ionicons name="book-outline" size={16} color={theme.accent} />
          <Text style={styles.suggestionText} numberOfLines={1}>
            {t('activity.readingPages.openedInReader', { pages: suggestion })}
          </Text>
          <Text style={styles.suggestionUse}>{t('activity.add.use')}</Text>
        </PressableScale>
      )}

      <PressableScale
        onPress={() => onDelete(session)}
        style={styles.deleteBtn}
      >
        <Text style={styles.deleteText}>{t('activity.readingPages.deleteSession')}</Text>
      </PressableScale>
    </>
  ) : null;

  return (
    <Sheet
      visible={!!session}
      onClose={onClose}
      title={t('activity.readingPages.title')}
      left={{ label: t('common.cancel'), onPress: onClose }}
      right={{ label: t('common.done'), onPress: save, strong: true, disabled: !parsed || !minutesOk }}
      keyboard
      // Its minutes over its pages, at the largest text on an SE, are taller than the room above the keys: it scrolls (SHEET-3).
      scroll
      testID="reading-pages-sheet"
    >
      {body}
    </Sheet>
  );
}

/** A timed reading's longest (firestore.rules: a day). */
const MAX_MINUTES = 1440;

const makeSheetStyles = (theme: ThemeColors) =>
  StyleSheet.create({
    minutesRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
    minutesLabel: { ...typography.bodyMedium, color: theme.textPrimary },
    minutesInput: { ...typography.bodyMedium, color: theme.textPrimary, minWidth: 64, textAlign: 'right', paddingVertical: spacing.xs },
    meta: {
      ...typography.caption,
      color: theme.textMuted,
      textAlign: 'center',
      marginBottom: spacing.md,
    },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.glass,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.border,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      minHeight: 52,
      gap: spacing.xs,
    },
    input: {
      flex: 1,
      ...typography.bodyLarge,
      color: theme.textPrimary,
      paddingVertical: spacing.sm,
    },
    help: {
      ...typography.caption,
      color: theme.textMuted,
      marginTop: spacing.xs,
      paddingHorizontal: spacing.xs,
    },
    suggestion: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginTop: spacing.md,
      padding: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.md,
      backgroundColor: theme.accentSoft,
    },
    suggestionText: { ...typography.bodySmall, color: theme.textPrimary, flex: 1 },
    suggestionUse: { ...typography.bodySmall, color: theme.accent, fontWeight: '700' },
    deleteBtn: { alignItems: 'center', paddingVertical: spacing.md, marginTop: spacing.md },
    deleteText: { ...typography.bodyMedium, color: theme.error },
  });
