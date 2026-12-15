import { cleanup } from '@testing-library/react-native';
import { closeAllPhones } from './phone';
import { restoreClock } from './clock';
import { setOnline } from './netinfo';
import { resetNotifications } from './notifications';

// The scenarios drive the store app as 1.0.5 ships it: every release switch as it is set. A file run as Revisely Dev
// sets that variant itself.
// Required here, not imported at the top: a module this file loads before a test file's jest.mock calls is loaded without
// them (Report a problem's Sentry stand-in, SET-3, was bypassed that way).
const ramadan = () => require('../../../src/lib/ramadanTheme') as typeof import('../../../src/lib/ramadanTheme');

afterEach(async () => {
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
