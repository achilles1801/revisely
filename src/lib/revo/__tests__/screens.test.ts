import { readFileSync } from 'fs';
import { join } from 'path';
import { knownAction, onJumpSheetRequest, openScreen, requestJumpSheet, screenButton, screenTarget } from '../screens';
import { REVO_SCREENS, type RevoAction, type RevoScreen } from '../types';

const action = (screen: RevoScreen, more: Partial<Extract<RevoAction, { kind: 'openScreen' }>> = {}) =>
  ({ kind: 'openScreen', title: 'Go there', detail: '', screen, ...more }) as const;

describe('Revo’s openScreen (REVO-31)', () => {
  const nav = readFileSync(join(__dirname, '../../../navigation/MainNavigator.tsx'), 'utf8');
  const screens = new Set([...nav.matchAll(/\.Screen\s+name="([A-Za-z]+)"/g)].map((m) => m[1]));

  it('every screen opens a route the app has, with a button that says where', () => {
    for (const s of REVO_SCREENS) {
      const t = screenTarget(action(s), '2026-11-23');
      expect(screens.has(t.name)).toBe(true);
      expect(screens.has(t.params.screen)).toBe(true);
      expect(screenButton(s).length).toBeGreaterThan(0);
    }
  });

  it('the reader opens at a surah’s or a juz’s first page, or on the list', () => {
    expect(screenTarget(action('reader', { surah: 67 }), '2026-11-23').params).toEqual({ screen: 'QuranReader', params: { pageNumber: 562 }, initial: false });
    expect(screenTarget(action('reader', { juz: 30 }), '2026-11-23').params).toEqual({ screen: 'QuranReader', params: { pageNumber: 582 }, initial: false });
    expect(screenTarget(action('reader', { surah: 1 }), '2026-11-23').params.params).toEqual({ pageNumber: 1 });
    expect(screenTarget(action('reader'), '2026-11-23').params).toEqual({ screen: 'ReadIndex' });
  });

  it('Settings opens at a section; the plan editor and memorized pages keep Home beneath', () => {
    expect(screenTarget(action('settings', { section: 'mushaf' }), '2026-11-23')).toEqual({ name: 'Home', params: { screen: 'Settings', params: { section: 'mushaf' }, initial: false } });
    expect(screenTarget(action('planEditor'), '2026-11-23').params).toEqual({ screen: 'PlanEdit', initial: false });
    expect(screenTarget(action('memorized'), '2026-11-23').params).toEqual({ screen: 'Memorization', params: { edit: true }, initial: false });
    // Activity and Insights are Activity's tab (TAB-2).
    expect(screenTarget(action('activity'), '2026-11-23')).toEqual({ name: 'ActivityTab', params: { screen: 'Activity' } });
    expect(screenTarget(action('insights'), '2026-11-23')).toEqual({ name: 'ActivityTab', params: { screen: 'Activity' } });
  });

  it('Jump to opens Home, then its sheet; a request before Home listens waits for it', () => {
    const navigate = jest.fn();
    openScreen(navigate, action('jumpTo'), '2026-11-23');
    expect(navigate).toHaveBeenCalledWith('Home', { screen: 'Dashboard' });
    const open = jest.fn();
    const stop = onJumpSheetRequest(open);
    expect(open).toHaveBeenCalledTimes(1);
    requestJumpSheet();
    expect(open).toHaveBeenCalledTimes(2);
    stop();
    requestJumpSheet();
    expect(open).toHaveBeenCalledTimes(2);
    // The waiting request is taken once.
    const next = jest.fn();
    onJumpSheetRequest(next)();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('an action this app doesn’t know (a newer server’s) shows no card', () => {
    expect(knownAction(action('activity'))).toBe(true);
    expect(knownAction({ kind: 'startRevision', title: 'Start', detail: '' })).toBe(true);
    expect(knownAction({ kind: 'openScreen', title: 'x', detail: '', screen: 'somewhereNew' } as unknown as RevoAction)).toBe(false);
    expect(knownAction({ kind: 'openScreen', title: 'x', detail: '', screen: 'settings', section: 'nowhere' } as unknown as RevoAction)).toBe(false);
    expect(knownAction({ kind: 'teleport', title: 'x', detail: '' } as unknown as RevoAction)).toBe(false);
    expect(knownAction(undefined)).toBe(false);
  });
});

describe('Revisely Dev’s places on Revo’s cards (REVO-50)', () => {
  const card = (screen: string) => ({ kind: 'openScreen', title: 'x', detail: '', screen }) as RevoAction;
  const target = (screen: string) => screenTarget(card(screen) as Extract<RevoAction, { kind: 'openScreen' }>, '2026-12-02');
  it('Activity’s own pages open in Activity’s tab, so Back comes back to Activity', () => {
    for (const s of ['coverage', 'pace', 'recitation']) {
      expect(target(s)).toEqual({ name: 'ActivityTab', params: { screen: 'ActivitySection', params: { section: s }, initial: false } });
    }
    // No Consistency page on the one tab (HOME-18, ACT-71): its place is Coverage, where its full cycles are.
    expect(target('consistency').params).toMatchObject({ screen: 'ActivitySection', params: { section: 'coverage' } });
    expect(target('weakSpots').params).toMatchObject({ screen: 'ActivitySection', params: { section: 'weak' } });
    expect(target('lastRevised').params).toMatchObject({ screen: 'LastRevised', params: { sort: 'waiting', view: 'juz' } });
  });
  it('the memorizing goal is Memorization’s page with the goal’s sheet open; Memorization alone, without it', () => {
    expect(target('memorizingGoal').params).toMatchObject({ screen: 'ActivitySection', params: { section: 'memorization', openGoal: true } });
    expect(target('memorization').params).toEqual({ screen: 'ActivitySection', params: { section: 'memorization' }, initial: false });
  });
  it('each has a button that says where it goes, and the app knows them', () => {
    for (const s of ['memorization', 'memorizingGoal', 'coverage', 'pace', 'consistency', 'weakSpots', 'recitation', 'lastRevised']) {
      expect(knownAction(card(s))).toBe(true);
      expect(screenButton(s as RevoScreen)).not.toMatch(/revo\.screens/);
    }
    expect(knownAction(card('somewhereElse'))).toBe(false);
  });
});
