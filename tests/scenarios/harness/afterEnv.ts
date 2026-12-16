import { cleanup } from '@testing-library/react-native';
import { closeAllPhones } from './phone';
import { restoreClock } from './clock';
import { setOnline } from './netinfo';
import { resetNotifications } from './notifications';

// An animation on the JavaScript driver runs on frame time, as on a phone. React Native's TimingAnimation reads Date.now()
// for each frame, and the scenario clock (harness/clock) stands Date still, so such an animation never ended: a sheet with
// a text field, which slides on that driver (SHEET-2), never finished closing. Each frame's one reading is the time since
// the animation started, on the real clock; everything else, its end callback included, still reads the scenario clock.
{
  const TimingAnimation = require('react-native/Libraries/Animated/animations/TimingAnimation').default;
  // Its first frame after it (re)starts, on the real clock.
  const firstFrame = new WeakMap<object, { startTime: number; real: number }>();
  const onUpdate = TimingAnimation.prototype.onUpdate;
  TimingAnimation.prototype.onUpdate = function (this: { _startTime: number }) {
    let first = firstFrame.get(this);
    if (!first || first.startTime !== this._startTime) {
      first = { startTime: this._startTime, real: performance.now() };
      firstFrame.set(this, first);
    }
    const scenarioNow = Date.now;
    const frame = this._startTime + (performance.now() - first.real);
    Date.now = () => {
      Date.now = scenarioNow;
      return frame;
    };
    try {
      return onUpdate.call(this);
    } finally {
      Date.now = scenarioNow;
    }
  };
}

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
  setOnline(true);
  resetNotifications();
  restoreClock();
});
