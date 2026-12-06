import { Alert } from 'react-native';
import { formatDuration } from '../../lib/readingTimer';
import { navigateToActivityDay } from '../../navigation/navigationRef';
import { isDevVariant } from '../../lib/variant';
import type { SittingEnded } from '../../lib/sitting';
import { t } from '../../i18n';

/**
 * After a timer session is saved: say how long it was and where it went. In Revisely Dev (SESS-14; Majd, Dec 5 2026: "i ended the timer
 * and clicked add pages so it took me to today's journal but there was no where to do that"): a revision's time is in today's revision,
 * with View; a timed reading's Add pages opens the Revised sheet with its minutes. In the store app, its day in Activity, as before.
 */
export function alertSessionSaved(date: string, seconds: number, title: string = t('timer.saved.title'), ended?: SittingEnded) {
  const duration = formatDuration(seconds);
  if (isDevVariant() && (ended?.into === 'revision' || ended?.into === 'held')) {
    Alert.alert(t('timer.saved.revisionTitle'), t('timer.saved.revisionBody', { duration }), [
      { text: t('common.done'), style: 'cancel' },
      { text: t('timer.saved.view'), onPress: () => navigateToActivityDay(date) },
    ]);
    return;
  }
  if (isDevVariant() && ended?.into === 'reading' && ended.sessionId) {
    const sitting = ended.sessionId;
    Alert.alert(title, t('timer.saved.bodyRevised', { duration }), [
      { text: t('common.done'), style: 'cancel' },
      { text: t('timer.saved.addPages'), onPress: () => navigateToActivityDay(date, undefined, undefined, { sitting, minutes: Math.max(1, Math.round(seconds / 60)) }) },
    ]);
    return;
  }
  Alert.alert(title, t('timer.saved.body', { duration }), [
    { text: t('common.done'), style: 'cancel' },
    { text: t('timer.saved.addPages'), onPress: () => navigateToActivityDay(date) },
  ]);
}
