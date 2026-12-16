// E2E builds only: which of Pace's versions shows (ACT-66), and its page opened, for each version's screenshots.
//
//   revisely://e2e/pace-variant?id=current
//   revisely://e2e/pace-variant?id=<a version's id>&open=1

import { navigationRef } from '../../navigation/navigationRef';
import { CURRENT_PACE, paceVariantChanged } from '../release/paceVariant';

let id = CURRENT_PACE;
// Once a link has picked a version, Pace's own page shows as in Revisely Dev (release/paceVariant's paceOwnPage).
let linked = false;

export function handlePaceVariantLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/pace-variant\?id=([a-z0-9-]+)(&open=1)?/.exec(url);
  if (!m) return false;
  id = m[1];
  linked = true;
  // eslint-disable-next-line no-console
  console.log(`[e2e] pace-variant ${id}${m[2] ? ' open' : ''}`);
  paceVariantChanged();
  if (m[2] && navigationRef.isReady()) navigationRef.navigate('ActivityTab', { screen: 'ActivitySection', params: { section: 'pace' } });
  return true;
}

export function e2ePaceVariant(): string {
  return id;
}

export function e2ePaceLinked(): boolean {
  return linked;
}
