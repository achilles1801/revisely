// A take checked on the phone is kept for the lab like one on the server (BEHAVIOUR.md RECITE-26). The engine keeps nothing,
// so its `ready` names no take (0.2.3: {"type":"ready","v":2,"engine":…,"protocol":…,"from":0}); the phone names it. Without a
// name a phone take was never kept and its "Not a mistake" labels went nowhere (Majd's first phone takes, Dec 7 2026).
import fc from 'fast-check';
import type { LiveEvent } from '../../../src/lib/reciteLive/contract';
import type { StartFrame } from '../../../src/lib/reciteLive/feed';
import { EngineBridge, EngineFrames, localFeed } from '../../../src/lib/reciteLive/localFeed';
import type { PhoneTakeEnd } from '../../../src/lib/reciteLive/phoneTake';

const START: StartFrame = {
  type: 'start', s: 2, a: 6, s2: null, a2: null, mon: 4, mot: 4, aar: 0, letters: true, tajweed: false, keep: true,
};
const flush = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

/** One take on a fake engine that says `ready` as the given one does, then its final answer. */
async function take(engineName: string | null): Promise<{ ready: string | null; end: PhoneTakeEnd | undefined }> {
  let listener: ((e: EngineFrames) => void) | null = null;
  const engine: EngineBridge = {
    start: async () => ({ take: 1 }),
    feed: () => undefined,
    control: () => undefined,
    finish: () => undefined,
    close: () => undefined,
    onFrames: (l) => {
      listener = l;
      return () => (listener = null);
    },
  };
  const ends: PhoneTakeEnd[] = [];
  const events: LiveEvent[] = [];
  const c = localFeed({
    engine,
    asked: { on: 'phone', why: 'forced' },
    fallback: () => {
      throw new Error('never the server');
    },
    onPhoneEnd: (e) => ends.push(e),
  })(START, { onEvent: (e) => events.push(e), onClose: () => undefined });
  await flush();
  const ready = { type: 'ready', v: 2, engine: 'recite-core 0.2.3', protocol: 9, from: 0, ...(engineName ? { take: engineName } : {}) };
  const done = { type: 'done', result: { v: 2, from: 48707, to: 48717, secs: 9, marks: [], score: null, why: 'end' } };
  listener!({ take: 1, frames: [JSON.stringify(ready), JSON.stringify(done)], code: 0 });
  c.close();
  const r = events.find((e) => e.type === 'ready');
  return { ready: r && r.type === 'ready' ? r.take : null, end: ends[0] };
}

it('[RECITE-26] a phone take always has a name, the same in the take and in its report, its own, and the engine’s when it gives one', async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(fc.option(fc.stringMatching(/^[a-z0-9-]{1,24}$/)), { minLength: 1, maxLength: 6 }), async (names) => {
      const seen = new Set<string>();
      for (const engineName of names) {
        const { ready, end } = await take(engineName);
        expect(typeof ready).toBe('string');
        expect(end?.how).toBe('done');
        expect(end?.take).toBe(ready);
        if (engineName) expect(ready).toBe(engineName);
        else {
          expect(seen.has(ready!)).toBe(false);
          seen.add(ready!);
        }
      }
    }),
    { numRuns: 40 },
  );
});
