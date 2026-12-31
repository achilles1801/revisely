import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Text } from '../../components/v2/Text';
// Pads on Android too (React Native's own is a plain View there: the top bar sat under the clock).
import { SafeAreaView } from '../../components/SafeAreaView';
import Animated, { useAnimatedRef, useScrollOffset, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { usePreventRemove, useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BottomSheetModal, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import type { HomeStackParamList } from '../../navigation/MainNavigator';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import { spacing } from '../../theme/spacing';
import {
  buildDefaultPlanDays,
  buildJuzCycleDays,
  buildWeakestFirstPlanDays,
} from '../../lib/algorithm';
import { createCustomPlanFromDraft } from '../../lib/schedulePlans';
import { userWithNewSchedule } from '../../lib/planChange';
import { alsoTomorrow, comesUpIn, todayHoldsOtherPages, tomorrowCount, waitingPastTomorrow } from '../../lib/addedToPlan';
import {
  AddedToPlan,
  defaultStartPage,
  effectiveDailyPages,
  addPagesToPlan,
  insertDay,
  moveDay,
  pagesOutsidePlan,
  PlanDirection,
  planStats,
  removeDay,
} from '../../lib/planBuilder';
import { liveScheduleDays, scheduleAmount } from '../../lib/scheduleSummary';
import { useRevoFootprint } from '../../lib/revo/presence';
import { draftScheduleDays, validDraft, type ScheduleDraft } from '../../lib/revo/scheduleDraft';
import { devAreaOn } from '../../lib/release/devFeatures';
import { pageCountLabel, summarizeDay, unbroken } from '../../lib/planDisplay';
import { CustomPlan, SavedPlan, User } from '../../types';
import { GroupedRow, GroupedSection } from '../../components/plan/Grouped';
import { CHROME_SCALE } from '../../components/v2/NameValue';
import { PlanSheet } from '../../components/plan/PlanSheet';
import { InlineStepper } from '../../components/plan/InlineStepper';
import { DAY_ROW_INSET } from '../../components/plan/DayRow';
import { ReorderableDayList, ScrollLink } from '../../components/plan/ReorderableDayList';
import { SavedPlansSheet } from '../../components/plan/SavedPlansSheet';
import { UndoToast } from '../../components/revision/UndoToast';
import { HelpButton } from '../../components/help/HelpButton';
import { HelpToast } from '../../components/help/HelpToast';
import { useHelpButtons } from '../../components/help/useHelpButtons';
import {
  PlanBuilderHandle,
  PlanBuilderSheet,
} from '../../components/plan/PlanBuilderSheet';
import { Toggle, TopBar } from '../../components/v2/TopBar';
import { PillButton } from '../../components/v2/PillButton';
import { PillTabs } from '../../components/v2/PillTabs';
import { ActionSheet } from '../../components/v2/ActionSheet';
import { useHaptics } from '../../design/haptics';
import { layoutV2, radiusV2, typeV2 } from '../../theme/v2';
import { getRevisionDateForUser } from '../../lib/fajrBoundary';
import { partlyMemorizedAyahs, revisablePages } from '../../lib/memorizedAyahs';
import { describePagesToRevise } from '../../lib/passages';
import { sittingsEnabled } from '../../lib/sitting';
import { between, formatDate, t } from '../../i18n';

type NavigationProp = NativeStackNavigationProp<HomeStackParamList, 'PlanEdit'>;
type RouteProps = RouteProp<HomeStackParamList, 'PlanEdit'>;
type QuotaMode = 'pages' | 'juz';

/** Past about two weeks, pages tend to need more reinforcement. */
const LONG_CYCLE_DAYS = 14;
/** Days shown before "Show All". */
const COLLAPSED_DAYS = 7;

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.round(Math.random() * 1e9).toString(36)}`;
}

function sameDays(a: number[][], b: number[][]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].length !== b[i].length) return false;
    for (let j = 0; j < a[i].length; j++) if (a[i][j] !== b[i][j]) return false;
  }
  return true;
}

export default function PlanEditScreen() {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProps>();
  const { palette } = useTheme();
  // Outcomes only (a save, a load).
  const haptics = useHaptics();
  const { user, pages, logs, saveUser } = useApp();
  const helpShown = useHelpButtons().shown;
  // "Today" in the editor is the revision day (it starts at fajr when that is
  // on). It is fixed once the account is loaded: the draft is rotated to that
  // day, so it must not move while the editor is open. Read before the account
  // loads, it would be the calendar day and stay so for the whole visit.
  const [revisionDate, setRevisionDate] = useState(() => getRevisionDateForUser(user));
  const [dateFixed, setDateFixed] = useState(() => user != null);
  useEffect(() => {
    if (dateFixed || !user) return;
    setRevisionDate(getRevisionDateForUser(user));
    setDateFixed(true);
  }, [user, dateFixed]);

  const builderRef = useRef<PlanBuilderHandle>(null);
  const quotaSheetRef = useRef<BottomSheetModal>(null);
  const saveNameSheetRef = useRef<BottomSheetModal>(null);
  const savedSheetRef = useRef<BottomSheetModal>(null);
  const nameInputRef = useRef<React.ComponentRef<typeof BottomSheetTextInput>>(null);
  const leavingRef = useRef(false);

  const smartTrackingEnabled = user?.smartTrackingEnabled ?? false;

  // Memorized and partly memorized pages: both are revised (MEM-4).
  const memorizedPages = useMemo(() => revisablePages(pages), [pages]);
  const memorizedNumbers = useMemo(
    () => memorizedPages.map((p) => p.pageNumber).sort((a, b) => a - b),
    [memorizedPages],
  );

  // What's live right now, rotated so index 0 is today (the editor re-anchors
  // the cycle to today on save). Settings → Revision's Schedule row reads the same days (lib/scheduleSummary).
  const initialState = useMemo(
    () => (user ? liveScheduleDays(user, memorizedPages, revisionDate) : { days: [], direction: 'forward' as PlanDirection }),
    [user, memorizedPages, revisionDate],
  );

  const [days, setDays] = useState<number[][]>(initialState.days);
  const [direction, setDirection] = useState<PlanDirection>(initialState.direction);
  // The plan's name (SCHED-7): the live plan's, a loaded saved plan's or the one given with
  // "Save current plan…"; none for a plan made with "Create new plan".
  const [planName, setPlanName] = useState<string | undefined>(user?.customPlan?.name);
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState(false);
  // A day lifted for dragging: the page stops scrolling by touch (the list
  // scrolls it near the edges instead).
  const [dragging, setDragging] = useState(false);
  // The day just deleted, until Undo or the toast goes.
  const [removed, setRemoved] = useState<{ index: number; pages: number[]; seq: number } | null>(null);
  // A plan built or loaded here (not an edit of the one shown): saving it
  // switches today to it, even where its first day matches today's.
  const [newPlan, setNewPlan] = useState(false);
  const insets = useSafeAreaInsets();
  // Revo's button sits in a bottom corner here (REVO-25): the list's end scrolls clear of it.
  const revoFootprint = useRevoFootprint();
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollOffset = useScrollOffset(scrollRef);
  const contentHeight = useSharedValue(0);
  const scrollLink = useMemo<ScrollLink>(
    () => ({ ref: scrollRef, offset: scrollOffset, contentHeight }),
    [scrollRef, scrollOffset, contentHeight],
  );
  const [nameDraft, setNameDraft] = useState('');
  const [tempMode, setTempMode] = useState<QuotaMode>(user?.scheduleMode ?? 'pages');
  const [tempCapacity, setTempCapacity] = useState(user?.dailyPageCapacity ?? 20);
  const [tempJuzCount, setTempJuzCount] = useState(user?.dailyJuzCount ?? 1);
  // "Not in your plan" (MEM-6): its Add's choices.
  const [notInPlanOpen, setNotInPlanOpen] = useState(false);

  const savedPlans = useMemo(
    () => [...(user?.savedPlans ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [user?.savedPlans],
  );

  // Merge an edited day coming back from PlanDayEdit.
  useEffect(() => {
    const edited = route.params?.editedDay;
    if (!edited) return;
    setDays((prev) => prev.map((d, i) => (i === edited.index ? [...edited.pages] : [...d])));
    navigation.setParams({ editedDay: undefined });
  }, [route.params?.editedDay, navigation]);

  const liveName = user?.customPlan?.name;
  const isDirty = useMemo(
    () =>
      direction !== initialState.direction ||
      !sameDays(days, initialState.days) ||
      // A saved plan loaded over the same days still has a name to save.
      (planName ?? '') !== (liveName ?? ''),
    [days, direction, initialState, planName, liveName],
  );

  // Memorized pages a custom plan doesn't hold (MEM-6): it never adds new pages by itself
  // (pruneCustomPlanForMemorized), so they wait here, named by their ayahs, until added. Read from
  // the days being edited, so a page added here leaves the list at once.
  const outsidePlan = useMemo(() => {
    if (!user?.customPlan || !sittingsEnabled(user)) return [];
    return pagesOutsidePlan(days, memorizedNumbers);
  }, [user, days, memorizedNumbers]);
  const outsideName = useMemo(
    () => (outsidePlan.length > 0 ? describePagesToRevise(outsidePlan, partlyMemorizedAyahs(pages), { max: 2 }) : ''),
    [outsidePlan, pages],
  );
  // The user as Save would keep them with these days. The sheet and the switch read the days ahead from it, so what they say
  // is what is saved.
  const savedWith = useCallback(
    (next: number[][], nextTurn: readonly number[]): User | null => {
      if (!user || next.length === 0) return null;
      const customPlan: CustomPlan = createCustomPlanFromDraft(next, direction, revisionDate, planName);
      // An older version's "push back a day" could leave the live anchor in the
      // future, and the draft wasn't rotated (see rotateCustomPlanToToday): keep
      // that anchor so saving an edit doesn't silently undo it.
      const liveStart = user.customPlan?.cycleStartDate;
      if (!newPlan && liveStart && liveStart > customPlan.cycleStartDate) customPlan.cycleStartDate = liveStart;
      return userWithNewSchedule(user, { customPlan }, { revisionDate, memorized: memorizedPages, logs, newPlan, fromNextTurn: nextTurn });
    },
    [user, direction, revisionDate, planName, newPlan, memorizedPages, logs],
  );
  // Added here and not saved yet, and those of them inside today's own day, which join it from its next turn (MEM-6).
  const [added, setAdded] = useState<number[]>([]);
  const [fromNextTurn, setFromNextTurn] = useState<number[]>([]);
  const [tomorrowToo, setTomorrowToo] = useState(true);
  // The pages Add is open for: all of those outside the plan, or the ones Activity opened it for (MEM-5).
  const [adding, setAdding] = useState<number[] | null>(null);
  const toAdd = useMemo(() => (adding ? outsidePlan.filter((p) => adding.includes(p)) : outsidePlan), [adding, outsidePlan]);
  const nameOf = useCallback((list: number[]) => (list.length > 0 ? describePagesToRevise(list, partlyMemorizedAyahs(pages), { max: 2 }) : ''), [pages]);
  const context = useMemo(() => ({ revisionDate, memorized: memorizedPages }), [revisionDate, memorizedPages]);
  // When `list` comes up once saved, whether some of it waits past tomorrow, and tomorrow's pages without and with those.
  const comingUp = useCallback(
    (saved: User | null, list: number[]) =>
      saved && {
        when: comesUpIn(saved, list, context),
        waits: waitingPastTomorrow(saved, list, context).length > 0,
        own: tomorrowCount(saved, context),
        withThem: tomorrowCount(alsoTomorrow(saved, list, context), context),
      },
    [context],
  );
  // Each way to add them, with what it gives: where they belong in the mushaf, either way.
  const choices = useMemo(() => {
    if (!user || toAdd.length === 0) return [];
    const most = planStats(days).maxPerDay;
    const insideToday = todayHoldsOtherPages(user, revisionDate) ? 'after' : 'join';
    const made = (['join', 'own'] as const).map((how) => {
      const plan = addPagesToPlan(days, toAdd, how, direction, insideToday);
      return { how, plan, ...comingUp(savedWith(plan.days, [...fromNextTurn, ...plan.fromNextTurn]), toAdd) };
    });
    const [join, own] = made;
    // Nothing goes on a day of its own (they belong inside today's), or nothing joins one: the one choice there is.
    const only = own.plan.days.length === days.length ? [join] : join.plan.joined.length === 0 ? [own] : null;
    // First the one that keeps the days' size, when joining would make the biggest day of the plan.
    return only ?? (planStats(join.plan.days).maxPerDay > most ? [own, join] : [join, own]);
  }, [user, toAdd, days, revisionDate, direction, savedWith, fromNextTurn, comingUp]);
  const addOutside = ({ plan }: { plan: AddedToPlan }) => {
    const now = toAdd;
    setDays(plan.days);
    setFromNextTurn((had) => [...had, ...plan.fromNextTurn]);
    setAdded((had) => [...new Set([...had, ...now])]);
  };
  // What was added and is still in the days, once Add has closed: when it comes up, and whether it also comes tomorrow.
  const addedNow = useMemo(() => {
    const planned = new Set(days.flat());
    const here = added.filter((p) => planned.has(p));
    const coming = here.length > 0 ? comingUp(savedWith(days, fromNextTurn), here) : null;
    return coming && { pages: here, ...coming };
  }, [days, added, fromNextTurn, savedWith, comingUp]);
  // Opened from a day's Memorized block (MEM-5): Add is open for its pages.
  useEffect(() => {
    const pagesToAdd = route.params?.add;
    if (!pagesToAdd || !user) return;
    navigation.setParams({ add: undefined });
    if (!outsidePlan.some((p) => pagesToAdd.includes(p))) return;
    setAdding(pagesToAdd);
    setNotInPlanOpen(true);
  }, [route.params?.add, user, navigation, outsidePlan]);
  // Short where two dates, or a date in a day's row, would run over the line ("Fri, 6 Nov").
  const dayWords = (n: number, length: 'long' | 'short' = 'long') =>
    n === 0
      ? t('plan.edit.today')
      : n === 1
        ? t('plan.edit.tomorrow')
        : unbroken(formatDate(new Date(revisionDate.getFullYear(), revisionDate.getMonth(), revisionDate.getDate() + n), { weekday: length, day: 'numeric', month: length }, 'en-GB'));
  const whenWords = (when: { first: number; last: number } | null | undefined) =>
    !when
      ? null
      : when.first === when.last
        ? t('plan.edit.comesUp', { day: dayWords(when.first) })
        : t('plan.edit.comesUpBetween', { first: dayWords(when.first, 'short'), last: dayWords(when.last, 'short') });
  // Under each way: the size, the day, and "Also tomorrow, once: 27 pages that day".
  const choiceWords = ({ how, plan, when, waits, own = 0, withThem = 0 }: (typeof choices)[number]) => {
    const size =
      how === 'own'
        ? t('plan.edit.cycleBecomes', { n: plan.days.length })
        : plan.joined.length === 1
          ? t('plan.edit.thenTotal', { now: pageCountLabel(plan.joined[0].before), after: pageCountLabel(plan.joined[0].after) })
          : t('plan.edit.daysGetBigger', { count: plan.joined.length });
    const also = waits ? t(own === 0 ? 'plan.edit.alsoTomorrowRest' : 'plan.edit.alsoTomorrow', { pages: pageCountLabel(withThem) }) : null;
    return [size, whenWords(when), also].filter(Boolean).join('\n');
  };
  // In "Your days", what those days hold that the plan's own pages don't say: the added ones tomorrow has once, and those in
  // today's day that wait for its next turn.
  const dayNotes: Record<number, string> = {};
  const later = addedNow ? fromNextTurn.filter((p) => days[0]?.includes(p)) : [];
  const laterFrom = later.length > 0 ? comingUp(savedWith(days, fromNextTurn), later)?.when?.first : null;
  if (laterFrom) dayNotes[0] = t('plan.edit.fromLater', { count: later.length, day: dayWords(laterFrom, 'short') });
  if (addedNow?.waits && tomorrowToo) dayNotes[1] = t('plan.edit.onceToo', { n: addedNow.withThem - addedNow.own });

  // ---- Leaving with unsaved edits ------------------------------------------
  // The swipe back is off while there are edits, and any way out goes through the confirm below. usePreventRemove, not a
  // 'beforeRemove' listener: the native stack then refuses a removal it can't otherwise stop (a back swipe) itself
  // (TAB-4). A listener couldn't: the screen went natively while navigation kept it in front, every swipe out of
  // Settings after it left Edit schedule "in front" of Home, and the tab bar stayed faded out (Majd, Dec 6 2026: "weird
  // bug where my tabs disappear after leaving settings").
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !isDirty });
  }, [navigation, isDirty]);

  usePreventRemove(isDirty, ({ data }) => {
    if (leavingRef.current) {
      navigation.dispatch(data.action);
      return;
    }
    Alert.alert(t('plan.edit.discardTitle'), t('plan.edit.discardBody'), [
      { text: t('plan.edit.keepEditing'), style: 'cancel' },
      {
        text: t('plan.edit.discard'),
        style: 'destructive',
        onPress: () => {
          leavingRef.current = true;
          navigation.dispatch(data.action);
        },
      },
    ]);
  });

  const leave = useCallback(() => {
    leavingRef.current = true;
    navigation.goBack();
  }, [navigation]);

  // ---- Save ------------------------------------------------------------------
  // Today switches to the new schedule at once: pages already revised today
  // stay on it (done), then the new day's pages (lib/planChange).
  const saveSchedule = async (next: User) => {
    setSaving(true);
    try {
      await saveUser(next);
      haptics.success();
      leave();
    } catch {
      setSaving(false);
      Alert.alert(t('plan.edit.saveFailed'), t('common.pleaseTryAgain'));
    }
  };

  const handleSave = () => {
    if (!user || saving || !isDirty || days.length === 0) return;
    const saved = savedWith(days, fromNextTurn);
    if (!saved) return;
    // REVO-43: Revo's draft saves its daily amount with its days, so Daily amount, Home and Revo agree afterwards: pages a
    // day as the most on any of its days (a round with rest days spreads them, "7–8 pages"), or its juz a day.
    const amount: Partial<User> = !revoDraft
      ? {}
      : revoDraft.mode === 'juz'
        ? { scheduleMode: 'juz', dailyJuzCount: revoDraft.perDay }
        : { scheduleMode: 'pages', dailyPageCapacity: Math.max(1, planStats(days).maxPerDay) };
    // Also revise them tomorrow (MEM-6): the added pages that would wait longer go first tomorrow, once.
    saveSchedule({ ...(tomorrowToo ? alsoTomorrow(saved, added, context) : saved), ...amount });
  };

  // ---- Day actions -------------------------------------------------------------
  const goToDayEditor = (index: number) => {
    navigation.navigate('PlanDayEdit', { dayIndex: index, initialPages: days[index] });
  };

  // What's on a day moves to another date; the dates stay (ReorderableDayList).
  const moveDayTo = useCallback((from: number, to: number) => {
    setDays((prev) => moveDay(prev, from, to));
  }, []);

  // The cycle loses the day; the days after it move up a date. Undo puts it back.
  const deleteDay = (index: number) => {
    if (days.length <= 1 || !days[index]) return;
    setRemoved((prev) => ({ index, pages: [...days[index]], seq: (prev?.seq ?? 0) + 1 }));
    setDays(removeDay(days, index));
  };

  const undoDelete = () => {
    if (!removed) return;
    setDays((prev) => insertDay(prev, removed.index, removed.pages));
    setRemoved(null);
  };

  const addDay = useCallback(() => {
    setDays((prev) => [...prev, []]);
    setExpanded(true);
  }, []);

  // ---- Builder ------------------------------------------------------------------
  const buildWeakest = useCallback(
    (pagesPerDay: number) =>
      user
        ? buildWeakestFirstPlanDays({ ...user, dailyPageCapacity: pagesPerDay }, memorizedPages, logs, revisionDate)
        : [],
    [user, memorizedPages, logs, revisionDate],
  );

  // A plan built or loaded here; only a loaded saved plan has a name.
  const startPlan = useCallback((next: number[][], dir: PlanDirection, name?: string) => {
    setNewPlan(true);
    setDays(next);
    setDirection(dir);
    setPlanName(name);
    setRemoved(null);
    setExpanded(false);
    // Pages added to the plan it replaces: it has them, or lists them again.
    setAdded([]);
    setFromNextTurn([]);
    setTomorrowToo(true);
  }, []);
  const applyBuiltPlan = useCallback((next: number[][], dir: PlanDirection) => startPlan(next, dir), [startPlan]);

  // A schedule Revo drafted (REVO-43): its days and its daily amount, not saved. Only Save keeps them; Back leaves the
  // schedule and the amount as they were.
  const [revoDraft, setRevoDraft] = useState<ScheduleDraft | null>(null);
  const openDraft = useCallback(
    (draft: ScheduleDraft) => {
      if (!user) return false;
      const built = draftScheduleDays(user, memorizedPages, revisionDate, draft);
      if (built.days.length === 0) return false;
      startPlan(built.days, built.direction);
      setRevoDraft(draft);
      return true;
    },
    [user, memorizedPages, revisionDate, startPlan],
  );
  useEffect(() => {
    const draft = route.params?.draft;
    if (!draft || !user) return;
    navigation.setParams({ draft: undefined });
    if (validDraft(draft)) openDraft(draft);
  }, [route.params?.draft, user, navigation, openDraft]);
  // Saved (or put back as it was): no longer a draft. Only on the change, so the open that fills it in keeps it.
  const wasDirty = useRef(isDirty);
  useEffect(() => {
    if (wasDirty.current && !isDirty) setRevoDraft(null);
    wasDirty.current = isDirty;
  }, [isDirty]);

  // ---- Saved plans ----------------------------------------------------------------
  const openSaveName = () => {
    if (days.length === 0) return;
    setNameDraft('');
    saveNameSheetRef.current?.present();
  };

  const confirmSavePlan = useCallback(async () => {
    if (!user) return;
    const name = nameDraft.trim();
    if (!name) return;
    const plan: SavedPlan = {
      id: makeId(),
      name,
      days: days.map((d) => [...d]),
      direction,
      createdAt: new Date().toISOString(),
    };
    saveNameSheetRef.current?.dismiss();
    // A custom plan on screen takes the name (SCHED-7): the plan in use at once when nothing is
    // unsaved, else the draft, with the next Save. The automatic schedule stays automatic.
    const nameLive = !!user.customPlan && !isDirty;
    try {
      await saveUser({
        ...user,
        savedPlans: [...(user.savedPlans ?? []), plan],
        ...(nameLive && user.customPlan ? { customPlan: { ...user.customPlan, name } } : {}),
      });
      if (nameLive || isDirty) setPlanName(name);
      haptics.success();
    } catch {
      Alert.alert(t('plan.edit.savePlanFailed'), t('common.pleaseTryAgain'));
    }
  }, [user, nameDraft, days, direction, saveUser, haptics, isDirty]);

  const deleteSavedPlan = useCallback(
    (plan: SavedPlan) => {
      if (!user) return;
      Alert.alert(t('plan.edit.deletePlanTitle', { name: plan.name }), t('plan.edit.deletePlanBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await saveUser({
                ...user,
                savedPlans: (user.savedPlans ?? []).filter((p) => p.id !== plan.id),
              });
            } catch {
              Alert.alert(t('plan.edit.deleteFailed'), t('common.pleaseTryAgain'));
            }
          },
        },
      ]);
    },
    [user, saveUser],
  );

  const loadSavedPlan = (plan: SavedPlan) => {
    haptics.selection();
    startPlan(plan.days.map((d) => [...d]), plan.direction, plan.name);
  };

  // ---- Automatic schedule / quota ---------------------------------------------------
  const presentQuota = () => {
    if (!user) return;
    // Revo's draft open (REVO-43): the sheet starts from its amount, and changes the draft, not the setting.
    const draft = revoDraft && isDirty ? revoDraft : null;
    setTempMode(draft?.mode ?? user.scheduleMode ?? 'pages');
    setTempCapacity(draft?.mode === 'pages' ? Math.max(1, planStats(days).maxPerDay) : user.dailyPageCapacity);
    setTempJuzCount(draft?.mode === 'juz' ? draft.perDay : (user.dailyJuzCount ?? 1));
    quotaSheetRef.current?.present();
  };

  const handleSaveQuota = useCallback(async () => {
    if (!user || saving) return;
    // Revo's draft open (REVO-43): the amount is part of the draft. Its days are built again with it (its rest days and
    // order kept, rest days on pages only), and nothing is saved until Save.
    if (revoDraft && isDirty) {
      const perDay = tempMode === 'juz' ? tempJuzCount : tempCapacity;
      const next: ScheduleDraft = { mode: tempMode, perDay, reverse: revoDraft.reverse, ...(tempMode === 'pages' && revoDraft.restDays ? { restDays: revoDraft.restDays } : {}) };
      openDraft(next);
      quotaSheetRef.current?.dismiss();
      haptics.selection();
      return;
    }
    const updatedUser = {
      ...user,
      dailyPageCapacity: tempCapacity,
      scheduleMode: tempMode,
      dailyJuzCount: tempJuzCount,
    };
    setSaving(true);
    try {
      await saveUser(updatedUser);
      // Without a custom plan the cycle above *is* the automatic schedule, so
      // refresh it (unless the user has unsaved edits we'd clobber).
      if (!user.customPlan && !isDirty) {
        if (tempMode === 'juz') {
          setDirection('forward');
          setDays(buildJuzCycleDays(updatedUser, memorizedPages, revisionDate));
        } else {
          setDays(buildDefaultPlanDays(updatedUser, memorizedPages, direction, revisionDate));
        }
      }
      quotaSheetRef.current?.dismiss();
      haptics.success();
    } catch {
      Alert.alert(t('plan.edit.saveFailed'), t('common.pleaseTryAgain'));
    } finally {
      setSaving(false);
    }
  }, [user, saving, tempCapacity, tempMode, tempJuzCount, saveUser, isDirty, memorizedPages, direction, haptics, revoDraft, openDraft]);

  const handleUseAutomatic = () => {
    if (!user || saving) return;
    Alert.alert(
      t('plan.edit.automaticTitle'),
      t('plan.edit.automaticBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('plan.edit.useAutomatic'),
          style: 'destructive',
          onPress: () =>
            saveSchedule(userWithNewSchedule(user, { customPlan: null }, { revisionDate, memorized: memorizedPages, logs, newPlan: true })),
        },
      ],
    );
  };

  // ---- Render -----------------------------------------------------------------------------
  const today = revisionDate;

  if (!user) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: palette.bg }]}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={palette.secondary} />
        </View>
      </SafeAreaView>
    );
  }

  const stats = planStats(days);
  const hasMemorized = memorizedPages.length > 0;
  const isLongCycle = days.length > LONG_CYCLE_DAYS;
  const showAll = expanded || days.length <= COLLAPSED_DAYS;
  const canSave = isDirty && days.length > 0;

  const quotaSummary =
    user.scheduleMode === 'juz'
      ? t('common.juzCount', { count: user.dailyJuzCount ?? 1 })
      : pageCountLabel(user.dailyPageCapacity);
  const draftOpen = revoDraft != null && isDirty;

  const daysFooter = isLongCycle ? t('plan.edit.longCycle', { n: days.length }) : t('plan.edit.dayFooter');

  // The header (SCHED-7): how much a day, then how often each page comes round; a named plan's name above.
  const amount = scheduleAmount(user, days, isDirty);
  // A plan of rest days alone (Majd, Nov 27 2026: "Rest days only"), not "0 pages a day".
  const restOnly = days.length > 0 && days.every((d) => d.length === 0);
  const heroTitle = !hasMemorized
    ? t('plan.edit.nothingToSchedule')
    : days.length === 0
      ? t('plan.edit.noDays')
      : restOnly
        ? t('plan.edit.restDaysOnly')
        : t('plan.edit.perDay', { amount });
  const repeats = t('plan.edit.everyPage', { count: days.length });

  const removedSummary = removed ? summarizeDay(removed.pages) : null;
  const removedMessage = removedSummary
    ? removedSummary.isRest
      ? t('plan.edit.restDayDeleted')
      : t('plan.edit.dayDeleted', { title: removedSummary.title })
    : '';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: palette.bg }]} testID="plan-edit">
      <TopBar
        title={t('plan.edit.title')}
        onBack={() => navigation.goBack()}
        right={
          <>
            <HelpButton screen="schedule" />
            <PillButton
              title={t('common.save')}
              size="sm"
              onPress={handleSave}
              disabled={!canSave}
              busy={saving}
              accessibilityLabel={t('plan.edit.saveLabel')}
              testID="plan-save"
            />
          </>
        }
        // The ? beside Save needs a little more room than Save alone; both sides stay equal.
        sideWidth={helpShown ? 112 : undefined}
        separator
      />

      <Animated.ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContentV2, revoFootprint > 0 ? { paddingBottom: spacing.huge + insets.bottom + revoFootprint } : null]}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!dragging}
        scrollEventThrottle={16}
        onContentSizeChange={(_w, h) => {
          contentHeight.value = h;
        }}
      >
        {/* What the plan is, as the day screen shows what's on a day. */}
        <View style={styles.heroV2} testID="plan-hero">
          {planName && (user.customPlan || isDirty) ? (
            <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.meta, { color: palette.secondary }]} testID="plan-name-line">
              {planName}
            </Text>
          ) : null}
          <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.title, { color: palette.text }]}>{heroTitle}</Text>
          {hasMemorized && days.length > 0 && !restOnly ? (
            <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.body, styles.heroLineV2, { color: palette.secondary }]}>{repeats}</Text>
          ) : null}
          {draftOpen ? (
            <View style={[styles.revoDraftV2, { backgroundColor: palette.accentSubtle }]} testID="plan-revo-draft" accessibilityLiveRegion="polite">
              <Ionicons name="sparkles-outline" size={18} color={palette.accentText} />
              <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.meta, styles.revoDraftTextV2, { color: palette.accentText }]}>{t('plan.edit.revoDraft')}</Text>
            </View>
          ) : null}
          {/* MEM-6: saving an edit turns the automatic schedule into a custom plan; say so before Save. */}
          {!user.customPlan && isDirty && hasMemorized ? (
            <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.meta, styles.heroNoteV2, { color: palette.secondary }]} testID="plan-custom-note">
              {t('plan.edit.customNote')}
            </Text>
          ) : null}
          {isDirty ? (
            <Text maxFontSizeMultiplier={CHROME_SCALE} style={[typeV2.meta, styles.heroLineV2, { color: palette.accentText }]} testID="plan-dirty">
              {t('plan.edit.unsaved')}
            </Text>
          ) : null}
        </View>

        {hasMemorized ? (
          <GroupedSection>
            <GroupedRow
              title={t('plan.edit.dailyAmount')}
              icon="speedometer-outline"
              // REVO-43 (Revisely Dev): with Revo's draft open, or a custom plan, the amount its days hold, in the header's
              // words ("7–8 pages"), so the two never disagree; the draft's is marked as not saved.
              value={draftOpen || (devAreaOn('revoQuran') && user.customPlan && days.length > 0) ? amount : quotaSummary}
              subtitle={draftOpen ? t('plan.edit.amountDraft') : undefined}
              accessibilityLabel={draftOpen ? `${t('plan.edit.dailyAmount')}, ${amount}, ${t('plan.edit.amountDraft')}` : undefined}
              accessory="chevron"
              onPress={presentQuota}
              testID="plan-quota"
            />
          </GroupedSection>
        ) : null}

        {outsidePlan.length > 0 ? (
          <GroupedSection
            header={t('plan.edit.notInPlan')}
            footer={t('plan.edit.notInPlanFooter')}
          >
            <GroupedRow
              title={outsideName}
              titleLines={3}
              subtitle={pageCountLabel(outsidePlan.length)}
              icon="leaf-outline"
              value={t('plan.edit.add')}
              accessory="chevron"
              onPress={() => {
                setAdding(null);
                setNotInPlanOpen(true);
              }}
              testID="plan-not-in-plan"
            />
          </GroupedSection>
        ) : null}

        {addedNow ? (
          <GroupedSection header={t('plan.edit.added')}>
            <GroupedRow
              title={nameOf(addedNow.pages)}
              titleLines={3}
              subtitle={[pageCountLabel(addedNow.pages.length), whenWords(addedNow.when)].filter(Boolean).join(between())}
              icon="leaf-outline"
              testID="plan-added"
            />
            {addedNow.waits ? (
              <GroupedRow
                title={t('plan.edit.tomorrowToo', { count: addedNow.pages.length })}
                titleLines={2}
                subtitle={
                  tomorrowToo
                    ? addedNow.own === 0
                      ? t('plan.edit.tomorrowTooRest', { pages: unbroken(pageCountLabel(addedNow.withThem)) })
                      : t('plan.edit.tomorrowTooOn', { pages: unbroken(pageCountLabel(addedNow.withThem)) })
                    : addedNow.own === 0
                      ? t('plan.edit.tomorrowTooOffRest')
                      : t('plan.edit.tomorrowTooOff', { pages: pageCountLabel(addedNow.own) })
                }
                icon="sunny-outline"
                trailing={<Toggle value={tomorrowToo} onValueChange={setTomorrowToo} accessibilityLabel={t('plan.edit.tomorrowToo', { count: addedNow.pages.length })} testID="plan-tomorrow-too" />}
                testID="plan-tomorrow-too-row"
              />
            ) : null}
          </GroupedSection>
        ) : null}

        {days.length > 0 ? (
          <GroupedSection
            header={t('plan.edit.yourDays')}
            footer={daysFooter}
            footerTone={isLongCycle ? 'warning' : 'default'}
            separatorInset={DAY_ROW_INSET}
          >
            <ReorderableDayList
              days={days}
              notes={dayNotes}
              limit={showAll ? undefined : COLLAPSED_DAYS}
              today={today}
              scroll={scrollLink}
              onPressDay={goToDayEditor}
              onMove={moveDayTo}
              onDelete={deleteDay}
              onDragChange={setDragging}
            />
            {!showAll ? (
              <GroupedRow
                title={t('plan.edit.showAll', { n: days.length })}
                tone="link"
                onPress={() => setExpanded(true)}
                // In line with the days' content.
                style={styles.dayContentV2}
                testID="plan-show-all"
              />
            ) : null}
            {/* A new day: the + in the date column, the label where a day's content is. */}
            <GroupedRow
              title={t('plan.edit.addRestDay')}
              leading={
                <View style={styles.dateColumnV2}>
                  <Ionicons name="add-circle-outline" size={24} color={palette.text} />
                </View>
              }
              onPress={addDay}
              style={styles.dayRowV2}
              testID="plan-add-day"
            />
          </GroupedSection>
        ) : (
          <GroupedSection
            footer={
              hasMemorized
                ? t('plan.edit.createToStart')
                : t('plan.edit.nothingMemorized')
            }
          >
            {null}
          </GroupedSection>
        )}

        <GroupedSection divider={false}>
          {hasMemorized ? (
            <GroupedRow
              title={t('plan.edit.create')}
              icon="sparkles-outline"
              accessory="chevron"
              onPress={() => builderRef.current?.present()}
              testID="plan-create"
            />
          ) : null}
          <GroupedRow
            title={t('plan.edit.savedPlans')}
            icon="bookmark-outline"
            value={savedPlans.length > 0 ? String(savedPlans.length) : undefined}
            accessory="chevron"
            onPress={() => savedSheetRef.current?.present()}
            testID="plan-saved-plans"
          />
          {user.customPlan ? (
            <GroupedRow
              title={t('plan.edit.useAutomaticSchedule')}
              icon="refresh-outline"
              tone="destructive"
              onPress={handleUseAutomatic}
              testID="plan-automatic"
            />
          ) : null}
        </GroupedSection>
      </Animated.ScrollView>

      <HelpToast screen="schedule" bottomInset={insets.bottom} />
      <UndoToast
        key={removed?.seq ?? 0}
        visible={removed != null}
        message={removedMessage}
        onUndo={undoDelete}
        onDismiss={() => setRemoved(null)}
        duration={4000}
        bottomInset={insets.bottom}
      />

      <PlanBuilderSheet
        ref={builderRef}
        memorizedPages={memorizedPages}
        defaultPagesPerDay={effectiveDailyPages(user)}
        defaultJuzPerDay={user.dailyJuzCount || 1}
        defaultStartPage={defaultStartPage(days, memorizedNumbers)}
        defaultDirection={direction}
        defaultMode={user.scheduleMode === 'juz' ? 'juz' : 'balanced'}
        smartTrackingEnabled={smartTrackingEnabled}
        buildWeakest={buildWeakest}
        onApply={applyBuiltPlan}
        longCycleDays={LONG_CYCLE_DAYS}
      />

      <ActionSheet
        visible={notInPlanOpen}
        onClose={() => setNotInPlanOpen(false)}
        title={t('plan.edit.addToPlan')}
        // Under the title, where the longest names have the room they need (a title is cut after two lines).
        message={[nameOf(toAdd), unbroken(pageCountLabel(toAdd.length))].filter(Boolean).join(between())}
        messageMaxScale={CHROME_SCALE}
        actions={choices.map((choice) => ({
          key: choice.how,
          label: choice.how === 'join' ? t('plan.edit.withAround', { count: toAdd.length }) : t('plan.edit.newDay', { count: choice.plan.days.length - days.length }),
          subtitle: choiceWords(choice),
          icon: choice.how === 'join' ? ('add-circle-outline' as const) : ('calendar-outline' as const),
          onPress: () => addOutside(choice),
        }))}
        testID="plan-not-in-plan-menu"
      />

      <SavedPlansSheet
        ref={savedSheetRef}
        plans={savedPlans}
        canSaveCopy={days.length > 0}
        onLoad={loadSavedPlan}
        onDelete={deleteSavedPlan}
        onSaveCopy={openSaveName}
      />

      <PlanSheet
        ref={quotaSheetRef}
        title={t('plan.edit.dailyAmount')}
        leftLabel={t('common.cancel')}
        onLeft={() => quotaSheetRef.current?.dismiss()}
        rightLabel={t('common.save')}
        onRight={handleSaveQuota}
        rightLoading={saving}
      >
        <View style={styles.sheetBodyV2}>
          <View style={styles.sheetPillsV2}>
            <PillTabs<QuotaMode>
              wraps
              options={[
                { value: 'pages', label: t('plan.edit.pages') },
                { value: 'juz', label: t('common.juz') },
              ]}
              value={tempMode}
              onChange={setTempMode}
              testID="quota-mode"
            />
          </View>
          <GroupedSection
            divider={false}
            footer={
              draftOpen
                ? t('plan.edit.amountDraftFooter')
                : user.customPlan
                ? t('plan.edit.amountCustomFooter')
                : tempMode === 'pages'
                  ? t('plan.edit.pagesFooter')
                  : t('plan.edit.juzFooter')
            }
          >
            {tempMode === 'pages' ? (
              <GroupedRow
                title={t('plan.builder.pagesPerDay')}
                trailing={
                  <InlineStepper
                    value={tempCapacity}
                    min={1}
                    max={60}
                    onChange={setTempCapacity}
                    label={t('plan.builder.pagesPerDayLower')}
                  />
                }
              />
            ) : (
              <GroupedRow
                title={t('plan.edit.ajzaPerDay')}
                trailing={
                  <InlineStepper
                    value={tempJuzCount}
                    min={1}
                    max={5}
                    onChange={setTempJuzCount}
                    label={t('plan.edit.ajzaPerDayLower')}
                  />
                }
              />
            )}
          </GroupedSection>
        </View>
      </PlanSheet>

      <PlanSheet
        ref={saveNameSheetRef}
        title={t('plan.edit.savePlan')}
        leftLabel={t('common.cancel')}
        onLeft={() => saveNameSheetRef.current?.dismiss()}
        rightLabel={t('common.save')}
        onRight={confirmSavePlan}
        rightDisabled={!nameDraft.trim()}
        onPresented={() => nameInputRef.current?.focus()}
      >
        <View style={styles.sheetBodyV2}>
          <View style={[styles.nameFieldV2, { backgroundColor: palette.fill }]}>
            <BottomSheetTextInput
              ref={nameInputRef}
              value={nameDraft}
              onChangeText={setNameDraft}
              placeholder={t('plan.edit.namePlaceholder')}
              placeholderTextColor={palette.secondary}
              style={[typeV2.body, styles.nameInputV2, { color: palette.text }]}
              maxLength={40}
              returnKeyType="done"
              onSubmitEditing={confirmSavePlan}
              accessibilityLabel={t('plan.edit.nameLabel')}
              testID="plan-name"
            />
          </View>
          <Text style={[typeV2.meta, styles.nameFooterV2, { color: palette.secondary }]}>
            {t('plan.edit.nameFooter', { n: stats.dayCount })}
          </Text>
        </View>
      </PlanSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { flex: 1 },
  // Rows carry their own 16pt gutter, so the content is full width.
  scrollContentV2: { paddingBottom: spacing.huge },
  revoDraftV2: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 14, padding: 12, marginTop: 12 },
  revoDraftTextV2: { flex: 1, fontSize: 14, lineHeight: 19 },
  heroV2: { paddingHorizontal: layoutV2.gutter, paddingTop: layoutV2.rowPad, paddingBottom: 8 },
  heroLineV2: { marginTop: 2 },
  heroNoteV2: { marginTop: 6 },
  // A row in line with the cycle's days: past the date column (gutter, 40, 12).
  dayContentV2: { paddingLeft: DAY_ROW_INSET },
  dayRowV2: { gap: 12 },
  dateColumnV2: { width: 40, alignItems: 'center' },
  sheetBodyV2: { paddingTop: 4 },
  sheetPillsV2: { paddingHorizontal: layoutV2.gutter, paddingBottom: 4 },
  nameFieldV2: {
    marginHorizontal: layoutV2.gutter,
    paddingHorizontal: 12,
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: radiusV2.media,
  },
  nameInputV2: { paddingVertical: 12 },
  nameFooterV2: { paddingHorizontal: layoutV2.gutter, marginTop: 8 },
});
