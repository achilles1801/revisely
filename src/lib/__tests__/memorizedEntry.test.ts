// Editing a day's Memorized entry (MEM-15): the entry after an edit, and what an edit does to what is memorized.
import { ayahsOfPages, ayahsOnPage } from '../ayahKeys';
import { addAyahs, ayahsOfItem, memorizedAyahs, pagesAfterDeletingItem, removeAyahs } from '../memorizedAyahs';
import { ENTRY_AYAHS_MAX, entryAfterEdit, pagesPutBack, planEntryEdit } from '../memorizedEntry';
import { overlayDayItems } from '../offline/dayItems';
import { memorizationItemsWithWaiting } from '../offline/memorizationItems';
import type { UserPage } from '../../types';

const P = 562;
const on = ayahsOnPage(P);
const next = ayahsOnPage(P + 1);
const DAY = '2026-11-02';
const NOON = '2026-11-02T12:00:00.000Z';
const bare = Array.from({ length: 604 }, (_, i) => ({ pageNumber: i + 1, status: 'not_memorized', dateMemorized: null }) as unknown as UserPage);
const withAyahs = (keys: number[], at = NOON, from: UserPage[] = bare) => addAyahs(from, keys, at).pages;
const part = (add: number[], remove: number[] = []) => ({ add, remove });

describe('the entry after an edit', () => {
  it('[MEM-15] what joins and what leaves, and the pages they are on', () => {
    expect(entryAfterEdit({ pages: [P], verses: on }, part(next, on.slice(0, 2)))).toEqual({ pages: [P, P + 1], verses: [...on.slice(2), ...next] });
    expect(entryAfterEdit({ pages: [P, P + 1], verses: [...on, ...next] }, part([], next))).toEqual({ pages: [P], verses: on });
    expect(entryAfterEdit({ pages: [P], verses: on }, part([], on))).toBeNull();
    expect(entryAfterEdit(null, part(on))).toEqual({ pages: [P] });
    expect(entryAfterEdit(null, part([], on))).toBeNull();
  });

  it('[MEM-15] the same edit again changes nothing, and what another phone added meanwhile stays', () => {
    const edit = part(next.slice(0, 2), on.slice(0, 2));
    const once = entryAfterEdit({ pages: [P], verses: on }, edit)!;
    expect(entryAfterEdit(once, edit)).toEqual(once);
    const meanwhile = entryAfterEdit({ pages: [P, 604], verses: [...on, 112001] }, edit)!;
    expect(meanwhile.verses).toContain(112001);
    expect(meanwhile.pages).toEqual([P, P + 1, 604]);
  });

  it('[MEM-15] its minutes alone: the entry stays as it is written, whole pages without their ayahs too', () => {
    expect(entryAfterEdit({ pages: [P, P + 1] }, part([]))).toEqual({ pages: [P, P + 1] });
    expect(entryAfterEdit({ pages: [P, P + 1], verses: next }, part([]))).toEqual({ pages: [P, P + 1], verses: next });
  });

  it('[MEM-15] an entry of whole pages stays one until part of a page leaves, and then says its ayahs', () => {
    expect(entryAfterEdit({ pages: [P, P + 1] }, part([], next))).toEqual({ pages: [P] });
    expect(entryAfterEdit({ pages: [P] }, part(next))).toEqual({ pages: [P, P + 1] });
    expect(entryAfterEdit({ pages: [P, P + 1] }, part([], next.slice(3)))).toEqual({ pages: [P, P + 1], verses: [...on, ...next.slice(0, 3)] });
  });

  it('[MEM-15] a long entry never lists more ayahs than the rules take: its whole pages stay by their number', () => {
    const pages = Array.from({ length: 300 }, (_, i) => i + 1);
    const all = ayahsOfPages(pages);
    expect(all.length).toBeGreaterThan(ENTRY_AYAHS_MAX);
    const cut = ayahsOnPage(300).slice(-1);
    const after = entryAfterEdit({ pages }, part([], cut))!;
    expect(after.verses!.length).toBeLessThanOrEqual(ENTRY_AYAHS_MAX);
    expect(ayahsOfItem(after)).toEqual(all.filter((k) => !cut.includes(k)));
  });
});

