import React, { ReactNode, useRef, useState } from 'react';
import { ActivityIndicator, LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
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
import { feelTap } from '../../design/tapFeel';

/** The room the reader keeps free under the page, and the height of a take's bar (its Arabic words need it). */
export const CAPSULE_HEIGHT = 52;
/** The player itself, slimmer than that room (Majd, Nov 23 2026: "too bulky ... lets make it slimmer"). */
export const PLAYER_HEIGHT = 44;
/** ▶ and the mic, the capsule's filled circles. */
export const PLAYER_BUTTON = 34;

/** The capsule's own spacing: between its controls, and inside its ends. */
const GAP = spacing.xs;
const PAD = spacing.xs + 2;
/** stop, previous, next and Audio Options. */
const ICON_BUTTON = 30;
/** The speed chip at its narrowest. */
const SPEED_MIN = 40;
/** The room "Couldn’t play. Check your connection." needs to read on two lines; with less, Retry says it alone. */
const FAILED_TEXT_MIN = 96;
/**
 * The reciter's name, one line ending in "…": its box with its padding and ⌄, so about 40 pt of letters. With less it goes
 * (the reciter is in Audio Options too).
 */
const NAME_MIN = 72;

/**
 * Before the bar is measured (its first frame), as the screens have always had it: previous / next and the timer's icon go
 * when the capsule is crowded (a recording, a timer) on anything narrower than the largest phones, and beside a recording.
 */
export function capsuleCompact({ width, crowded, recording, timing }: { width: number; crowded: boolean; recording: boolean; timing: boolean }): boolean {
  return (width < 430 && crowded) || (recording && timing);
}

export type PlayerShows = 'idle' | 'playing' | 'failed';

/**
 * What the player folds when the bar is short of room (READ-5; Majd, Dec 4 2026: "bottom right timer gets messed up when u
 * listen to a reciter or even pause it": on his Pro Max, Recite's eye and mic and the timer pushed the timer off the end).
 * What comes after the player (Recite's eye and mic, the recorder, a paused recording, the timer) never folds and is never
 * squeezed, so the timer is always whole: the player gives way, one step at a time, the first that fits.
 * - Playing or paused: 1 previous / next (a verse is tapped on the page); 2 the room either side of ▶; 3 the speed chip
 *   (speed is in Audio Options); 4 stop (❚❚ stops the sound).
 * - Failed: 1 its words (Retry says it); 2 stop.
 * - Nothing playing: 1 the reciter's name (in Audio Options).
 * `room` is inside the capsule, `trail` how wide the part after the player is drawn (0: nothing there), `speed` the speed
 * chip. `floor` folds at least that far (the screen's compact: previous / next).
 */
export function capsuleFold({ shows, room, trail, speed, floor = 0 }: { shows: PlayerShows; room: number; trail: number; speed: number; floor?: number }): number {
  const after = trail > 0 ? GAP + trail : 0;
  // Each step's controls, by width; a flexible one (a space, the words, the name) at the least it may have.
  const steps: number[][] =
    shows === 'playing'
      ? [
          [ICON_BUTTON, speed, 0, ICON_BUTTON, PLAYER_BUTTON, ICON_BUTTON, 0, ICON_BUTTON],
          [ICON_BUTTON, speed, 0, PLAYER_BUTTON, 0, ICON_BUTTON],
          [ICON_BUTTON, speed, PLAYER_BUTTON, ICON_BUTTON],
          [ICON_BUTTON, PLAYER_BUTTON, ICON_BUTTON],
          [PLAYER_BUTTON, ICON_BUTTON],
        ]
      : shows === 'failed'
        ? [
            [ICON_BUTTON, FAILED_TEXT_MIN, PLAYER_BUTTON, ICON_BUTTON],
            [ICON_BUTTON, 0, PLAYER_BUTTON, ICON_BUTTON],
            [PLAYER_BUTTON, ICON_BUTTON],
          ]
        : [
            [PLAYER_BUTTON, NAME_MIN, ICON_BUTTON],
            [PLAYER_BUTTON, 0, ICON_BUTTON],
          ];
  for (let fold = Math.min(floor, steps.length - 1); fold < steps.length; fold++) {
    const w = steps[fold];
    if (w.reduce((a, b) => a + b, 0) + GAP * (w.length - 1) + after <= room) return fold;
  }
  return steps.length - 1;
}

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
  // The bar's measures (READ-5): the room inside it, the part after the player, the speed chip. 0 until measured.
  const [fit, setFit] = useState({ room: 0, trail: 0, speed: SPEED_MIN });
  const measure = (key: 'room' | 'trail' | 'speed') => (e: LayoutChangeEvent) => {
    const { width } = e.nativeEvent.layout;
    const value = key === 'room' ? width - 2 * PAD - 2 * StyleSheet.hairlineWidth : width;
    setFit((f) => (Math.abs(f[key] - value) < 0.5 ? f : { ...f, [key]: value }));
  };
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
  const after = record || timer || trailing;
  const shows: PlayerShows = !active ? 'idle' : failed ? 'failed' : 'playing';
  // Measured: fold what the room asks for (READ-5). Unmeasured (its first frame): as the screen says.
  const measured = fit.room > 0 && (!after || fit.trail > 0);
  const floor = shows === 'playing' && compact ? 1 : 0;
  const fold = measured ? capsuleFold({ shows, room: fit.room, trail: after ? fit.trail : 0, speed: fit.speed, floor }) : floor;
  const prevNext = fold < 1;
  const spaced = fold < 2;
  const speedShown = fold < 3;
  const stopShown = shows === 'failed' ? fold < 2 : fold < 4;
  const failedText = fold < 1;
  const nameShown = fold < 1;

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
      onPress={() => {
        feelTap('light');
        (playing ? player.onPause : player.onResume)();
      }}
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
      onLayout={measure('room')}
      testID="player-capsule"
    >
      {active ? (
        <>
          {stopShown && iconBtn('stop', t('reader.player.stop'), player.onStop, 15, 'player-stop')}
          {failed ? (
            failedText ? (
              <Text
                style={[typography.caption, styles.text, { color: theme.error }]}
                numberOfLines={2}
                maxFontSizeMultiplier={1.2}
                accessibilityLiveRegion="polite"
              >
                {t('reader.player.failed')}
              </Text>
            ) : stopShown ? (
              <View style={styles.spacer} />
            ) : null
          ) : (
            <>
              {speedShown ? (
                <Pressable
                  ref={chip}
                  onPress={openSpeed}
                  onLayout={measure('speed')}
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
              ) : null}
              {spaced && <View style={styles.spacer} />}
              {prevNext && iconBtn('play-back', t('reader.player.previous'), player.onPrevious, 20, 'player-previous')}
            </>
          )}
          {playPause}
          {!failed && prevNext && iconBtn('play-forward', t('reader.player.next'), player.onNext, 20, 'player-next')}
          {!failed && spaced && <View style={styles.spacer} />}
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
          {nameShown ? (
            <Pressable
              style={styles.text}
              onPress={player.onPickReciter}
              accessibilityRole="button"
              accessibilityLabel={t('reader.player.chooseReciter', { reciter: player.voiceName })}
              testID="player-reciter"
            >
              <View style={styles.voiceRow}>
                <Text style={[typography.bodySmall, { color: theme.textPrimary, flexShrink: 1 }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                  {player.voiceName}
                </Text>
                <Ionicons name="chevron-down" size={12} color={theme.textMuted} />
              </View>
            </Pressable>
          ) : (
            <View style={styles.spacer} />
          )}
          {options}
        </>
      )}
      {after ? (
        // After the player, drawn as wide as it asks: the player folds for it (READ-5).
        <View style={styles.trail} onLayout={measure('trail')} testID="player-capsule-trail">
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          {record}
          {timer}
          {trailing}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  // At the end even once the player's spaces have folded. The capsule's full height, so what is in it is centred exactly as
  // it was as the capsule's own children (a shorter wrapper moved the mic's glyph a pixel on Android).
  trail: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', gap: GAP, flexShrink: 0, marginStart: 'auto' },
  // The recorder fills it, with its own padding.
  recorder: { flex: 1, paddingHorizontal: 0, minWidth: 0 },
  capsule: {
    height: PLAYER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: GAP,
    paddingHorizontal: PAD,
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
