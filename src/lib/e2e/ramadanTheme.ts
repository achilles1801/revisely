// E2E builds only: the Ramadan theme (Revisely Dev's, THEME-1), on or off, for a flow's screenshots with it as Majd's phone has it
// (37-home-memorizing-cards.yaml). The app's memory: again after a cold start.
//
//   revisely://e2e/ramadan?choice=on

import { offerRamadanThemeForE2E, setRamadanChoice } from '../ramadanTheme';

export function handleRamadanLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/ramadan\?choice=(on|off)/.exec(url);
  if (!m) return false;
  offerRamadanThemeForE2E();
  void setRamadanChoice(m[1] as 'on' | 'off');
  console.log(`[e2e] ramadan ${m[1]}`);
  return true;
}
