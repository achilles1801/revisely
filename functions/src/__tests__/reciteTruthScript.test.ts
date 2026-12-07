/**
 * The truth set's export (functions/scripts/recite-truth.js; RECITE-39): a graded take's record as the lab's lines, and
 * where each line's audio is kept. The script's own functions, with a bucket in memory.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { truthLines, keptNameTime, takeOfWord, loadWords, audioFinder } = require('../../scripts/recite-truth.js');

const words = loadWords();
// Yusuf 88's last word (ٱلْمُتَصَدِّقِينَ) is word 31453, as the app numbers them.
const W = 31453;
const mark = (id: string, w: number, over: Record<string, unknown> = {}) => ({ id, w, sura: 12, ayah: 88, kind: 'word', sure: 'clear', ...over });

const doc = (over: Record<string, unknown> = {}) => ({
  v: 1,
  kind: 'take',
  take: '20261206-150000-abc123',
  createdAt: Date.UTC(2026, 11, 6, 15, 0, 0),
  day: '2026-12-06',
  level: 'words',
  hidden: false,
  from: 31413,
  to: 31458,
  secs: 120,
  marks: [mark('m1', W, { heard: 'ٱلْمُحْسِنِينَ', t0: 41.2, t1: 42 }), mark('m2', W - 1, { kind: 'harakat', sure: 'likely' }), mark('m3', W - 3)],
  removed: [mark('r1', W - 5), mark('r2', W - 6)],
  passed: [],
  recordingId: 'rec-1',
  deleted: false,
  truth: {
    marks: [
      { id: 'm1', v: 'right', at: 10 },
      { id: 'm2', v: 'wrong', at: 11 },
      { id: 'r2', v: 'right', at: 12 },
      { id: 'gone', v: 'right', at: 13 },
    ],
    missed: [{ w: W - 2, kind: 'letter', at: 14 }],
  },
  ...over,
});

describe('the truth set’s lines (RECITE-39)', () => {
  it('one line per answer, the missed word, and a mark removed but not graded as Not a mistake; ungraded marks left out', () => {
    const lines = truthLines('u1', 'take1', doc(), words);
    expect(lines.map((l: { w: number; answer: string; via: string; mark: { id: string } | null }) => [l.w, l.answer, l.via, l.mark?.id ?? null])).toEqual([
      [W - 6, 'right', 'grade', 'r2'],
      [W - 5, 'wrong', 'not-a-mistake', 'r1'],
      [W - 2, 'missed', 'grade', null],
      [W - 1, 'wrong', 'grade', 'm2'],
      [W, 'right', 'grade', 'm1'],
    ]);
    const right = lines.find((l: { w: number }) => l.w === W);
    expect(words[W]).toMatchObject({ s: 12, a: 88 });
    expect(right).toMatchObject({
      uid: 'u1',
      record: 'take1',
      take: '20261206-150000-abc123',
      level: 'words',
      takeSecs: 120,
      sura: 12,
      ayah: 88,
      word: words[W].t,
      mark: { id: 'm1', kind: 'word', heard: 'ٱلْمُحْسِنِينَ', t: [41.2, 42], unclear: false, corrected: false },
      at: 10,
    });
    expect(lines.find((l: { w: number }) => l.w === W - 1).mark.unclear).toBe(true);
    expect(lines.find((l: { w: number }) => l.w === W - 2)).toMatchObject({ missed: 'letter', mark: null });
  });

  it('nothing for a take without answers, a deleted one, or a word cleared by hand', () => {
    expect(truthLines('u1', 't', doc({ truth: undefined }), words)).toEqual([]);
    expect(truthLines('u1', 't', doc({ deleted: true }), words)).toEqual([]);
    expect(truthLines('u1', 't', { kind: 'clear', w: W, group: 'word' }, words)).toEqual([]);
  });

  it('a long recitation: each word’s line names the take that judged it', () => {
    const chained = doc({ links: [{ take: 'a', from: 31413 }, { take: 'b', from: 31450 }] });
    expect(takeOfWord(chained, 31420)).toBe('a');
    expect(takeOfWord(chained, W)).toBe('b');
    expect(truthLines('u1', 't', chained, words).find((l: { w: number }) => l.w === W).take).toBe('b');
  });

  it('reads when a kept take was kept from its name', () => {
    expect(keptNameTime('recite-tests/u1/20261126-013026-903951.json')).toBe(Date.UTC(2026, 10, 26, 1, 30, 26));
    expect(keptNameTime('recite-tests/u1/notes.txt')).toBeNull();
  });

  it('finds a take’s kept audio by its own name, else by the kept JSON that names it, else none', async () => {
    const files: Record<string, string> = {
      'recite-tests/u1/20261206-150000-abc123.wav': '',
      'recite-tests/u1/20261206-150000-abc123.json': '{}',
      // A take checked on the phone, kept under the server's name: its JSON names the phone's take.
      'recite-tests/u1/20261206-151000-ffffff.wav': '',
      'recite-tests/u1/20261206-151000-ffffff.json': JSON.stringify({ result: { take: 'phone-take-1' } }),
      'recite-tests/u1/20261206-151000-ffffff.dismiss-1.json': JSON.stringify({ id: 'm1' }),
      // Kept a week before: never looked at for a take of today.
      'recite-tests/u1/20261129-151000-eeeeee.wav': '',
      'recite-tests/u1/20261129-151000-eeeeee.json': JSON.stringify({ result: { take: 'phone-take-2' } }),
    };
    let downloads = 0;
    const bucket = {
      getFiles: async ({ prefix }: { prefix: string }) => [Object.keys(files).filter((n) => n.startsWith(prefix)).map((name) => ({ name }))],
      file: (name: string) => ({
        download: async () => {
          downloads += 1;
          return [Buffer.from(files[name])];
        },
      }),
    };
    const find = audioFinder(bucket, 'u1', 'b');
    const now = Date.UTC(2026, 11, 6, 15, 5, 0);
    expect(await find('20261206-150000-abc123', now)).toBe('gs://b/recite-tests/u1/20261206-150000-abc123.wav');
    expect(await find('phone-take-1', now)).toBe('gs://b/recite-tests/u1/20261206-151000-ffffff.wav');
    expect(await find('phone-take-2', now)).toBeNull();
    expect(await find(null, now)).toBeNull();
    // Each JSON read once, the dismissals never.
    expect(downloads).toBe(2);
  });
});
