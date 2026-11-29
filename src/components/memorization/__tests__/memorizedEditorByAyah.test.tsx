// Memorized pages by the ayah (BEHAVIOUR.md MEM-13): a surah's mark and value come from its own ayahs, so a surah on a
// shared page shows as itself, and a value never clips (it wraps) up to the largest text on an SE.
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { paletteV2 } from '../../../theme/v2';
import { textWidth } from '../../../../jest/textWidth';
import { MemorizedList, VALUE_MAX_SCALE } from '../MemorizedEditor';
import { useAyahChoice } from '../useAyahChoice';
import { useMemorizationToggles } from '../useMemorizationToggles';
import { ayahKey } from '../../../lib/ayahKeys';
import { t } from '../../../i18n';
import type { UserPage } from '../../../types';

const mockPalette = paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));
jest.mock('@expo/vector-icons', () => {
  const { Text: T } = require('react-native');
  return { Ionicons: ({ name }: { name: string }) => <T>{name}</T> };
});
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(), impactAsync: jest.fn(), notificationAsync: jest.fn(), ImpactFeedbackStyle: {}, NotificationFeedbackType: {} }));

const page = (n: number, over: Partial<UserPage> = {}): UserPage => ({
  pageNumber: n,
  status: 'not_memorized',
  dateMemorized: null,
  weaknessRating: 4,
  lastRevisedDate: null,
  totalRevisionCount: 0,
  skipCount: 0,
  ...over,
});
const NAS = [1, 2, 3, 4, 5, 6].map((a) => ayahKey(114, a));
const account = () => {
  const pages = Array.from({ length: 604 }, (_, i) => page(i + 1));
  pages[603] = page(604, { status: 'in_progress', verses: NAS });
  return pages;
};

function ByAyah({ pages }: { pages: UserPage[] }) {
  const c = useAyahChoice(pages);
  return <MemorizedList mode="chapter" onMode={() => undefined} toggles={c.editorToggles} onOpen={() => undefined} />;
}
function ByPage({ pages }: { pages: UserPage[] }) {
  const toggles = useMemorizationToggles({ pages, pendingChanges: new Map(), onChange: () => undefined });
  return <MemorizedList mode="chapter" onMode={() => undefined} toggles={toggles} onOpen={() => undefined} />;
}

const checked = (id: string) => screen.getByTestId(id).props.accessibilityState?.checked;
const value = (id: string) => screen.queryByTestId(`${id}-value`)?.props.children ?? null;

describe('[MEM-13] Memorized pages by the ayah', () => {
  it('An-Nas alone on the last page shows as itself: All, and its page’s other surahs empty', () => {
    render(<ByAyah pages={account()} />);
    expect([checked('memorized-surah-114-check'), value('memorized-surah-114')]).toEqual([true, 'All']);
    expect([checked('memorized-surah-113-check'), value('memorized-surah-113')]).toEqual([false, null]);
    // Al-Ikhlas ticked: itself alone; An-Nas stays.
    fireEvent.press(screen.getByTestId('memorized-surah-112-check'));
    expect([checked('memorized-surah-112-check'), checked('memorized-surah-113-check'), checked('memorized-surah-114-check')]).toEqual([true, false, true]);
  });

  it('a surah partly chosen says how many of its ayahs: "n of 286 ayahs", and is chosen whole by its circle', () => {
    render(<ByAyah pages={account()} />);
    // Al-Baqarah's first page.
    fireEvent.press(screen.getByTestId('memorized-surah-2-check'));
    fireEvent.press(screen.getByTestId('memorized-surah-2-check'));
    expect(value('memorized-surah-2')).toBeNull();
    fireEvent.press(screen.getByTestId('memorized-surah-1-check'));
    expect(value('memorized-surah-1')).toBe('All');
    expect(t('memorization.editor.someAyahs', { n: '141', count: 286 })).toBe('141 of 286 ayahs');
  });

  it('by the page (the store app, and Revisely Dev before MEM-13): a whole last page ticks all three', () => {
    const pages = Array.from({ length: 604 }, (_, i) => page(i + 1, i === 603 ? { status: 'memorized' } : {}));
    render(<ByPage pages={pages} />);
    expect([112, 113, 114].map((s) => checked(`memorized-surah-${s}-check`))).toEqual([true, true, true]);
  });

  it('a value wraps to a second line and never clips, at the largest it grows to on an SE', () => {
    render(<ByAyah pages={account()} />);
    const el = screen.getByTestId('memorized-surah-114-value');
    expect(el.props.numberOfLines).toBe(2);
    expect(el.props.maxFontSizeMultiplier).toBe(VALUE_MAX_SCALE);
    // At most 45% of an SE's row (320pt, less the gutter, the circle and the gap), two lines of it; 15pt measured as 13pt × 15/13.
    const room = 0.45 * (320 - 16 - 26 - 16);
    const width = textWidth(t('memorization.editor.someAyahs', { n: '285', count: 286 }), 'meta@13', VALUE_MAX_SCALE) * (15 / 13);
    expect(width).toBeLessThanOrEqual(2 * room);
  });
});
