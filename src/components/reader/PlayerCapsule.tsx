import React, { ReactNode, useRef } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../v2/Text';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { radius } from '../../theme/radius';
import { speedLabel } from '../../lib/playbackPlan';
import type { RecitationState } from '../../lib/recitation';
import type { Anchor } from './SpeedMenu';
import { t } from '../../i18n';

/** The room the reader keeps free under the page, and the height of a take's bar (its Arabic words need it). */
export const CAPSULE_HEIGHT = 52;
/** The player itself, slimmer than that room (Majd, Nov 23 2026: "too bulky ... lets make it slimmer"). */
export const PLAYER_HEIGHT = 44;
/** ▶ and the mic, the capsule's filled circles. */
export const PLAYER_BUTTON = 34;

/** What the capsule needs from the verse actions (useVerseActions().player). */
export interface PlayerControls {
  /** This screen's recitation (idle when nothing of its own plays). */
  state: RecitationState;
  /** Who recites (reciter and style). */
  voiceName: string;
  /** Playback speed (1 = normal). */
  speed: number;
  /** Recite from the top of a page. */
  onPlayPage: (page: number) => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  /** Previous / next verse; omitted at the edge of the range. */
  onPrevious?: () => void;
  onNext?: () => void;
  onPickReciter: () => void;
  /** The speed chip: its menu opens above `anchor`. */
  onSpeed: (anchor: Anchor) => void;
  /** Audio Options (reciter, speed, the ayahs to play, repeats, pauses). */
  onOptions: () => void;
}

interface PlayerCapsuleProps {
  player: PlayerControls;
  /** The page on screen (▶ recites from its top). */
  page: number;
  /** The record control. */
  record?: ReactNode;
  /** The timer chip. */
  timer?: ReactNode;
  /** After everything (e.g. a revision session's Submit). */
  trailing?: ReactNode;
  /** Narrow, or crowded: no previous / next. */
  compact?: boolean;
  /** Its surface, from the reader's palette. */
  surface: { background: string; border: string };
  /**
   * A recording is under way (RecordButton's recorderTakesCapsule): `record`
   * is the whole capsule, and the timer (and `trailing`) sit in a small
   * capsule beside it.
   */
  recording?: boolean;
}

/**
 * The reader's one control capsule, under the page (never over it). Idle: ▶
 * from the top of the page, the reciter, and Audio Options. While reciting:
 * stop · speed · previous · play/pause · next · Audio Options (the verse
 * itself is highlighted on the page). Then recording and the timer.
 */
