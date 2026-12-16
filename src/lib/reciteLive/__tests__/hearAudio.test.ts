import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { claimAudio } from '../../audioFocus';
import { hearingNow, playReference, stopHearing } from '../hearAudio';
import { CUT_FADE } from '../wordTimes';

const made = () => (createAudioPlayer as jest.Mock).mock.results.map((r) => r.value as { play: jest.Mock; pause: jest.Mock; remove: jest.Mock; addListener: jest.Mock });

beforeEach(() => {
  stopHearing();
  jest.clearAllMocks();
});

describe('what a mark’s card plays (Hear it): a player of its own (Majd, Nov 15 2026)', () => {
  it('the reciter’s ayah, once, from the speaker (playback mode first)', async () => {
    await playReference({ sura: 12, ayah: 87 });
    expect((createAudioPlayer as jest.Mock).mock.calls[0][0]).toEqual({ uri: expect.stringMatching(/\/012087\.mp3$/) });
    expect(setAudioModeAsync).toHaveBeenCalledWith(expect.objectContaining({ allowsRecording: false }));
    expect(made()[0].play).toHaveBeenCalled();
    expect(hearingNow()).toBe(true);
  });

  it('stops: by itself at the end of the ayah, or when told', async () => {
    await playReference({ sura: 12, ayah: 87 });
    const p = made()[0];
    const onStatus = p.addListener.mock.calls[0][1] as (s: { didJustFinish?: boolean }) => void;
    onStatus({ didJustFinish: true });
    expect(p.remove).toHaveBeenCalled();
    expect(hearingNow()).toBe(false);
    await playReference({ sura: 12, ayah: 88 });
    stopHearing();
    expect(made()[1].remove).toHaveBeenCalled();
  });

  it('anything else taking the audio stops it: a take’s microphone, the player’s ▶, a recording', async () => {
    for (const activity of ['recorder', 'recitation', 'recording-playback'] as const) {
      await playReference({ sura: 12, ayah: 87 });
      const p = made().at(-1)!;
      claimAudio(activity, 'someone-else');
      expect(p.remove).toHaveBeenCalled();
      expect(hearingNow()).toBe(false);
    }
  });

  it('a second ayah replaces the first; never two at once', async () => {
    await playReference({ sura: 12, ayah: 87 });
    await playReference({ sura: 12, ayah: 88 });
    expect(made()[0].remove).toHaveBeenCalled();
    expect(made()[1].remove).not.toHaveBeenCalled();
  });
});

