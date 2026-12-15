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
  it('is everyone’s with 1.0.5 (Majd, Dec 15 2026); off, Revisely Dev’s alone', () => {
    expect(RING_OPENS_RELEASED).toBe(true);
    onAPhone();
    dev(false);
    expect(ringOpensEnabled()).toBe(true);
  });
  it('under Jest only where a test turns it on (E2E builds alike: EXPO_PUBLIC_E2E is inlined as they are bundled)', () => {
    dev(true);
    expect(ringOpensEnabled()).toBe(RING_OPENS_RELEASED);
    setRingOpensForTests(false);
    expect(ringOpensEnabled()).toBe(false);
    setRingOpensForTests(true);
    expect(ringOpensEnabled()).toBe(true);
  });
});
