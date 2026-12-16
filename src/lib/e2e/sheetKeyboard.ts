// E2E builds only: a sheet with a text field over the keyboard (SHEET-2; flow 36), the real Timer sheet of a revision's timer row
// (ACT-64), shown over the app while this is on, its minutes field focused so the keyboard is up.
//
//   revisely://e2e/sheet-keyboard?on=timer   the Timer sheet, "12:45 AM – 1:01 AM", 15 minutes (Majd's, Dec 7 2026)
//   revisely://e2e/sheet-keyboard?on=0

export type SheetKeyboardShown = 'timer' | null;

let shown: SheetKeyboardShown = null;
const listeners = new Set<() => void>();

export function handleSheetKeyboardLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/sheet-keyboard\?on=(timer|0)/.exec(url);
  if (!m) return false;
  shown = m[1] === '0' ? null : (m[1] as SheetKeyboardShown);
  // eslint-disable-next-line no-console
  console.log(`[e2e] sheet-keyboard ${shown ?? 'off'}`);
  listeners.forEach((l) => l());
  return true;
}

export function e2eSheetKeyboard(): SheetKeyboardShown {
  return shown;
}

export function onSheetKeyboardChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