describe('part of an ayah (RECITE-36)', () => {
  type P = { play: jest.Mock; pause: jest.Mock; remove: jest.Mock; seekTo: jest.Mock; isLoaded: boolean; currentTime: number; volume: number };
  const PART = { voice: 'husary:murattal', from: 6.75, to: 13.2, other: true };
  /** A player that loads at once and goes where it is told, or to where `lands` says. */
  function player(lands: (t: number) => number = (t) => t): P {
    const p: P = {
      play: jest.fn(),
      pause: jest.fn(),
      remove: jest.fn(),
      isLoaded: true,
      currentTime: 0,
      volume: 1,
      seekTo: jest.fn(async (t: number) => {
        p.currentTime = lands(t);
      }),
      addListener: jest.fn(() => ({ remove: jest.fn() })),
    } as unknown as P;
    (createAudioPlayer as jest.Mock).mockImplementationOnce(() => p);
    return p;
  }
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it('Al-Husary’s file, from where the phrase starts, and it stops where the phrase ends', async () => {
    const p = player();
    const done = playReference({ sura: 2, ayah: 255 }, PART);
    await wait(60);
    expect((createAudioPlayer as jest.Mock).mock.calls.at(-1)![0]).toEqual({ uri: expect.stringMatching(/Husary_64kbps\/002255\.mp3$/) });
    // A fade's length early, and silent until it begins.
    expect(p.seekTo).toHaveBeenCalledWith(expect.closeTo(6.75 - CUT_FADE), 0, 0);
    expect(p.seekTo.mock.invocationCallOrder[0]).toBeLessThan(p.play.mock.invocationCallOrder[0]);
    expect(p.volume).toBe(0);
    expect(hearingNow()).toBe(true);
    p.currentTime = 13.15;
    await wait(60);
    expect(p.remove).not.toHaveBeenCalled();
    p.currentTime = 13.2 + CUT_FADE + 0.01;
    await done;
    expect(p.pause).toHaveBeenCalled();
    expect(p.remove).toHaveBeenCalled();
    expect(hearingNow()).toBe(false);
  });

  it('it rises over the fade before its first word, plays at full volume, and falls over the fade after its last', async () => {
    const p = player();
    const done = playReference({ sura: 2, ayah: 255 }, PART);
    const heard = async (t: number) => {
      p.currentTime = t;
      await wait(60);
      return p.volume;
    };
    expect(await heard(6.75 - CUT_FADE)).toBeCloseTo(0, 5);
    expect(await heard(6.75 - CUT_FADE / 2)).toBeCloseTo(0.5, 5);
    expect(await heard(6.75)).toBe(1);
    expect(await heard(10)).toBe(1);
    expect(await heard(13.2)).toBe(1);
    expect(await heard(13.2 + CUT_FADE / 2)).toBeCloseTo(0.5, 5);
    p.currentTime = 13.2 + CUT_FADE;
    await done;
    expect(p.remove).toHaveBeenCalled();
  });

  it('no fade where there is no cut: a phrase that begins the ayah is heard whole from its first moment', async () => {
    const p = player();
    const done = playReference({ sura: 2, ayah: 255 }, { ...PART, from: 0 });
    await wait(60);
    expect(p.seekTo).not.toHaveBeenCalled();
    expect(p.volume).toBe(1);
    p.currentTime = 13.4;
    await done;
  });

  it('a phrase that ends its ayah plays to the file’s end, rising, and never left quiet by a stall', async () => {
    const p = player();
    const done = playReference({ sura: 2, ayah: 255 }, { ...PART, to: null });
    await wait(40);
    p.currentTime = 6.75;
    await done;
    expect(p.volume).toBe(1);
    expect(p.play).toHaveBeenCalled();
    expect(hearingNow()).toBe(true);
    stopHearing();
  });

  it('a file that can’t start in the middle plays whole, at full volume, rather than the wrong words', async () => {
    const p = player(() => 0);
    await playReference({ sura: 2, ayah: 255 }, PART);
    expect(p.play).toHaveBeenCalled();
    expect(p.volume).toBe(1);
    p.currentTime = 30;
    await wait(60);
    expect(p.remove).not.toHaveBeenCalled();
    stopHearing();
  });

  it('closed while it loads or plays, it never starts or goes on', async () => {
    const p = player();
    p.isLoaded = false;
    const done = playReference({ sura: 2, ayah: 255 }, PART);
    await wait(30);
    stopHearing();
    p.isLoaded = true;
    await done;
    expect(p.play).not.toHaveBeenCalled();
    const q = player();
    const going = playReference({ sura: 2, ayah: 255 }, PART);
    await wait(40);
    stopHearing();
    q.currentTime = 99;
    await going;
    expect(q.remove).toHaveBeenCalledTimes(1);
  });

  it('a stall in the fade-in ends quiet after a second, not never', async () => {
    const p = player();
    await playReference({ sura: 2, ayah: 255 }, { ...PART, to: null });
    expect(p.volume).toBe(1);
    stopHearing();
  }, 4000);

  it('a whole ayah goes as before, with no seek', async () => {
    const p = player();
    await playReference({ sura: 12, ayah: 87 }, { voice: 'alafasy:murattal', from: null, to: null, other: false });
    expect(p.seekTo).not.toHaveBeenCalled();
    expect(p.play).toHaveBeenCalled();
    stopHearing();
  });
});

