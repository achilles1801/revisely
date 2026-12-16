// What the memorizing page has to say once it is left (MEM-16): "Memorized: An-Naml, 3rd page · View · Undo", on the screen under it.

import { useSyncExternalStore } from 'react';

export interface Said {
  /** Whose: another account, signed in since, never sees it nor its Undo. */
  uid: string;
  text: string;
  /** The day View opens. */
  day: string;
  undo?: () => Promise<void>;
}

let said: Said | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function say(next: Said | null): void {
  said = next;
  emit();
}

export const useSaid = (): Said | null =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => said,
  );
