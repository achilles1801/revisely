import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../v2/Text';
import { wordsStart } from '../../i18n/direction';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { journalFirstDay } from '../../lib/journal';
import { useTheme } from '../../context/ThemeContext';
import { knownChart, passagePagesOf, plannedOf, recencyLine, tableRows } from '../../lib/revo/charts';
import { dayFacts, passageFacts, passagePreview, prepare, type FactSources } from '../../lib/revo/facts';
import { screenButton } from '../../lib/revo/screens';
import { smartTrackingOn } from '../../lib/smartTracking';
import type { RevoAction, RevoVisual } from '../../lib/revo/types';
import { draftRows, type ScheduleDraft } from '../../lib/revo/scheduleDraft';
import { partlyMemorizedAyahs, revisablePages } from '../../lib/memorizedAyahs';
import { getRevisionDateForUser } from '../../lib/fajrBoundary';
import { PillButton } from '../v2/PillButton';
import { DailyPagesChart } from './charts/DailyPagesChart';
import { JuzMapChart } from './charts/JuzMapChart';
import { MemorizedChart } from './charts/MemorizedChart';
import { PageRatingsChart } from './charts/PageRatingsChart';
import { TableChart } from './charts/TableChart';
import { TimelineChart } from './charts/TimelineChart';
import { WeeksChart } from './charts/WeeksChart';
import { t } from '../../i18n';

/** Where a chart's panel can take the user (RevoChat wires them; RevoHost closes Revo first). */
export interface ChartHandlers {
  onOpenDay?: (day: string) => void;
  onOpenPage?: (page: number) => void;
  /** Puts these pages first in tomorrow's revision (as a reviseFirst plan does). */
  onReviseFirst?: (pages: number[]) => Promise<void>;
}

/**
 * A chart Revo asked for, drawn from this account's own data (lib/revo/charts), flat on the sheet
 * like an Insights section. Each answers a touch: a tap (or a slide along the bars) picks a mark,
 * and a panel under it leads on. A kind this app doesn't know draws nothing.
 */
export function ChartCard({ chart, day, sources, ...handlers }: { chart: RevoVisual; day: string; sources?: () => FactSources | null } & ChartHandlers) {
  const { logs, pages, user } = useApp();
  // Ratings mean something only with Smart Tracking on; off, the charts show recency (REVO-36).
  const smart = smartTrackingOn(user);
  // The juz map's pages never revised count from the account's first day at the earliest (ACT-25).
  const firstDay = useMemo(() => journalFirstDay(user, logs), [user, logs]);
  // What the plan had for each day, and a day's facts, as Revo's attachments read them.
  const reads = useMemo(() => {
    const src = sources?.() ?? null;
    if (!src) return null;
    const prepared = prepare(src);
    return {
      planned: plannedOf(src),
      facts: (d: string) => dayFacts(d, prepared),
      planPages: (d: string) => (d === src.snapshot.day ? src.snapshot.pages : prepared.scheduled(d)),
      preview: (pages: number[]) => {
        if (pages.length === 0) return null;
        const f = passageFacts(pages, prepared);
        return smart ? passagePreview(f) : recencyLine(f);
      },
      passage: (pages: number[], name: string) => passageFacts(pages, prepared, name),
    };
  }, [sources, smart]);
  // A page a surah shares is its only by its own memorized ayahs there (MEM-24).
  const partial = useMemo(() => partlyMemorizedAyahs(pages), [pages]);
  const passage = useMemo(() => (chart.kind === 'timeline' && knownChart(chart) ? passagePagesOf(chart, partial) : []), [chart, partial]);
  const rows = useMemo(() => (chart.kind === 'table' && knownChart(chart) && reads ? tableRows(chart, reads.passage, partial) : null), [chart, reads, partial]);
  if (!knownChart(chart)) return null;
  if (chart.kind === 'memorized') {
    return <MemorizedChart title={chart.title} months={chart.months} today={day} onOpenDay={handlers.onOpenDay} />;
  }
  if (chart.kind === 'juzMap') {
    return (
      <JuzMapChart
        title={chart.title}
        today={day}
        logs={logs}
        userPages={pages}
        preview={reads?.preview}
        smart={smart}
        firstDay={firstDay}
        onReviseFirst={handlers.onReviseFirst}
        onOpenPage={handlers.onOpenPage}
      />
    );
  }
  if (chart.kind === 'timeline') {
    return <TimelineChart title={chart.title} passage={passage} days={chart.days} today={day} logs={logs} smart={smart} onOpenDay={handlers.onOpenDay} />;
  }
  if (chart.kind === 'table') {
    // Its figures are what Revo's attachments say for each row: without the account's facts, no table.
    if (!rows) return null;
    return (
      <TableChart
        title={chart.title}
        rows={rows}
        columns={chart.columns}
        byJuz={chart.juz != null}
        smart={smart}
        userPages={pages}
        onReviseFirst={handlers.onReviseFirst}
        onOpenPage={handlers.onOpenPage}
      />
    );
  }
  if (chart.kind === 'weeks') {
    return <WeeksChart title={chart.title} weeks={chart.weeks} today={day} logs={logs} facts={reads?.facts} planned={reads?.planned} onOpenDay={handlers.onOpenDay} />;
  }
  if (chart.kind === 'pageRatings') {
    // Ratings over time: nothing to show without Smart Tracking (REVO-36).
    if (!smart) return null;
    return <PageRatingsChart title={chart.title} pages={chart.pages} today={day} logs={logs} userPages={pages} onReviseFirst={handlers.onReviseFirst} onOpenPage={handlers.onOpenPage} />;
  }
  return (
    <DailyPagesChart
      title={chart.title}
      days={chart.days}
      today={day}
      logs={logs}
      planned={reads?.planned}
      facts={reads?.facts}
      planPages={reads?.planPages}
      smart={smart}
      onOpenDay={handlers.onOpenDay}
    />
  );
}

