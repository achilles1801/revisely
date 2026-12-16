// Signs that someone is there (SESS-13, Revisely Dev): a touch anywhere in the app, a page turned, a sound playing or being made (a
// recitation, a recording, Recite's mic). The timer runs on them as time counted by itself does (SESS-10, lib/time/clock): a stopwatch
// left with nobody there stops by itself.

import { getRecitation } from '../recitation';
import { hasRecordingSession } from '../recordings';
import { isMicStreaming } from '../recite/micSource';

type Listener = (at: number) => void;
const listeners = new Set<Listener>();

/** A sign, now: a touch, a page turned. */
export function notePresence(at: number = Date.now()): void {
  listeners.forEach((l) => l(at));
}

/** Called on each sign; the function it returns stops it. */
export function onPresence(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** A sound now: someone listening, recording or reciting is there without a touch. */
export function soundNow(): boolean {
  const s = getRecitation().getState().status;
  return s === 'playing' || s === 'loading' || hasRecordingSession() || isMicStreaming();
}
