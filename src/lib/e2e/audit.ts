// E2E builds only, on the capture-only branch audit/redesign (never merged): Revisely Dev's screens in an E2E build, and
// a link to open any screen, for the redesign audit's real captures (.maestro/flows/30-audit-*).
//
//   revisely://e2e/audit?dev=1          Revisely Dev's look from the next launch
//   revisely://e2e/audit?ramadan=off    the Ramadan theme's choice (auto, on, off), from the next launch
//   revisely://e2e/audit?tab=Home&screen=Settings&params=<JSON, URL-encoded>   open a screen over its tab's first
//   revisely://e2e/audit?tab=Home       that tab's first screen
//   revisely://e2e/audit?add=1          the Premium, recordings and other server-side bits are the flows' scripts'

import AsyncStorage from '@react-native-async-storage/async-storage';

const DEV_KEY = '@e2e_audit_dev';
const RAMADAN_KEY = '@revisely_ramadan_theme:v1';
const STEP_KEY = '@e2e_audit_step';
/** What the last setup link asked for ("dark-on"), said on the status line from the next launch: a lost link is sent again. */
const CFG_KEY = '@e2e_audit_cfg';
let cfg = '';
export const auditCfg = (): string => cfg;
let dev = false;
/** The last step the walk took (1-based; 0 before the first). Kept, so a relaunch carries on. */
let at = 0;
const listeners = new Set<() => void>();

export async function loadAudit(): Promise<void> {
  try {
    dev = (await AsyncStorage.getItem(DEV_KEY)) === '1';
    cfg = (await AsyncStorage.getItem(CFG_KEY)) ?? '';
    at = Number((await AsyncStorage.getItem(STEP_KEY)) ?? '0') || 0;
  } catch {
    dev = false;
  }
  // eslint-disable-next-line no-console
  console.log(`[e2e] audit dev ${dev}`);
}

export function e2eDevOn(): boolean {
  return dev;
}

export function auditAt(): number {
  return at;
}

export function onAudit(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setAt(n: number): void {
  at = n;
  void AsyncStorage.setItem(STEP_KEY, String(n)).catch(() => undefined);
  listeners.forEach((l) => l());
}

/** The next step of the generated walk (auditSteps.ts). */
export function nextAuditStep(): void {
  const { AUDIT_STEPS } = require('./auditSteps') as typeof import('./auditSteps');
  const step = AUDIT_STEPS[at];
  if (!step) return;
  setAt(at + 1);
  // eslint-disable-next-line no-console
  console.log(`[e2e] audit step ${at} ${step.name}`);
  if (step.screen === 'ListenBack') {
    // The newest of the demo recordings (their ids are made on the phone).
    const { listRecordings } = require('../recordings') as typeof import('../recordings');
    void listRecordings().then((all) => all[0] && open(step.tab, step.screen, { recordingId: all[0].id }));
    return;
  }
  open(step.tab, step.screen, step.params);
}

export function handleAuditLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/audit\?(.*)$/.exec(url);
  if (!m) return false;
  const q: Record<string, string> = {};
  for (const part of m[1].split('&')) {
    const i = part.indexOf('=');
    if (i > 0) q[part.slice(0, i)] = decodeURIComponent(part.slice(i + 1).replace(/\+/g, ' '));
  }
  if (q.dev != null) void AsyncStorage.setItem(DEV_KEY, q.dev).catch(() => undefined);
  // With the theme's one-time card (THEME-7) as seen: it opens by itself over the page and takes every look at it.
  if (q.ramadan != null) void AsyncStorage.multiSet([[RAMADAN_KEY, q.ramadan], ['@revisely_ramadan_intro:v1', '1']]).catch(() => undefined);
  if (q.rtest != null) void AsyncStorage.setItem('@revisely_ramadan_test:v1', q.rtest).catch(() => undefined);
  if (q.cfg != null) void AsyncStorage.setItem(CFG_KEY, q.cfg).catch(() => undefined);
  if (q.theme != null) (require('./theme') as { handleThemeLink: (u: string) => boolean }).handleThemeLink(`revisely://e2e/theme?choice=${q.theme}`);
  if (q.step != null) setAt(Number(q.step) || 0);
  if (q.tab) open(q.tab, q.screen, q.params ? (JSON.parse(q.params) as object) : undefined);
  // eslint-disable-next-line no-console
  console.log(`[e2e] audit ${m[1]}`);
  return true;
}

/** Shows a screen over its tab's first one (or the tab's first), from any screen: the whole state is put as it should be. */
function open(tab: string, screen?: string, params?: object): void {
  /* eslint-disable @typescript-eslint/no-var-requires */
  const { navigationRef } = require('../../navigation/navigationRef') as typeof import('../../navigation/navigationRef');
  const { CommonActions } = require('@react-navigation/native') as typeof import('@react-navigation/native');
  /* eslint-enable @typescript-eslint/no-var-requires */
  if (!navigationRef.isReady()) return;
  const FIRST: Record<string, string> = { Home: 'Dashboard', ActivityTab: 'Activity', Read: 'ReadIndex' };
  const tabs = ['Home', 'ActivityTab', 'Read'];
  const routes = tabs.map((name) =>
    name === tab && screen
      ? { name, state: { index: 1, routes: [{ name: FIRST[name] }, { name: screen, ...(params ? { params } : {}) }] } }
      : { name },
  );
  navigationRef.dispatch(CommonActions.reset({ index: tabs.indexOf(tab), routes } as never));
}
