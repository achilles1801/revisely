/**
 * The screen an answer sends the user to, read from its words (REVO-31). The model is asked to put
 * an openScreen action on every how-to answer that names a screen, but often leaves the action out
 * (Nov 7 eval: 7 of 16), once even writing "I've added a shortcut below". When a reply suggests
 * nothing, the card for the first screen its text names is added here, so the user can tap through.
 * Only the app's own names count (the guide's paths: “Edit schedule”, Settings → Appearance, …).
 */
import { REVO_SETTINGS_SECTIONS, RevoAction, RevoDevScreen, RevoScreen, RevoSettingsSection } from './types';

// The pages the sections open since Settings became a first level with a page per group (SET-1, Nov 22 2026). The ids
// stay as they were (an older app understands them); homeScreen and notifications both open Reminders.
const SECTION_NAMES: Record<RevoSettingsSection, string> = {
  activity: 'Downloads and storage',
  homeScreen: 'Reminders',
  prayer: 'Prayer',
  revision: 'Revision',
  revo: 'Revo AI',
  mushaf: 'Mushaf and Recite',
  notifications: 'Reminders',
  appearance: 'Appearance',
  testing: 'Testing',
};

/** The card's title for a screen found in the text (its button says what it opens). */
const TITLES: Record<Exclude<RevoScreen, 'settings'>, string> = {
  jumpTo: 'Jump to…',
  planEditor: 'Your schedule',
  memorized: 'Your memorized pages',
  activity: 'Activity',
  insights: 'Insights',
  dailyLog: 'Today’s daily log',
  prayerTimes: 'Prayer times',
  qibla: 'The Qibla',
  reader: 'The reader',
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ARROW = '\\s*(?:→|->|>)\\s*';
// "Settings → Prayer", "Settings → Downloads and storage"; "Day boundary", the old section without prayer times, opens
// Prayer (on the phone: Revision when it has no prayer times).
const SETTINGS = new RegExp(`\\bSettings${ARROW}(${[...REVO_SETTINGS_SECTIONS.map((s) => escape(SECTION_NAMES[s])), 'Day boundary'].join('|')})\\b`);

/** Each screen's names in an answer, as the guide and the app write them. */
const FINDERS: { screen: Exclude<RevoScreen, 'settings'>; re: RegExp }[] = [
  { screen: 'planEditor', re: /\bEdit schedule\b|\bCreate new plan\b|\bDaily amount\b/ },
  { screen: 'jumpTo', re: /\bJump to\b/ },
  { screen: 'qibla', re: /\bQibla\b/ },
  { screen: 'prayerTimes', re: /\bprayer times\b|\bPrayer sheet\b/i },
  { screen: 'reader', re: /\bAudio Options\b|\bthe reader\b|\bplayer bar\b/i },
  { screen: 'memorized', re: /\bmemorized pages\b|\bMark memorized pages\b|\bof the Quran memorized\b/i },
  { screen: 'dailyLog', re: /\bdaily log\b/i },
  { screen: 'insights', re: /\bActivity\s*(?:→|->|>)\s*(?:“|")?Insights\b|\bInsights tab\b/ },
  { screen: 'activity', re: /\bActivity\s*(?:→|->|>)|\bpulse icon\b|\bopen Activity\b/i },
];

// (Revisely Dev, REVO-50) Activity's own pages and the memorizing goal, as the Dev reference writes them. Checked before
// the store's, so "Activity → Coverage" is Coverage, not Activity.
const DEV_TITLES: Record<RevoDevScreen, string> = {
  memorization: 'Memorization',
  memorizingGoal: 'Your memorizing goal',
  coverage: 'Coverage',
  pace: 'Pace',
  consistency: 'Consistency',
  weakSpots: 'Weak spots',
  recitation: 'Recitation',
  lastRevised: 'Last revised',
};
const TO = '\\s*(?:→|->|>)\\s*(?:“|")?';
const DEV_FINDERS: { screen: RevoDevScreen; re: RegExp }[] = [
  { screen: 'memorizingGoal', re: new RegExp(`\\bmemorizing goal\\b|Memorization${TO}⋯${TO}Goal\\b|⋯${TO}Goal\\b`, 'i') },
  { screen: 'memorization', re: new RegExp(`\\bActivity${TO}Memorization\\b|\\bMemorization[’']s page\\b|“?Take a break”?|“?Remove goal”?|“?Pick up”?`) },
  { screen: 'coverage', re: new RegExp(`\\bActivity${TO}Coverage\\b|\\bCoverage[’']s (?:page|shelf)\\b|\\bthe Coverage shelf\\b|“?As of today”?`) },
  { screen: 'pace', re: new RegExp(`\\bActivity${TO}Pace\\b|\\bPace[’']s (?:page|clock)\\b`) },
  { screen: 'consistency', re: new RegExp(`\\bActivity${TO}Consistency\\b|\\bConsistency[’']s page\\b`) },
  { screen: 'weakSpots', re: new RegExp(`\\bActivity${TO}Weak spots\\b`) },
  { screen: 'recitation', re: new RegExp(`\\bActivity${TO}Recitation\\b`) },
  { screen: 'lastRevised', re: /\bLast revised\b/ },
];

interface Found {
  at: number;
  action: RevoAction;
}

/** Every place the text names, in order, each screen once (Revisely Dev's places too when `dev`). */
function placesInText(text: string, dev: boolean): Found[] {
  const found: Found[] = [];
  // Every Settings page the text names (two pages are two places).
  for (const settings of text.matchAll(new RegExp(SETTINGS.source, 'g'))) {
    const section = settings[1] === 'Day boundary' ? 'prayer' : REVO_SETTINGS_SECTIONS.find((s) => SECTION_NAMES[s] === settings[1])!;
    if (found.some((f) => f.action.kind === 'openScreen' && f.action.section === section)) continue;
    found.push({ at: settings.index ?? 0, action: { kind: 'openScreen', title: `Settings → ${SECTION_NAMES[section]}`, detail: '', screen: 'settings', section } });
  }
  const devAt = new Set<number>();
  if (dev) {
    for (const f of DEV_FINDERS) {
      const m = f.re.exec(text);
      if (m) {
        found.push({ at: m.index, action: { kind: 'openScreen', title: DEV_TITLES[f.screen], detail: '', screen: f.screen } });
        devAt.add(m.index);
      }
    }
  }
  for (const f of FINDERS) {
    const m = f.re.exec(text);
    // "Activity → Coverage" is Coverage's place in Revisely Dev, not Activity's.
    if (m && !((f.screen === 'activity' || f.screen === 'insights') && devAt.has(m.index))) {
      found.push({ at: m.index, action: { kind: 'openScreen', title: TITLES[f.screen], detail: '', screen: f.screen } });
    }
  }
  return found.sort((a, b) => a.at - b.at);
}

/** The openScreen card for the first screen the text names, or null when it names none. */
export function screenFromText(text: string, dev = false): RevoAction | null {
  return placesInText(text, dev)[0]?.action ?? null;
}

const placeOf = (a: RevoAction): string => (a.kind !== 'openScreen' ? a.kind : a.screen === 'settings' ? `settings:${a.section ?? ''}` : a.screen);
// Two names for one place: a second card for the same place would be the first one again.
const SAME: Record<string, string> = { 'settings:revision': 'planEditor', memorizingGoal: 'memorization', insights: 'activity' };
const family = (place: string): string => SAME[place] ?? place;

/**
 * (Revisely Dev, REVO-50) The second place an answer names, other than its card's: "my goal" is the schedule and the
 * memorizing goal, and each gets a card. Null when it names no other place.
 */
export function alsoFromText(text: string, first: RevoAction | undefined): RevoAction | null {
  const taken = first ? family(placeOf(first)) : null;
  return placesInText(text, true).find((f) => family(placeOf(f.action)) !== taken)?.action ?? null;
}

/**
 * (Revisely Dev, REVO-50) A card for Activity (or Insights) when the text names one of Activity's own pages: that page.
 */
export function narrowedInText(text: string, action: RevoAction): RevoAction {
  if (action.kind !== 'openScreen' || (action.screen !== 'activity' && action.screen !== 'insights')) return action;
  const page = placesInText(text, true).find((f) => f.action.kind === 'openScreen' && (DEV_TITLES as Record<string, string>)[f.action.screen] != null);
  return page ? { ...page.action, title: action.title || page.action.title, detail: action.detail } : action;
}
