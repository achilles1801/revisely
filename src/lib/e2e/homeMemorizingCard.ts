// E2E builds only: which version of Home's memorizing card shows (HOME-17), for each version's screenshots.
//
//   revisely://e2e/home-memorizing-card?id=<a version's id>

import { ORIGINAL_HOME_CARD, homeCardChanged } from '../release/homeMemorizingCard';

let id = ORIGINAL_HOME_CARD;

export function handleHomeCardLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/home-memorizing-card\?id=([a-z0-9-]+)/.exec(url);
  if (!m) return false;
  id = m[1];
  console.log(`[e2e] home-memorizing-card ${id}`);
  homeCardChanged();
  return true;
}

export function e2eHomeCard(): string {
  return id;
}
