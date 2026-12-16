// Which way the page goes for the reciter's place (RECITE-48): back only once the place holds on an earlier page.

import { BACK_HOLD_MS, cursorTurn } from '../pageFollow';
import { quranWords } from '../../recite/__fixtures__/quranWords';

// Pages of 10 words: words 0–9 are page 1, 10–19 page 2, 20–29 page 3.
const words = {
  pageOf: (w: number) => Math.floor(w / 10) + 1,
  pageRange: (p: number): [number, number] => [(p - 1) * 10, p * 10],
};
const next = (p: number) => p + 1;

describe('[RECITE-48] cursorTurn', () => {
  it('waits as long as the wait on a page’s last word (RECITE-30)', () => {
    expect(BACK_HOLD_MS).toBe(1500);
  });

  it('on the page shown: nothing turns', () => {
    expect(cursorTurn(words, 2, 10, true, next)).toBe('here');
    expect(cursorTurn(words, 2, 19, true, next)).toBe('here');
  });

  it('a later page turns at once, however the place got there', () => {
    expect(cursorTurn(words, 2, 20, true, next)).toBe('forward');
    expect(cursorTurn(words, 2, 25, false, next)).toBe('forward');
  });

  it('an earlier page waits for the place to hold there', () => {
    // A step back over the edge from page 2's first word into page 1's last words.
    expect(cursorTurn(words, 2, 8, true, next)).toBe('back');
    expect(cursorTurn(words, 3, 4, true, next)).toBe('back');
  });

  it('the first place found on an earlier page (the take’s start, or after a page turned by hand) turns at once', () => {
    expect(cursorTurn(words, 2, 8, false, next)).toBe('now');
    expect(cursorTurn(words, 2, 9, false, next)).toBe('now');
  });

  it('the last word of the page before the one shown never turns back: its next page shows there anyway', () => {
    expect(cursorTurn(words, 2, 9, true, next)).toBe('stay');
    // Two pages back is no such word: page 1's next page is 2, not 3.
    expect(cursorTurn(words, 3, 9, true, next)).toBe('back');
  });

  it('in a session whose next page jumps (341, then 562), 341’s last word is that page’s too', () => {
    const real = quranWords();
    const last341 = real.pageRange(341)[1] - 1;
    const jump = (p: number) => (p === 341 ? 562 : p + 1);
    expect(cursorTurn(real, 562, last341, true, jump)).toBe('stay');
    expect(cursorTurn(real, 562, last341 - 1, true, jump)).toBe('back');
    // Read on in the Qur'an, 341's next page is 342: 562 shown, 341's last word is a page back like any other.
    expect(cursorTurn(real, 562, last341, true, (p) => p + 1)).toBe('back');
  });

  it('no next page (the Qur’an’s end): only a turn back', () => {
    expect(cursorTurn(words, 2, 9, true, () => null)).toBe('back');
  });
});
