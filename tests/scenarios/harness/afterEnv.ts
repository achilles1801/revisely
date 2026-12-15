import { cleanup } from '@testing-library/react-native';
import { closeAllPhones } from './phone';
import { restoreClock } from './clock';
import { setOnline } from './netinfo';
import { resetNotifications } from './notifications';

// The scenarios drive the store app's screens as they were before 1.0.5 (Majd released everything in his Revisely Dev
// on Dec 15 2026): each rule they check holds there, switched off. A file run as Revisely Dev keeps Dev's screens,
// which are 1.0.5's; E2E covers the store build itself.
// Required here, not imported at the top: a module this file loads before a test file's jest.mock calls is loaded without
// them (Report a problem's Sentry stand-in, SET-3, was bypassed that way).
const release = () => require('../../../src/lib/release/testing') as typeof import('../../../src/lib/release/testing');
const ramadan = () => require('../../../src/lib/ramadanTheme') as typeof import('../../../src/lib/ramadanTheme');
beforeEach(() => {
  release().storeAppBefore105(true, { storeOnly: true });
  ramadan().__setRamadanReleasedForTests(false);
});

afterEach(async () => {
  release().storeAppBefore105(false);
  ramadan().__resetRamadanThemeForTests();
  await closeAllPhones();
  // Screens rendered on their own (component scenarios) come down too, and no sheet of this test
  // holds a turn (v2/modalTurn) or stays presented (harness/modal) in the next: one left open would
  // keep the next test's sheets waiting, or have them refused.
  cleanup();
  require('react-native/Libraries/Modal/Modal').resetModalsForTests();
  require('../../../src/components/v2/modalTurn').resetModalTurnsForTests();
  setOnline(true);
  resetNotifications();
  restoreClock();
});
