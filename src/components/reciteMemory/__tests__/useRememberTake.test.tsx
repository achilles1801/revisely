import { act, renderHook } from '@testing-library/react-native';
import { quranWords } from '../../../lib/recite/__fixtures__/quranWords';
import type { FinalResult, Mark } from '../../../lib/reciteLive/contract';
import { applyEvent, dismissMark, LIVE_IDLE, LiveState, restoreMark, settleUnfinished, withLate } from '../../../lib/reciteLive/state';
import type { TakeRecord } from '../../../lib/reciteMemory/record';

const mockRemember = jest.fn(async (_uid: string, _r: TakeRecord) => undefined);
jest.mock('../../../lib/reciteMemory/store', () => ({ remember: (...a: [string, TakeRecord]) => mockRemember(...a) }));
const mockDeleteRecording = jest.fn(async (_id: string) => 1);
jest.mock('../../../lib/recordings', () => ({ deleteRecording: (id: string) => mockDeleteRecording(id) }));

let mockRevisionOpen = false;
const mockTakeEnded = jest.fn(async (..._a: unknown[]) => undefined);
jest.mock('../../../lib/time/revising', () => ({ revisionOpen: () => mockRevisionOpen, bankNow: () => undefined, takeEnded: (...a: unknown[]) => mockTakeEnded(...a) }));
jest.mock('../../../lib/variant', () => ({ ...jest.requireActual('../../../lib/variant'), isDevVariant: () => true }));

import { LiveTakeView, useRememberTake } from '../useRememberTake';

const words = quranWords();
const mark: Mark = { id: '31453:word:lookalike', w: 31453, ayah: [12, 88], kind: 'word', heard: 'ٱلْمُحْسِنِينَ', sure: 'clear', t: [41, 42] };
const slip: Mark = { id: '31443:harakat:', w: 31443, ayah: [12, 88], kind: 'harakat', sure: 'clear' };

function done(marks: Mark[]): LiveState {
  const final: FinalResult = { v: 2, take: 'e2e-379', from: 31413, to: 31600, secs: 60, marks, score: null, start: 31420 };
  return {
    ...LIVE_IDLE,
    status: 'done',
    take: 'e2e-379',
    start: 31420,
    cursor: 31458,
    saidUpTo: 31458,
    marks: Object.fromEntries(marks.map((m) => [m.id, m])),
    score: { reached: 39, mistakes: marks.length, tajweed: 0, unclear: 0, accuracy: 0.9 },
    final,
  };
}

/** Takes started so far: a view that is connecting is a new take, as useLiveRecitation's number says. */
let takesStarted = 0;
const view = (state: LiveState, mode: 'check' | 'recite' = 'check', takeNo = state.status === 'connecting' ? ++takesStarted : takesStarted): LiveTakeView => ({
  state,
  mode,
  words,
  seconds: 60,
  takeNo,
  wordTime: () => null,
});

