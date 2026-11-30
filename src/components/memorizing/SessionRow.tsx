// A memorizing session in its day (MEM-19, Revisely Dev): when, how long, and what was listened to, recorded and recited in it.

import React from 'react';
import { Text } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { between, formatTime, t } from '../../i18n';
import { formatMinutesLong } from '../../lib/activityFormat';
import { minutesOf, type MemorizingSession } from '../../lib/memorizing/session';
import { NBSP } from '../../lib/passages';
import { resolveVoice, shortVoiceLabel } from '../../lib/recitation';
import { typeV2 } from '../../theme/v2';
import { ItemLine } from '../activity/DayBlockFrame';
import { CHROME_SCALE } from '../v2/NameValue';

/** "18 min timed", "7 min on the page", or that it was a session, when it has no time to say. */
export function sessionTime(s: MemorizingSession): string {
  const minutes = minutesOf(s);
  if (minutes === 0) return t('activity.memorizing.session.one');
  return t(s.timedSecs > 0 ? 'activity.memorizing.session.timed' : 'activity.memorizing.session.onPage', { time: formatMinutesLong(minutes) });
}

/** What was done in it besides: "Listened to Al-Husary, 6 min · 2 recordings · 1 take". Only what is still on this phone counts. */
export function sessionDid(s: MemorizingSession, has: { recordings: number; takes: number }): string {
  return [
    s.listened
      ? t('activity.memorizing.session.listened', { reciter: shortVoiceLabel(resolveVoice(s.listened.reciter)), time: formatMinutesLong(Math.max(1, Math.round(s.listened.secs / 60))).split(' ').join(NBSP) })
      : null,
    has.recordings > 0 ? t('activity.memorizing.session.recordings', { count: has.recordings }) : null,
    has.takes > 0 ? t('activity.day.takes', { count: has.takes }) : null,
  ]
    .filter(Boolean)
    .join(between());
}

export function SessionRow({
  session,
  passage,
  recordings,
  takes,
}: {
  session: MemorizingSession;
  /** Where: what it was on, or what it marked when the day has more than one to tell apart. */
  passage?: string | null;
  recordings: number;
  takes: number;
}) {
  const { palette } = useTheme();
  const did = sessionDid(session, { recordings, takes });
  return (
    <ItemLine icon={session.timedSecs > 0 ? 'stopwatch-outline' : 'time-outline'} right={formatTime(new Date(session.startedAt))}>
      {passage ? (
        <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.body, { color: palette.text }]} testID={`session-passage-${session.id}`}>
          {passage}
        </Text>
      ) : null}
      <Text maxFontSizeMultiplier={CHROME_SCALE} style={[passage ? typeV2.meta : typeV2.body, { color: passage ? palette.secondary : palette.text }]} testID={`session-time-${session.id}`}>
        {sessionTime(session)}
      </Text>
      {did ? (
        <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.meta, { color: palette.secondary }]} testID={`session-did-${session.id}`}>
          {did}
        </Text>
      ) : null}
    </ItemLine>
  );
}
