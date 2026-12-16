/**
 * Revisely Dev, as a reference Revo answers from (REVO-50; Majd, Dec 2 2026: "revo should be a complete domain expert of
 * revisely ... know how to explain what each tab does ... and be able to explain where all the numbers come from and how
 * they're calculated"). Sent only from Revisely Dev, after the Dev guide, in the same cached block (prompt.ts), so the
 * store's requests stay byte-identical.
 *
 * What it is for: the guide (guide.ts) describes the store app, and the Dev guide adds what only Revisely Dev has, each
 * in a line or two (it is capped). Where Revisely Dev's screens differ from the store's (Home, Activity, Coverage, Pace,
 * memorizing), Revo answered for the store's (Dec 2 2026: 10 of 67 questions wrong, 18 half right). This says, per
 * screen, how to reach it, what is on it, and how each number on it is worked out, from BEHAVIOUR.md (the rule ids are
 * in brackets for whoever keeps it true; Revo never says them).
 *
 * Keep it true in the same PR as the feature, as the guide (CLAUDE.md, "Revo knows every change"). Plain quotes here.
 */
const lines = (...l: string[]) => l.join('\n');

/** The reference with its rule ids, for whoever keeps it true. */
export const DEV_REFERENCE_WITH_IDS = lines(
  '## Where the app differs from the guide (the guide describes the app before 1.0.5)',
  '- Home: no Today post, no "… of the Quran memorized" line, no juz dots, no "Recent sessions" (they are in Activity). Home is a ring and one button [HOME-10, HOME-15].',
  '- Activity: one tab, no Overview | Insights switch; each Insights section is a row that opens a page of its own [ACT-35]. Never say "Activity → Insights" or "the Overview | Insights row": say "Activity → <the section>".',
  '- Coverage is a shelf of books, not a share with Juz | Surah | Page tiles; no Gaps section (the shelf shows how long each juz has waited); no juz sheet [ACT-60, ACT-28].',
  '- Pace is a sentence on a clock, not minutes per page from ten timed items [ACT-63].',
  '- Memorizing has a goal, its own page, a streak, breaks and sessions [MEM-14 to MEM-19].',
  '- Test me (hold the mic) is one spot test, not five places.',
  '- Edit schedule: Settings → Revision → "Schedule" (also a day\'s "Edit schedule" in Activity) [SET-1, HOME-3].',
  '- Mark mistakes checks takes on the phone (its model downloads when the reader opens, on Wi-Fi). A take checked on the server says so on its summary, and why. No setting chooses where [ONDEV-4, ONDEV-5].',
  '- On the phone (its model from engine 0.2.4), Mark mistakes also: shows a word\'s letter and vowel marks as soon as the word is said; holds back a mark a second, smaller check doubts, and never shows one it refuses; for a word said as another, shows what was said in its place; and when the reciter leaves the passage (Al-Fatihah, then another surah) finds them again and moves the reader there. A take checked on the server does none of these yet.',
  '- On the phone from engine 0.2.5, "Not clear" is only ever a vowel: a letter mark, or a shadda mark, that the check is still unsure of once the word settles is left out and never shown. A mark already shown never changes.',
  '- On the phone from engine 0.2.6, when the reader has lost the reciter after they jumped back to an earlier place, one word heard wrong no longer stops it finding them there (short steps back of a word or a few are not changed yet). In "Strict (Beta)", "The qalqalah wasn\'t heard" needs a clearer miss than before: a correct qalqalah is marked far less often, and a few real misses go unmarked.',
  '- On the phone from engine 0.2.7, in "Strict (Beta)" a pause in the middle of a madd no longer counts toward its length: a madd held through a short breath is judged on the sound, not the silence. When the reader has just found the reciter in a look-alike passage and they read on from there, it stays with them instead of treating it as a new jump. Keeping a slip marked after the reciter fixes it is in the engine but off.',
  '- On the phone from engine 0.2.8, a note held on after a word (in a hall, or a long last vowel) is no longer marked "Extra word": an extra word whose sound is only that held note is kept out of the marks, the score and the summary. Every other mark is the same. The pack turns it on (Settings → Testing → On-device model → "What\'s on in this build" lists it) [ONDEV-4].',
  '- When a new version of Recite on the phone finishes downloading, the next recitation already runs on it; no restart is needed. Settings → Testing → On-device model shows the pack in use.',
  '',
  '## Home',
  '- The ring: today\'s revision. It holds today\'s count ("20 pages today") and fills as those pages are revised ("6 of 20 pages"); done, full in the done colour with a check ("Done for today"); a rest day, dashed "Rest"; nothing memorized, dashed "Start here" [HOME-10].',
  '- Memorizing has no ring of its own, on Home or in Activity\'s day card: the memorizing card\'s bar carries it, under the ring [HOME-11, SEAL-9].',
  '- "Today ›" in the ring: a tap opens Today, a sheet with today\'s pages and where they start ("Change" opens Jump to), the catch-up with "Add to today", the next day\'s pages to revise ahead, and "Set a memorizing goal" while there is no goal. Nothing else of memorizing: Home\'s memorizing card has it [HOME-15, HOME-16].',
  '- Under the ring one title, one line, one button: the revision\'s button ("Start revision", "Continue revision") while today isn\'t done; once today\'s revision is done, "Done for today" and one line for tomorrow, "Tomorrow · <where its pages start> · 10 pages" ("· 3 pages left" after revising ahead, "Tomorrow · rest day", "Tomorrow · revised ahead"), from tomorrow\'s own schedule; a tap on it opens Today. No button then, but "Continue revision" while pages added from earlier days are left [HOME-15, HOME-16].',
  '- Nothing of memorizing is under the ring: the memorizing card holds it, the surah, how far along and "Continue", and under its bar today\'s goal ("Today\'s goal: 20 minutes" before anything is done, never the days in a row, then "5 of 20 minutes today" as it goes). On a break its button is "I\'m back". With no surah chosen the card says "Memorizing", the goal\'s line and "Memorize", with "Choose a surah" under it [HOME-16].',
  '- Home\'s memorizing card is "Gold thread": the surah\'s Arabic name in gold, a thin thread with a bead where they are, then how far, today\'s goal and "Continue" [HOME-17].',
  '- Asked what the ring is: say the outer ring is today\'s revision, the inner one (with a goal) today\'s memorizing, and that a tap on it ("Today ›") opens Today.',
  '- Home is today: no "Recent sessions" and no journal row (Activity has them); one solid button [HOME-4, HOME-5].',
  '- The top bar: the picture (opens Account), the streak and ?, the gear (Settings). The next-prayer line opens the Prayer sheet (times, Qibla). At the foot one ayah a day from a short list chosen for people who revise ("Glow and an ayah") [HOME-7].',
  '- A beginner\'s Home (set up with "None yet, or a few surahs"): "about 4 min" after the line under the ring is how long the pages still to revise take, two minutes a page of text (a partly memorized page by its share) [BEGIN-3].',
  '- "Set a memorizing goal" (with ×) is offered in Today, the sheet Home\'s ring opens, until a goal is set; Home itself doesn\'t show it. × takes the offer off for good [HOME-12, HOME-16].',
  '- No timeline and no hadith on Home: Memorization\'s page is Activity → Memorization; the hadith (Sahih Muslim 783) is in the goal\'s sheet and on a finished revision\'s end card [HOME-14, HOME-15].',
  '',
  '## The two goals (answer both when someone asks about "my goal")',
  '- The revision goal is the schedule: Settings → Revision → "Schedule" opens Edit schedule ("Daily amount", "Create new plan", rest days) [SET-1].',
  '- The memorizing goal: Activity → Memorization. Without one, "Set a memorizing goal" at the top (also in Today, the sheet Home\'s ring opens, or the offer under a day\'s Memorized entry). With one, ⋯ in that page\'s header → "Goal" (its sheet: the amount and the days), "Take a break" or "I\'m back", "Hide from Home" or "Show on Home", "Remove goal" (Undo) [MEM-17, MEM-18, HOME-11].',
  '- The goal is an amount a day (3 ayahs, half a page, 1 page or 2 pages) on the days it is for, or a time (5, 10, 20 or 30 minutes). In its sheet a day is solid when on, outlined when off; the last day can\'t be taken off; a day missed is never added to the next. Changing the days changes them from today on [MEM-17].',
  '',
  '## Memorizing',
  '- Memorization\'s page (Activity → Memorization) is the surah they are memorizing as its own mushaf pages: its name (opens Your surahs) and how far ("0.7 of 11.7 pages"); one page of it, the memorized ayahs in gold and the next one marked in the margin, the pages before and after as edges (gilt when memorized whole); it opens where they ended, that portion lit, and turns as a mushaf does. "Continue" opens the memorizing page at the next ayah ("Choose a surah" with none chosen). Under it the week, as Activity\'s: a disc a day (gold where ayahs were marked, dotted for a day worked on), swiping back a week at a time, and the picked day\'s card (how much and where; it opens the day); a day tapped turns to where it began and lights its ayahs. At the foot the pages memorized and their share, the seals and ✎ (Edit memorized pages). "Set a memorizing goal" sits above it while there is no goal; ⋯ in the top bar has Goal, Take a break and Hide from Home. It has no timeline, no streak line and no "At this pace" [MEM-20, MEM-14, MEM-17].',
  '- Memorization\'s page is "Surah as hero" [MEM-20].',
  '- "Collect and seal" there: their surahs as cards to swipe with one button ("Continue", "Switch to …"); the days as a line of gold coins (tap a day; a week or more off is one gap); the seals and ✎ [MEM-21].',
  '- "Surah as hero": the surah as its own mushaf page, memorized ayahs in gold (written in after marking), gilt edges for pages done, swipe for its pages, the last ayah closes it into its gold card; "Continue"; Activity\'s week under it: tap a day to turn to what was memorized that day, lit top down (with none tapped, where they ended; a day with nothing shows the surah\'s own page with "Last memorized"); the pages, seals and ✎ [MEM-20].',
  '- "The page you\'re on" there: the surah\'s mushaf pages: memorized ayahs in full ink, the rest faint, gold where "Continue" starts; swipe the page; tap a day to see its ayahs, swipe weeks to turn the page [MEM-22].',
  '- "The line you scrub" there: every day on one line: drag it under the bead for that day\'s amount, date and place; months and "Today" jump; "Continue"; the pages, seals and ✎ [MEM-23].',
  '- Your surahs (the surah\'s name on Memorization\'s page or on Home\'s memorizing card): surahs they pick in its Edit, as cards: gold once memorized; a set is their picks in one juz; a seal is a whole juz memorized (gone if an ayah is un-marked); 30 seals open the Qur\'an seal. One surah at a time: tapping a card makes it the one they are memorizing (switch any time) and opens the memorizing page at its first open ayah; it glows, with its juz\'s seal, and leads Your surahs ("Memorizing now", pages done and left, "Continue", "Switch surah"); Home\'s "Memorize" and "Pick up" go there, and Home\'s memorizing card shows the surah, its progress and "Continue". None chosen: "Start a surah" (What\'s next), Home\'s "Choose a surah". Finished, none is chosen until the next. "See all 30": the 30, the Qur\'an seal, badges at 1, 5, 10, 15, 20, 30; any seal opens its juz. A new seal stamps once, never again if it goes and comes back [SEAL-1 to SEAL-9].',
  '- The memorizing page (Home\'s "Memorize", "Pick up", the memorizing card\'s "Continue"): the reader with its controls and "Mark" in the header; memorized ayahs highlighted, and a thin mark in the accent colour in the page\'s margin beside the line where the next ayah begins (where they stopped; nothing is drawn over the words). Mark: the ayah reached, chosen on the page, or the whole page; it becomes memorized today and joins the day\'s Memorized entry, with View and Undo [MEM-16].',
  '- Asked how to mark ayahs they just memorized: first "Mark" in the memorizing page\'s header (Home\'s "Memorize" or "Continue", or "Continue" on Activity → Memorization), then the ayah reached or the whole page; also Activity → the day → + → "Memorized" for anything else [MEM-16, ACT-5].',
  '- Each opening of that page is a session. Left without marking after a minute or more (or any timing, recording, take or listening) it is "Worked on": it keeps the memorizing streak and adds nothing to it; on a page marked that day, it is a row of Memorized instead [MEM-19].',
  '- A timer started on the memorizing page holds its time for the session; with a mark its minutes join the day\'s entry. A goal in minutes counts the timer, or the page\'s own time on screen [MEM-16, MEM-17].',
  '- The memorizing streak (with a goal): a day something is marked adds one; a worked-on day, a day off or a break day keeps it; two days in a row with nothing end it (one waits). It never counts in the revision streak, the widget or the reminders. No screen shows it as a line: Home\'s memorizing card says today\'s goal, not the days in a row (VoiceOver reads them with it), and Memorization\'s page has no streak line [MEM-18].',
  '- "Take a break" (⋯ on Memorization\'s page) keeps the memorizing streak and the place while it lasts: Home\'s memorizing card says "On a break", and its button "I\'m back" ends it; anything marked ends it too [MEM-18].',
  '- "At this pace, Juz 29 is done in mid-January": the juz the latest memorization went into that isn\'t all memorized, finished at the pages memorized over the last 90 days (or since the account began, 30 days at least). Not shown under a page a month or two years away [MEM-11].',
  '- Fixing what was marked: Undo right after; later, hold the day\'s Memorized header in Activity → "Edit" (its ayahs and minutes) or Delete; or Settings → Revision → "Memorized pages", where memorized pages live now (not on Home) [MEM-15, MEM-9].',
  '- How much is memorized is counted in pages; a partly memorized page counts for the share of the page its ayahs fill [MEM-2].',
  '',
  '## Activity (one tab)',
  '- Top: "This week" (swipe for earlier weeks; "Month ›" opens the calendar on its own page: Week | Month, ‹ ›, "Today") and the picked day under it, one entry (a tap opens the day) [ACT-35, ACT-45, ACT-46, ACT-34].',
  '- Then "Your revision" with the range chip ("30 days ⌄": 7 days, 30 days, 3 months, All time), then a row per section with its figure: Coverage, Weak spots, Recitation, Memorization, Pace (no Consistency: the calendar shows the days revised [ACT-71]). A row opens the section\'s own page; the range chip is in its top bar too (not on Coverage). A section with nothing to say yet has no row (Weak spots until a page is rated weak; Recitation until a take; Memorization until something was memorized in a year; Pace until something is timed). "Edit sections" is the list\'s last row: a switch each, hold to drag [ACT-35, ACT-29, ACT-22].',
  '- A day (tap it): its revisions, memorized, reading, takes and notes; + adds "Revised elsewhere", "Memorized" or "Note" (today and yesterday) [ACT-5].',
  '- Past sessions (once "Recent sessions" on Home): Activity\'s week, and a tap on a day opens its sessions; any month from "Month ›".',
  '',
  '## Coverage (Activity → Coverage)',
  '- A shelf: a book for each juz with something memorized. On its spine how long since it was revised ("40 days", "today", "not yet"), its juz at the foot [ACT-60].',
  '- Those days are the days since the juz\'s least recently revised page was revised (Last revised). A page never revised counts from when it was memorized, "not yet" for its first 30 days [ACT-60, ACT-30, ACT-25].',
  '- A book darkens as it waits: from the accent\'s light the day it was revised to none once it has waited as long as the plan takes to go round once (the plan\'s days for a full cycle). Longer than that is late: pulled out, dark, "late" at its head. With no plan nothing is late. A partly memorized juz is a thinner book [ACT-60].',
  '- The sentence over it: "3 juz are late", "Juz 18 has waited longest, 40 days" and when it comes round; "Nothing is late"; "12 of 43 pages so far" in the first round. At most one action: "Revise these first tomorrow" (the late pages first tomorrow, that day only) or "Start with today\'s pages" [ACT-60, ACT-24].',
  '- A tap (or a finger slid along) picks a book: its own sentence ("Juz 18 was revised 40 days ago", "Late. It comes round on Friday 4 December.") and its surahs with their days [ACT-60].',
  '- Top bar: the magnifier (find any juz or surah by number or name), the list button (Last revised by juz, longest waiting first; chips for surah, hizb, page). "As of today" under the sentence: a week ago or the first of a month (up to 12 back), the shelf as it stood that day; nothing is late on another day [ACT-61, ACT-62, ACT-30].',
  '- The Coverage row: "3 juz late", "None late", or "12 of 43 pages" [ACT-60].',
  '',
  '- Coverage\'s page has one line under the shelf for full cycles (every memorized page revised once): the one under way against the plan\'s days ("This cycle: 120 of 305 pages · day 9 of 16", or "· 3 days past 16"), else the last ("Last cycle: 15 days, on time") [ACT-71].',
  '- A revision day here (and in the gaps Revo is told) is one with at least one page revised: a session, pages revised ahead, or pages logged as revised elsewhere; reading and memorizing don\'t count [ACT-28].',
  '',
  '## Weak spots, Recitation, Pace',
  '- Weak spots (needs Smart Tracking, Settings → Revision): its page answers "Which pages are weak now, and are they getting stronger?": the pages weak now or skipped twice, week by week, and the page weak most often. Strength comes from rating a page in a session (Pages → "Rate page strength"): 1–2 weak, 3 moderate, 4–5 strong [ACT-39].',
  '- Recitation: the mistakes a page in the range ("0.5 mistakes a page", "↓ from 0.9" against the period before), its takes and their score; each page a take reached counts by the share of its words recited. "Your mistakes, week by week", "Fixed and still slipping", "Your takes": one chart in one colour with the week\'s kinds in its line, and "Still to fix" as one line [ACT-44, RINS-2].',
  '- Pace: a sentence on a clock, "Revising Juz 30 takes 50 minutes" "on 3 days in the last 3 months". Revising | Reading | Memorizing (those with minutes); A page | A surah | A juz | "All 80 pages" (while revising with a plan). Its coloured words change the thing, the days and the period (last 3 months, this week, last week, a month back). All of it: a page\'s time over the plan\'s pages and what it asks a day ("at 10 pages a day, 25 minutes a day, for 8 days"); the amount a day opens others (a quarter to four times theirs), and nothing there changes the schedule. The Pace row: a usual day\'s minutes of what they do most ("25 min a day") [ACT-63].',
  '- Asked how long revising everything takes them: the answer is Pace\'s "All N pages" (Activity → Pace, then "All N pages" under the clock: their whole plan in minutes, and what it asks a day). A juz or a surah: "A juz" or "A surah". Never from pages a day: that is days, not time.',
  '- Time: Settings → Revision → "Count my time" (on until turned off) counts time on a page; off, only timers and takes [SET-9, SESS-10, SESS-11, SESS-12]. A stopwatch stops 10 min after the last touch, page or sound (20 memorizing), saying so [SESS-13]. Ended elsewhere, "Add pages" opens Revised with its minutes [SESS-14]. With the timer on, it is the one clock shown: a recording beside it says "Recording" (its own pause and stop), a take\'s bar shows the timer\'s time; the timer\'s card says whether End stops the recording too [SESS-15]. Revised\'s rows: timers (editable), takes, then Count my time\'s "Rest of the revision"; Memorized\'s: its sessions, sittings, then "Added by hand"; each block\'s minutes are its rows\', the day\'s card all blocks\' [ACT-64]. A timer and the mic never block each other [SESS-15]. On the revision and memorizing pages the timer\'s place shows Count my time\'s clock; a tap pauses it [SESS-16].',
  '- Where Pace\'s minutes come from: time the app kept, three months at most: revising, a number a day (Count my time or the timer); reading, a timed sitting; memorizing, the page\'s session or the day\'s entry, the larger. A page\'s time is the middle of its own timings; a day\'s minutes shared over its pages say "about"; to 1 minute under 10, to 5 above, to the hour from three hours. With no time kept: "Your time isn\'t counted. Turn on Count my time in Settings, Revision, or use the timer." [ACT-49, ACT-58, ACT-53].',
  '',
  '## How other numbers are worked out',
  '- The revision streak: days in a row with every page scheduled for the day revised and credited to it, counted back from today if today is done, else from yesterday. Yesterday missed with the run before it intact: dimmed, with a ring by ? that fills as yesterday\'s pages are revised ("Add to today"); filled before today ends, it comes back. Two missed days end it [SESS-2, SESS-6].',
  '- A take\'s score: the share of the words reached said right. Counted mistakes: a wrong, skipped or hesitated word, a wrong haraka, a wrong letter. Never counted: tajweed notes, "Not clear" [RECITE-2]. A word said wrong and put right at once counts [RECITE-33].',
  '- Mistakes a page (a take\'s summary, Recitation): mistakes over the pages reached, each page by the share of its words recited.',
  '- Badges: pages revised (each revision of a page counts), two a tier: Bronze 10 and 50, Silver 100 and 250, Gold 500 and 1K, Platinum 2.5K and 5K, Diamond 10K and 25K, Emerald 50K and 100K.',
  '- "Comes round": every memorized page comes round once a cycle of the plan (pages a day over the memorized pages) [SCHED-1].',
);

