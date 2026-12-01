import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { typeV2 } from '../../theme/v2';
import { Sheet } from '../v2/Sheet';
import { Tap } from '../v2/Tap';
import { RevoMark } from '../revo/RevoMark';
import { useRevoPresent } from '../../lib/revo/presence';
import { openRevo } from '../../lib/revo/open';
import {
  helpPlainText,
  helpTitle,
  helpTextParts,
  linksFor,
  topicsFor,
  type HelpScreen,
  type HelpTopic,
} from '../../lib/help/topics';
import { memorizedInSettingsEnabled } from '../../lib/release/memorizedInSettings';
import { reciteLiveForAccount } from '../../lib/reciteLive/availability';
import { gapsInsightsEnabled } from '../../lib/insightsGaps';
import { activityOneTabEnabled } from '../../lib/release/activityOneTab';
import { useHowLong } from '../../lib/release/howLong';
import { useSunMove } from '../../lib/release/sunMove';
import { useBeginnerHome } from '../../hooks/useBeginnerHome';
import { useMemorizing } from '../../hooks/useMemorizing';
import { activitySectionsEnabled } from '../../lib/activitySections';
import { t } from '../../i18n';
import { forwardIcon } from '../../i18n/direction';

/** Past this text size the topics' marks drop out, so the words get the width (beside 46pt text they were specks). */
export const MARKS_UP_TO = 1.6;
/** The sheet's own controls (Ask Revo, Hide) stop growing here, like other sheets' chrome. */
const CHROME_MAX_SCALE = 1.4;
const MARK = 28;

function TopicText({ text }: { text: string }) {
  const { palette } = useTheme();
  return (
    <Text style={[typeV2.body, { color: palette.secondary }]} accessibilityLabel={helpPlainText(text)}>
      {helpTextParts(text).map((part, i) =>
        part.kind === 'icon' ? (
          <Ionicons key={i} name={part.icon} size={16} color={palette.text} />
        ) : part.kind === 'label' ? (
          <Text key={i} style={{ color: palette.text, fontWeight: '500' }}>
            {part.text}
          </Text>
        ) : (
          part.text
        ),
      )}
    </Text>
  );
}

