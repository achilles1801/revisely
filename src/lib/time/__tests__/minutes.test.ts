// Minutes said for a stretch of time (Majd, Dec 5 2026: "should be under 15 seconds isn't saved").
import { KEEP_SECONDS, minutesShown } from '../minutes';

it('[SESS-14] [MEM-19] under 15 seconds is no time; from 15 seconds a minute at least, then to the nearest minute', () => {
  expect(KEEP_SECONDS).toBe(15);
  expect([0, 5, 14, 15, 20, 59, 89, 90, 600].map(minutesShown)).toEqual([0, 0, 0, 1, 1, 1, 1, 2, 10]);
});
