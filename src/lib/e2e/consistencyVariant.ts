// E2E builds only: which of Consistency's versions shows (ACT-69), and its page opened, for each version's screenshots.
//
//   revisely://e2e/consistency-variant?id=current
//   revisely://e2e/consistency-variant?id=<a version's id>&open=1

import { navigationRef } from '../../navigation/navigationRef';
import { CURRENT_CONSISTENCY, consistencyVariantChanged } from '../release/consistencyVariant';

let id = CURRENT_CONSISTENCY;

export function handleConsistencyVariantLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/consistency-variant\?id=([a-z0-9-]+)(&open=1)?/.exec(url);
  if (!m) return false;
  id = m[1];
  console.log(`[e2e] consistency-variant ${id}${m[2] ? ' open' : ''}`);
  consistencyVariantChanged();
  if (m[2] && navigationRef.isReady()) navigationRef.navigate('ActivityTab', { screen: 'ActivitySection', params: { section: 'consistency' } });
  return true;
}

export function e2eConsistencyVariant(): string {
  return id;
}
