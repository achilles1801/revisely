// Everything the app keeps on the phone with AsyncStorage (BEHAVIOUR.md ACCOUNT-10, ACT-36): for an account, what becomes of it when the account
// signs out here and when it is deleted here, and why what stays stays; and the files that keep only the phone's own. A file that uses
// AsyncStorage and isn't here fails src/lib/__tests__/accountKeys.test.ts; the scenario accountKeys checks that the phone does as it
// says. (Activity's copy was added in November 2026 and nothing removed it: the daily log's words stayed on the phone after the account
// was deleted, found Dec 1.)

type Then = 'goes' | 'stays';
export interface AccountKey {
  file: string;
  /** Its name, as the file builds it. */
  key: (uid: string) => string;
  /** The text in the file that says so. */
  source: string;
  signOut: Then;
  deletion: Then;
  why: string;
  /** Reset my data, and a test scenario: what they did goes, their choices don't. */
  reset?: 'goes';
  /** Something of the account's under it, as the app would write it. */
  plant: (uid: string) => string;
}

const row = (file: string, source: string, key: (uid: string) => string, signOut: Then, deletion: Then, why: string, reset?: 'goes', plant: (uid: string) => string = () => '{"planted":true}'): AccountKey => ({ file, source, key, signOut, deletion, why, reset, plant });
/** Their own: as they left it when they sign in here again. Deleted: all of it. */
const SETTING = 'a choice, or that something was seen: as they left it when they sign in here again';
const BACK = 'the account gives it back at its next sign-in';
const HERE = 'only this phone has it, and it is shown to nobody else';

