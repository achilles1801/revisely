import React, { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../v2/Text';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { arabicV2, layoutV2, radiusV2, typeV2 } from '../../theme/v2';
import { Sheet } from '../v2/Sheet';
import { PillTabs } from '../v2/PillTabs';
import { PillButton } from '../v2/PillButton';
import { Tap } from '../v2/Tap';
import { QiblaBody, qiblaAsking, useQiblaView } from '../qibla/QiblaSheet';
import { DAY_TIMES, PrayerName, setPrayerAlert, TimeName, usePrayerPrefs } from '../../lib/prayer/prefs';
import { countdown, formatTime, gregorianDate, hijriDate, methodLabel, TIME_LABELS } from '../../lib/prayer/times';
import { usePrayerTimes, PrayerTimesNow } from './usePrayerTimes';
import { usePrayerLocation } from './usePrayerLocation';
import { usePrayerNotifyPermission } from './usePrayerNotifyPermission';
import { alertSummary, PrayerAlertSheet } from './PrayerAlertSheet';
import { between, currentLanguage, t } from '../../i18n';
import { forwardIcon } from '../../i18n/direction';

export type PrayerTab = 'times' | 'qibla';

/**
 * Prayer: today's times and the Qibla, one sheet with two tabs. Home's compass
 * opens it on Qibla, the next-prayer line on Times (and Settings → Prayer on
 * either). Drags down to close, as every sheet. A prayer's row opens its reminder and sound (Majd, Nov 23
 * 2026: the sound is chosen from here too), and from there its athan voice.
 */
export function PrayerSheet({
  visible,
  tab,
  onTab,
  onClose,
  onOpenCalculation,
  onOpenVoice,
}: {
  visible: boolean;
  tab: PrayerTab;
  onTab: (tab: PrayerTab) => void;
  onClose: () => void;
  /** Calculation (method, Asr, adjustments): a screen of its own. */
  onOpenCalculation: () => void;
  /** The athan voice picker for one prayer: a screen of its own (the host closes the sheet). */
  onOpenVoice?: (prayer: PrayerName) => void;
}) {
  const { user } = useApp();
  const [editing, setEditing] = useState<PrayerName | null>(null);
  const times = usePrayerTimes(user);
  const qibla = useQiblaView(visible && tab === 'qibla');
  const location = usePrayerLocation(visible && tab === 'times', times.place != null);
  const permission = usePrayerNotifyPermission();
  const timesAsking = tab === 'times' && (location.status === 'needs-permission' || location.status === 'denied');
  const asking = tab === 'qibla' ? qiblaAsking(qibla.view) : timesAsking;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('prayer.sheet.title')}
      footer={{ label: asking ? t('common.notNow') : t('common.done'), onPress: onClose, testID: 'prayer-done' }}
      testID="prayer-sheet"
    >
      {/* Scrolls above Done where the phone is shorter than the sheet (SHEET-3: on an SE, Calculation was under Done). Out
          over the sheet's gutter, so the rows have their own alone, as on board A3. */}
      <ScrollView style={styles.scroll} bounces={false} testID="prayer-scroll">
        <View style={styles.tabs}>
          <PillTabs<PrayerTab>
            options={[
              { value: 'times', label: t('prayer.sheet.times') },
              { value: 'qibla', label: t('prayer.sheet.qibla') },
            ]}
            value={tab}
            onChange={onTab}
            testID="prayer-tabs"
          />
        </View>
        {tab === 'qibla' ? (
          <QiblaBody view={qibla.view} onAllow={qibla.onAllow} onOpenSettings={qibla.onOpenSettings} onRetry={qibla.onRetry} />
        ) : times.place && times.today ? (
          <TimesBody
            times={times}
            onBell={(prayer, on) => {
              if (!on) setPrayerAlert(prayer, { on: false });
              else permission.ensure(() => setPrayerAlert(prayer, { on: true }));
            }}
            onSound={setEditing}
            onOpenCalculation={onOpenCalculation}
          />
        ) : (
          <TimesLocation status={location.status} onAllow={location.allow} onOpenSettings={location.openSettings} onRetry={location.retry} />
        )}
      </ScrollView>
      {permission.sheets}
      <PrayerAlertSheet
        prayer={visible ? editing : null}
        onClose={() => setEditing(null)}
        onVoice={(p) => {
          setEditing(null);
          onOpenVoice?.(p);
        }}
        // Asked once the sound's sheet has gone (one sheet at a time, SHEET-1); not if this one is closing too (to the
        // voice picker, which asks itself when a voice is chosen).
        onTurnOn={(p) => permission.ensure(() => setPrayerAlert(p, { on: true }), { later: true })}
        onHidden={() => permission.askHeld(visible)}
      />
    </Sheet>
  );
}

