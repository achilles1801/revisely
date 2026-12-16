// A memorizing session in its day (BEHAVIOUR.md MEM-19, Revisely Dev): what its row says for nothing, one, a few and many, and its
// words on an SE and a Pro Max at the usual and the largest text, in English and Arabic. Widths by jest/staticFit: an estimate,
// never a device's layout.
import React from 'react';
import { Dimensions } from 'react-native';
import { render, screen } from '@testing-library/react-native';
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2 } = require('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteV2(true, 'crimson'), theme: {}, isDark: true }) };
});
import { i18n } from '../../../i18n';
import { describePassage, plainText } from '../../../lib/passages';
import type { MemorizingSession } from '../../../lib/memorizing/session';
import { allOf, tooWide, type HostNode } from '../../../../jest/staticFit';
import { SessionRow, sessionDid, sessionTime } from '../SessionRow';

const session = (over: Partial<MemorizingSession> = {}): MemorizingSession => ({
  v: 1, id: 's', day: '2026-11-30', startedAt: new Date(2026, 10, 30, 23, 48).getTime(), endedAt: 0, timedSecs: 0, heldSecs: 0, pages: [378], ayahs: [], recordings: [], takes: [], listened: null, ...over,
});

afterEach(async () => {
  await i18n.changeLanguage('en');
  jest.restoreAllMocks();
});

describe('[MEM-19] what a session’s row says', () => {
  it('its time: the timer’s, or on the page; none at all is a session', () => {
    expect(sessionTime(session({ timedSecs: 720, heldSecs: 900 }))).toBe('12 min timed');
    expect(sessionTime(session({ heldSecs: 250 }))).toBe('4 min on the page');
    // To the nearest minute: a few seconds say no time (MEM-19).
    // Under 15 seconds is no time; from 15 a minute (Majd, Dec 5 2026: "should be under 15 seconds isn't saved").
    expect(sessionTime(session({ heldSecs: 10 }))).toBe('Memorizing session');
    expect(sessionTime(session({ heldSecs: 20 }))).toBe('1 min on the page');
    expect(sessionTime(session({ heldSecs: 40 }))).toBe('1 min on the page');
    expect(sessionTime(session({ recordings: ['r'] }))).toBe('Memorizing session');
  });
  it('what was done in it: nothing, one, a few; only what is still here counts', () => {
    expect(sessionDid(session(), { recordings: 0, takes: 0 })).toBe('');
    expect(sessionDid(session({ recordings: ['a', 'b'] }), { recordings: 1, takes: 0 })).toBe('1 recording');
    expect(plainText(sessionDid(session({ listened: { secs: 360, reciter: 'alafasy:murattal' } }), { recordings: 2, takes: 1 }))).toBe('Listened to Alafasy, 6 min · 2 recordings · 1 take');
    // Never chosen: the one who plays by default. A reciter no longer there falls back to one who is.
    expect(plainText(sessionDid(session({ listened: { secs: 5, reciter: '' } }), { recordings: 0, takes: 0 }))).toMatch(/^Listened to Al-Husary .*, 1 min$/);
    expect(sessionDid(session({ listened: { secs: 5, reciter: 'nobody:x' } }), { recordings: 0, takes: 0 })).toMatch(/^Listened to Al-Husary/);
  });
  it('in Arabic, each number in its form', async () => {
    await i18n.changeLanguage('ar');
    expect(sessionDid(session(), { recordings: 1, takes: 0 })).toBe('تسجيل واحد');
    expect(sessionDid(session(), { recordings: 2, takes: 0 })).toBe('تسجيلان');
    expect(sessionDid(session(), { recordings: 3, takes: 0 })).toBe('٣ تسجيلات');
    expect(sessionDid(session(), { recordings: 11, takes: 0 })).toBe('١١ تسجيلًا');
  });
});

const PHONES = { SE: 375, 'Pro Max': 440 } as const;
const SIZES = { usual: 1, largest: 3.12 } as const;
/** The day's column (DayBlockFrame): 64 to the left, 16 to the right. */
const COLUMN = 80;
describe.each(Object.keys(PHONES) as (keyof typeof PHONES)[])('[MEM-19] on an %s', (phone) => {
  describe.each(['en', 'ar'] as const)('in %s', (lang) => {
    it.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('at the %s text nothing is cut to a line and no word is wider than the column, from nothing to the most there is', async (size) => {
      await i18n.changeLanguage(lang);
      jest.spyOn(Dimensions, 'get').mockReturnValue({ width: PHONES[phone], height: 667, scale: 3, fontScale: SIZES[size] });
      const most = session({ timedSecs: 86_400, pages: [575, 576, 587, 588], listened: { secs: 86_400, reciter: 'abdulbasit:mujawwad' } });
      for (const [s, passage, n] of [[session(), null, 0], [session({ heldSecs: 60 }), describePassage([378], { form: 'compact' }), 1], [most, describePassage(most.pages, { form: 'compact' }), 50]] as const) {
        const { toJSON } = render(<SessionRow session={s} passage={passage} recordings={n} takes={n} />);
        const tree = toJSON() as unknown as HostNode;
        expect(allOf(tree, 'Text').filter((x) => x.props.numberOfLines != null)).toEqual([]);
        expect(tooWide(tree, PHONES[phone] - COLUMN, SIZES[size])).toEqual([]);
        if (passage) expect(plainText(String(screen.getByTestId('session-passage-s').props.children))).toBe(plainText(passage));
        screen.unmount();
      }
    });
  });
});
