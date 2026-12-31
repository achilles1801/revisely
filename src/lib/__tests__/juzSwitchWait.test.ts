// The move to the mushaf's own ajzaʼ (SCHED-2): off in the store app, on in Revisely Dev; and its wait for missed pages on offer.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { forgetWait, LONGEST_WAIT_DAYS, waitedLongEnough } from '../juzSwitchWait';
import { JUZ_DAYS_SWITCH_RELEASED, juzDaysSwitchEnabled } from '../release/juzDaysSwitch';
import { isDevVariant } from '../variant';

jest.mock('../variant', () => ({ ...jest.requireActual('../variant'), isDevVariant: jest.fn(() => false) }));
const dev = (on: boolean) => (isDevVariant as jest.Mock).mockReturnValue(on);

const UID = 'someone';
beforeEach(() => AsyncStorage.clear());

it('[SCHED-2] Revisely Dev moves accounts; the store app doesn’t until the switch is turned on', () => {
  // Turning it on: about two weeks after the release that reads the mark is in production, once few are on an older app.
  expect(JUZ_DAYS_SWITCH_RELEASED).toBe(false);
  dev(false);
  expect(juzDaysSwitchEnabled()).toBe(false);
  dev(true);
  expect(juzDaysSwitchEnabled()).toBe(true);
});

it('[SCHED-2] it waits a week from the first day it had to, however often it is asked', async () => {
  expect(LONGEST_WAIT_DAYS).toBe(7);
  for (const day of ['2027-03-25', '2027-03-25', '2027-03-26', '2027-03-31']) expect(await waitedLongEnough(UID, day)).toBe(false);
  // Over the clocks going forward (London, Mar 28).
  expect(await waitedLongEnough(UID, '2027-04-01')).toBe(true);
  // Another account on this phone has a wait of its own.
  expect(await waitedLongEnough('another', '2027-04-01')).toBe(false);
});

it('[SCHED-2] a wait that can’t be read, or from a later day than this one, starts again today', async () => {
  for (const kept of ['{"day":1}', '', '2027-05-01']) {
    await AsyncStorage.setItem(`@revisely_juz_switch_wait:v1:${UID}`, kept);
    expect(await waitedLongEnough(UID, '2027-04-10')).toBe(false);
    expect(await waitedLongEnough(UID, '2027-04-17')).toBe(true);
  }
  await forgetWait(UID);
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});
