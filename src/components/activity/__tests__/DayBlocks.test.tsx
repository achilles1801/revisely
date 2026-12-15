// The threaded sub-rows of the Activity day view carry no actions (editing happens in the log):
// no swipe, no Delete, and no empty thread item (Majd's TestFlight report).
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { DayBlocks, timeRange } from '../DayBlocks';
import { setMemorizedLineForTests } from '../../../lib/release/memorizedLine';
import * as firestoreService from '../../../services/firestoreService';
import type { JournalNote } from '../../../types';
import { describePassage, plainText } from '../../../lib/passages';
import { storeAppBefore105 } from '../../../lib/release/testing';

// Written for the store app's screens before 1.0.5: they stay tested, switched off (lib/release/testing).
beforeEach(() => storeAppBefore105(true));
afterEach(() => storeAppBefore105(false));

jest.mock('../../../context/ThemeContext', () => {
  const mockPalette = new Proxy({}, { get: () => '#000000' });
  return { useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) };
});
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ pages: [], user: null, logs: [] }) }));
jest.mock('../../../services/firestoreService', () => ({
  getActivityItemsForDay: jest.fn(() =>
    Promise.resolve({ revisions: [], memorized: [], reads: [], doneAhead: [] }),
  ),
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

const note = (id: string, text: string): JournalNote => ({ id, at: Date.UTC(2026, 10, 5, 13, 1), kind: 'note', text, minutes: null });

describe('the Notes block (sub-rows carry no actions)', () => {
  it('shows each note as a plain row, with no swipe row, no Delete and no empty item', async () => {
    render(
      <DayBlocks
        day="2026-11-05"
        revisionNotes={[]}
        memorizationNotes={[]}
        readings={[]}
        notes={[note('n1', 'fyy')]}
        onEditReading={jest.fn()}
        onDeleteReading={jest.fn()}
        onEditNote={jest.fn()} onDeleteNote={jest.fn()} onDeleteAllNotes={jest.fn()}
        revisedLog={null}
        onDeleteRevised={jest.fn()}
        onDeleteMemorized={jest.fn()}
        onOpenRecording={jest.fn()}
      />,
    );
    await screen.findByTestId('activity-block-notes');
    expect(screen.getByText('fyy')).toBeTruthy();
    expect(screen.queryByTestId('activity-note-n1')).toBeNull();
    expect(screen.queryByText('Delete')).toBeNull();
    expect(screen.getAllByText(/fyy/)).toHaveLength(1);
    expect(firestoreService.getActivityItemsForDay).toHaveBeenCalledWith('2026-11-05');
  });

  it('a day with no notes shows no Notes block at all', async () => {
    render(
      <DayBlocks day="2026-11-05" revisionNotes={[]} memorizationNotes={[]} readings={[]} notes={[]} onEditReading={jest.fn()} onDeleteReading={jest.fn()} onEditNote={jest.fn()} onDeleteNote={jest.fn()} onDeleteAllNotes={jest.fn()} revisedLog={null} onDeleteRevised={jest.fn()} onDeleteMemorized={jest.fn()} onOpenRecording={jest.fn()} />,
    );
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId('activity-block-notes')).toBeNull();
  });
});

describe('a timed read\'s time range (mock d1)', () => {
  const at = (h: number, m: number) => new Date(2026, 10, 3, h, m).getTime();
  const plain = (t: string) => t.replace(/\s/g, ' ');
  it('says AM or PM once when both ends share it', () => {
    expect(plain(timeRange(at(8, 5), 18))).toBe('8:05 – 8:23 AM');
  });
  it('says both when the range crosses noon', () => {
    expect(plain(timeRange(at(11, 50), 20))).toBe('11:50 AM – 12:10 PM');
  });
  it('gives the start alone without minutes', () => {
    expect(plain(timeRange(at(8, 5), null))).toBe('8:05 AM');
  });
});

describe('the blocks as mock d1 and d2 read them', () => {
  const base = {
    revisionNotes: [],
    memorizationNotes: [],
    readings: [],
    notes: [],
    onEditReading: jest.fn(),
    onDeleteReading: jest.fn(),
    onEditNote: jest.fn(), onDeleteNote: jest.fn(), onDeleteAllNotes: jest.fn(),
    revisedLog: null,
    onDeleteRevised: jest.fn(),
    onDeleteMemorized: jest.fn(),
    onOpenRecording: jest.fn(),
  };
  const items = firestoreService.getActivityItemsForDay as jest.Mock;
  const assigned = Array.from({ length: 20 }, (_, i) => 522 + i);

  it('Memorized: its chip and sub-line name the surah and which page of it ("Al-Mulk, 1st page · 25 min")', async () => {
    items.mockResolvedValueOnce({ revisions: [], memorized: [{ id: '2026-11-03', day: '2026-11-03', pages: [562], minutes: 25 }], reads: [], doneAhead: [] });
    render(<DayBlocks {...base} day="2026-11-03" today="2026-11-03" />);
    expect(await screen.findByText('Al-Mulk, 1st page', { normalizer: plainText })).toBeTruthy();
    expect(screen.getByText('Al-Mulk, 1st page · 25 min', { normalizer: plainText })).toBeTruthy();
    expect(screen.queryByText(/p\. 562|Page 562/)).toBeNull();
  });

  describe('[MEM-5] Revisely Dev: the Memorized entry as one line', () => {
    beforeEach(() => setMemorizedLineForTests(true));
    afterEach(() => setMemorizedLineForTests(undefined));
    it('[MEM-5] Memorized: one line, what and where ("Al-Mulk, 1st page · 1 page"), its time under the title', async () => {
      items.mockResolvedValueOnce({ revisions: [], memorized: [{ id: '2026-11-03', day: '2026-11-03', pages: [562], minutes: 25 }], reads: [], doneAhead: [] });
      render(<DayBlocks {...base} day="2026-11-03" today="2026-11-03" />);
      expect(await screen.findByText('Al-Mulk, 1st page · 1 page', { normalizer: plainText })).toBeTruthy();
      expect(screen.getByText('25 min', { normalizer: plainText })).toBeTruthy();
      expect(screen.queryByText(/p\. 562|Page 562|of the Quran in all|memorized in all/)).toBeNull();
    });

    it('[MEM-5] Memorized, part of a page: by the ayah, with how many, and it opens the page with them highlighted', async () => {
      // Majd, Dec 4 2026: "it should rly just be one line saying what i memorized and where"; "i expected to see that one verse that i
      // memorized highlited".
      items.mockResolvedValueOnce({ revisions: [], memorized: [{ id: '2026-11-03', day: '2026-11-03', pages: [282], verses: [17001] }], reads: [], doneAhead: [] });
      const onOpenPage = jest.fn();
      render(<DayBlocks {...base} day="2026-11-03" today="2026-11-03" onOpenPage={onOpenPage} />);
      expect(await screen.findByText('Al-Isra, 1st page · start · 1 ayah', { normalizer: plainText })).toBeTruthy();
      fireEvent.press(screen.getByTestId('activity-memorized-chip-282'));
      expect(onOpenPage).toHaveBeenCalledWith(282, { sura: 17, ayah: 1 });
    });
  });

  it('[REC-2] a timed sitting is named by the pages it held; one with no pages, "Timed in Read"', async () => {
    const at = new Date(2026, 10, 3, 7, 42).getTime();
    items.mockResolvedValueOnce({
      revisions: [],
      memorized: [],
      reads: [
        { id: 'r1', day: '2026-11-03', pages: [562, 563], minutes: 41, occurredAt: at },
        { id: 'r2', day: '2026-11-03', pages: [], minutes: 10, occurredAt: at + 3_600_000 },
      ],
      doneAhead: [],
    });
    render(<DayBlocks {...base} day="2026-11-03" today="2026-11-03" />);
    expect(await screen.findByText('Al-Mulk, first 2 pages', { normalizer: plainText })).toBeTruthy();
    expect(screen.getByText('Timed in Read')).toBeTruthy();
    expect(screen.getByText('2 pages')).toBeTruthy();
  });

  it('pages credited to other days read with their dates, and a catch-up never as ahead [SESS-7]', async () => {
    items.mockResolvedValueOnce({
      revisions: [
        { id: 'a', day: '2026-11-03', countsFor: '2026-11-04', pages: [562, 563], skipped: [], assigned: [], minutes: null },
        { id: 'c', day: '2026-11-03', countsFor: '2026-11-02', pages: [556, 557], skipped: [], assigned: [], minutes: null },
      ],
      memorized: [],
      reads: [],
      doneAhead: [{ fromDay: '2026-11-01', pages: [542] }],
    });
    render(<DayBlocks {...base} day="2026-11-03" today="2026-11-03" />);
    expect(await screen.findByText('Ahead for Wednesday 4 November: Al-Mulk, first 2 pages', { normalizer: plainText })).toBeTruthy();
    expect(screen.getByText('Catch-up for Monday 2 November: At-Taghabun', { normalizer: plainText })).toBeTruthy();
    expect(screen.getByText(`Done ahead on Sunday 1 November: ${plainText(describePassage([542], { form: 'compact' }))}`, { normalizer: plainText })).toBeTruthy();
    expect(screen.queryByText(/\d{4}-\d{2}-\d{2}/)).toBeNull();
  });

  it('a day that is over says what was left (mock d2)', async () => {
    items.mockResolvedValueOnce({
      revisions: [{ id: '2026-11-01', day: '2026-11-01', countsFor: '2026-11-01', pages: assigned.slice(0, 6), skipped: [], assigned, minutes: 9 }],
      memorized: [],
      reads: [],
      doneAhead: [],
    });
    render(<DayBlocks {...base} day="2026-11-01" today="2026-11-03" />);
    expect(await screen.findByText(/9 min · 14 not revised$/)).toBeTruthy();
    expect(screen.getByText('Sunday: midnight to midnight')).toBeTruthy();
    // Chrome: capped at 1.4× (it ran to four lines at the largest text).
    expect(screen.getByText('Sunday: midnight to midnight').props.maxFontSizeMultiplier).toBe(1.4);
  });

  it('today keeps its surahs (mock d1)', async () => {
    items.mockResolvedValueOnce({
      revisions: [{ id: '2026-11-01', day: '2026-11-01', countsFor: '2026-11-01', pages: assigned.slice(0, 6), skipped: [], assigned, minutes: 9 }],
      memorized: [],
      reads: [],
      doneAhead: [],
    });
    render(<DayBlocks {...base} day="2026-11-01" today="2026-11-01" />);
    expect(await screen.findByText(/Adh.Dhariyat to Al.Hadid · 9 min$/)).toBeTruthy();
    expect(screen.getByText('Sunday: midnight to midnight')).toBeTruthy();
  });
});
