// A recording says the place it covers, once (BEHAVIOUR.md, REC-4). Majd, Dec 7 2026, of a revision recording in Today's
// Revised with sixteen chips under it, "Yusuf 31, Yusuf 38, Yusuf 44, Yusuf 38…", one for each page turned to: "idk what all
// those pages numbers are doing there there should never be more than one page listed obviously". The real day screen, on
// an account with this phone's recording of a revision that went back and forth over Yusuf's pages, as he did.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { Phone } from '../harness/phone';
import { readerStack } from '../harness/screens';
import { plain } from '../harness/words';

type Recordings = typeof import('../../../src/lib/recordings');

// Yusuf's 5th, 6th and 7th pages, back to the 3rd, then on to the 12th (pages 239–241, 237, 246): his recording's turns.
const TURNS = [239, 240, 241, 240, 239, 238, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246];

it('[REC-4] a recording that turned back and forth over its pages says one place under it, page first: "Yusuf, 3rd to 12th page", never a mark a turn', async () => {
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
  const kept = await app.act(() =>
    rec.appendSegment(null, `file://${temp}`, {
      kind: 'revision',
      day: today,
      segmentMs: 179_000,
      pageMarks: TURNS.map((page, i) => ({ atMs: i * 11_000, page })),
    }),
  );
  expect(kept.kept).toBe(true);
  const id = kept.id as string;
  await app.close();

  app = await phone.open(readerStack);
  await app.untilLoaded();
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(() => nav.current.navigate('ActivityDay', { date: today }));

  // Under Revised: the recording, and under it one line, the place it covers, with its time.
  await app.until(() => app.screen.queryByTestId(`recording-${id}`) != null, 'the recording under Revised');
  await app.until(() => app.screen.queryByTestId(`recording-place-${id}`) != null, 'the place the recording covers');
  expect(app.screen.getAllByTestId(`recording-place-${id}`)).toHaveLength(1);
  expect(plain(String(app.screen.getByTestId(`recording-place-${id}`).props.children))).toBe('Yusuf, 3rd to 12th page');
  expect(app.screen.getByTestId(`recording-when-${id}`)).toBeTruthy();
  // No mark for each turn: no chips, and no surah-and-ayah labels.
  expect(app.screen.queryAllByTestId(new RegExp(`^recording-page-${id}-`))).toHaveLength(0);
  expect(app.screen.queryAllByText(/^Yusuf \d+$/)).toHaveLength(0);
  await app.close();
});
