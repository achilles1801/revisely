// An account that can't be moved to the mushaf's own ajzaʼ is counted (SCHED-2), and nothing says whose it is: through Sentry's
// own client, with the signed-in account set as the app sets it, and put on the event again by a stand-in for the phone's SDK.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sentry from '@sentry/browser';

jest.mock('@sentry/react-native', () => jest.requireActual('@sentry/browser'));
import { forgetNotMoved, reportNotMoved } from '../juzSwitchReport';

const UID = 'someones-account-id';
const sent: Record<string, unknown>[] = [];
beforeAll(() => {
  Sentry.init({
    dsn: 'https://key@example.invalid/1',
    defaultIntegrations: false,
    // The device's own SDK does this on a phone (devicecontext): the account and what was done, on every event.
    integrations: [{ name: 'Device', processEvent: (e) => ({ ...e, user: { id: UID }, breadcrumbs: [{ message: `users/${UID}` }] }) }],
    transport: (o) => Sentry.createTransport(o, async ({ body }) => {
      const [, item, event] = String(body).split('\n');
      if (JSON.parse(item).type === 'event') sent.push(JSON.parse(event));
      return { statusCode: 200 };
    }),
  });
  Sentry.setUser({ id: UID });
});
beforeEach(async () => {
  sent.length = 0;
  await AsyncStorage.clear();
});
const told = async () => {
  await Sentry.flush(1000);
  return sent.map((e) => (e.tags as Record<string, string>).juz_switch);
};

it('[SCHED-2] refused: told once, and once more a week on, with no account on it', async () => {
  for (const day of ['2027-02-01', '2027-02-01', '2027-02-02', '2027-02-07']) await reportNotMoved(UID, day, 'refused');
  expect(await told()).toEqual(['refused']);
  for (const day of ['2027-02-08', '2027-02-09', '2027-03-09']) await reportNotMoved(UID, day, 'refused');
  expect(await told()).toEqual(['refused', 'not_moved_in_a_week']);
  for (const e of sent) {
    expect(JSON.stringify(e)).not.toContain(UID);
    expect(e.user).toBeUndefined();
    expect(e.breadcrumbs).toBeUndefined();
    expect(e.tags).toEqual({ juz_switch: expect.any(String), juz_switch_why: 'refused', app_variant: 'store' });
  }
  // Another report goes out as it always did: only this one leaves the account out.
  Sentry.captureMessage('something else');
  await Sentry.flush(1000);
  expect(sent[2].user).toEqual({ id: UID });
});

it('[SCHED-2] a day with pages added to today is ordinary: told only when a week of them has passed', async () => {
  await reportNotMoved(UID, '2027-02-01', 'today_added');
  await reportNotMoved(UID, '2027-02-05', 'today_added');
  expect(await told()).toEqual([]);
  await reportNotMoved(UID, '2027-02-08', 'today_added');
  expect(await told()).toEqual(['not_moved_in_a_week']);
});

it('[SCHED-2] moved: it is forgotten; what can’t be read starts again', async () => {
  await reportNotMoved(UID, '2027-02-01', 'today_added');
  await forgetNotMoved(UID);
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
  await AsyncStorage.setItem(`@revisely_juz_switch_not_moved:v1:${UID}`, '{');
  await reportNotMoved(UID, '2027-02-20', 'today_added');
  expect(await told()).toEqual([]);
});
