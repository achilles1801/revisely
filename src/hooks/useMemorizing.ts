// Memorizing for this account (MEM-17, Revisely Dev): whether it has it at all, its goal, and the one way its goal is written.

import { useCallback, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { hasGoal, memorizingApplies, type MemorizingKept, type MemorizingPrefs } from '../lib/memorizing/prefs';
import { queueChange } from '../lib/offline/queue';
import { memorizingEnabled } from '../lib/release/memorizing';
import { useBeginnerHome } from './useBeginnerHome';

export interface Memorizing {
  /** The switch is on, and the account isn't a beginner's Home or a whole Qur'an: a goal can be set. */
  on: boolean;
  /** The goal and what goes with it; null: no goal, or not for this account. */
  prefs: MemorizingPrefs | null;
  /** What is kept, a goal or none: what a goal set again goes on from. */
  kept: MemorizingKept | null;
  /** Keeps it, at once on the phone; null: nothing. A change of its own, so a refusal loses nothing else. */
  save: (kept: MemorizingKept | null) => Promise<void>;
}

export function useMemorizing(): Memorizing {
  const { user, pages } = useApp();
  const beginner = useBeginnerHome();
  const enabled = memorizingEnabled();
  const memorizedPages = useMemo(
    () => (enabled ? (pages ?? []).filter((p) => p.status === 'memorized').length : 0),
    [enabled, pages],
  );
  const on = enabled && user != null && memorizingApplies({ beginnerHome: beginner.on, memorizedPages });
  const save = useCallback(async (next: MemorizingKept | null) => {
    await queueChange({ kind: 'user', fields: { memorizing: next } });
  }, []);
  const kept = on ? (user?.memorizing ?? null) : null;
  return { on, prefs: hasGoal(kept) ? kept : null, kept, save };
}