/** The card's button: for a screen, what it opens (lib/revo/screens). */
const actionButton = (a: RevoAction) => (a.kind === 'openScreen' ? screenButton(a.screen) : t(`revo.card.${a.kind}`));

const ACTION_ICON: Record<RevoAction['kind'], keyof typeof Ionicons.glyphMap> = {
  reviseFirst: 'calendar-outline',
  draftSchedule: 'calendar-outline',
  openPage: 'book-outline',
  startRevision: 'play-circle-outline',
  openScreen: 'arrow-forward-circle-outline',
};

/** The one thing Revo suggests: nothing changes until the user taps it. */
export function PlanCard({
  action,
  state,
  onDo,
  onDismiss,
  testID = 'revo-plan',
}: {
  action: RevoAction;
  state?: 'added' | 'dismissed';
  onDo: () => void;
  /** Absent for a card that only opens a place (REVO-50's second card): its button alone, no Not now. */
  onDismiss?: () => void;
  testID?: string;
}) {
  const { palette } = useTheme();
  return (
    <View style={[styles.plan, { borderColor: palette.outline }]} testID={testID}>
      <View style={styles.planHead}>
        <Ionicons name={ACTION_ICON[action.kind]} size={22} color={palette.text} />
        <Text style={[styles.planTitle, action.kind === 'draftSchedule' ? null : wordsStart(action.title), { color: palette.text }]} maxFontSizeMultiplier={1.3}>
          {/* A drafted schedule is always "A new schedule" (REVO-43, the board); its detail says what changes. */}
          {action.kind === 'draftSchedule' ? t('revo.card.newSchedule') : action.title}
        </Text>
      </View>
      {action.detail ? (
        <Text style={[styles.planDetail, wordsStart(action.detail), { color: palette.secondary }]} maxFontSizeMultiplier={1.4}>
          {action.detail}
        </Text>
      ) : null}
      {action.kind === 'draftSchedule' ? <DraftRows draft={action} /> : null}
      {state === 'added' ? (
        <View style={styles.planDone} testID="revo-plan-added">
          <Ionicons name="checkmark-circle" size={18} color={palette.doneText} />
          <Text style={[styles.planDetail, { color: palette.text }]}>
            {action.kind === 'reviseFirst' ? t('revo.card.added') : t('common.done')}
          </Text>
        </View>
      ) : state === 'dismissed' ? null : (
        <View style={styles.planButtons}>
          <PillButton title={actionButton(action)} onPress={onDo} size="sm" testID="revo-plan-do" style={styles.planPrimary} />
          {onDismiss ? <PillButton title={t('common.notNow')} onPress={onDismiss} size="sm" variant="outline" testID="revo-plan-not-now" /> : null}
        </View>
      )}
    </View>
  );
}

/**
 * What a drafted schedule changes (REVO-43): how much a day, how often each page comes round and rest days, now (struck
 * through) and with the draft, worked out on the phone from the account's own pages, whatever Revo's words said.
 */
function DraftRows({ draft }: { draft: ScheduleDraft }) {
  const { palette } = useTheme();
  const { user, pages } = useApp();
  const rows = useMemo(
    () => (user ? draftRows(user, revisablePages(pages ?? []), getRevisionDateForUser(user), draft) : []),
    [user, pages, draft],
  );
  if (rows.length === 0) return null;
  return (
    <View style={styles.rows} testID="revo-draft-rows">
      {rows.map((r) => (
        <View key={r.label} style={[styles.row, { borderTopColor: palette.separator }]} accessible accessibilityLabel={t('revo.card.rowLabel', { label: r.label, now: r.now, draft: r.draft })}>
          <Text style={[styles.rowCell, { color: palette.secondary }]} maxFontSizeMultiplier={1.4}>
            {r.label}
          </Text>
          <Text style={[styles.rowCell, styles.struck, { color: palette.secondary }]} maxFontSizeMultiplier={1.4}>
            {r.now}
          </Text>
          <Text style={[styles.rowCell, styles.rowNew, { color: palette.text }]} maxFontSizeMultiplier={1.4}>
            {r.draft}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { marginTop: 6 },
  row: { flexDirection: 'row', gap: 8, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  rowCell: { flex: 1, fontSize: 14, lineHeight: 19 },
  struck: { textDecorationLine: 'line-through' },
  rowNew: { fontWeight: '600' },
  plan: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 6 },
  planHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  planTitle: { fontSize: 17, fontWeight: '600', flexShrink: 1 },
  planDetail: { fontSize: 14, lineHeight: 19 },
  planButtons: { flexDirection: 'row', gap: 10, marginTop: 8 },
  planPrimary: { minHeight: 34 },
  planDone: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
});
