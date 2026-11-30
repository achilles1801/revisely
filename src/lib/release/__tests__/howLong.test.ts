import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDevVariant } from '../../variant';
import { HOW_LONG, HOW_LONG_KEY, howLong, loadHowLong, setHowLong, setHowLongForTests } from '../howLong';

jest.mock('../../variant', () => ({ ...jest.requireActual('../../variant'), isDevVariant: jest.fn(() => false) }));
const dev = (on: boolean) => (isDevVariant as jest.Mock).mockReturnValue(on);

beforeEach(async () => {
  dev(false);
  setHowLongForTests(undefined);
  await AsyncStorage.clear();
});

describe('[ACT-50] which of the four is on', () => {
  it('is today’s Pace until one is chosen, and the chosen one is kept for the next start', async () => {
    dev(true);
    expect(howLong()).toBe('pace');
    await setHowLong('rings');
    expect(howLong()).toBe('rings');
    expect(await AsyncStorage.getItem(HOW_LONG_KEY)).toBe('rings');
    // The next start: asked for, it reads what the phone kept, once.
    setHowLongForTests(undefined);
    await AsyncStorage.setItem(HOW_LONG_KEY, 'hour');
    expect(howLong()).toBe('pace');
    await new Promise((r) => setTimeout(r, 0));
    expect(howLong()).toBe('hour');
const reads = (AsyncStorage.getItem as jest.Mock).mock.calls.length;
    howLong();
    expect((AsyncStorage.getItem as jest.Mock).mock.calls).toHaveLength(reads);
  });
  it('the store app has today’s Pace, whatever the phone kept', async () => {
    for (const each of HOW_LONG) {
      dev(true);
      await setHowLong(each);
      dev(false);
      expect(howLong()).toBe('pace');
    }
  });
  it('what the phone kept, read late, doesn’t undo a choice made meanwhile', async () => {
    dev(true);
    await AsyncStorage.setItem(HOW_LONG_KEY, 'hour');
    const late = loadHowLong();
    void setHowLong('home');
    await late;
    expect(howLong()).toBe('home');
  });
  it('something else kept there is nothing chosen', async () => {
    dev(true);
    for (const bad of ['', 'both', '{"a":1}']) {
      await AsyncStorage.setItem(HOW_LONG_KEY, bad);
      await loadHowLong();
      expect(howLong()).toBe('pace');
    }
  });
});
