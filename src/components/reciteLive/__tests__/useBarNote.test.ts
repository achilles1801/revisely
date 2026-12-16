// The time of the line that explains the first amber mark, and of the popup a tap on it opens (RECITE-31).
import { act, renderHook } from '@testing-library/react-native';
import { useBarNote } from '../useBarNote';

const LINE = 6000;
const OPEN = 5000;

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const after = (ms: number) => act(() => jest.advanceTimersByTime(ms));
function shown(openMs = OPEN) {
  const hook = renderHook(() => useBarNote({ lineMs: LINE, openMs }));
  act(() => hook.result.current.show('t1'));
  const now = () => ({ line: hook.result.current.take === 't1', open: hook.result.current.open });
  const tap = () => act(() => hook.result.current.toggle());
  return { hook, now, tap };
}

it('untouched: the line shows for its 6 seconds and nothing opens', () => {
  const { now } = shown();
  after(LINE - 1);
  expect(now()).toEqual({ line: true, open: false });
  after(1);
  expect(now()).toEqual({ line: false, open: false });
});

it('a tap opens the popup, which goes by itself after 5 seconds', () => {
  const { now, tap } = shown();
  after(500);
  tap();
  expect(now()).toEqual({ line: true, open: true });
  after(OPEN - 1);
  expect(now()).toEqual({ line: true, open: true });
  after(1);
  expect(now().open).toBe(false);
});

it('a second tap closes it, and the line then has the rest of its own 6 seconds', () => {
  const { now, tap } = shown();
  after(1000);
  tap();
  after(2000);
  tap();
  expect(now()).toEqual({ line: true, open: false });
  after(2999);
  expect(now().line).toBe(true);
  after(1);
  expect(now().line).toBe(false);
});

it('while it is open the line stays past its own 6 seconds, and goes with it', () => {
  const { now, tap } = shown();
  after(5900);
  tap();
  after(4000);
  expect(now()).toEqual({ line: true, open: true });
  after(1000);
  expect(now().open).toBe(false);
  after(1);
  expect(now()).toEqual({ line: false, open: false });
});

it('closed and opened again, the popup has its 5 seconds anew', () => {
  const { now, tap } = shown();
  tap();
  after(4000);
  tap();
  after(500);
  tap();
  after(4999);
  expect(now()).toEqual({ line: true, open: true });
  after(1);
  expect(now().open).toBe(false);
});

it('with VoiceOver or TalkBack it stays 15 seconds', () => {
  const { now, tap } = shown(15_000);
  tap();
  after(14_999);
  expect(now()).toEqual({ line: true, open: true });
  after(1);
  expect(now().open).toBe(false);
});

it('close() takes the popup away and leaves the line its time; a new take’s line starts closed', () => {
  const { hook, now, tap } = shown();
  tap();
  act(() => hook.result.current.close());
  expect(now()).toEqual({ line: true, open: false });
  tap();
  act(() => hook.result.current.show('t2'));
  expect(hook.result.current).toMatchObject({ take: 't2', open: false });
});