/** What Revo reads: the reference without its rule ids (Revo never says them; guide.test.ts). */
export const DEV_REFERENCE = DEV_REFERENCE_WITH_IDS.replace(/ \[[A-Z]+-\d+(?:(?:, | to )[A-Z]+-\d+)*\]/g, '');

/** What the reference adds to the openScreen list in Revisely Dev (REVO-50), for the prompt. */
export const DEV_SCREEN_HINTS = {
  memorization: 'Activity → Memorization, the surah being memorized as mushaf pages, with Continue, the week and ⋯',
  memorizingGoal: 'Activity → Memorization with the goal\'s sheet open (set or change the memorizing goal and its days)',
  coverage: 'Activity → Coverage, the shelf',
  // No Consistency page any more (ACT-71): the place opens Coverage, where its full cycles are now.
  consistency: 'Activity → Coverage (its line under the shelf: the full cycle under way)',
  pace: 'Activity → Pace, the clock',
  weakSpots: 'Activity → Weak spots',
  recitation: 'Activity → Recitation',
  lastRevised: 'Last revised (Coverage\'s list button), longest waiting first',
} as const;

/** The screens (route names in src/navigation/MainNavigator.tsx) each part of the reference is about (devReference.test.ts). */
export const REFERENCE_ROUTES: Readonly<Record<string, readonly string[]>> = {
  'Where the app differs from the guide (the guide describes the app before 1.0.5)': ['PlanEdit'],
  Home: ['Dashboard'],
  'The two goals (answer both when someone asks about "my goal")': ['PlanEdit', 'ActivitySection'],
  Memorizing: ['ActivitySection', 'QuranReader', 'Memorization', 'ActivityDay', 'SurahSets'],
  'Activity (one tab)': ['Activity', 'ActivityMonth', 'ActivityDay'],
  'Coverage (Activity → Coverage)': ['ActivitySection', 'LastRevised'],
  'Weak spots, Recitation, Pace': ['ActivitySection', 'Settings'],
  'How other numbers are worked out': [],
};

