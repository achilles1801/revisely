// The timeline's one line, as drawn (BEHAVIOUR.md MEM-14, Revisely Dev).
import { loose, threadParts, type ThreadBlock } from '../thread';

const block = (kind: ThreadBlock['kind'], y: number, height: number): ThreadBlock => ({ key: `${kind}-${y}`, kind, y, height });
const kinds = (...blocks: ThreadBlock[]) => threadParts(blocks).map((p) => p.kind);
/** The heights a path passes, as it goes. */
const run = (path: string): [number, number] => {
  const [, y] = /^M[\d.]+ (-?[\d.]+)/.exec(path)!.slice(0, 2).map(Number);
  const steps = [...path.matchAll(/q-?[\d.]+ [\d.]+ 0 ([\d.]+)/g)].reduce((n, m) => n + Number(m[1]), 0);
  const to = /L[\d.]+ ([\d.]+)/.exec(path);
  return [y, to ? Number(to[1]) : y + steps];
};

describe('[MEM-14] one line from the living end down', () => {
  it('the board: a break, two stretches, more below: loose, whole, joined thin, loose again, with nothing missing between', () => {
    const blocks = [block('end', 0, 80), block('break', 100, 120), block('stretch', 220, 90), block('stretch', 330, 60), block('more', 400, 44)];
    expect(kinds(...blocks)).toEqual(['ring', 'loose', 'loose', 'whole', 'join', 'whole', 'loose']);
    const parts = threadParts(blocks).filter((p) => p.kind !== 'ring');
    // Each part begins where the one before ended, less a thick part's round end.
    for (let i = 1; i < parts.length; i++) expect(Math.abs(run(parts[i].path)[0] - run(parts[i - 1].path)[1])).toBeLessThanOrEqual(5);
    expect(run(parts[parts.length - 1].path)[1]).toBeCloseTo(436, 0);
  });
  it('marked today, the end is joined whole; worked on is hollow, never thick', () => {
    expect(kinds(block('end', 0, 60), block('stretch', 80, 60), block('start', 150, 30))).toEqual(['ring', 'join', 'whole', 'join', 'dot']);
    expect(kinds(block('end', 0, 60), block('worked', 80, 60), block('start', 150, 30))).toEqual(['ring', 'join', 'hollow', 'join', 'dot']);
  });
  it('nothing, only the end, and only what it began with', () => {
    expect(threadParts([])).toEqual([]);
    expect(kinds(block('end', 0, 60))).toEqual(['ring']);
    expect(kinds(block('end', 0, 60), block('start', 80, 30))).toEqual(['ring', 'join', 'dot']);
  });
  it('a break is drawn as long as it was laid out, from what is over it', () => {
    const [, short] = threadParts([block('end', 0, 40), block('break', 60, 37)]);
    const [, long] = threadParts([block('end', 0, 40), block('break', 60, 170)]);
    expect([run(short.path), run(long.path)].map((r) => r.map(Math.round))).toEqual([[20, 97], [20, 230]]);
  });
  it('a block laid out thinner than the line still has a line', () => {
    const [part] = threadParts([block('stretch', 10, 2)]);
    expect(part.path).toBe('M13 19 L13 19');
  });
  it('a year of them draws without a gap', () => {
    const blocks: ThreadBlock[] = [block('end', 0, 60)];
    let y = 60;
    for (let i = 0; i < 60; i++) {
      blocks.push(block(i % 3 === 2 ? 'break' : i % 5 === 1 ? 'worked' : 'stretch', y, 70));
      y += 70;
    }
    const parts = threadParts([...blocks, block('start', y, 30)]);
    expect(parts.filter((p) => p.kind === 'whole' || p.kind === 'hollow')).toHaveLength(40);
    expect(new Set(parts.map((p) => p.key)).size).toBe(parts.length);
  });
});

describe('[MEM-14] the loose line', () => {
  it('ends exactly where it should, in the middle, leaning both ways alike', () => {
    for (const [from, to] of [[0, 22], [0, 100], [13, 200.5]]) {
      const path = loose(from, to);
      expect(run(path)[1]).toBeCloseTo(to, 0);
      expect((path.match(/ q9 /g) ?? []).length).toBeGreaterThan(0);
      expect((path.match(/ q9 /g) ?? []).length).toBe((path.match(/ q-9 /g) ?? []).length);
    }
  });
});
