import { cleanup } from '@testing-library/react-native';
import { closeAllPhones } from './phone';
import { restoreClock } from './clock';
import { setOnline } from './netinfo';
import { resetNotifications } from './notifications';
import { runAnimationsOnFrameTime } from './animationFrames';

// JS-driven animations run on frame time (harness/animationFrames), in screens rendered on their own too.
runAnimationsOnFrameTime((path) => require(path));

// The scenarios drive the store app as 1.0.5 ships it: every release switch as it is set. A file run as Revisely Dev
// sets that variant itself.
// Required here, not imported at the top: a module this file loads before a test file's jest.mock calls is loaded without
// them (Report a problem's Sentry stand-in, SET-3, was bypassed that way).
const ramadan = () => require('../../../src/lib/ramadanTheme') as typeof import('../../../src/lib/ramadanTheme');

// Each test is its own account's day, but the day's Revo spend (coachLedgerDay, REVO-4's daily share) is the emulator's,
// shared by every test that ran on that date in this worker before it. From 1.0.5 a store question also asks where it is
// (revo-locate) and sends the full guide, so earlier tests' spend put Revo to rest in later ones (REVO-34, REVO-40 on
// #1441). Each starts from a day with nothing spent, as a real day does; REVO-4's resting is the property test's.
// Scenarios only: most property files need no emulator, and run without one.
beforeEach(async () => {
  if (/\.property\.tsx?$/.test(expect.getState().testPath ?? '')) return;
  const { deleteServerDoc, listServerDocs } = require('./serverDocs') as typeof import('./serverDocs');
  for (const day of await listServerDocs('coachLedgerDay')) await deleteServerDoc(`coachLedgerDay/${day.id}`);
});

afterEach(async () => {
  ramadan().__resetRamadanThemeForTests();
  await closeAllPhones();
  // Screens rendered on their own (component scenarios) come down too, and no sheet of this test
  // holds a turn (v2/modalTurn) or stays presented (harness/modal) in the next: one left open would
  // keep the next test's sheets waiting, or have them refused.
  cleanup();
  require('react-native/Libraries/Modal/Modal').resetModalsForTests();
  require('../../../src/components/v2/modalTurn').resetModalTurnsForTests();
  // The queries kept listened to for a screen's reads (SYNC-11) are this test's alone.
  require('../../../src/services/lingeringReads').dropLingeringReads();
  setOnline(true);
  resetNotifications();
  restoreClock();
});
