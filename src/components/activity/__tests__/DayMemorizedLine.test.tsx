// MEM-5: the day's Memorized entry as one line, a chip for each run of pages, when a run mixes a page added whole with ayahs
// added by the ayah (E2E flow 12, Dec 2026: Al-Mulk's 1st page whole, then its 2nd added from the reading by the ayah, read
// "Al-Mulk, 2nd page · 14 ayahs" and "Memorized, 14 ayahs", the 1st page dropped out). Every ayah of the run counts, the whole page's too.
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { DayBlocks } from '../DayBlocks';
import { setMemorizedLineForTests } from '../../../lib/release/memorizedLine';
import * as firestoreService from '../../../services/firestoreService';
import { plainText } from '../../../lib/passages';
import { find, tooWide, type HostNode } from '../../../../jest/staticFit';

jest.mock('../../../context/ThemeContext', () => {
  const mockPalette = new Proxy({}, { get: () => '#000000' });
  return { useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) };
});
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ pages: [], user: null, logs: [] }) }));
jest.mock('../../../services/firestoreService', () => ({
  getActivityItemsForDay: jest.fn(() => Promise.resolve({ revisions: [], memorized: [], reads: [], doneAhead: [] })),
}));
jest.mock('../../../lib/recordings', () => ({
  ...jest.requireActual('../../../lib/recordings'),
  listRecordings: jest.fn(() => Promise.resolve([])),
}));
jest.mock('../../../lib/logger', () => ({ logger: { warn: jest.fn(), error: jest.fn() } }));
jest.mock('../../../hooks/useRecordingPlayback', () => ({ useRecordingPlayback: () => ({}) }));
jest.mock('../../v2/ActionSheet', () => ({ ActionSheet: () => null }));
jest.mock('../useActivityReload', () => {
  const mockReact = jest.requireActual('react');
  return { useActivityReload: (load: () => void) => mockReact.useEffect(() => { load(); }, []) };
});

beforeEach(() => setMemorizedLineForTests(true));
afterEach(() => setMemorizedLineForTests(undefined));

const base = {
  revisionNotes: [],
  memorizationNotes: [],
  readings: [],
  notes: [],
  onEditReading: jest.fn(),
  onDeleteReading: jest.fn(),
  onEditNote: jest.fn(),
  onDeleteNote: jest.fn(),
  onDeleteAllNotes: jest.fn(),
  revisedLog: null,
  onDeleteRevised: jest.fn(),
  onDeleteMemorized: jest.fn(),
  onOpenRecording: jest.fn(),
};
const items = firestoreService.getActivityItemsForDay as jest.Mock;

