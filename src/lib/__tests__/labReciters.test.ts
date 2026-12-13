// Lab reciters (lib/labReciters): shown and played only for a Revisely Dev account with the labReciters claim; their
// verses come from the dev bucket with the account's token; surahs they didn't record are skipped.

const mockPlayers: any[] = [];
jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
  setIsAudioActiveAsync: jest.fn(() => Promise.resolve()),
  createAudioPlayer: jest.fn(() => {
    const p: any = {
      source: null as any,
      replace: jest.fn((src: any) => (p.source = src)),
      play: jest.fn(),
      pause: jest.fn(),
      setPlaybackRate: jest.fn(),
      shouldCorrectPitch: false,
      setActiveForLockScreen: jest.fn(),
      updateLockScreenMetadata: jest.fn(),
      loop: false,
      volume: 1,
      remove: jest.fn(),
      release: jest.fn(),
      addListener: jest.fn(),
    };
    mockPlayers.push(p);
    return p;
  }),
}));
jest.mock('react-native', () => ({
  AppState: { addEventListener: () => ({ remove() {} }) },
  Platform: { OS: 'ios' },
}));
jest.mock('../mediaNotification', () => ({
  readMediaNotifications: () => Promise.resolve({ media: [], orphans: [] }),
  dismissNotifications: () => Promise.resolve(),
  mediaControlsLevel: () => 0,
  stillOnLockScreen: () => true,
  onTrackCommand: () => null,
}));
jest.mock('../logger', () => ({ logger: { warn: jest.fn(), error: jest.fn(), log: jest.fn() } }));
jest.mock('../../../modules/now-playing-commands', () => ({
  __esModule: true,
  default: { addListener: () => ({ remove() {} }), setEnabled: jest.fn() },
}));

let mockDev = true;
jest.mock('../variant', () => ({ isDevVariant: () => mockDev }));

let mockClaims: Record<string, unknown> = {};
const mockUser = {
  getIdTokenResult: jest.fn(async () => ({ claims: mockClaims })),
  getIdToken: jest.fn(async () => 'token'),
};
jest.mock('firebase/auth', () => ({
  getAuth: () => ({ currentUser: mockUser }),
  onIdTokenChanged: jest.fn(),
}));
jest.mock('../recordingCloud', () => ({
  bucketName: () => 'revisely-dev.firebasestorage.app',
  objectUrl: (bucket: string, path: string) =>
    `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(path)}`,
  authHeaders: async () => ({ Authorization: 'Firebase token' }),
}));

import { Recitation, resolveVoice } from '../recitation';
import { labHas, labReciterOf, labSource, LAB_RECITERS, refreshLabAccess } from '../labReciters';
import { nextVerse } from '../verses';

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

beforeEach(() => {
  mockPlayers.length = 0;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

describe('lab reciters', () => {
  it('a lab choice plays the default reciter until the account has the claim', async () => {
    mockDev = true;
    mockClaims = {};
    expect(await refreshLabAccess(true)).toBe(false);
    expect(resolveVoice('khedr:murattal').reciter.id).toBe('husary');
    mockClaims = { labReciters: true };
    expect(await refreshLabAccess(true)).toBe(true);
    expect(resolveVoice('khedr:murattal').reciter.id).toBe('khedr');
    // A claim that isn't exactly true doesn't count.
    mockClaims = { labReciters: 'yes' };
    expect(await refreshLabAccess(true)).toBe(false);
  });

  it('never in the store app, whatever the claims', async () => {
    mockDev = false;
    mockClaims = { labReciters: true };
    expect(await refreshLabAccess(true)).toBe(false);
    expect(resolveVoice('khedr:murattal').reciter.id).toBe('husary');
    mockDev = true;
  });

  it('a verse is the dev bucket’s file, fetched with the account’s token', async () => {
    const khedr = LAB_RECITERS[0];
    expect(labReciterOf('khedr:murattal')).toBe(khedr);
    expect(labReciterOf('husary:murattal')).toBeNull();
    expect(labHas(khedr, { sura: 5, ayah: 3 })).toBe(false);
    expect(labHas(khedr, { sura: 67, ayah: 1 })).toBe(true);
    expect(await labSource(khedr.styles[0].folder, { sura: 67, ayah: 1 })).toEqual({
      uri: 'https://firebasestorage.googleapis.com/v0/b/revisely-dev.firebasestorage.app/o/lab-reciters%2Fkhedr%2F067001.mp3?alt=media',
      headers: { Authorization: 'Firebase token' },
    });
  });

  it('plays Khedr’s verse with the token, and skips a surah he didn’t record', async () => {
    mockClaims = { labReciters: true };
    await refreshLabAccess(true);
    const r = new Recitation();
    r.setVoice('khedr:murattal');
    r.play({ sura: 67, ayah: 1 });
    await flush();
    expect(mockPlayers[0].source.uri).toMatch(/lab-reciters%2Fkhedr%2F067001\.mp3\?alt=media$/);
    expect(mockPlayers[0].source.headers).toEqual({ Authorization: 'Firebase token' });
    // Playing on through Al-Ma'idah, which he has no recording of: on to Al-An'am.
    r.play({ sura: 5, ayah: 82 }, nextVerse);
    await flush();
    expect(r.getState().verse).toEqual({ sura: 6, ayah: 1 });
    expect(mockPlayers[0].source.uri).toMatch(/lab-reciters%2Fkhedr%2F006001\.mp3/);
    // Juz 6 ends in Al-Ma'idah (page 121): from 5:1 nothing in the range is his, so it shows the failed state.
    r.play({ sura: 5, ayah: 1 });
    await flush();
    expect(r.getState().status).toBe('error');
  });

  it('a saved lab choice is kept before the claim is read, and plays the default reciter without it', async () => {
    mockClaims = {};
    await refreshLabAccess(true);
    const r = new Recitation();
    r.setVoice('khedr:murattal');
    expect(r.getVoice()).toBe('khedr:murattal');
    r.play({ sura: 67, ayah: 1 });
    await flush();
    expect(mockPlayers[0].source.uri).toBe('https://everyayah.com/data/Husary_64kbps/067001.mp3');
  });
});
