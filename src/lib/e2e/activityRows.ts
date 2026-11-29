// E2E builds only: the board of Activity's rows at their longest (./ActivityRowsBoard, flow 27), shown over the app while
// this is on.
//
//   revisely://e2e/activity-rows?on=1

let on = false;
const listeners = new Set<() => void>();

export function handleActivityRowsLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/activity-rows\?on=([01])/.exec(url);
  if (!m) return false;
  on = m[1] === '1';
  // eslint-disable-next-line no-console
  console.log(`[e2e] activity-rows ${on ? 'on' : 'off'}`);
  listeners.forEach((l) => l());
  return true;
}

export function e2eActivityRowsOn(): boolean {
  return on;
}

export function onActivityRowsChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