function TopicRow({ topic, marks }: { topic: HelpTopic; marks: boolean }) {
  const { palette } = useTheme();
  return (
    // One element for VoiceOver and TalkBack: the title, then the words. Its own label, since iOS
    // otherwise built one from every text inside, the mark's icon glyph first ("\uf539, Missed days").
    <View
      style={styles.topic}
      testID={`help-topic-${topic.id}`}
      accessible
      accessibilityLabel={`${topic.title}, ${helpPlainText(topic.text)}`}
    >
      {marks ? (
        <View style={[styles.mark, { backgroundColor: palette.fill }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Ionicons name={topic.icon} size={16} color={palette.text} />
        </View>
      ) : null}
      <View style={styles.topicText}>
        <Text style={[typeV2.name, { color: palette.text }]}>{topic.title}</Text>
        <TopicText text={topic.text} />
      </View>
    </View>
  );
}

/**
 * Help sheets with no "Ask Revo": the reader (the Read tab, and Recite's sheet there while a take is open) and a session
 * (Majd, Nov 8 2026; REVO-25).
 */
export const NO_REVO: ReadonlySet<HelpScreen> = new Set<HelpScreen>(['reader', 'session', 'recite']);

/**
 * A screen's help (HELP-1): its few topics, then the sheets it leads to (their titles, ›; a tap shows that sheet in this
 * one's place, as Recite's sheets from the reader's), then "Ask Revo ›" (while Revo is on for the account, but never in
 * the reader's or a session's help; nothing is counted until a question is sent) and "Hide help buttons" (HELP-2), and Done. Both actions run once
 * the sheet has gone. The topics follow Smart Tracking (HELP-3). Topic text is reading text: it grows
 * all the way with Dynamic Type and the sheet scrolls; the title and the two actions stop at 1.4×.
 */
export function HelpSheet({
  screen,
  visible,
  onClose,
  onHide,
  liveRecite,
}: {
  screen: HelpScreen;
  visible: boolean;
  onClose: () => void;
  /** "Hide help buttons": runs after the sheet has gone. */
  onHide: () => void;
  /**
   * The reader's Recite (Revisely Dev) is offered: its topics show, in place of those without it. Left out, the
   * account's (Activity's sheets: Recite's past takes and Insights' Recitation).
   */
  liveRecite?: boolean;
}) {
  const { palette } = useTheme();
  const { user } = useApp();
  // Starting out's topic follows Home: a beginner's while it is one (BEGIN-10, BEGIN-11).
  const beginner = useBeginnerHome();
  const memorizing = useMemorizing();
  const howLong = useHowLong();
  const sunMove = useSunMove();
  const { fontScale } = useWindowDimensions();
  const pending = useRef<null | 'revo' | 'hide'>(null);
  // The sheet on show: the screen's own, or one its links led to. Each opening starts at the screen's own.
  const [shown, setShown] = useState<HelpScreen>(screen);
  useEffect(() => {
    if (visible) setShown(screen);
  }, [visible, screen]);
  const opts = {
    smartTracking: user?.smartTrackingEnabled === true,
    memorizedInSettings: memorizedInSettingsEnabled(),
    memorizing: !memorizing.on ? undefined : !memorizing.prefs ? ('none' as const) : memorizing.prefs.hidden ? ('hidden' as const) : ('goal' as const),
    liveRecite: liveRecite ?? reciteLiveForAccount(user),
    devApp: gapsInsightsEnabled(user),
    sections: activitySectionsEnabled(user),
    oneTab: activityOneTabEnabled(),
    howLong,
    sunMove,
    beginner: beginner.on,
  };
  const topics = topicsFor(shown, opts);
  const links = linksFor(shown, opts);
  // Revo is on for this account (RevoHost is mounted): it follows Revo's own switch, whoever that opens it to.
  // Never in the reader's or a session's help, whichever of its sheets shows: there is no Revo there (REVO-25).
  const revo = useRevoPresent() && !NO_REVO.has(screen);
  const marks = fontScale <= MARKS_UP_TO;

  const after = (action: 'revo' | 'hide') => {
    pending.current = action;
    onClose();
  };
  const runPending = () => {
    const action = pending.current;
    pending.current = null;
    if (action === 'revo') openRevo();
    else if (action === 'hide') onHide();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={helpTitle(shown)}
      scroll
      onHidden={runPending}
      footer={{ label: t('common.done'), onPress: onClose, testID: 'help-done' }}
      testID="help-sheet"
    >
      <View testID={`help-sheet-${shown}`}>
        {topics.map((topic) => (
          <TopicRow key={topic.id} topic={topic} marks={marks} />
        ))}
        {links.map((to, i) => (
          <Tap
            key={to}
            onPress={() => setShown(to)}
            accessibilityRole="button"
            style={[styles.link, i === 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.separator }]}
            testID={`help-link-${to}`}
          >
            <Text style={[typeV2.name, styles.linkText, { color: palette.link }]} maxFontSizeMultiplier={CHROME_MAX_SCALE}>
              {helpTitle(to)}
            </Text>
            <Ionicons name={forwardIcon()} size={14} color={palette.link} />
          </Tap>
        ))}
        {revo ? (
          <Tap onPress={() => after('revo')} accessibilityRole="button" style={styles.revo} testID="help-ask-revo">
            {marks ? <RevoMark size={MARK} /> : null}
            <View style={styles.revoLabel}>
              <Text style={[typeV2.name, { color: palette.link }]} maxFontSizeMultiplier={CHROME_MAX_SCALE}>
                {t('help.askRevo')}
              </Text>
              <Ionicons name={forwardIcon()} size={14} color={palette.link} />
            </View>
          </Tap>
        ) : null}
        <Tap
          onPress={() => after('hide')}
          accessibilityRole="button"
          style={[styles.hide, { borderTopColor: palette.separator }]}
          testID="help-hide"
        >
          <Text style={[typeV2.body, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME_MAX_SCALE}>
            {t('help.hide')}
          </Text>
        </Tap>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  topic: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 10 },
  mark: { width: MARK, height: MARK, borderRadius: MARK / 2, alignItems: 'center', justifyContent: 'center', marginTop: -4 },
  topicText: { flex: 1, minWidth: 0, gap: 2 },
  revo: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12, paddingBottom: 14 },
  revoLabel: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 44, paddingVertical: 8 },
  linkText: { flexShrink: 1 },
  hide: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    marginHorizontal: -16,
    paddingVertical: 10,
  },
});
