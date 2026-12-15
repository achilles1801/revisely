import { cleanup } from '@testing-library/react-native';
import { closeAllPhones } from './phone';
import { restoreClock } from './clock';
import { setOnline } from './netinfo';
import { resetNotifications } from './notifications';
import { storeAppBefore105 } from '../../../src/lib/release/testing';
import { __resetRamadanThemeForTests, __setRamadanReleasedForTests } from '../../../src/lib/ramadanTheme';

// The scenarios drive the store app's screens as they were before 1.0.5 (Majd released everything in his Revisely Dev
// on Dec 15 2026): each rule they check holds there, switched off. A file run as Revisely Dev keeps Dev's screens,
// which are 1.0.5's; E2E covers the store build itself.
beforeEach(() => {
  storeAppBefore105(true, { storeOnly: true });
  __setRamadanReleasedForTests(false);
});

afterEach(async () => {
  storeAppBefore105(false);
  __resetRamadanThemeForTests();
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