export const ACCOUNT_KEYS: readonly AccountKey[] = [
  ...['user', 'pages', 'sessions'].map((part) =>
    row('src/lib/offline/accountCache.ts', '@revisely_account:v1:${uid}:${part}', (u) => `@revisely_account:v1:${u}:${part}`, 'goes', 'goes', 'the account’s copy'),
  ),
  ...['readings', 'journal', 'items', 'year'].map((part) =>
    row('src/lib/activityKept.ts', '@revisely_activity_kept:v1:${uid}:${part}', (u) => `@revisely_activity_kept:v1:${u}:${part}`, 'goes', 'goes', 'Activity’s copy'),
  ),
  row('src/lib/activityKept.ts', '@revisely_activity_kept:v1:last', () => '@revisely_activity_kept:v1:last', 'goes', 'goes', 'whose copy of Activity’s is read at the next start'),
  row('src/lib/offline/outbox.ts', '@revisely_outbox:v1:', (u) => `@revisely_outbox:v1:${u}`, 'stays', 'goes', 'changes not sent yet: they go when the account signs in here again'),
  row('src/lib/offline/outbox.ts', '@revisely_outbox_damaged:v1:${uid}:${Date.now()}', (u) => `@revisely_outbox_damaged:v1:${u}:1`, 'stays', 'goes', 'changes that couldn’t be read, kept aside'),
  row('src/lib/time/revising.ts', '@revisely_revising_time:v1:${uid}', (u) => `@revisely_revising_time:v1:${u}`, 'stays', 'goes', 'time counted and not saved yet'),
  row('src/components/timer/sessionSavedAlert.ts', '@revisely_timer_short_said:v1:${uid}', (u) => `@revisely_timer_short_said:v1:${u}`, 'stays', 'goes', SETTING),
  row('src/lib/time/phone.ts', '@revisely_phone:v1:${uid}', (u) => `@revisely_phone:v1:${u}`, 'stays', 'goes', 'what the account calls this phone beside its times by page', 'goes'),
  row('src/lib/memorizing/timed.ts', '@revisely_memorizing_timed:v1:${uid}', (u) => `@revisely_memorizing_timed:v1:${u}`, 'stays', 'goes', 'time held and not saved yet'),
  row('src/lib/memorizing/sessionStore.ts', '@revisely_memorizing_session:v1:${uid}:', (u) => `@revisely_memorizing_session:v1:${u}:s1`, 'stays', 'goes', 'a session not saved yet'),
  row('src/lib/reciteMemory/store.ts', '@revisely_recite_memory:v1:', (u) => `@revisely_recite_memory:v1:${u}`, 'stays', 'goes', HERE, 'goes'),
  row('src/lib/memorizing/todayKept.ts', '@revisely_memorized_today:v1', () => '@revisely_memorized_today:v1', 'goes', 'goes', BACK, 'goes', (u) => JSON.stringify({ uid: u, day: '2026-11-30', items: [], sessions: [] })),
  row('src/lib/memorizing/streakKept.ts', '@revisely_memorizing_streak:v1', () => '@revisely_memorizing_streak:v1', 'goes', 'goes', BACK, 'goes', (u) => JSON.stringify({ uid: u, before: null, longest: null })),
  row('src/lib/pagesRevised.ts', '@revisely_pages_revised:v1', () => '@revisely_pages_revised:v1', 'goes', 'goes', BACK, 'goes', (u) => JSON.stringify({ [u]: 7, someoneElse: 9 })),
  row('src/lib/photoOnPhone.ts', '@revisely_account_photo:v1', () => '@revisely_account_photo:v1', 'goes', 'goes', BACK, undefined, (u) => JSON.stringify({ [u]: { url: 'https://example.com/p.jpg', name: null } })),
  row('src/lib/readingHistory.ts', '@revisely_reading_history:v1:${uid}', (u) => `@revisely_reading_history:v1:${u}`, 'stays', 'goes', HERE, 'goes', () => JSON.stringify([{ pageNumber: 7, lastReadAt: '2026-11-30T10:00:00.000Z' }])),
  row('src/lib/readingHistory.ts', '@revisely_reading_history', () => '@revisely_reading_history', 'stays', 'goes', 'one list for everyone, from before Dec 2026: taken over or dropped as the first account is known', undefined, () => '[]'),
  row('src/lib/search/recentSearches.ts', '@revisely_quran_search:v1:${uid}', (u) => `@revisely_quran_search:v1:${u}`, 'stays', 'goes', HERE, 'goes', () => JSON.stringify(['nur'])),
  row('src/lib/sessionPlace.ts', '@revisely_session_place:v1:${uid}', (u) => `@revisely_session_place:v1:${u}`, 'stays', 'goes', HERE, 'goes', () => JSON.stringify([{ sessionDay: '2026-11-30', day: '2026-11-30', page: 3 }])),
  row('src/lib/kahfKnown.ts', '@revisely_kahf_known:v1', () => '@revisely_kahf_known:v1', 'stays', 'goes', HERE, 'goes', (u) => JSON.stringify({ uid: u, friday: '2026-11-27', done: true })),
  row('src/lib/appUsage.ts', '@revisely_usage_server_seconds:${uid}', (u) => `@revisely_usage_server_seconds:${u}`, 'goes', 'goes', BACK, undefined, () => '60'),
  row('src/lib/premium.ts', '@revisely_premium:v1:${uid}', (u) => `@revisely_premium:v1:${u}`, 'goes', 'goes', BACK),
  row('src/lib/juzSwitchReport.ts', '@revisely_juz_switch_not_moved:v1:${uid}', (u) => `@revisely_juz_switch_not_moved:v1:${u}`, 'stays', 'goes', HERE, undefined, () => '{"since":"2026-11-30"}'),
  row('src/lib/juzSwitchWait.ts', '@revisely_juz_switch_wait:v1:${uid}', (u) => `@revisely_juz_switch_wait:v1:${u}`, 'stays', 'goes', HERE, undefined, () => '2026-11-30'),
  row('src/lib/activitySections.ts', '@revisely_activity_sections:v1:${uid}', (u) => `@revisely_activity_sections:v1:${u}`, 'stays', 'goes', SETTING),
  row('src/lib/audioOptions.ts', '@revisely_audio_options:${uid}', (u) => `@revisely_audio_options:${u}`, 'stays', 'goes', SETTING),
  row('src/lib/badgeSeen.ts', '@revisely_badge_seen:v1:${uid}', (u) => `@revisely_badge_seen:v1:${u}`, 'stays', 'goes', SETTING),
  row('src/lib/help/state.ts', '@revisely_help:v1:${uid}', (u) => `@revisely_help:v1:${u}`, 'stays', 'goes', SETTING),
  row('src/lib/memorizing/offer.ts', '@revisely_memorizing_offer:v1:${uid}', (u) => `@revisely_memorizing_offer:v1:${u}`, 'stays', 'goes', SETTING),
  row('src/lib/reciteCheck/settings.ts', '@revisely_recite_check:v1:${uid}', (u) => `@revisely_recite_check:v1:${u}`, 'stays', 'goes', SETTING),
  row('src/lib/revo/buttonSide.ts', '@revo_button_side:${uid}', (u) => `@revo_button_side:${u}`, 'stays', 'goes', SETTING),
  row('src/lib/revo/momentSeen.ts', '@revisely_revo_moment_seen:v1:${uid}', (u) => `@revisely_revo_moment_seen:v1:${u}`, 'stays', 'goes', SETTING),
  row('src/lib/translationFavorites.ts', '@revisely_translation_favorites:v1:${uid}', (u) => `@revisely_translation_favorites:v1:${u}`, 'stays', 'goes', SETTING),
  row('src/lib/whatsNew/state.ts', '@revisely_whats_new:v1:${uid}', (u) => `@revisely_whats_new:v1:${u}`, 'stays', 'goes', SETTING),
  row('src/lib/lastRevised.ts', 'activity.lastRevised:${uid}', (u) => `activity.lastRevised:${u}`, 'stays', 'goes', SETTING),
  row('src/components/RecordingBackupController.tsx', 'recordingBackup.noticeShown.${uid}', (u) => `recordingBackup.noticeShown.${u}`, 'stays', 'goes', SETTING),
  row('src/components/revo/RevoHost.tsx', '@revo_review_seen:${uid}', (u) => `@revo_review_seen:${u}`, 'stays', 'goes', SETTING),
  row('src/components/revo/RevoHost.tsx', '@revo_review_asked:${uid}:${day}', (u) => `@revo_review_asked:${u}:2026-11-30`, 'stays', 'goes', SETTING),
  row('src/components/revo/RevoHost.tsx', '@revo_greeting_opens:${uid}', (u) => `@revo_greeting_opens:${u}`, 'stays', 'goes', SETTING),
];

