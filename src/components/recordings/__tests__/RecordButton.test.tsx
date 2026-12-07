import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { RecordButton } from '../RecordButton';
import { ThemeProvider } from '../../../context/ThemeContext';

const mockIcons: string[] = [];
jest.mock('@expo/vector-icons', () => ({
  Ionicons: ({ name }: { name: string }) => {
    mockIcons.push(name);
    return null;
  },
}));

const recorder = (phase: string, extra: object = {}) =>
  ({
    phase,
    recording: phase === 'recording',
    paused: phase === 'paused',
    interrupted: false,
    baseMs: 65_000,
    segmentStartedAt: phase === 'recording' ? Date.now() : null,
    start: jest.fn(),
    pause: jest.fn(),
    resume: jest.fn(),
    finish: jest.fn(),
    ...extra,
  }) as any;

const renderButton = (r: any) =>
  render(
    <ThemeProvider>
      <RecordButton recorder={r} />
    </ThemeProvider>,
  );

beforeEach(() => (mockIcons.length = 0));

describe('<RecordButton />', () => {
  it('is a mic when idle', async () => {
    const r = recorder('idle');
    renderButton(r);
    fireEvent.press(await screen.findByLabelText('Record your recitation'));
    expect(r.start).toHaveBeenCalled();
  });

  it('while recording: tap the time to pause, the stop square to end — no check mark', async () => {
    const r = recorder('recording');
    renderButton(r);
    fireEvent.press(await screen.findByLabelText(/Pause recording/));
    expect(r.pause).toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText('Stop recording'));
    expect(r.finish).toHaveBeenCalled();
    expect(mockIcons).not.toContain('checkmark');
    expect(screen.queryByLabelText('Finish recording')).toBeNull();
  });

  it('while paused: tap the time to resume', async () => {
    const r = recorder('paused', { interrupted: true });
    renderButton(r);
    const resume = await screen.findByLabelText(/Resume recording, 1:05 recorded/);
    expect(resume.props.accessibilityLabel).toMatch(/interruption/);
    fireEvent.press(resume);
    expect(r.resume).toHaveBeenCalled();
  });

  // [SESS-15] One clock on screen (Majd, Dec 7 2026: "now there's like essentially 2 timers going on"): with a timer beside it
  // (crowded), the timer is the clock.
  describe('[SESS-15] beside a timer, one clock on screen (Revisely Dev)', () => {
    const { setOneClockForTests } = require('../../../lib/release/oneClock');
    afterEach(() => setOneClockForTests(undefined));
    const renderBeside = (r: any) =>
      render(
        <ThemeProvider>
          <RecordButton recorder={r} crowded />
        </ThemeProvider>,
      );

    it('recording: its red dot and "Recording" where its time was, with its pause and stop; its time still said', async () => {
      setOneClockForTests(true);
      const r = recorder('recording');
      renderBeside(r);
      expect((await screen.findByTestId('recorder-recording')).props.children).toBe('Recording');
      expect(screen.getByTestId('recorder-dot')).toBeTruthy();
      expect(screen.queryByTestId('recorder-time')).toBeNull();
      fireEvent.press(await screen.findByLabelText(/Pause recording, 1:05 recorded/));
      expect(r.pause).toHaveBeenCalled();
      fireEvent.press(screen.getByLabelText('Stop recording'));
      expect(r.finish).toHaveBeenCalled();
    });

    it('paused: its mic (resume) and stop, no time of its own; the time it holds is still said', async () => {
      setOneClockForTests(true);
      const r = recorder('paused');
      renderBeside(r);
      expect(await screen.findByTestId('record-pill-paused')).toBeTruthy();
      expect(screen.queryByTestId('record-pill-time')).toBeNull();
      expect(mockIcons).toContain('mic');
      fireEvent.press(await screen.findByLabelText('Resume recording, 1:05 recorded'));
      expect(r.resume).toHaveBeenCalled();
      fireEvent.press(screen.getByLabelText('Stop recording'));
      expect(r.finish).toHaveBeenCalled();
    });

    it('the App Store app, until it ships: its time beside the timer’s, no red dot', async () => {
      setOneClockForTests(false);
      renderBeside(recorder('recording'));
      expect(await screen.findByTestId('recorder-time')).toBeTruthy();
      expect(screen.queryByTestId('recorder-dot')).toBeNull();
      expect(screen.queryByTestId('recorder-recording')).toBeNull();
    });

    it('no timer beside it: its own time is the clock, as before', async () => {
      setOneClockForTests(true);
      renderButton(recorder('paused'));
      expect((await screen.findByTestId('record-pill-time')).props.children).toBe('1:05');
    });
  });
});
