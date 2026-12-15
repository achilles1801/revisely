// For the scenario harness only, until the scenarios are rewritten to 1.0.5's screens (Store scenarios 1.0.5, the PR after
// this one): the store app as it was before 1.0.5 (Majd, Dec 15 2026, released everything in his Revisely Dev). The unit
// tests no longer use it: they test the store app as it ships. Never imported by the app.
import { setAccountDesignReleasedForTests } from './accountDesign';
import { setActivityOneTabForTests } from './activityOneTab';
import { setBeginnerPathForTests } from './beginnerPath';
import { DevArea, setDevAreaReleasedForTests } from './devFeatures';
import { setFixedStaysForTests } from './fixedStaysMistake';
import { setHearPhraseForTests } from './hearPhrase';
import { setHomeRingForTests } from './homeRing';
import { setHomeV3ForTests } from './homeV3';
import { setJournalDesignReleasedForTests } from './journalDesign';
import { setMarkCardLineForTests } from './markCardLine';
import { setMemorizedEntryEditForTests } from './memorizedEntryEdit';
import { setMemorizedInSettingsForTests } from './memorizedInSettings';
import { setMemorizedLineForTests } from './memorizedLine';
import { setStrictReleasedForTests } from './mistakeDetection';
import { setMemorizingForTests } from './memorizing';
import { setOneClockForTests } from './oneClock';
import { setPremiumFirstForTests } from './premiumFirst';
import { setRemindersWhileAwayReleasedForTests } from './remindersWhileAway';
import { setRingOpensForTests } from './ringOpens';
import { setSignInBForTests } from './signInB';
import { setSurahPicksByAyahForTests } from './surahPicksByAyah';
import { setSurahSetsForTests } from './surahSets';
import { isDevVariant } from '../variant';

const AREAS: readonly DevArea[] = ['countTime', 'rateAsk', 'revoQuran', 'memorizingExtras', 'picks', 'reciteExtras', 'athan'];

const SETTERS: readonly ((on: boolean | undefined) => void)[] = [
  setAccountDesignReleasedForTests,
  setActivityOneTabForTests,
  setBeginnerPathForTests,
  setFixedStaysForTests,
  setHearPhraseForTests,
  setHomeRingForTests,
  setHomeV3ForTests,
  setJournalDesignReleasedForTests,
  setMarkCardLineForTests,
  setMemorizedEntryEditForTests,
  setMemorizedInSettingsForTests,
  setMemorizedLineForTests,
  setMemorizingForTests,
  setOneClockForTests,
  setPremiumFirstForTests,
  setRemindersWhileAwayReleasedForTests,
  setRingOpensForTests,
  setSignInBForTests,
  setSurahPicksByAyahForTests,
  setSurahSetsForTests,
  setStrictReleasedForTests,
];

/**
 * In a test file written for the store app's earlier screens:
 *   beforeEach(() => storeAppBefore105(true));
 *   afterEach(() => storeAppBefore105(false));
 * true turns every 1.0.5 release off (as the store app was); false puts each back as its switch says.
 */
export function storeAppBefore105(on: boolean, opts: { storeOnly?: boolean } = {}): void {
  // storeOnly (the scenario harness): a file run as Revisely Dev keeps everything as Dev has it.
  if (on && opts.storeOnly && isDevVariant()) return;
  // A scenario file that tests the store app as 1.0.5 ships says so (globalThis.__storeAs105).
  if (on && opts.storeOnly && (globalThis as { __storeAs105?: boolean }).__storeAs105) return;
  // A test that mocks a release module has no setter there: it decides that switch itself.
  for (const set of SETTERS) if (typeof set === 'function') set(on ? false : undefined);
  for (const area of AREAS) setDevAreaReleasedForTests(area, on ? false : undefined);
}

const BY_NAME: Readonly<Record<string, (on: boolean | undefined) => void>> = {
  activityOneTab: setActivityOneTabForTests,
  journalDesign: setJournalDesignReleasedForTests,
};

/**
 * A scenario file run as Revisely Dev that still drives a screen from before 1.0.5 names its switches
 * (globalThis.__scenarioSwitchesOff); each cold start turns them off in its own modules (harness/phone).
 */
export function scenarioSwitchesOff(): void {
  for (const name of (globalThis as { __scenarioSwitchesOff?: string[] }).__scenarioSwitchesOff ?? []) BY_NAME[name]?.(false);
}
