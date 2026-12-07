// A recording's place and its pages' chips, one a page (BEHAVIOUR.md, REC-4). Majd, Dec 7 2026, of a revision recording in
// Today's Revised with sixteen chips under it, "Yusuf 31, Yusuf 38, Yusuf 44, Yusuf 38…", one for each page turned to: "there
// should never be more than one page listed obviously", then "keep the chips because they're useful to easily jump to a
// specific page of ur recording ... and instead fix the turning pages back and forth bug". The real day screen, on an
// account with this phone's recording of a revision that went back and forth over Yusuf's pages, as he did.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { Phone } from '../harness/phone';
import { readerStack } from '../harness/screens';
import { plain } from '../harness/words';

type Recordings = typeof import('../../../src/lib/recordings');

// Yusuf's 5th, 6th and 7th pages, back to the 3rd, on to the 12th, a second on the 13th and back: page, seconds on it.
const TURNS: [number, number][] = [
  [239, 20], [240, 20], [241, 4], [240, 2], [239, 2], [238, 2], [237, 30], [238, 20], [239, 3],
  [240, 3], [241, 25], [242, 20], [243, 20], [244, 20], [245, 20], [246, 15], [247, 1], [246, 15],
];

it('[REC-4] a recording turned back and forth over its pages: one place under it, "Yusuf, 3rd to 12th page", and one chip a page in page order, named page first; the page only turned past has none', async () => {
  setZone(ZONES.chicago);
  setNow('2026-12-06 19:46');
  const today = '2026-12-06';
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(235, 248) });

  // The recorder's file in the phone's caches, kept as the day's revision recording with its turns of the page.
  const rec = app.mods.require<Recordings>('src/lib/recordings');
  const fs = jest.requireActual<typeof import('fs')>('fs');
  const path = jest.requireActual<typeof import('path')>('path');
  const temp = path.join(app.phone.folder, 'Caches', 'revision.m4a');
  fs.mkdirSync(path.dirname(temp), { recursive: true });
  fs.writeFileSync(temp, Buffer.alloc(4096, 1));
  let at = 0;
  const pageMarks = TURNS.map(([page, secs]) => {
    const mark = { atMs: at, page };
    at += secs * 1000;
    return mark;
  });
  const kept = await app.act(() => rec.appendSegment(null, `file://${temp}`, { kind: 'revision', day: today, segmentMs: at, pageMarks }));
  expect(kept.kept).toBe(true);
  const id = kept.id as string;
  await app.close();

  app = await phone.open(readerStack);
  await app.untilLoaded();
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(() => nav.current.navigate('ActivityDay', { date: today }));

  // Under Revised: the recording, one line under it, the place it covers, with its time.
  await app.until(() => app.screen.queryByTestId(`recording-${id}`) != null, 'the recording under Revised');
  await app.until(() => app.screen.queryByTestId(`recording-place-${id}`) != null, 'the place the recording covers');
  expect(app.screen.getAllByTestId(`recording-place-${id}`)).toHaveLength(1);
  expect(plain(String(app.screen.getByTestId(`recording-place-${id}`).props.children))).toBe('Yusuf, 3rd to 12th page');
  expect(app.screen.getByTestId(`recording-when-${id}`)).toBeTruthy();

  // Then a chip a page, however often it was turned back to: the 3rd to the 12th in page order, named page first. The
  // 13th page, a second on screen, has none. No surah-and-ayah labels.
  const chips = app.screen.queryAllByTestId(new RegExp(`^recording-page-${id}-`)).map((c) => c.props.testID as string);
  expect(chips).toEqual(pagesRange(237, 246).map((p) => `recording-page-${id}-${p}`));
  const names = app.screen.queryAllByTestId(new RegExp(`^recording-page-name-${id}-`)).map((c) => plain(String(c.props.children)));
  expect(names).toEqual(['3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'].map((n) => `${n} page`));
  expect(app.screen.queryAllByText(/^Yusuf \d+$/)).toHaveLength(0);
  await app.close();
});
