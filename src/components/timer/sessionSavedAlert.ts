import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { currentAccount } from '../../lib/offline/queue';
import { formatDuration } from '../../lib/readingTimer';
import { navigateToActivityDay } from '../../navigation/navigationRef';
import { isDevVariant } from '../../lib/variant';
import { devAreaOn } from '../../lib/release/devFeatures';
import type { SittingEnded } from '../../lib/sitting';
import { t } from '../../i18n';

/**
 * After a timer session is saved: say how long it was and where it went. In Revisely Dev (SESS-14; Majd, Dec 5 2026: "i ended the timer
 * and clicked add pages so it took me to today's journal but there was no where to do that"): a revision's time is in today's revision,
 * with View; a timed reading's Add pages opens the Revised sheet with its minutes. In the store app, its day in Activity, as before.
 */
export function alertSessionSaved(date: string, seconds: number, title: string = t('timer.saved.title'), ended?: SittingEnded) {
  const duration = formatDuration(seconds);
  if (devAreaOn('countTime') && (ended?.into === 'revision' || ended?.into === 'held')) {
    Alert.alert(t('timer.saved.revisionTitle'), t('timer.saved.revisionBody', { duration }), [
      { text: t('common.done'), style: 'cancel' },
      { text: t('timer.saved.view'), onPress: () => navigateToActivityDay(date) },
    ]);
    return;
  }
  if (devAreaOn('countTime') && ended?.into === 'reading' && ended.sessionId) {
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

/**
 * A timing too short to keep (SESS-14, Revisely Dev): said the first time, for this account on this phone, and quietly after (Majd, Dec 5
 * 2026: "this text doesn't need to be spammed all the time just seeing it once is enough").
 */
export async function sayTooShortOnce(): Promise<void> {
  const uid = currentAccount() ?? 'none';
  const key = `@revisely_timer_short_said:v1:${uid}`;
  try {
    if (await AsyncStorage.getItem(key)) return;
    await AsyncStorage.setItem(key, '1');
  } catch {
    return;
  }
  Alert.alert(t('timer.short.title'), t('timer.short.body'));
}
