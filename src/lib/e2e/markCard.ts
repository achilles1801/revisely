// E2E builds only: the board of a mark's card (./MarkCardBoard, flow 31), shown over the app while this is on.
//
//   revisely://e2e/mark-card?on=cards     every kind of mark, its card by its word on page 379
//   revisely://e2e/mark-card?on=past      a word still marked from earlier takes: the same card, with its history (RMEM-3)
//   revisely://e2e/mark-card?on=letters   every letter a card can draw, with each sign, in a box of its own
//   revisely://e2e/mark-card?on=0

export type MarkCardBoardShown = 'cards' | 'past' | 'letters' | null;

let shown: MarkCardBoardShown = null;
const listeners = new Set<() => void>();

export function handleMarkCardLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/mark-card\?on=(cards|past|letters|0)/.exec(url);
  if (!m) return false;
  shown = m[1] === '0' ? null : (m[1] as MarkCardBoardShown);
  // The page the cards are about, as Recite's flows have it.
  if (shown === 'cards' || shown === 'past') void (require('./reciteLive') as typeof import('./reciteLive')).putPage379().then(() => listeners.forEach((l) => l()));
  // eslint-disable-next-line no-console
  console.log(`[e2e] mark-card ${shown ?? 'off'}`);
  listeners.forEach((l) => l());
  return true;
}

export function e2eMarkCardBoard(): MarkCardBoardShown {
  return shown;
}

export function onMarkCardBoardChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
