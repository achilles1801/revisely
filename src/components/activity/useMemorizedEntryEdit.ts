// A day's Memorized entry being edited (MEM-15): the sheet's state, and what Save does. The pages, the custom plan and the
// entry follow on this phone at once, online or not (the outbox), and Undo puts all three back.

import { useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useApp } from '../../context/AppContext';
import * as firestoreService from '../../services/firestoreService';
import { currentAccount, queueChange } from '../../lib/offline/queue';
import { pendingEntries } from '../../lib/offline/outbox';
import type { OutboxEntry } from '../../lib/offline/ops';
import { memorizationItemsWithWaiting, type MemorizationItem } from '../../lib/offline/memorizationItems';
import { customPlanAfterUnmemorizing } from '../../lib/memorizationChanges';
import { pagesPutBack, planEntryEdit } from '../../lib/memorizedEntry';
import { ayahsOfItem } from '../../lib/memorizedAyahs';
import { describeAyahs } from '../../lib/passages';
import { getRevisionDayForUser } from '../../lib/fajrBoundary';
import { logger } from '../../lib/logger';
import type { AyahKey } from '../../lib/ayahKeys';
import { t } from '../../i18n';
import type { UndoOffer } from './DayBlocks';
import type { MemorizedEntry } from './EditMemorizedSheet';

/** How long the account's other entries are waited for (offline they can't be read): as Delete waits (ACT-7). */
export const OTHER_ITEMS_MS = 5000;

/** The account's entries from the server, or none when they can't be read in time. */
async function otherItems(): Promise<MemorizationItem[]> {
  const uid = currentAccount();
  if (!uid) return [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      firestoreService.getMemorizationItems(uid),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`no answer in ${OTHER_ITEMS_MS} ms`)), OTHER_ITEMS_MS);
      }),
    ]);
  } catch (err) {
    // Offline: the items waiting here, and the pages' dates, still keep what came before the entry.
    logger.warn('Editing a memorization: the other items could not be read', err);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export function useMemorizedEntryEdit({
  onUndoOffer,
  onDelete,
}: {
  onUndoOffer: (offer: UndoOffer) => void;
  onDelete: (entry: MemorizedEntry) => void;
}) {
  const { user, pages, updatePages, saveUser } = useApp();
  const now = useRef({ user, pages });
  now.current = { user, pages };
  const [entry, setEntry] = useState<MemorizedEntry | null>(null);
  // Read while the person edits, so Save doesn't wait for it.
  const others = useRef<Promise<MemorizationItem[]>>(Promise.resolve([]));
  // What waited here then: by Save it can have reached the server, after that read.
  const waited = useRef<OutboxEntry[]>([]);

  const open = (item: MemorizedEntry) => {
    waited.current = pendingEntries(currentAccount());
    others.current = otherItems();
    setEntry(item);
  };
  const close = () => setEntry(null);

  const save = async (next: AyahKey[], minutes: number | null): Promise<void> => {
    if (!entry) return;
    const read = await others.current;
    const rest = memorizationItemsWithWaiting(read, [...waited.current, ...pendingEntries(currentAccount())]).filter((m) => m.id !== entry.id);
    const [y, m, d] = entry.day.split('-').map(Number);
    // Memorized on the entry's own day: now for today, that day at noon for an earlier one (as an add's, ACT-5).
    const today = now.current.user ? getRevisionDayForUser(now.current.user) : null;
    const on = entry.day === today ? new Date().toISOString() : new Date(y, m - 1, d, 12).toISOString();
    const plan = planEntryEdit(now.current.pages, entry, rest, next, on);
    const had = entry.minutes ?? null;
    const minutesChanged = minutes !== had && !(minutes == null && had === 0);
    if (plan.add.length === 0 && plan.remove.length === 0 && !minutesChanged) {
      close();
      return;
    }
    const touched = new Set(plan.changed);
    const before = now.current.pages.filter((p) => touched.has(p.pageNumber));
    const planBefore = now.current.user?.customPlan ?? null;
    let planAfter: typeof planBefore = null;
    if (plan.changed.length > 0) {
      await updatePages(plan.pages, plan.changed);
      planAfter = customPlanAfterUnmemorizing(planBefore, plan.pages);
      if (planAfter && now.current.user) await saveUser({ ...now.current.user, customPlan: planAfter });
    }
    const { id, day } = entry;
    await queueChange({ kind: 'memorization.edit', id, day, add: plan.add, remove: plan.remove, at: Date.now(), ...(minutesChanged ? { minutes } : {}) });
    close();
    onUndoOffer({
      text: t('activity.entry.saved'),
      undo: () => {
        void (async () => {
          if (plan.changed.length > 0) await updatePages(pagesPutBack(now.current.pages, before, plan.pages), plan.changed);
          // The plan as it was, unless it has changed since.
          const planNow = now.current.user?.customPlan;
          if (planAfter && now.current.user && JSON.stringify(planNow) === JSON.stringify(planAfter)) {
            await saveUser({ ...now.current.user, customPlan: planBefore });
          }
          await queueChange({ kind: 'memorization.edit', id, day, add: plan.remove, remove: plan.add, at: Date.now(), ...(minutesChanged ? { minutes: had } : {}) });
        })().catch((err) => logger.warn('Could not undo the edit of a Memorized entry', err));
      },
    });
  };

  /** Saved with nothing chosen: what Delete asks, and what it does (ACT-7). */
  const emptied = (item: MemorizedEntry) =>
    Alert.alert(t('activity.day.deleteMemorizationTitle'), t('activity.day.backToNotMemorized', { ayahs: describeAyahs(ayahsOfItem(item), { form: 'compact' }) }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          close();
          onDelete(item);
        },
      },
    ]);

  return { open, sheet: { entry, onClose: close, onSave: save, onEmptied: emptied } };
}
