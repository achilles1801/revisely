// E2E builds only: which version of Memorization's page shows (MEM-20), Revisely Dev's pick in Settings › Testing. A version other than
// Current turns memorizing on too (its page is memorizing's), and the link can open the page, for its flow's screenshots.
//
//   revisely://e2e/memorization-page?v=weekBars
//   revisely://e2e/memorization-page?v=weekBars&open=1
//   revisely://e2e/memorization-weeks?on=1&open=1      (the week bars, as before the picker: 34-memorization-weeks.yaml)

import { navigationRef } from '../../navigation/navigationRef';
import { MEMORIZATION_PAGES, memorizationPageChanged, type MemorizationPageId } from '../release/memorizationPage';

let page: MemorizationPageId = 'current';

export function handleMemorizationPageLink(url: string): boolean {
  const picked = /^[a-z-]+:\/\/e2e\/memorization-page\?v=([A-Za-z]+)(&open=1)?/.exec(url);
  const weeks = /^[a-z-]+:\/\/e2e\/memorization-weeks\?on=([01])(&open=1)?/.exec(url);
  const m = picked ?? weeks;
  if (!m) return false;
  const id = picked ? picked[1] : m[1] === '1' ? 'weekBars' : 'current';
  if (!(MEMORIZATION_PAGES as readonly string[]).includes(id)) return true;
  page = id as MemorizationPageId;
  // eslint-disable-next-line no-console
  console.log(`[e2e] memorization-page ${page}${m[2] ? ' open' : ''}`);
  memorizationPageChanged();
  if (page !== 'current' && m[2] && navigationRef.isReady()) navigationRef.navigate('ActivityTab', { screen: 'ActivitySection', params: { section: 'memorization' } });
  return true;
}

export function e2eMemorizationPage(): MemorizationPageId {
  return page;
}