type Props = { live: LiveTakeView; hidden: boolean; enabled: boolean; spotTest?: { pages: number; last: number } | null };
function setup(initial: Props) {
  return renderHook((p: Props) => useRememberTake({ uid: 'u1', day: '2026-11-15', level: 'words', records: [], ...p }), {
    initialProps: initial,
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  mockRemember.mockClear();
  mockDeleteRecording.mockClear();
});
afterEach(() => jest.useRealTimers());

const settle = () => act(() => jest.advanceTimersByTime(1000));
const connecting: LiveState = { ...LIVE_IDLE, status: 'connecting' };
const listening: LiveState = { ...LIVE_IDLE, status: 'listening' };

describe('[SESS-11] a take made in a revision is its time', () => {
  beforeEach(() => {
    mockTakeEnded.mockClear();
  });
  it('with the revision open, its stretch goes to the revision’s time, once for its id; elsewhere, not', () => {
    for (const open of [true, false]) {
      mockRevisionOpen = open;
      mockTakeEnded.mockClear();
      mockRemember.mockClear();
      const h = setup({ live: view(connecting), hidden: false, enabled: true });
      h.rerender({ live: view(done([mark])), hidden: false, enabled: true });
      settle();
      const r = mockRemember.mock.calls[0][1];
      expect(mockTakeEnded.mock.calls.map((c) => c.slice(0, 3))).toEqual(open ? [['u1', '2026-11-15', { id: r.id, from: r.createdAt, to: r.createdAt + 60_000 }]] : []);
      h.unmount();
    }
    mockRevisionOpen = false;
  });
});

describe('[RECITE-11] a late final answer, held on the screen', () => {
  it('is kept at once, while the summary’s record stays the take as shown; once shown, both are the answered take', () => {
    const h = setup({ live: view(connecting), hidden: false, enabled: true });
    const no = takesStarted;
    // Stop with no answer in time: what the take found (one wrong word), unfinished.
    const found: LiveState = { ...done([mark]), status: 'checking', final: null };
    const unfinished = settleUnfinished(found, 60);
    h.rerender({ live: view(unfinished, 'check', no), hidden: false, enabled: true });
    settle();
    expect(mockRemember.mock.calls.at(-1)![1]).toMatchObject({ unfinished: true, mistakes: 1 });
    expect(h.result.current.current).toMatchObject({ unfinished: true, mistakes: 1 });
    // The answer comes while the summary shows: held by the screen (lib/reciteLive/state `late`), kept by the account.
    const answer: FinalResult = { v: 2, take: 'e2e-379', from: 31420, to: 31460, secs: 60, marks: [mark, slip], score: { reached: 40, mistakes: 2, tajweed: 0, unclear: 0, accuracy: 0.95 }, start: 31420 };
    const held = applyEvent(unfinished, { type: 'done', result: answer });
    h.rerender({ live: { ...view(held, 'check', no), kept: { state: withLate(held) } }, hidden: false, enabled: true });
    settle();
    const kept = mockRemember.mock.calls.at(-1)![1];
    expect(kept.unfinished).toBeUndefined();
    expect(kept.mistakes).toBe(2);
    expect(h.result.current.current).toMatchObject({ id: kept.id, unfinished: true, mistakes: 1 });
    // The summary opened again: the screen shows the answer, and the account already has it (no second write).
    const writes = mockRemember.mock.calls.length;
    h.rerender({ live: view(withLate(held), 'check', no), hidden: false, enabled: true });
    settle();
    expect(h.result.current.current?.unfinished).toBeUndefined();
    expect(h.result.current.current?.mistakes).toBe(2);
    expect(mockRemember.mock.calls.length).toBe(writes);
  });
});

describe('remembering a take', () => {
  it('[RMEM-1] a take whose start is never drawn is kept: the phone’s engine says ready before the screen shows it connecting', () => {
    // Majd's phone takes, Dec 7–8 2026: the screen went from the last take straight to this one listening. Known by its number.
    const h = setup({ live: view(LIVE_IDLE, 'check', 0), hidden: false, enabled: true });
    h.rerender({ live: view(listening, 'check', 1), hidden: false, enabled: true });
    h.rerender({ live: view(done([mark]), 'check', 1), hidden: false, enabled: true });
    settle();
    expect(mockRemember).toHaveBeenCalledTimes(1);
    const first = mockRemember.mock.calls[0][1];
    expect(first).toMatchObject({ kind: 'take', from: 31420, mistakes: 1 });
    // The next one the same way, straight from the last one's summary: a record of its own, and the last one's stays as it was.
    h.rerender({ live: view(listening, 'check', 2), hidden: false, enabled: true });
    h.rerender({ live: view(done([mark, slip]), 'check', 2), hidden: false, enabled: true });
    settle();
    expect(mockRemember).toHaveBeenCalledTimes(2);
    expect(mockRemember.mock.calls[1][1].id).not.toBe(first.id);
    expect(mockRemember.mock.calls[1][1].mistakes).toBe(2);
  });

  it('a take that starts while the last one’s summary shows leaves the last one its own until it runs', () => {
    const h = setup({ live: view(connecting), hidden: false, enabled: true });
    const no = takesStarted;
    h.rerender({ live: view(done([mark]), 'check', no), hidden: false, enabled: true });
    settle();
    expect(mockRemember).toHaveBeenCalledTimes(1);
    const first = mockRemember.mock.calls[0][1];
    // Start pressed: the number moves before the take's state does. Not a mistake on the last one meanwhile is still its own.
    h.rerender({ live: view(dismissMark(done([mark]), mark.id), 'check', no + 1), hidden: false, enabled: true });
    settle();
    expect(mockRemember).toHaveBeenCalledTimes(2);
    expect(mockRemember.mock.calls[1][1]).toMatchObject({ id: first.id, mistakes: 0 });
  });

  it('a take with Mark mistakes is kept once its final answer is in, and again after Not a mistake and Put back', () => {
    const h = setup({ live: view(connecting), hidden: false, enabled: true });
    h.rerender({ live: view(listening), hidden: true, enabled: true });
    let state = done([mark, slip]);
    h.rerender({ live: view(state), hidden: false, enabled: true });
    expect(mockRemember).not.toHaveBeenCalled();
    settle();
    expect(mockRemember).toHaveBeenCalledTimes(1);
    const first = mockRemember.mock.calls[0][1];
    expect(first).toMatchObject({ kind: 'take', take: 'e2e-379', from: 31420, hidden: true, day: '2026-11-15', mistakes: 2 });
    state = dismissMark(state, mark.id);
    h.rerender({ live: view(state), hidden: false, enabled: true });
    settle();
    expect(mockRemember).toHaveBeenCalledTimes(2);
    expect(mockRemember.mock.calls[1][1]).toMatchObject({ id: first.id, mistakes: 1 });
    expect(mockRemember.mock.calls[1][1].marks.map((m) => m.id)).toEqual([slip.id]);
    state = restoreMark(state, mark.id);
    h.rerender({ live: view(state), hidden: false, enabled: true });
    settle();
    expect(mockRemember.mock.calls[2][1]).toMatchObject({ id: first.id, mistakes: 2 });
  });

  it('[RECITE-8] a spot test’s record says its length and whether it reached the end', () => {
    // done() reaches word 31458: past the end of the ayah before it, short of the end of the one after.
    const at = words.ref(31458);
    const before = words.verseRange(at.sura, at.ayah)[0] - 1;
    const after = words.verseRange(at.sura, at.ayah + 1)[1] - 1;
    for (const [last, finished] of [[before, true], [after, false]] as const) {
      mockRemember.mockClear();
      const spotTest = { pages: 2, last };
      const h = setup({ live: view(connecting), hidden: true, enabled: true, spotTest });
      h.rerender({ live: view(listening), hidden: true, enabled: true, spotTest });
      h.rerender({ live: view(done([])), hidden: true, enabled: true, spotTest });
      settle();
      expect(mockRemember.mock.calls[0][1].spotTest).toEqual({ pages: 2, finished });
      h.unmount();
    }
  });

  it('the take’s recording joins its record, even when Recite again has started the next take', () => {
    const h = setup({ live: view(connecting), hidden: false, enabled: true });
    h.rerender({ live: view(done([mark])), hidden: false, enabled: true });
    settle();
    const first = mockRemember.mock.calls[0][1];
    // Recite again: the next take is connecting before the last one's recording is saved.
    h.rerender({ live: view(connecting), hidden: false, enabled: true });
    act(() => h.result.current.noteRecording({ recordingId: 'rec-1' }));
    expect(mockRemember.mock.calls[1][1]).toMatchObject({ id: first.id, recordingId: 'rec-1' });
    h.rerender({ live: view(done([])), hidden: false, enabled: true });
    settle();
    const second = mockRemember.mock.calls[2][1];
    expect(second.id).not.toBe(first.id);
    expect(second.recordingId).toBeNull();
  });

  it('a recording saved before the final answer is in the first record', () => {
    const h = setup({ live: view(connecting), hidden: false, enabled: true });
    h.rerender({ live: view({ ...listening, status: 'checking' }), hidden: false, enabled: true });
    act(() => h.result.current.noteRecording({ recordingId: 'rec-2' }));
    h.rerender({ live: view(done([mark])), hidden: false, enabled: true });
    settle();
    expect(mockRemember).toHaveBeenCalledTimes(1);
    expect(mockRemember.mock.calls[0][1].recordingId).toBe('rec-2');
  });

  it('nothing is kept for Recite (following only), when off, or when the start was never found', () => {
    const recite = setup({ live: view(connecting, 'recite'), hidden: false, enabled: true });
    recite.rerender({ live: view(done([mark]), 'recite'), hidden: false, enabled: true });
    const off = setup({ live: view(connecting), hidden: false, enabled: false });
    off.rerender({ live: view(done([mark])), hidden: false, enabled: false });
    const lost = setup({ live: view(connecting), hidden: false, enabled: true });
    lost.rerender({ live: view({ ...done([]), start: null, anywhere: true, final: { ...(done([]).final as FinalResult), start: null } }), hidden: false, enabled: true });
    settle();
    expect(mockRemember).not.toHaveBeenCalled();
  });

  it('closing the take writes what was waiting at once', () => {
    const h = setup({ live: view(connecting), hidden: false, enabled: true });
    h.rerender({ live: view(done([mark])), hidden: false, enabled: true });
    h.rerender({ live: view(LIVE_IDLE), hidden: false, enabled: true });
    expect(mockRemember).toHaveBeenCalledTimes(1);
  });
});

describe('deleting the take from its summary (RMEM-6)', () => {
  it('its record goes as a tombstone, with its audio', () => {
    const h = setup({ live: view(connecting), hidden: false, enabled: true });
    h.rerender({ live: view({ ...listening, status: 'checking' }), hidden: false, enabled: true });
    act(() => h.result.current.noteRecording({ recordingId: 'rec-3' }));
    h.rerender({ live: view(done([mark])), hidden: false, enabled: true });
    settle();
    const kept = mockRemember.mock.calls[0][1];
    act(() => h.result.current.forget());
    expect(mockRemember.mock.calls[1][1]).toMatchObject({ id: kept.id, deleted: true });
    expect(mockDeleteRecording).toHaveBeenCalledWith('rec-3');
    expect(h.result.current.current).toBeNull();
    // A later change to its marks writes nothing again.
    h.rerender({ live: view(dismissMark(done([mark]), mark.id)), hidden: false, enabled: true });
    settle();
    expect(mockRemember).toHaveBeenCalledTimes(2);
  });

  it('deleted before it was written or its audio saved: nothing reaches the account, and the audio goes as it arrives', () => {
    const h = setup({ live: view(connecting), hidden: false, enabled: true });
    h.rerender({ live: view(done([mark])), hidden: false, enabled: true });
    act(() => h.result.current.forget());
    settle();
    expect(mockRemember).not.toHaveBeenCalled();
    act(() => h.result.current.noteRecording({ recordingId: 'rec-4' }));
    expect(mockDeleteRecording).toHaveBeenCalledWith('rec-4');
    expect(mockRemember).not.toHaveBeenCalled();
  });
});
