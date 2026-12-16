import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "../v2/Text";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import {
  deleteRecording,
  listRecordings,
  pageAt,
  RecordingKind,
  RecordingMeta,
} from "../../lib/recordings";
import { formatRecordingTime, recordingPages, recordingPlace, type RecordingPage } from "../../lib/recordingFormat";
import { logger } from "../../lib/logger";
import { useKeepScreenOn } from "../../hooks/useKeepScreenOn";
import { useRecordingPlayback } from "../../hooks/useRecordingPlayback";
import { useHaptics } from "../../design/haptics";
import { playedFraction } from "../../lib/waveform";
import { pageChipNames, spokenText } from "../../lib/passages";
import { layoutV2, typeV2 } from "../../theme/v2";
import { Tap } from "../v2/Tap";
import { ActionSheet } from "../v2/ActionSheet";
import { AudioWaveform } from "../v2/AudioWaveform";
import { HoldRow } from "../v2/SwipeRow";
import { between, formatTime, t } from '../../i18n';
import { forwardIcon } from '../../i18n/direction';

interface RecordingsListProps {
  day: string;
  kind?: RecordingKind;
  onChanged?: () => void;
  /** Shown above the list, only when there are recordings. */
  header?: React.ReactNode;
  /** Bump to reload (e.g. after the screen deleted a session's recordings). */
  reloadKey?: number;
  /** A recording to highlight (just saved). */
  highlightId?: string;
  /** "›": Listen back, the recording over its pages, from the start. */
  onOpen?: (recording: RecordingMeta) => void;
  /** Shown when the day has none; null shows nothing (inside a block, where the block says so). */
  emptyText?: string | null;
  /**
   * `block`: inside an Activity day block (mock d1, gap audit §4): the bubble across the column with no
   * name line, no gutter and no "›" (Listen back is in its hold menu), the place it covers with the time on
   * its right, then its pages' chips. `list` (the default): the day's own list, as before.
   */
  variant?: "list" | "block";
  /** Only the recordings this keeps (a day's Read block leaves out recitation takes, which have a block of their own). */
  only?: (recording: RecordingMeta) => boolean;
}

const KIND_LABEL: Record<RecordingKind, string> = {
  get revision() {
    return t('recordings.kind.revision');
  },
  get reading() {
    return t('recordings.kind.reading');
  },
};

/**
 * A day's recordings as voice bubbles (Variant B): the name and time of day,
 * then a rounded bubble with play / pause, the voice bars (tap or drag to
 * seek) and the time, with "›" beside it to Listen back (the recording over its
 * pages); under it, one line, the place it covers, page first, then with two or
 * more pages a chip for each, page first in page order: a tap plays from that page
 * and the page playing is filled (REC-4). One chip a page, however often it was
 * turned back to (Majd, Dec 7 2026: a chip a turn read as a wall of repeating page
 * numbers; "keep the chips ... and instead fix the turning pages back and forth
 * bug"). A long press on a recording opens its menu (Delete). None: one quiet line.
 */
