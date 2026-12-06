// E2E builds only: Memorization, version B (MEM-20), Revisely Dev's behind Settings › Testing. It turns memorizing on too (its page is
// memorizing's), and can open the page, for 34-memorization-weeks.yaml's screenshots.
//
//   revisely://e2e/memorization-weeks?on=1
//   revisely://e2e/memorization-weeks?on=1&open=1

import { navigationRef } from '../../navigation/navigationRef';
import { memorizationWeeksChanged } from '../release/memorizationWeeks';

let on = false;

export function handleMemorizationWeeksLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/memorization-weeks\?on=([01])(&open=1)?/.exec(url);
  if (!m) return false;
  on = m[1] === '1';
  // eslint-disable-next-line no-console
  console.log(`[e2e] memorization-weeks ${on ? 'on' : 'off'}${m[2] ? ' open' : ''}`);
  memorizationWeeksChanged();
  if (on && m[2] && navigationRef.isReady()) navigationRef.navigate('ActivityTab', { screen: 'ActivitySection', params: { section: 'memorization' } });
  return true;
}

export function e2eMemorizationWeeksOn(): boolean {
  return on;
}