describe('what an edit does to what is memorized', () => {
  const entry = { day: DAY, pages: [P, P + 1], verses: [...on, ...next] };
  const pages = withAyahs(entry.verses);

  it('[MEM-15] an ayah added becomes memorized on the day given, one taken off doesn’t stay', () => {
    const wanted = [...on, ...ayahsOnPage(P + 2).slice(0, 2)];
    const plan = planEntryEdit(pages, entry, [], wanted, NOON);
    expect([plan.add, plan.remove]).toEqual([ayahsOnPage(P + 2).slice(0, 2), next]);
    expect(memorizedAyahs(plan.pages)).toEqual(wanted);
    expect(plan.changed).toEqual([P + 1, P + 2]);
    expect(plan.pages[P + 1].dateMemorized).toBe(NOON);
  });

  it('[MEM-15] [ACT-7] taking everything off leaves what Delete leaves, whatever else holds its ayahs', () => {
    const cases: { others: { day: string; pages: number[]; verses?: number[] }[]; from: UserPage[] }[] = [
      { others: [], from: pages },
      { others: [{ day: '2026-11-01', pages: [P + 1], verses: next.slice(0, 4) }], from: pages },
      { others: [{ day: DAY, pages: [P] }], from: pages },
      // Page P memorized before any entry: at sign-up, or with no date.
      { others: [], from: withAyahs(next, NOON, withAyahs(on, '2026-10-20T12:00:00.000Z')) },
      { others: [], from: pages.map((p) => (p.pageNumber === P ? { ...p, dateMemorized: null } : p)) },
    ];
    for (const { others, from } of cases) {
      expect(planEntryEdit(from, entry, others, [], NOON).pages).toEqual(pagesAfterDeletingItem(from, entry, others).pages);
    }
  });

  it('[MEM-15] nothing changed: nothing to write', () => {
    expect(planEntryEdit(pages, entry, [], entry.verses, NOON)).toMatchObject({ add: [], remove: [], changed: [] });
  });

  it('[MEM-15] Undo puts the pages back as memorized as they were, and keeps what else changed on them', () => {
    const plan = planEntryEdit(pages, entry, [], on, NOON);
    const before = pages.filter((p) => plan.changed.includes(p.pageNumber));
    const since = plan.pages.map((p) => (p.pageNumber === P + 1 ? ({ ...p, weaknessRating: 2 } as UserPage) : p));
    const back = pagesPutBack(since, before, plan.pages);
    expect(memorizedAyahs(back)).toEqual(entry.verses);
    expect(back[P]).toMatchObject({ status: 'memorized', weaknessRating: 2, dateMemorized: NOON });
  });

  it('[MEM-15] Undo takes back its own ayahs alone: one that joined the page since stays, and one that left it doesn’t come back', () => {
    // The edit takes off the second page's last three and adds two of the third's; meanwhile its 1st leaves and the third gains its 5th.
    const third = ayahsOnPage(P + 2);
    const plan = planEntryEdit(pages, entry, [], [...on, ...next.slice(0, -3), ...third.slice(0, 2)], NOON);
    const before = pages.filter((p) => plan.changed.includes(p.pageNumber));
    const since = removeAyahs(addAyahs(plan.pages, [third[4]], NOON).pages, [next[0]]).pages;
    const back = memorizedAyahs(pagesPutBack(since, before, plan.pages));
    expect(back).toEqual([...on, ...next.slice(1), third[4]]);
  });
});

describe('an edit still waiting on the phone', () => {
  const waiting = (op: object, id = 'e1') => ({ id, at: 1, op }) as never;
  const items = { revisions: [], reads: [], doneAhead: [], memorized: [{ id: DAY, day: DAY, pages: [P], verses: on, minutes: 10, updatedAt: 5 }, { id: 'second', day: DAY, pages: [604] }] };

  it('[MEM-15] [ACT-13] the day shows it in its place: the entry’s own id, the others as they were', () => {
    const edit = { kind: 'memorization.edit', id: DAY, day: DAY, add: next, remove: on, minutes: 25, at: 9 };
    const once = overlayDayItems(items, [waiting(edit)], DAY, 'u');
    expect(once.memorized).toEqual([{ id: DAY, day: DAY, pages: [P + 1], verses: next, minutes: 25, updatedAt: 5 }, { id: 'second', day: DAY, pages: [604] }]);
    // Laid over a copy that has it already, it changes nothing.
    expect(overlayDayItems(once, [waiting(edit, 'e2')], DAY, 'u').memorized).toEqual(once.memorized);
    // Another day's, and minutes left alone.
    expect(overlayDayItems(items, [waiting(edit)], '2026-11-01', 'u')).toBe(items);
    expect(overlayDayItems(items, [waiting({ ...edit, minutes: undefined })], DAY, 'u').memorized[0].minutes).toBe(10);
    // Nothing left of it: it goes. And an Undo of that brings it back.
    const gone = overlayDayItems(items, [waiting({ ...edit, add: [] })], DAY, 'u');
    expect(gone.memorized.map((m) => m.id)).toEqual(['second']);
    expect(overlayDayItems(gone, [waiting({ ...edit, add: on, remove: [] }, 'e2')], DAY, 'u').memorized.map((m) => m.id)).toEqual(['second', DAY]);
  });

  it('[MEM-15] what it took off is held by that entry no more, so another entry’s edit agrees with it', () => {
    const server = [{ id: DAY, day: DAY, pages: [P], verses: on }];
    const edit = { kind: 'memorization.edit', id: DAY, day: DAY, add: [], remove: on.slice(3), at: 9 };
    expect(memorizationItemsWithWaiting(server, [waiting(edit)])).toEqual([{ id: DAY, day: DAY, pages: [P], verses: on.slice(0, 3) }]);
    expect(memorizationItemsWithWaiting(server, [waiting({ ...edit, remove: on })])).toEqual([]);
  });
});
