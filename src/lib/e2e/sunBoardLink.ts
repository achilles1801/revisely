// Throwaway: the sun's board, over the app.   revisely://e2e/sun-board?on=1
let on = false;
const listeners = new Set<() => void>();
export function handleSunBoardLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/sun-board\?on=([01])/.exec(url);
  if (!m) return false;
  on = m[1] === '1';
  listeners.forEach((l) => l());
  return true;
}
export const e2eSunBoardOn = () => on;
export function onSunBoardChange(l: () => void): () => void {
  listeners.add(l);
  return () => void listeners.delete(l);
}