/** Today's six times, the next one picked out, and the way to the calculation. */
export function TimesBody({
  times,
  onBell,
  onSound,
  onOpenCalculation,
}: {
  times: PrayerTimesNow;
  onBell: (prayer: PrayerName, on: boolean) => void;
  /** A prayer's row: its reminder and sound. */
  onSound?: (prayer: PrayerName) => void;
  onOpenCalculation: () => void;
}) {
  const { palette } = useTheme();
  const prefs = usePrayerPrefs();
  const largeText = useWindowDimensions().fontScale > 1.35;
  const { today, next, now, current, placeLabel, settings } = times;
  if (!today) return null;
  const hijri = hijriDate(now);
  const nextName = next ? TIME_LABELS[next.name].en : null;
  const nextIn = next ? countdown(next.time.getTime() - now.getTime()) : null;
  const isNextToday = next != null && today[next.name]?.getTime() === next.time.getTime();

  return (
    <View testID="prayer-times">
      <View style={styles.head}>
        {next ? (
          <Text style={[typeV2.title, typeV2.numeral, styles.centred, { color: palette.text }]} maxFontSizeMultiplier={1.4} accessibilityRole="header" testID="prayer-headline">
            <Text style={{ color: palette.accentText }}>{nextName}</Text> {nextIn}
          </Text>
        ) : null}
        <Text style={[typeV2.meta, styles.centred, { color: palette.secondary }]} maxFontSizeMultiplier={1.4}>
          {hijri ? `${gregorianDate(now)}${between()}${hijri}` : gregorianDate(now)}
        </Text>
        {placeLabel ? (
          <View style={styles.place}>
            <Ionicons name="location-outline" size={13} color={palette.secondary} />
            <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={1.4}>
              {placeLabel}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.rows}>
        {DAY_TIMES.map((name, i) => {
          const at = today[name];
          const isNext = isNextToday && next!.name === name;
          const past = at != null && at.getTime() <= now.getTime() && name !== current;
          const alert = name === 'sunrise' ? null : prefs.alerts[name as PrayerName];
          const when = isNext ? nextIn : name === current ? t('prayer.sheet.now') : null;
          // A prayer that notifies says how ("Standard tone", "Athan · 10 min before").
          const sub = [when, alert?.on ? alertSummary(alert) : null].filter(Boolean).join(between()) || null;
          return (
            <TimeRow
              key={name}
              name={name}
              time={at ? formatTime(at) : '—'}
              sub={sub}
              highlight={isNext}
              past={past}
              bell={alert?.on}
              onSound={alert && onSound ? () => onSound(name as PrayerName) : undefined}
              onBell={name === 'sunrise' ? undefined : (on) => onBell(name as PrayerName, on)}
              separator={i < DAY_TIMES.length - 1 && !isNext && !(isNextToday && DAY_TIMES[i + 1] === next!.name)}
            />
          );
        })}
      </View>
      <Tap onPress={onOpenCalculation} style={[styles.calc, { borderTopColor: palette.separator }]} accessibilityRole="button" testID="prayer-calculation">
        <Ionicons name="options-outline" size={24} color={palette.text} />
        {/* At large text its value goes under its name, so neither is cut. The text limits are Settings' own Calculation
            row's (SET-6): React Native keeps one measurement for the same words in the same style, whatever their limits, so
            two limits would draw one of the rows at the other's height. */}
        <View style={largeText ? styles.calcStacked : styles.calcLine}>
          <Text style={[typeV2.body, styles.calcLabel, { color: palette.text }]} maxFontSizeMultiplier={1.6}>
            {t('prayer.sheet.calculation')}
          </Text>
          <Text
            style={[largeText ? typeV2.meta : [typeV2.body, styles.calcValue], { color: palette.secondary }]}
            numberOfLines={largeText ? undefined : 1}
            maxFontSizeMultiplier={1.4}
          >
            {methodLabel(settings.method, true)}
            {between()}
            {settings.madhab === 'hanafi' ? t('prayer.sheet.hanafi') : t('prayer.sheet.standard')}
          </Text>
        </View>
        <Ionicons name={forwardIcon()} size={16} color={palette.secondary} />
      </Tap>
    </View>
  );
}

function TimeRow({
  name,
  time,
  sub,
  highlight,
  past,
  bell,
  onBell,
  onSound,
  separator,
}: {
  name: TimeName;
  time: string;
  sub: string | null;
  highlight: boolean;
  past: boolean;
  bell?: boolean;
  onBell?: (on: boolean) => void;
  onSound?: () => void;
  separator: boolean;
}) {
  const { palette } = useTheme();
  const ink = highlight ? palette.subtleText : past ? palette.secondary : palette.text;
  const label = TIME_LABELS[name];
  const text = (
    <>
      <View style={styles.nameLine}>
        <Text style={[typeV2.body, styles.name, highlight && styles.bold, { color: ink }]} maxFontSizeMultiplier={1.4}>
          {label.en}
        </Text>
        {/* In Arabic the name above is already this one. */}
        {currentLanguage() === 'ar' ? null : (
          <Text style={[arabicV2(17, 1.3), styles.arabic, { color: ink }]} maxFontSizeMultiplier={1.3}>
            {label.ar}
          </Text>
        )}
      </View>
      {sub ? (
        <Text style={[typeV2.meta, { color: highlight ? palette.subtleText : palette.secondary }]} maxFontSizeMultiplier={1.4}>
          {sub}
        </Text>
      ) : null}
    </>
  );
  return (
    <View
      style={[styles.row, highlight && { backgroundColor: palette.accentSubtle, borderRadius: radiusV2.media }]}
      testID={`prayer-row-${name}`}
      accessibilityLabel={`${label.en}, ${time}${sub ? `, ${sub}` : ''}`}
    >
      {onSound ? (
        <Tap
          onPress={onSound}
          style={styles.rowText}
          accessibilityRole="button"
          accessibilityLabel={t('prayer.sheet.soundLabel', { name: label.en })}
          testID={`prayer-row-${name}-sound`}
        >
          {text}
        </Tap>
      ) : (
        <View style={styles.rowText}>{text}</View>
      )}
      <Text style={[typeV2.body, typeV2.numeral, highlight && styles.bold, { color: ink }]} maxFontSizeMultiplier={1.4}>
        {time}
      </Text>
      {onBell ? (
        <Tap
          onPress={() => onBell(!bell)}
          hitSlop={8}
          style={styles.bell}
          accessibilityRole="switch"
          accessibilityLabel={t('prayer.sheet.bell', { name: label.en })}
          accessibilityState={{ checked: !!bell }}
          testID={`prayer-bell-${name}`}
        >
          <Ionicons
            name={bell ? 'notifications-outline' : 'notifications-off-outline'}
            size={22}
            color={highlight ? palette.subtleText : bell ? palette.text : palette.secondary}
          />
        </Tap>
      ) : (
        <View style={styles.bell} />
      )}
      {separator ? <View style={[styles.separator, { backgroundColor: palette.separator }]} /> : null}
    </View>
  );
}

/** No place to work times out for yet: allow location, Settings, or try again. */
function TimesLocation({
  status,
  onAllow,
  onOpenSettings,
  onRetry,
}: {
  status: string;
  onAllow: () => void;
  onOpenSettings: () => void;
  onRetry: () => void;
}) {
  const { palette } = useTheme();
  const title = (text: string) => (
    <Text style={[typeV2.barTitle, styles.centred, { color: palette.text }]} accessibilityRole="header" maxFontSizeMultiplier={1.4}>
      {text}
    </Text>
  );
  const body = (text: string) => (
    <Text style={[typeV2.body, styles.centred, styles.body, { color: palette.secondary }]} maxFontSizeMultiplier={1.4}>
      {text}
    </Text>
  );
  let content: React.ReactNode = null;
  let action: React.ReactNode = null;
  switch (status) {
    case 'needs-permission':
      content = (
        <>
          {title(t('prayer.sheet.permission.title'))}
          {body(t('prayer.sheet.permission.body'))}
        </>
      );
      action = <PillButton title={t('prayer.sheet.permission.allow')} size="lg" onPress={onAllow} testID="prayer-allow-location" />;
      break;
    case 'denied':
      content = (
        <>
          {title(t('prayer.sheet.denied.title'))}
          {body(t('prayer.sheet.denied.body'))}
        </>
      );
      action = <PillButton title={t('common.openSettings')} size="lg" onPress={onOpenSettings} />;
      break;
    case 'no-location':
      content = (
        <>
          {title(t('prayer.sheet.noLocation.title'))}
          {body(t('prayer.sheet.noLocation.body'))}
        </>
      );
      action = <PillButton title={t('common.tryAgain')} variant="outline" size="lg" onPress={onRetry} />;
      break;
    default:
      content = title(t('prayer.sheet.locating'));
  }
  return (
    <View style={styles.locate} testID={`prayer-location-${status}`}>
      {content}
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { marginHorizontal: -layoutV2.gutter, flexGrow: 0, flexShrink: 1 },
  tabs: { paddingHorizontal: layoutV2.gutter, paddingTop: 4, paddingBottom: 8 },
  head: { alignItems: 'center', paddingHorizontal: layoutV2.gutter, paddingTop: 8, paddingBottom: 12, gap: 2 },
  centred: { textAlign: 'center' },
  place: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  // As on board A3: the next prayer's band at the gutter, its words 12 inside it, the lines between them as far in.
  rows: { paddingHorizontal: layoutV2.gutter },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 8, paddingLeft: 12, paddingRight: 4 },
  rowText: { flex: 1, minWidth: 0 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontSize: 17, lineHeight: 22 },
  bold: { fontWeight: '600' },
  arabic: { marginTop: -4 },
  bell: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center', marginLeft: 6 },
  separator: { position: 'absolute', left: 12, right: 12, bottom: 0, height: StyleSheet.hairlineWidth },
  calc: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    minHeight: 52,
    marginTop: 10,
    marginHorizontal: layoutV2.gutter,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  calcLine: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 16 },
  calcStacked: { flex: 1, paddingVertical: 8 },
  calcLabel: { flexShrink: 0 },
  calcValue: { flex: 1, textAlign: 'right' },
  locate: { alignItems: 'center', paddingHorizontal: layoutV2.gutter, paddingVertical: 28, gap: 6 },
  body: { maxWidth: 330 },
  action: { marginTop: 18, alignSelf: 'stretch' },
});
