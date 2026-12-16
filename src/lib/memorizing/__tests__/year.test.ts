// The year's items with the changes still waiting on this phone laid over them (BEHAVIOUR.md MEM-14, MEM-18, ACT-13).
import type { OutboxEntry, OutboxOp } from '../../offline/ops';
import { itemsWith, markedDays, type YearItem } from '../year';

const item = (day: string, ...pages: number[]): YearItem => ({ id: day, day, pages });
const entry = (op: Partial<OutboxOp> & { kind: string }, id = `e${Math.random()}`) => ({ id, op }) as unknown as OutboxEntry;
const days = (items: YearItem[]) => items.map((i) => `${i.day}:${i.pages.join()}`).sort();
const YEAR = [item('2026-11-01', 377), item('2026-11-20', 378, 379)];
const over = (...ops: (Partial<OutboxOp> & { kind: string })[]) => days(itemsWith(YEAR, ops.map((o) => entry(o)), 'u'));

describe('[MEM-14] [MEM-18] changes still waiting', () => {
  it('none, or ones that aren’t of memorizing: as the server gave it', () => {
    expect(over()).toEqual(['2026-11-01:377', '2026-11-20:378,379']);
    expect(over({ kind: 'usage', seconds: 3 } as never)).toEqual(['2026-11-01:377', '2026-11-20:378,379']);
  });
  it('a mark on a new day, and on one that has an entry', () => {
    expect(over({ kind: 'memorization.mark', day: '2026-11-30', pages: [380], at: 1 } as never)).toEqual(['2026-11-01:377', '2026-11-20:378,379', '2026-11-30:380']);
    expect(over({ kind: 'memorization.mark', day: '2026-11-01', pages: [380], at: 1 } as never)).toEqual(['2026-11-01:377,380', '2026-11-20:378,379']);
  });
  it('an entry deleted, or edited to fewer pages, or to nothing', () => {
    expect(over({ kind: 'memorization.delete', day: '2026-11-01', id: '2026-11-01' } as never)).toEqual(['2026-11-20:378,379']);
    expect(over({ kind: 'memorization.unmark', day: '2026-11-20', pages: [379], verses: [] } as never)).toEqual(['2026-11-01:377', '2026-11-20:378']);
    expect(over({ kind: 'memorization.unmark', day: '2026-11-20', pages: [378, 379], verses: [] } as never)).toEqual(['2026-11-01:377']);
  });
  it('pages un-memorized with no day named leave every day’s entry', () => {
    expect(over({ kind: 'memorization.unmark', pages: [377, 378], verses: [] } as never)).toEqual(['2026-11-20:379']);
  });
  it('in the order they were made', () => {
    expect(over({ kind: 'memorization.mark', day: '2026-11-30', pages: [380], at: 1 } as never, { kind: 'memorization.delete', day: '2026-11-30', id: '2026-11-30' } as never)).toEqual(['2026-11-01:377', '2026-11-20:378,379']);
  });
  it('the days marked are those with something left', () => {
    expect([...markedDays([...YEAR, { id: 'x', day: '2026-11-25', pages: [] }])]).toEqual(['2026-11-01', '2026-11-20']);
  });
});
