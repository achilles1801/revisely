// [RECITE-37] A card opened from a summary opens by its word: the mark's element on the page says where it is on the screen,
// once its page is the one in view.
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { LiveMarkTargets } from '../LivePageLayers';
import type { Mark } from '../../../lib/reciteLive/contract';

const words = require('../../../lib/recite/__fixtures__/quranWords').quranWords();
const native = require('react-native/jest/MockNativeMethods');
const methods = native.default ?? native;
const W = words.verseFirstWord(18, 33) + 1;
const PAGE = words.pageOf(W);
const mark = (id: string, w: number, kind: Mark['kind'] = 'word'): Mark => ({ id, w, ayah: [18, 33], kind, sure: 'clear' });

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  methods.measureInWindow.mockReset();
});

const show = (find: React.ComponentProps<typeof LiveMarkTargets>['find'], page = PAGE) =>
  render(<LiveMarkTargets page={page} scale={0.4} words={words} marks={[mark('a', W), mark('b', W, 'harakat'), mark('c', W + 2)]} find={find} />);

it('says where its word is, once, from the first mark on it', () => {
  methods.measureInWindow.mockImplementation((cb: (x: number, y: number, w: number, h: number) => void) => cb(120, 500, 60, 40));
  const onPlace = jest.fn();
  show({ w: W, onPlace });
  act(() => void jest.advanceTimersByTime(100));
  expect(onPlace.mock.calls).toEqual([[{ x: 120, y: 500, width: 60, height: 40 }]]);
});

it('waits while its page is still off to the side', () => {
  let x = 900;
  methods.measureInWindow.mockImplementation((cb: (x: number, y: number, w: number, h: number) => void) => cb(x, 500, 60, 40));
  const onPlace = jest.fn();
  show({ w: W, onPlace });
  // A few frames (React Native's jest setup makes each a timer of 0 ms).
  act(() => void jest.advanceTimersToNextTimer(5));
  expect(methods.measureInWindow).toHaveBeenCalled();
  expect(onPlace).not.toHaveBeenCalled();
  x = 100;
  act(() => void jest.advanceTimersToNextTimer(2));
  expect(onPlace).toHaveBeenCalledTimes(1);
});

it('stops asking on its own, and asks nothing when no card wants it or it is another page', () => {
  methods.measureInWindow.mockImplementation((cb: (x: number, y: number, w: number, h: number) => void) => cb(900, 0, 0, 0));
  const onPlace = jest.fn();
  show({ w: W, onPlace });
  act(() => void jest.advanceTimersByTime(5000));
  const asked = methods.measureInWindow.mock.calls.length;
  act(() => void jest.advanceTimersByTime(5000));
  expect(methods.measureInWindow.mock.calls.length).toBe(asked);
  screen.unmount();
  methods.measureInWindow.mockClear();
  show(null);
  act(() => void jest.advanceTimersByTime(500));
  show({ w: W, onPlace }, PAGE + 1);
  act(() => void jest.advanceTimersByTime(500));
  expect(methods.measureInWindow).not.toHaveBeenCalled();
});