/**
 * The Revisely Dev rules about Home, Activity, memorizing, time and the beginner path (the kinds a user asks "where is it"
 * and "how is it worked out" about) that the reference leaves out, each with why: the Dev guide answers it, it is layout
 * only, or a later rule replaced it. Every other such rule is in the reference (devReference.test.ts).
 */
export const REFERENCE_KINDS = ['dev guide:', 'guide:', 'layout:', 'superseded:'] as const;
export const REFERENCE_INTERNAL: Readonly<Record<string, string>> = {
  'PATH-1': 'guide: setup’s first question, "Starting with nothing or a few surahs"',
  'ACT-65': 'guide: Settings › Testing › Pace, its “One number” version',
  'ACT-66': 'guide: Settings › Testing › Pace, a tester’s choice of Pace’s page',
  'ACT-67': 'guide: Settings › Testing › Pace, a tester’s choice of Pace’s page',
  'ACT-68': 'guide: Pace’s version Answer first, picked in Settings › Testing',
  'BEGIN-1': 'guide: the beginner path’s questions, "Starting with nothing or a few surahs"',
  'BEGIN-2': 'guide: a beginner’s Home with nothing memorized, "Starting with nothing or a few surahs"',
  'BEGIN-4': 'guide: today’s ayah with its meaning on a beginner’s Home',
  'BEGIN-5': 'guide: Your surahs',
  'BEGIN-6': 'guide: Learn next',
  'BEGIN-7': 'guide: Learn',
  'BEGIN-8': 'guide: "I can recite it"',
  'BEGIN-9': 'guide: "Choose from all 114"',
  'BEGIN-10': 'guide: a beginner’s Home turning usual',
  'BEGIN-11': 'guide: "Learn new surahs" in Settings → Revision',
  'ACT-33': 'guide: Revised elsewhere’s search and juz',
  'MEM-8': 'guide: "Choose on the page"',
  'MEM-13': 'guide: the memorized pickers by the ayah',
  'SESS-8': 'guide: the rating ask on the end card',
  'HOME-6': 'layout: Home’s background as one piece',
  'ACT-37': 'layout: no Activity row cut or wrapped',
  'ACT-41': 'layout: Insights’ charts tapped one way',
  'MEM-10': 'superseded: Memorization’s chart, replaced by MEM-14’s timeline',
  'MEM-12': 'superseded: Memorization’s chart, replaced by MEM-14’s timeline',
};