/** Files that use AsyncStorage and keep nothing of an account's: the phone's own settings, what it has shown, and copies of what is public. */
export const PHONE_FILES: readonly string[] = [
  // Which of Pace's versions this phone shows (ACT-66): a tester's choice for the phone.
  'src/lib/release/paceVariant.ts',
  // How Not clear shows on the page (RECITE-41): a tester's choice for the phone.
  'src/lib/release/unclearLook.ts',
  // Which version of Home's memorizing card this phone shows (HOME-17): a tester's choice for the phone.
  'src/lib/release/homeMemorizingCard.ts',
  // Which clock the revision's and the memorizing page show (SESS-16): a tester's choice for the phone.
  'src/lib/release/clockOnPage.ts',
  'src/components/activity/ActivityBlocksViews.tsx',
  'src/components/activity/ActivityCalendar.tsx',
  'src/components/activity/GapsParts.tsx',
  'src/components/activity/InsightsRangeChip.tsx',
  'src/components/activity/InsightsView.tsx',
  'src/components/ramadan/RamadanIntro.tsx',
  'src/components/ramadan/useRamadanEndCard.ts',
  'src/components/reader/useTapHint.ts',
  'src/components/whatsNew/tour/TourMoment.tsx',
  // Where another file's key is written, or the store is only handed on.
  'src/context/AuthContext.tsx',
  'src/lib/firebase.ts',
  'src/lib/offline/forgetAccount.ts',
  'src/screens/activity/LastRevisedScreen.tsx',
  // The timer that is running on this phone: a deletion and a reset drop it (lib/time/running).
  'src/context/ReadingTimerContext.tsx',
  'src/lib/time/running.ts',
  'src/context/ThemeContext.tsx',
  'src/design/DesignContext.tsx',
  'src/hooks/usePersistedFlag.ts',
  'src/i18n/choice.ts',
  'src/lib/athan/store.ts',
  'src/lib/earlyAccess.ts',
  'src/lib/homeBackground.ts',
  'src/lib/homePrefs.ts',
  'src/lib/mushafEdition.ts',
  'src/lib/mushafOffline.ts',
  'src/lib/onDevice/benchRun.ts',
  'src/lib/onDevice/engine.ts',
  'src/lib/onDevice/packRun.ts',
  // Where the phone is, for prayer times: the phone's.
  'src/lib/prayer/prefs.ts',
  'src/lib/prayer/sync.ts',
  'src/lib/ramadanDates.ts',
  'src/lib/ramadanTheme.ts',
  'src/lib/rateAsk.ts',
  // Revisely Dev's pick of Memorization's page (MEM-20): the phone's.
  'src/lib/release/memorizationPage.ts',
  'src/lib/reciteLive/stopTrace.ts',
  'src/lib/reciteLive/whereSettings.ts',
  'src/lib/revo/release.ts',
  'src/lib/signInDropped.ts',
  'src/lib/updateChannel.ts',
  'src/lib/updates/storeUpdates.ts',
  'src/lib/whatsNew/killSwitch.ts',
];
