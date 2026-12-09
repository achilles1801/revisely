// How Not clear shows on the page (RECITE-41): the pick, and whether it is drawn while a take runs.

import { setUnclearLookForTests, unclearDrawn, unclearLook } from '../unclearLook';
import { amberAllUnclear, amberNoteKey, anyAmber, markFill, markFirm, toneFill } from '../../../components/reciteLive/markColours';
import { t } from '../../../i18n';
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

// The first amber line said "Amber: a wrong haraka…" even when what showed was a Not clear line, never counted, and the
// bar has room for its first words alone (Dec 9 2026).
describe('[RECITE-31] [RECITE-41] the first amber line leads with what showed', () => {
  const mark = (extra: Partial<Mark>): Mark => ({ id: 'm', w: 1, ayah: [1, 1], kind: 'harakat', sure: 'clear', ...extra });
  const slip = mark({});
  const unclear = mark({ sure: 'likely' });
  const word = mark({ kind: 'word' });

  it('a Not clear alone among the amber marks, whatever else is red; a slip among them, the slip', () => {
    expect(amberAllUnclear([unclear], false)).toBe(true);
    expect(amberAllUnclear([unclear, word], false)).toBe(true);
    expect(amberAllUnclear([unclear, slip], false)).toBe(false);
    expect(amberAllUnclear([slip], false)).toBe(false);
    expect(amberAllUnclear([word], false)).toBe(false);
  });

  it('a line under the word: Not clear first when it showed first, its first words saying so', () => {
    expect(t(`reciteLive.bar.${amberNoteKey('under', false, true)}`)).toMatch(/^Not clear: a line under a word, never counted\./);
    expect(t(`reciteLive.bar.${amberNoteKey('under', false, false)}`)).toMatch(/^Amber: a wrong haraka or letter\./);
  });

  it('amber like a wrong haraka: not clear first when it showed first; the other looks as they were', () => {
    expect(t(`reciteLive.bar.${amberNoteKey('amber', false, true)}`)).toMatch(/^Amber: not clear, never counted, or a wrong haraka/);
    expect(amberNoteKey('amber', false, false)).toBe('amberNote');
    expect(amberNoteKey('after', false, true)).toBe('amberNoteSlip');
    expect(amberNoteKey('red', true, true)).toBe('amberNoteUnclear');
  });
});