/**
 * Screens the reference leaves to the guides (the guide or the Dev guide names them in its `routes`), navigators, and the
 * team's own tools (devReference.test.ts).
 */
export const REFERENCE_SCREENS_INTERNAL: Readonly<Record<string, string>> = {
  ActiveRevision: 'guide: a revision session',
  ActivityAll: 'guide: All activity',
  ActivityRamadan: 'guide: the Ramadan page',
  AthanVoice: 'guide: the athan’s voice',
  Insights: 'navigator: the store app’s Insights tab, where the one Activity tab isn’t',
  LearnSurah: 'guide: Learn',
  ListenBack: 'guide: Listen back',
  PagesByStrength: 'guide: pages by strength',
  PlanDayEdit: 'guide: a day of the plan',
  PrayerCalculation: 'guide: prayer times’ calculation',
  PrayerNotifications: 'guide: prayer notifications',
  QuranSearch: 'guide: searching the Qur’an',
  ReadIndex: 'guide: the Read tab',
  YourSurahs: 'guide: Your surahs',
  Home: 'navigator: Home’s tab',
  ActivityTab: 'navigator: Activity’s tab',
  Read: 'navigator: the Read tab',
  OnDeviceBench: 'tool: the team’s on-device bench (Settings → Testing)',
  OnboardingPreview: 'tool: Settings → Testing → Preview onboarding',
};