export function RecordingsList({
  day,
  kind,
  onChanged,
  header,
  reloadKey,
  highlightId,
  onOpen,  emptyText,
  variant = "list",
  only,
}: RecordingsListProps) {
  const block = variant === "block";
  const onlyRef = useRef(only);
  onlyRef.current = only;
  const { palette } = useTheme();
  const haptics = useHaptics();
  const [items, setItems] = useState<RecordingMeta[]>([]);
  // Listed at least once ("none" is said only then).
  const [loaded, setLoaded] = useState(false);
  // The recording whose menu (a long press) is open.
  const [menuFor, setMenuFor] = useState<RecordingMeta | null>(null);
  const {
    playingId,
    paused,
    position,
    downloadingId,
    play,
    togglePause,
    stop: stopPlayback,
  } = useRecordingPlayback({
    onDownloaded: (local) =>
      setItems((list) => list.map((x) => (x.id === local.id ? local : x))),
  });

  const load = useCallback(() => {
    listRecordings()
      .then((all) => {
        setItems(
          all.filter((r) => r.day === day && (!kind || r.kind === kind) && (!onlyRef.current || onlyRef.current(r))),
        );
        setLoaded(true);
      })
      .catch((err) => logger.warn("Could not list recordings", err));
  }, [day, kind]);

  // Load on focus (the screen stays mounted; leaving it pauses playback, in
  // useRecordingPlayback).
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => {
    if (reloadKey != null) load();
  }, [reloadKey, load]);

  const confirmDelete = (r: RecordingMeta) => {
    Alert.alert(
      t('recordings.list.deleteTitle'),
      r.backedUp ? t('recordings.list.deleteBackedUp') : t('recordings.list.deleteLocal'),
      [
        { text: t('common.cancel'), style: "cancel" },
        {
          text: t('common.delete'),
          style: "destructive",
          onPress: async () => {
            haptics.warning();
            if (playingId === r.id) stopPlayback();
            await deleteRecording(r.id);
            load();
            onChanged?.();
          },
        },
      ],
    );
  };

  // Listening back without touching the screen: don't let it lock.
  useKeepScreenOn(playingId != null && !paused);

  // A recording's pages as chips (REC-4), with two or more: a tap plays from that page, the page playing is filled.
  const pageChips = (r: RecordingMeta, pages: RecordingPage[], currentPage: number | null) => {
    if (pages.length < 2) return null;
    const names = pageChipNames(pages.map((p) => p.page));
    return (
      <View style={styles.chips} testID={`recording-pages-${r.id}`}>
        {pages.map((p) => {
          const current = currentPage === p.page;
          return (
            <Tap
              key={p.page}
              onPress={() => play(r, p.atMs)}
              style={[
                styles.chip,
                current
                  ? { backgroundColor: palette.text, borderColor: palette.text }
                  : { backgroundColor: palette.fill, borderColor: palette.separator },
              ]}
              accessibilityRole="button"
              accessibilityLabel={t('recordings.list.playFrom', { place: spokenText(names.get(p.page)?.full ?? '') })}
              accessibilityState={{ selected: current }}
              testID={`recording-page-${r.id}-${p.page}`}
            >
              <Text
                style={[styles.chipText, typeV2.numeral, { color: current ? palette.bg : palette.secondary }]}
                maxFontSizeMultiplier={1.4}
                testID={`recording-page-name-${r.id}-${p.page}`}
              >
                {names.get(p.page)?.name}
              </Text>
            </Tap>
          );
        })}
      </View>
    );
  };

  if (items.length === 0) {
    if (!loaded || emptyText === null) return null;
    return (
      <>
        {header ? <View style={styles.gutter}>{header}</View> : null}
        <Text
          style={[
            typeV2.body,
            styles.gutter,
            styles.none,
            { color: palette.secondary },
          ]}
          testID="recordings-none"
        >
          {emptyText ?? t('recordings.list.none')}
        </Text>
      </>
    );
  }
  return (
    <>
      {header ? <View style={styles.gutter}>{header}</View> : null}
      {items.map((r) => {
        const active = playingId === r.id;
        const playing = active && !paused;
        const downloading = downloadingId === r.id;
        const at = active ? position : 0;
        const pages = recordingPages(r.pageMarks, r.durationMs);
        const place = recordingPlace(pages);
        const currentPage = active ? pageAt(r.pageMarks, position) : null;
        const time = formatTime(new Date(r.createdAt));
        const allLocal = r.segments.every((sg) => sg.local);
        const highlighted = r.id === highlightId;
        const name = KIND_LABEL[r.kind];
        return (
          // A hold opens its menu (Listen back, Delete); there is no swipe to delete (Majd, Nov 8 2026).
          <HoldRow
            key={r.id}
            accessible={false}
            onHold={() => setMenuFor(r)}
            testID={`recording-${r.id}`}
          >
            <View style={block ? styles.blockRow : styles.row}>
              {block ? null : (
              <View
                style={styles.head}
                accessible
                accessibilityRole="header"
                accessibilityLabel={t(
                  r.backedUp ? (allLocal ? 'recordings.list.labelBackedUp' : 'recordings.list.labelInBackup') : 'recordings.list.label',
                  { kind: name, time },
                )}
                accessibilityActions={[
                  { name: "delete", label: t('recordings.list.deleteRecording') },
                ]}
                onAccessibilityAction={(e) => {
                  if (e.nativeEvent.actionName === "delete") confirmDelete(r);
                }}
              >
                <Text
                  style={[typeV2.name, { color: palette.text }]}
                  maxFontSizeMultiplier={1.4}
                >
                  {name}
                </Text>
                <Text
                  style={[typeV2.meta, { color: palette.secondary }]}
                  maxFontSizeMultiplier={1.4}
                >
                  {time}
                </Text>
                {r.backedUp ? (
                  <Ionicons
                    name={
                      allLocal ? "cloud-done-outline" : "cloud-download-outline"
                    }
                    size={13}
                    color={palette.secondary}
                    testID={`recording-cloud-${r.id}`}
                  />
                ) : null}
              </View>
              )}
              <View style={block ? styles.blockLine : styles.line}>
                <View
                  accessible={block ? false : undefined}
                  accessibilityLabel={block ? t('recordings.list.label', { kind: name, time }) : undefined}
                  style={[
                    styles.bubble,
                    block && styles.blockBubble,
                    { backgroundColor: palette.bubble },
                    highlighted && {
                      borderWidth: 1.5,
                      borderColor: palette.text,
                    },
                  ]}
                  testID={
                    highlighted
                      ? "highlighted-recording"
                      : `recording-bubble-${r.id}`
                  }
                >
                  <Tap
                    onPress={() => togglePause(r)}
                    style={[styles.play, { backgroundColor: palette.text }]}
                    accessibilityRole="button"
                    accessibilityLabel={
                      downloading
                        ? t('recordings.list.downloading')
                        : playing
                          ? t('recordings.list.pause')
                          : t('recordings.list.play')
                    }
                    // In a block there is no header row: VoiceOver finds Delete on the play button.
                    accessibilityActions={block ? [{ name: "delete", label: t('recordings.list.deleteRecording') }] : undefined}
                    onAccessibilityAction={
                      block
                        ? (e) => {
                            if (e.nativeEvent.actionName === "delete") confirmDelete(r);
                          }
                        : undefined
                    }
                    testID={`recording-play-${r.id}`}
                  >
                    {downloading ? (
                      <ActivityIndicator size="small" color={palette.bg} />
                    ) : (
                      <Ionicons
                        name={playing ? "pause" : "play"}
                        size={16}
                        color={palette.bg}
                        style={playing ? undefined : styles.playGlyph}
                        testID={`recording-play-icon-${r.id}`}
                      />
                    )}
                  </Tap>
                  <View style={styles.wave}>
                    <AudioWaveform
                      segments={r.segments}
                      active={active}
                      progress={playedFraction(at, r.durationMs)}
                      onSeek={(f) => play(r, Math.round(f * r.durationMs))}
                      height={24}
                      valueText={t('recordings.list.position', { at: formatRecordingTime(at), total: formatRecordingTime(r.durationMs) })}
                      testID={`recording-waveform-${r.id}`}
                    />
                  </View>
                  <Text
                    style={[
                      styles.time,
                      typeV2.numeral,
                      active
                        ? { color: palette.text, fontWeight: "600" }
                        : { color: palette.secondary },
                    ]}
                    maxFontSizeMultiplier={1.3}
                    testID={`recording-time-${r.id}`}
                  >
                    {formatRecordingTime(active ? position : r.durationMs)}
                  </Text>
                </View>
                {onOpen && !block ? (
                  <Tap
                    onPress={() => {
                      stopPlayback();
                      onOpen(r);
                    }}
                    hitSlop={{ top: 4, bottom: 4, left: 4, right: 8 }}
                    style={styles.open}
                    accessibilityRole="button"
                    accessibilityLabel={t('recordings.list.listenBack')}
                    testID={`recording-open-${r.id}`}
                  >
                    <Ionicons
                      name={forwardIcon()}
                      size={18}
                      color={palette.secondary}
                    />
                  </Tap>
                ) : null}
              </View>
              {!allLocal ? (
                <Text
                  style={[
                    typeV2.meta,
                    styles.note,
                    { color: palette.secondary },
                  ]}
                  maxFontSizeMultiplier={1.4}
                >
                  {t('recordings.list.inBackup')}
                </Text>
              ) : null}
              {block ? (
                <View style={styles.blockFoot}>
                  <View style={styles.blockPlace}>
                    {place ? (
                      <Text
                        style={[typeV2.meta, { color: palette.secondary }]}
                        maxFontSizeMultiplier={1.4}
                        accessibilityLabel={spokenText(place)}
                        testID={`recording-place-${r.id}`}
                      >
                        {place}
                      </Text>
                    ) : null}
                  </View>
                  <Text
                    style={[typeV2.meta, typeV2.numeral, { color: palette.secondary }]}
                    maxFontSizeMultiplier={1.4}
                    testID={`recording-when-${r.id}`}
                  >
                    {time}
                  </Text>
                </View>
              ) : place ? (
                <Text
                  style={[typeV2.meta, styles.place, { color: palette.secondary }]}
                  maxFontSizeMultiplier={1.4}
                  accessibilityLabel={spokenText(place)}
                  testID={`recording-place-${r.id}`}
                >
                  {place}
                </Text>
              ) : null}
              {pageChips(r, pages, currentPage)}
            </View>
          </HoldRow>
        );
      })}
      <ActionSheet
        visible={menuFor != null}
        onClose={() => setMenuFor(null)}
        title={t('recordings.list.menuTitle')}
        message={
          menuFor
            ? `${KIND_LABEL[menuFor.kind]}${between()}${formatRecordingTime(menuFor.durationMs)}`
            : undefined
        }
        actions={
          menuFor
            ? [
                ...(block && onOpen
                  ? [
                      {
                        key: "listen",
                        label: t('recordings.list.listenBack'),
                        icon: "headset-outline" as const,
                        onPress: () => {
                          stopPlayback();
                          onOpen(menuFor);
                        },
                      },
                    ]
                  : []),
                {
                  key: "delete",
                  label: t('recordings.list.deleteRecording'),
                  icon: "trash-outline",
                  destructive: true,
                  onPress: () => confirmDelete(menuFor),
                },
              ]
            : []
        }
        testID="recording-menu"
      />
    </>
  );
}

