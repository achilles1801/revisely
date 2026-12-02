import { isDevVariant } from '../../variant';
import { RING_OPENS_RELEASED, ringOpensEnabled, setRingOpensForTests } from '../ringOpens';

jest.mock('../../variant', () => ({ ...jest.requireActual('../../variant'), isDevVariant: jest.fn(() => false) }));
const dev = (on: boolean) => (isDevVariant as jest.Mock).mockReturnValue(on);

const env = { ...process.env };
afterEach(() => {
  process.env = { ...env };
  setRingOpensForTests(undefined);
});
/** As on a phone: not Jest, not an E2E build. */
const onAPhone = () => {
  process.env = { ...env, NODE_ENV: 'production' };
};

describe('[HOME-15] the ring as the button', () => {
  it('is Revisely Dev’s alone until released: the store app’s ring stays a picture', () => {
    expect(RING_OPENS_RELEASED).toBe(false);
    onAPhone();
    dev(true);
    expect(ringOpensEnabled()).toBe(true);
    dev(false);
    expect(ringOpensEnabled()).toBe(false);
  });
  it('under Jest only where a test turns it on (E2E builds alike: EXPO_PUBLIC_E2E is inlined as they are bundled)', () => {
    dev(true);
    expect(ringOpensEnabled()).toBe(false);
    setRingOpensForTests(true);
    expect(ringOpensEnabled()).toBe(true);
  });
});
