// E2E builds only: Your surahs (SEAL-1 to SEAL-7), which is Revisely Dev's until it ships. Off in every other flow.
//
//   revisely://e2e/surah-sets?on=1             the switch
//   revisely://e2e/surah-sets?on=1&open=seals  and the page opened (main, sets or seals), for its screenshots (33-surah-sets.yaml)

import { navigationRef } from '../../navigation/navigationRef';

let on = false;
const listeners = new Set<() => void>();

export function handleSurahSetsLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/surah-sets\?on=([01])(?:&open=(main|sets|seals))?/.exec(url);
  if (!m) return false;
  on = m[1] === '1';
  // eslint-disable-next-line no-console
  console.log(`[e2e] surah-sets ${on ? 'on' : 'off'}${m[2] ? ` open ${m[2]}` : ''}`);
  listeners.forEach((l) => l());
  const view = m[2] as 'main' | 'sets' | 'seals' | undefined;
  if (on && view && navigationRef.isReady()) navigationRef.navigate('ActivityTab', { screen: 'SurahSets', params: { view } });
  return true;
}

export function e2eSurahSetsOn(): boolean {
  return on;
}

/** Home draws its memorizing card from the switch: it is told when the link turns it on or off (release/surahSets' hook). */
export function onSurahSetsChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