const PLAY = 36;

const styles = StyleSheet.create({
  gutter: { paddingHorizontal: layoutV2.gutter },
  none: { paddingVertical: layoutV2.nestedPad },
  row: {
    paddingTop: 12,
    paddingHorizontal: layoutV2.gutter,
    paddingBottom: 10,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  line: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 },
  // The voice bubble: fully rounded, no outline (bubble is firmer than fill).
  bubble: {
    flex: 1,
    maxWidth: 360,
    minHeight: 48,
    borderRadius: 24,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 6,
    paddingRight: 14,
  },
  play: {
    width: PLAY,
    height: PLAY,
    borderRadius: PLAY / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  // The play triangle looks centred a point to the right.
  playGlyph: { marginLeft: 2 },
  wave: { flex: 1, minWidth: 0 },
  time: { fontSize: 13, lineHeight: 18, minWidth: 38, textAlign: "right" },
  open: {
    width: 18,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  note: { marginTop: 6 },
  // The place the recording covers, one line under the bubble (REC-4).
  place: { marginTop: 8 },
  // Its pages, a chip each, under that line (REC-4).
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  chip: {
    minHeight: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: "center",
  },
  chipText: { fontSize: 13, lineHeight: 17 },
  // The block variant (Activity's day, gap audit §4): no gutter, the bubble across the column,
  // the place 8 below it with the time on its right (the time alone at the end when it has no pages), then the chips.
  blockRow: {},
  blockLine: { flexDirection: "row", alignItems: "center" },
  blockBubble: { maxWidth: undefined },
  blockFoot: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 8 },
  blockPlace: { flex: 1, minWidth: 0 },
});
