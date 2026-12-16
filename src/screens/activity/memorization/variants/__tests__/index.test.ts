// The built pages themselves (and the app around them) aren't needed to test the list.
jest.mock('../weekBars', () => ({ component: () => null }));
jest.mock('../collectSeal', () => ({ component: () => null }));
jest.mock('../surahHero', () => ({ component: () => null }));
jest.mock('../pageYoureOn', () => ({ component: () => null }));
jest.mock('../lineScrub', () => ({ component: () => null }));

import { MEMORIZATION_PAGES } from '../../../../../lib/release/memorizationPage';
import { memorizationPageLabel, memorizationVersion, VERSIONS } from '..';

describe('[MEM-20] the versions of Memorization\'s page', () => {
  it('Current, then each version once, in the picker\'s order, each with its name', () => {
    expect(['current', ...VERSIONS.map((v) => v.id)]).toEqual([...MEMORIZATION_PAGES]);
    for (const id of MEMORIZATION_PAGES) expect(memorizationPageLabel(id)).toMatch(/\S/);
    expect(memorizationPageLabel('pageYoureOn')).toBe('The page you’re on');
  });

  it('Current is the page as it is; the week bars are built; one not built yet draws nothing (its row says Coming)', () => {
    expect(memorizationVersion('current')).toBeNull();
    expect(memorizationVersion('weekBars')).not.toBeNull();
    for (const v of VERSIONS) expect(memorizationVersion(v.id)).toBe(v.component);
  });
});
