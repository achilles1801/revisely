// E2E builds only (EXPO_PUBLIC_E2E=1): src/dev/install loads this first, before
// Firebase starts, under a test the release bundler drops (it inlines the
// variable as undefined, so `undefined === '1'` folds away with the require).
// What it sets up, and how flows drive it: .maestro/README.md.

import { AppState, Linking } from 'react-native';
import { handleActivityRowsLink } from './activityRows';
import { handleMarkCardLink } from './markCard';
import { handleSheetKeyboardLink } from './sheetKeyboard';
import { handleClockLink, installClock } from './clock';
import { applyE2ELanguage, handleLanguageLink } from './language';
import { handleRecordingsLink, installDemoRecordings } from './demoRecordings';
import { handleVerseLink, installDemoTranslations } from './demoTranslations';
import { flushE2ELog, installLog } from './log';
import { handleNetworkLink, installNetwork } from './network';
import { handleThemeLink, pinFreshTheme } from './theme';
import { handleUpdateLink } from './updates';
import { handleJournalDesignLink } from './journalDesign';
import { handleHomeRingLink } from './homeRing';
import { handleSurahSetsLink } from './surahSets';
import { handleHomeV3Link } from './homeV3';
import { handleInsightsPagesLink } from './insightsPages';
import { handleMemorizedPickerLink } from './memorizedPicker';
import { handleReciteLiveLink } from './reciteLive';
import { handleVoiceSearchLink } from './voiceSearch';
import { handleBeginnerPathLink } from './beginnerPath';
import { handleSurahPicksLink } from './surahPicks';
import { handleMemorizationPageLink } from './memorizationPage';
import { handlePaceVariantLink } from './paceVariant';
import { handleRamadanLink } from './ramadanTheme';
import { handleOneClockLink } from './oneClock';
import { handleMistakesFirstLink, handleSummaryPageLink } from './mistakesFirst';
import { handleHomeCardLink } from './homeMemorizingCard';

let installed = false;
let ready: Promise<void> = Promise.resolve();

function handle(url: string | null | undefined): void {
  if (!url) return;
  if (handleClockLink(url)) return;
  if (handleRecordingsLink(url)) return;
  if (handleVerseLink(url)) return;
  if (handleUpdateLink(url)) return;
  if (handleReciteLiveLink(url)) return;
  if (handleMemorizedPickerLink(url)) return;
  if (handleJournalDesignLink(url)) return;
  if (handleInsightsPagesLink(url)) return;
  if (handleHomeRingLink(url)) return;
  if (handleSurahSetsLink(url)) return;
  if (handleHomeV3Link(url)) return;
  if (handleVoiceSearchLink(url)) return;
  if (handleBeginnerPathLink(url)) return;
  if (handleSurahPicksLink(url)) return;
  if (handleMemorizationPageLink(url)) return;
  if (handlePaceVariantLink(url)) return;
  if (handleRamadanLink(url)) return;
  if (handleOneClockLink(url)) return;
  if (handleMistakesFirstLink(url)) return;
  if (handleSummaryPageLink(url)) return;
  if (handleHomeCardLink(url)) return;
  if (handleThemeLink(url)) return;
  if (handleLanguageLink(url)) return;
  if (handleActivityRowsLink(url)) return;
  if (handleMarkCardLink(url)) return;
  if (handleSheetKeyboardLink(url)) return;
  handleNetworkLink(url);
}

export function installE2E(): void {
  if (installed) return;
  installed = true;
  installLog();
  installClock();
  installNetwork();
  installDemoRecordings();
  installDemoTranslations();
  // `[e2e] link <url>` is what tells the runner a link got here (.maestro/scripts/ios-bin/xcrun): keep its words.
  const take = (url: string | null) => {
    // eslint-disable-next-line no-console
    if (url) console.log(`[e2e] link ${url}`);
    handle(url);
  };
  Linking.addEventListener('url', ({ url }) => take(url));
  AppState.addEventListener('change', (state) => {
    // eslint-disable-next-line no-console
    console.log(`[e2e] app ${state}`);
    if (state !== 'active') flushE2ELog();
  });
  // A cold start from a link (openLink with the app closed): the app waits for
  // it (E2ERoot), so the first screen already runs at the flow's time.
  const link = Linking.getInitialURL()
    .then(take)
    .catch(() => undefined);
  // The language a flow asked for (subflows/language.yaml), before the first screen: English otherwise.
  ready = Promise.all([link, pinFreshTheme(), applyE2ELanguage()]).then(() => undefined);
  // eslint-disable-next-line no-console
  console.log('[e2e] installed: revisely-e2e-build');
}

/** Resolves once a launch link, if any, has been applied (and the fresh install's theme and the language chosen). */
export function e2eReady(): Promise<void> {
  return ready;
}
