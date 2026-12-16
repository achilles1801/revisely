// A switch every file's functions and phones read from one document (config/app), flipped in one file without changing
// what another file sees: Jest runs two files at once against the same emulators. The scenario that flips it holds it
// alone; those whose result depends on it share it. First come, first served, so a file with many scenarios can't keep
// another waiting for all of them.

import { mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const FIRESTORE = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as { code?: string }).code === 'EPERM';
  }
};

/** Waits for a turn with the switch (alone, or with others who only read it), and gives back what ends the turn. */
export async function sharedSwitchTurn(name: string, how: 'alone' | 'shared'): Promise<() => void> {
  const dir = join(tmpdir(), `revisely-scenarios-${FIRESTORE.replace(/\W/g, '-')}-${name}`);
  mkdirSync(dir, { recursive: true });
  // In the order asked (the machine's own clock, which scenarios don't move); the number tells two in one process apart.
  const mine = `${String(process.hrtime.bigint()).padStart(24, '0')}.${process.pid}.${how}`;
  writeFileSync(join(dir, mine), '');
  const end = () => {
    try {
      unlinkSync(join(dir, mine));
    } catch {
      // Already gone.
    }
  };
  const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  // Long enough for one that asked just before to have written its own.
  await pause(50);
  for (;;) {
    const before = readdirSync(dir)
      .filter((f) => f < mine && (how === 'alone' || f.endsWith('.alone')))
      .filter((f) => {
        if (alive(Number(f.split('.')[1]))) return true;
        // Its process ended without ending its turn (a run stopped half way).
        try {
          unlinkSync(join(dir, f));
        } catch {
          // Another waiter took it away.
        }
        return false;
      });
    if (before.length === 0) return end;
    await pause(100);
  }
}

/** Every scenario in the file takes its turn with the switch. */
export function takeTurnsWith(name: string, how: 'alone' | 'shared'): void {
  let end: (() => void) | null = null;
  beforeEach(async () => {
    end = await sharedSwitchTurn(name, how);
  });
  afterEach(() => {
    end?.();
    end = null;
  });
}

/** config/app.revoTafsirOff (REVO-48). */
export const TAFSIR_SWITCH = 'revo-tafsir-off';
