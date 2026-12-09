// How Not clear shows on the page (RECITE-41): the pick, and whether it is drawn while a take runs.

import { setUnclearLookForTests, unclearDrawn, unclearLook } from '../unclearLook';
import { anyAmber, markFill, markFirm, toneFill } from '../../../components/reciteLive/markColours';
import { cueSoundOf } from '../../reciteLive/mistakeCue';
import type { Mark } from '../../reciteLive/contract';
import { paletteV2 } from '../../../theme/v2';

afterEach(() => setUnclearLookForTests(undefined));

describe('unclearLook', () => {
  it('is amber under Jest unless a test picks another (the store app, tests and E2E builds draw it as before)', () => {
    expect(unclearLook()).toBe('amber');
    setUnclearLookForTests('under');
    expect(unclearLook()).toBe('under');
  });
});

describe('Red for every mistake', () => {
  const p = paletteV2(false, 'indigo');
  const mark = (extra: Partial<Mark>): Mark => ({ id: 'm', w: 1, ayah: [1, 1], kind: 'word', sure: 'clear', ...extra });
  const harakat = mark({ kind: 'harakat' });
  const letter = mark({ kind: 'letter' });
  const unclear = mark({ kind: 'harakat', sure: 'likely' });

  it('every mistake is red, a wrong haraka or letter too, and amber is only Not clear', () => {
    setUnclearLookForTests('red');
    expect([markFill(p, mark({})), markFill(p, harakat), markFill(p, letter), markFill(p, unclear)]).toEqual([p.markWord, p.markWord, p.markWord, p.markSlip]);
    expect(markFirm(p, harakat)).toBe(p.markWordFirm);
    expect(toneFill(p, 'slip')).toBe(p.markWord);
    // The first amber line comes for Not clear alone.
    expect(anyAmber([harakat])).toBe(false);
    expect(anyAmber([unclear])).toBe(true);
  });

  it('the sounds stay apart: a wrong haraka still sounds as amber did (Majd, Nov 27 2026)', () => {
    setUnclearLookForTests('red');
    expect([cueSoundOf(mark({})), cueSoundOf(harakat), cueSoundOf(letter)]).toEqual(['word', 'slip', 'slip']);
  });

  it('any other look keeps the colours by what a mark is about', () => {
    for (const look of ['under', 'amber', 'after'] as const) {
      setUnclearLookForTests(look);
      expect(markFill(p, harakat)).toBe(p.markSlip);
    }
  });
});

describe('unclearDrawn', () => {
  it('only after the take: never while it runs, as amber once it has stopped', () => {
    expect(unclearDrawn('after', true)).toBe(false);
    expect(unclearDrawn('after', false)).toBe(true);
  });

  it('the other looks always draw it', () => {
    for (const look of ['under', 'amber', 'red'] as const) {
      expect(unclearDrawn(look, true)).toBe(true);
      expect(unclearDrawn(look, false)).toBe(true);
    }
  });
});
