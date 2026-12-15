// "Check again at Stop" (BEHAVIOUR.md ONDEV-6): the summary at Stop's B, asked for in a take's start frame (`stopCheck`).
// Only Revisely Dev asks, only on a Mark mistakes take, only with the switch on; nothing else about the take changes; the
// row is offered only by an engine that says it has the small check; anything kept on the phone that isn't "on" is off.
import fc from 'fast-check';
import { startFrameFor } from '../../../src/components/reciteLive/useLiveRecitation';
import { parseReciteCheckSettings, RECITE_CHECK_DEFAULTS } from '../../../src/lib/reciteCheck/settings';
import { stopCheckOffered, type EngineInfo } from '../../../src/lib/reciteLive/where';
import { runs } from './fixtures';

// Revisely Dev or the store app, per generated case (lib/variant).
jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => mockApp.dev }));
const mockApp = { dev: false };

afterEach(() => {
  mockApp.dev = false;
});

describe('Check again at Stop', () => {
  it('[ONDEV-6] a Mark mistakes take asks for B in the store app (Majd’s pick, 1.0.5) and in Revisely Dev with the switch on; nothing else in the frame changes', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 604 }),
        fc.constantFrom<'recite' | 'check'>('recite', 'check'),
        fc.boolean(),
        fc.boolean(),
        fc.constantFrom<'words' | 'strict'>('words', 'strict'),
        fc.boolean(),
        (page, mode, dev, on, level, anywhere) => {
          mockApp.dev = dev;
          const frame = startFrameFor(page, mode, { ...RECITE_CHECK_DEFAULTS, level, stopCheck: on }, anywhere);
          expect(frame.stopCheck).toBe(mode === 'check' && (dev ? on : true) ? true : undefined);
          // Nothing else changes: the frame with the switch off, its own stopCheck aside (the store app asks whatever it is).
          const { stopCheck: _b, ...rest } = frame;
          const { stopCheck: _off, ...offRest } = startFrameFor(page, mode, { ...RECITE_CHECK_DEFAULTS, level, stopCheck: false }, anywhere);
          expect(rest).toEqual(offRest);
        },
      ),
      { numRuns: runs(300) },
    );
  });

  it('[ONDEV-6] the row is offered only by an engine that says it has the small check', () => {
    const can = fc.record(
      {
        letters: fc.boolean(),
        tajweed: fc.boolean(),
        names: fc.boolean(),
        controls: fc.boolean(),
        clips: fc.boolean(),
        small: fc.oneof(fc.boolean(), fc.constant(undefined)),
      },
      { requiredKeys: [] },
    );
    const info = fc.oneof(
      fc.constant(null),
      fc.record({ version: fc.constantFrom('recite-core 0.2.3', 'recite-core 0.2.4'), can: fc.oneof(can, fc.constant(undefined)) }, { requiredKeys: ['version'] }),
    );
    fc.assert(
      fc.property(info, (i) => {
        expect(stopCheckOffered(i as EngineInfo | null)).toBe((i as EngineInfo | null)?.can?.small === true);
      }),
      { numRuns: runs(300) },
    );
  });

  it('[ONDEV-6] off unless turned on: whatever this phone kept that isn’t true reads as A', () => {
    fc.assert(
      fc.property(fc.oneof(fc.constant(undefined), fc.constant(null), fc.boolean(), fc.string(), fc.integer(), fc.constant('true')), (kept) => {
        const s = parseReciteCheckSettings(JSON.stringify({ ...RECITE_CHECK_DEFAULTS, stopCheck: kept }));
        expect(s.stopCheck).toBe(kept === true);
      }),
      { numRuns: runs(200) },
    );
    expect(parseReciteCheckSettings(null).stopCheck).toBe(false);
  });
});