export function PlayerCapsule({ player, page, record, timer, trailing, compact, surface, recording }: PlayerCapsuleProps) {
  const { theme, palette } = useTheme();
  // ▶ and the mic are one colour (READ-3): the fill the mic has, not the accent's text colour, which is lighter in dark.
  const fill = palette.primary;
  const glyph = palette.onPrimary;
  // Every hook goes before the early return below, so a recording that starts or stops keeps the hooks in order.
  const chip = useRef<View>(null);
  const frame = { backgroundColor: surface.background, borderColor: surface.border, borderWidth: StyleSheet.hairlineWidth };
  if (recording && record) {
    return (
      <View style={styles.row}>
        <View style={[styles.capsule, styles.recorder, frame]} testID="player-capsule">
          {record}
        </View>
        {timer || trailing ? (
          <View style={[styles.capsule, frame]} testID="player-capsule-side">
            {timer}
            {trailing}
          </View>
        ) : null}
      </View>
    );
  }
  const { state } = player;
  const active = state.status !== 'idle' && state.verse != null;
  const playing = state.status === 'playing';
  const failed = state.status === 'error';

  const iconBtn = (
    icon: keyof typeof Ionicons.glyphMap,
    label: string,
    onPress: (() => void) | undefined,
    size = 18,
    testID?: string,
  ) => (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      hitSlop={6}
      style={styles.iconBtn}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      testID={testID}
    >
      <Ionicons name={icon} size={size} color={onPress ? theme.textPrimary : theme.textMuted} />
    </Pressable>
  );

  const openSpeed = () =>
    chip.current?.measureInWindow((x, y, width, height) => player.onSpeed({ x, y, width, height }));

  const playPause = (
    <Pressable
      onPress={playing ? player.onPause : player.onResume}
      hitSlop={6}
      style={[styles.playBtn, { backgroundColor: fill }]}
      accessibilityRole="button"
      accessibilityLabel={playing ? t('reader.player.pause') : failed ? t('reader.player.retry') : t('reader.player.play')}
      testID="player-play-pause"
    >
      {state.status === 'loading' ? (
        <ActivityIndicator size="small" color={glyph} />
      ) : (
        <Ionicons
          name={playing ? 'pause' : failed ? 'refresh' : 'play'}
          size={16}
          color={glyph}
          style={!playing && !failed ? styles.playIcon : undefined}
        />
      )}
    </Pressable>
  );

  const options = iconBtn('options-outline', t('reader.player.options'), player.onOptions, 20, 'player-options');

  return (
    <View
      style={[
        styles.capsule,
        { backgroundColor: surface.background, borderColor: surface.border, borderWidth: StyleSheet.hairlineWidth },
      ]}
      testID="player-capsule"
    >
      {active ? (
        <>
          {iconBtn('stop', t('reader.player.stop'), player.onStop, 15, 'player-stop')}
          {failed ? (
            <Text
              style={[typography.caption, styles.text, { color: theme.error }]}
              numberOfLines={2}
              maxFontSizeMultiplier={1.2}
              accessibilityLiveRegion="polite"
            >
              {t('reader.player.failed')}
            </Text>
          ) : (
            <>
              <Pressable
                ref={chip}
                onPress={openSpeed}
                hitSlop={6}
                style={[styles.speed, { borderColor: theme.border }]}
                accessibilityRole="button"
                accessibilityLabel={t('reader.player.speed', { speed: speedLabel(player.speed) })}
                testID="player-speed"
              >
                <Text style={[typography.caption, styles.speedText, { color: theme.textPrimary }]} maxFontSizeMultiplier={1.2}>
                  {speedLabel(player.speed)}
                </Text>
              </Pressable>
              <View style={styles.spacer} />
              {!compact && iconBtn('play-back', t('reader.player.previous'), player.onPrevious, 20, 'player-previous')}
            </>
          )}
          {playPause}
          {!failed && !compact && iconBtn('play-forward', t('reader.player.next'), player.onNext, 20, 'player-next')}
          {!failed && <View style={styles.spacer} />}
          {options}
        </>
      ) : (
        <>
          <Pressable
            onPress={() => player.onPlayPage(page)}
            hitSlop={6}
            style={[styles.playBtn, { backgroundColor: fill }]}
            accessibilityRole="button"
            accessibilityLabel={t('reader.player.playFromPage')}
            testID="player-play-page"
          >
            <Ionicons name="play" size={16} color={glyph} style={styles.playIcon} />
          </Pressable>
          <Pressable
            style={styles.text}
            onPress={player.onPickReciter}
            accessibilityRole="button"
            accessibilityLabel={t('reader.player.chooseReciter', { reciter: player.voiceName })}
          >
            <View style={styles.voiceRow}>
              <Text style={[typography.bodySmall, { color: theme.textPrimary, flexShrink: 1 }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {player.voiceName}
              </Text>
              <Ionicons name="chevron-down" size={12} color={theme.textMuted} />
            </View>
          </Pressable>
          {options}
        </>
      )}
      {(record || timer || trailing) && <View style={[styles.divider, { backgroundColor: theme.border }]} />}
      {record}
      {timer}
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  // The recorder fills it, with its own padding.
  recorder: { flex: 1, paddingHorizontal: 0, minWidth: 0 },
  capsule: {
    height: PLAYER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs + 2,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  text: { flex: 1, paddingHorizontal: spacing.xs, justifyContent: 'center', minWidth: 0 },
  spacer: { flex: 1, minWidth: 0 },
  speed: {
    minWidth: 40,
    height: 28,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speedText: { fontWeight: '600' },
  voiceRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  iconBtn: { width: 30, height: 36, alignItems: 'center', justifyContent: 'center' },
  playBtn: {
    width: PLAYER_BUTTON,
    height: PLAYER_BUTTON,
    borderRadius: PLAYER_BUTTON / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The play triangle looks centred a point to the right.
  playIcon: { marginLeft: 2 },
  divider: { width: StyleSheet.hairlineWidth * 2, height: 22, marginHorizontal: 2 },
});
