// Where the reciter went, said as it happens (RECITE-45): which marks say it, and how.

import type { Mark } from '../contract';
import { intoBarSpoken, intoBarText, newInto, type IntoMark } from '../intoLive';
import { plainText } from '../../passages';

const mark = (id: string, extra: Partial<Mark> = {}): Mark => ({ id, w: 30, ayah: [2, 261], kind: 'word', sure: 'clear', ...extra });

describe('newInto', () => {
  it('a mark that names where the reciter went, once: never sent again, never one without it', () => {
    const seen = new Set<string>();
    const jump = mark('j', { detail: 'replaced', heard: 'ثُمَّ لَا يُتْبِعُونَ', heardExact: true, into: { w: 40, ayah: [2, 262] } });
    expect(newInto(seen, [mark('plain'), jump]).map((m) => m.id)).toEqual(['j']);
    expect(newInto(seen, [jump])).toEqual([]);
  });
});

describe('intoBarText', () => {
  it('[RECITE-49] names the surah and ayah it went into first, and an ending swapped as such', () => {
    const jump = mark('j', { into: { w: 40, ayah: [2, 262] } }) as IntoMark;
    expect(plainText(intoBarText(jump))).toBe('Al-Baqarah 2:262, a similar ayah');
    expect(plainText(intoBarSpoken(jump))).toBe('You continued with Al-Baqarah, ayah 262, a similar ayah');
    const ending = mark('e', { into: { w: 41, ayah: [2, 5], ending: true } }) as IntoMark;
    expect(plainText(intoBarText(ending))).toBe('Ended as Al-Baqarah 2:5 ends');
  });

  it('[RECITE-49] where other ayat read the same as far as was heard, any of them could be it: it says so', () => {
    // «وَمَا بَيْنَهُمَا فِي سِتَّةِ أَيَّامٍ» is in 25:59, 32:4 and 50:38: the Scoreboard's real jumps named one of a family.
    const one = mark('o', { ayah: [57, 4], into: { w: 40, ayah: [25, 59], also: [[32, 4]] } }) as IntoMark;
    expect(plainText(intoBarText(one))).toBe('Al-Furqan 25:59 or 1 other like it');
    expect(plainText(intoBarSpoken(one))).toBe('You continued with Al-Furqan, ayah 59, a similar ayah, and 1 other');
    const two = mark('t', { ayah: [57, 4], into: { w: 40, ayah: [25, 59], also: [[32, 4], [50, 38]] } }) as IntoMark;
    expect(plainText(intoBarText(two))).toBe('Al-Furqan 25:59 or 2 others like it');
  });
});