describe('[MEM-5] a run of whole pages and ayahs', () => {
  // A page added whole and the next by the ayah are one run of both (E2E flow 12, Dec 2026: Al-Mulk's 1st page whole, then its 2nd
  // from your reading, read "Al-Mulk, 2nd page · 14 ayahs" and the 1st page dropped out).
  const day = (...memorized: object[]) => items.mockResolvedValueOnce({ revisions: [], memorized, reads: [], doneAhead: [] });
  const ayahs = (sura: number, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, k) => sura * 1000 + from + k);
  const header = () => screen.getByTestId('activity-block-memorized-header').props.accessibilityLabel.replace(/ /g, ' ');
  const chips = () => screen.queryAllByTestId(/^activity-memorized-chip-/).map((c) => plainText(flat(c)));
  const flat = (node: any): string => (typeof node === 'string' ? node : (node.children ?? []).map(flat).join(''));

  it('[MEM-5] a whole page, then the next page by every one of its ayahs: both pages, counted in pages', async () => {
    day({ id: 'a', day: '2026-11-03', pages: [562] }, { id: 'b', day: '2026-11-03', pages: [563], verses: ayahs(67, 13, 26) });
    render(<DayBlocks {...base} day="2026-11-03" today="2026-11-03" />);
    await screen.findByTestId('activity-memorized-chip-562');
    expect(chips()).toEqual(['Start of Al-Mulk · 2 pages']);
    expect(header()).toBe('Memorized, 2 pages');
  });

  it('[MEM-5] a whole page, then part of the next by the ayah: one run by the ayah, the whole page’s ayahs counted too', async () => {
    day({ id: 'a', day: '2026-11-03', pages: [562] }, { id: 'b', day: '2026-11-03', pages: [563], verses: ayahs(67, 13, 20) });
    const onOpenPage = jest.fn();
    render(<DayBlocks {...base} day="2026-11-03" today="2026-11-03" onOpenPage={onOpenPage} />);
    await screen.findByTestId('activity-memorized-chip-562');
    expect(chips()).toEqual(['Al-Mulk, first 2 pages · 20 ayahs']);
    expect(header()).toBe('Memorized, 20 ayahs');
    fireEvent.press(screen.getByTestId('activity-memorized-chip-562'));
    expect(onOpenPage).toHaveBeenCalledWith(562, { sura: 67, ayah: 1, last: { sura: 67, ayah: 20 } });
  });

  it('[MEM-5] part of a page by the ayah, then the next page whole: one run by the ayah, both counted', async () => {
    day({ id: 'a', day: '2026-11-03', pages: [562], verses: ayahs(67, 5, 12) }, { id: 'b', day: '2026-11-03', pages: [563] });
    render(<DayBlocks {...base} day="2026-11-03" today="2026-11-03" />);
    await screen.findByTestId('activity-memorized-chip-562');
    expect(chips()).toEqual(['Al-Mulk, 1st to 2nd page · 22 ayahs']);
    expect(header()).toBe('Memorized, 22 ayahs');
  });

  it('[MEM-5] many runs, whole and by the ayah, each with its own amount, and the header counts them all', async () => {
    day(
      { id: 'a', day: '2026-11-03', pages: [282], verses: [17001] },
      { id: 'b', day: '2026-11-03', pages: [562] },
      { id: 'c', day: '2026-11-03', pages: [600, 601] },
    );
    render(<DayBlocks {...base} day="2026-11-03" today="2026-11-03" />);
    await screen.findByTestId('activity-memorized-chip-282');
    expect(chips()).toEqual(['Al-Isra, 1st page · start · 1 ayah', 'Al-Mulk, 1st page · 1 page', "Al-'Adiyat to Al-Fil · 2 pages"]);
    expect(header()).toBe('Memorized, 51 ayahs');
  });

  it('[MEM-5] no Memorized items: no Memorized block', async () => {
    day();
    render(<DayBlocks {...base} day="2026-11-03" today="2026-11-03" />);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId('activity-block-memorized')).toBeNull();
  });

  // The longest a chip reads: a long surah name, a mixed run ending mid-page in another surah. On an SE and a Pro Max, at the usual
  // text and the chip's cap, nothing is wider than the block's column (the chip wraps, it is never cut).
  it.each([
    ['SE', 375],
    ['Pro Max', 440],
  ])('[MEM-5] the longest chip fits the block on an %s', async (_phone, width) => {
    day({ id: 'a', day: '2026-11-03', pages: [549] }, { id: 'b', day: '2026-11-03', pages: [550], verses: ayahs(60, 6, 9) });
    const { toJSON } = render(<DayBlocks {...base} day="2026-11-03" today="2026-11-03" />);
    await screen.findByTestId('activity-memorized-chip-549');
    expect(chips()).toEqual(['Al-Mumtahanah, first 2 pages · 9 ayahs']);
    const tree = toJSON();
    const chip = find((Array.isArray(tree) ? { type: 'View', props: {}, children: tree } : tree) as HostNode, 'activity-memorized-chip-549');
    expect(chip).not.toBeNull();
    // The block's column: the gutter, the rail (16 + 48) and the content's own gutter; at the usual text and the largest (the chip
    // caps its own).
    for (const scale of [1, 3.12]) expect(tooWide(chip!, width - 16 - 48 - 16, scale)).toEqual([]);
  });
});
