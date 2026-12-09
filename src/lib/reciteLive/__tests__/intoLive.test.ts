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
  it('names the surah and ayah it went into, and an ending swapped as such', () => {
    const jump = mark('j', { into: { w: 40, ayah: [2, 262] } }) as IntoMark;
    expect(plainText(intoBarText(jump))).toBe('You continued with Al-Baqarah 2:262');
    expect(plainText(intoBarSpoken(jump))).toBe('You continued with Al-Baqarah, ayah 262, a similar ayah');
    const ending = mark('e', { into: { w: 41, ayah: [2, 5], ending: true } }) as IntoMark;
    expect(plainText(intoBarText(ending))).toBe('You ended it as Al-Baqarah 2:5 ends');
  });
});
