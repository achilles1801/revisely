/**
 * Revo domain-expert question bank (Revisely Dev, Dec 2 2026; scripts/revo-bank.js asks them, REVO-50).
 * Each entry: q (as a user would ask), answer (the right answer, from BEHAVIOUR.md and src/ on develop 039c604d9),
 * facts ([label, pattern] the reply must say; a leading '!' means it must NOT say it), screen (the card that should open
 * the place: today's names, or the new ones this work adds: memorizingGoal, memorization, coverage, pace, consistency,
 * weakSpots, recitation, lastRevised, account), rules (where the answer comes from).
 */
const B = [];
const add = (area, q, answer, facts, screen, rules) => B.push({ area, q, answer, facts, screen, rules });

// --- Majd's example and goals -----------------------------------------------------------------------------------
add('goals', 'Where do I edit my goal?',
  'Two goals: the revision schedule (Settings → Revision → Schedule, Edit schedule) and the memorizing goal (Activity → Memorization → ⋯ → Goal; without one, "Set a memorizing goal" at the top). Two cards, one each.',
  [['revision: Edit schedule / Settings → Revision', /edit schedule|settings\W+revision|schedule/i], ['memorizing goal: Memorization → ⋯ → Goal', /memoriz\w+ goal|⋯|goal sheet|memorization/i]],
  'memorizingGoal', 'MEM-17, SET-1, HOME-3');
add('goals', 'How do I set a goal for memorizing new pages?',
  'Activity → Memorization → "Set a memorizing goal" (or Home\'s "Set a memorizing goal" line, or the offer under a day\'s Memorized entry): an amount a day (3 ayahs, half a page, 1 or 2 pages) and its days, or a time (5–30 minutes).',
  [['Set a memorizing goal', /set a memorizing goal/i], ['Activity → Memorization', /memorization/i], ['amount (ayahs/pages) or minutes', /ayah|page|minute/i]],
  'memorizingGoal', 'MEM-17, HOME-12');
add('goals', 'Can I change which days I memorize on? I don\'t want Fridays.',
  'Yes: Memorization → ⋯ → Goal: tap a day to make it a day off (outlined). It changes the days from today on; the last day can\'t be taken off.',
  [['Goal (⋯ on Memorization)', /goal/i], ['tap a day to take it off', /day off|tap (?:a|the) day|friday|outlined|days/i]],
  'memorizingGoal', 'MEM-17');
add('goals', 'How do I remove my memorizing goal?',
  'Memorization → ⋯ → "Remove goal" (with Undo). Home then shows no memorizing; the days off are kept for a goal set again.',
  [['Remove goal', /remove goal/i], ['⋯ on Memorization', /⋯|menu|memorization/i]],
  'memorization', 'MEM-17');
add('goals', 'I\'m travelling for two weeks. Can I pause memorizing without losing my streak?',
  'Yes: Memorization → ⋯ → "Take a break". The memorizing streak and the place are kept; Home\'s inner ring is dots ("On a break · N days kept") and "I\'m back" ends it. Anything marked ends it too. The revision streak is separate.',
  [['Take a break', /take a break/i], ['keeps the streak', /kept|keep/i], ['I\'m back ends it', /i[’']m back/i]],
  'memorization', 'MEM-18');
add('goals', 'How do I change how many pages I revise a day?',
  'Settings → Revision → Schedule (Edit schedule): "Daily amount" or "Create new plan".',
  [['Edit schedule / Settings → Revision', /edit schedule|settings\W+revision|schedule/i], ['Daily amount', /daily amount|pages a day|create new plan/i]],
  'planEditor', 'SET-1, SCHED-1');

// --- Home ---------------------------------------------------------------------------------------------------------
add('home', 'What does the ring on Home mean?',
  'It is today\'s revision: it holds today\'s page count and fills as those pages are revised ("6 of 20 pages"); full with a check when done, dashed "Rest" on a rest day. With a memorizing goal an inner ring fills toward today\'s goal. "Today ›" in it: a tap opens Today.',
  [['today\'s pages, fills as revised', /today[’']s (?:\w+ )?pages|fills|revised/i], ['inner ring = memorizing goal', /inner ring|memoriz/i], ['tap opens Today', /tap|today ›|opens/i]],
  null, 'HOME-10, HOME-11, HOME-15');
add('home', 'What\'s in the Today sheet when I tap the ring?',
  'Today\'s pages and where they start (Change opens Jump to), the memorizing goal\'s place with Memorize, the catch-up with Add to today, the next day\'s pages to revise ahead, and the goal\'s offer.',
  [['where today starts + Change', /change|starts/i], ['catch-up / Add to today', /add to today|catch/i], ['revise ahead / next day', /ahead|next day|tomorrow/i]],
  null, 'HOME-15');
add('home', 'How do I start today from a different juz?',
  'Tap Home\'s ring → Today → "Change" (Jump to): pick a juz, surah or page; today starts there and the days after carry on.',
  [['Change / Jump to', /change|jump to/i], ['days after carry on', /carry on|after|from there|continue/i]],
  'jumpTo', 'JUMP-1, HOME-15');
add('home', 'Where did the timeline and the hadith on Home go?',
  'They left Home to calm it: Timeline is on Memorization\'s page (Activity → Memorization); the hadith is in the goal\'s sheet, under its days, and on a finished revision\'s end card.',
  [['Timeline: Activity → Memorization', /memorization/i], ['hadith: goal sheet / end card', /goal|end card/i]],
  'memorization', 'HOME-15, HOME-14');
add('home', 'Where is the button to memorize on Home?',
  'With a memorizing goal: once today\'s revision is done and the goal has some left, Home\'s button is Memorize; otherwise it\'s in Today (tap the ring) beside the goal\'s place. It opens the page where they left off.',
  [['Memorize', /memorize/i], ['Today sheet / ring', /ring|today/i], ['needs a goal', /goal/i]],
  null, 'HOME-15, MEM-16');
add('home', 'I missed yesterday. How do I catch up?',
  'Tap "Add to today" on Home\'s catch-up line (or in Today): the missed pages come first in today\'s session, credited to yesterday; filled before today ends, the streak comes back.',
  [['Add to today', /add to today/i], ['before today ends / streak back', /before today ends|streak|today ends/i]],
  null, 'CARRY-1, SESS-6');
add('home', 'How is my streak counted?',
  'Days in a row with every scheduled page revised and credited to its day, counted back from today if today is done, otherwise from yesterday. One missed day can be won back the next day (revise yesterday\'s pages); two in a row end it.',
  [['days in a row, all pages', /in a row|every|all (?:the |its )?(?:scheduled )?pages/i], ['from today if done else yesterday', /yesterday/i], ['two missed days end it', /two|2/i]],
  null, 'SESS-2, SESS-6');
add('home', 'Is the memorizing streak the same as the revision streak?',
  'No: with a goal, memorizing has its own streak. A day something is marked adds one; a worked-on day, a day off or a break keep it; two days with nothing end it. It never counts in the revision streak.',
  [['separate', /separate|own|not the same|no\b/i], ['marked day adds one', /mark/i], ['two empty days end it', /two|2/i]],
  null, 'MEM-18');
add('home', 'Where are my recent sessions now? They used to be on Home.',
  'In Activity: the week and the day, and All activity (See all).',
  [['Activity', /activity/i]], 'activity', 'ACT-35, HOME-15');
add('home', 'How do I see the Qibla?',
  'Tap Home\'s next-prayer line: the Prayer sheet, then Qibla.',
  [['prayer line → Prayer sheet → Qibla', /prayer/i]], 'qibla', 'Qibla');

// --- Activity: the list --------------------------------------------------------------------------------------------
add('activity', 'What\'s on the Activity tab?',
  'One page: "This week" with the picked day (Month › opens the calendar), then "Your revision": a row per section (Coverage, Consistency, Weak spots, Recitation, Memorization, Pace), each opening its own page, and Edit sections.',
  [['This week + the day', /week/i], ['Month calendar', /month|calendar/i], ['sections: Coverage, Pace…', /coverage/i], ['Edit sections', /edit sections|sections/i]],
  'activity', 'ACT-35, ACT-45');
add('activity', 'How do I see last month\'s calendar?',
  'Activity → "Month ›": the full calendar, Week | Month, ‹ › to step, Today to come back.',
  [['Month ›', /month/i], ['‹ › to step', /‹|arrow|step|swipe/i]], 'activity', 'ACT-35, ACT-18');
add('activity', 'How do I log pages I revised with my teacher, not in the app?',
  'Activity → the day → + → "Revised elsewhere": tick the day\'s pages done, or "Add other pages". They count for that day; no strength or minutes.',
  [['+ → Revised elsewhere', /revised elsewhere/i], ['Activity → the day', /activity|day/i]], 'dailyLog', 'ACT-5');
add('activity', 'How do I hide sections I don\'t care about in Activity?',
  'Activity → "Edit sections" (the list\'s last row): a switch per section, hold to drag the order.',
  [['Edit sections', /edit sections/i], ['switch / drag', /switch|drag|hide|order/i]], 'activity', 'ACT-29');
add('activity', 'Why don\'t I see Weak spots in Activity?',
  'Weak spots needs Smart Tracking (Settings → Revision) and shows once a page is rated weak (Pages → Rate page strength in a session).',
  [['Smart Tracking', /smart tracking/i], ['a page rated weak', /rate|rated|weak/i]], 'settings', 'ACT-35, Insights');
add('activity', 'How do I add a note to a day?',
  'Activity → the day → + → Note (today and yesterday).',
  [['+ → Note', /note/i], ['the day', /day/i]], 'dailyLog', 'ACT-5');

// --- Coverage ---------------------------------------------------------------------------------------------------------
add('coverage', 'What is Coverage?',
  'Coverage\'s page is a shelf: a book for each juz they have something memorized of, with how long since it was revised on its spine. It gets darker as it waits; past one round of the plan it is late (pulled out, "late"). A sentence over it sums it up ("3 juz are late").',
  [['a shelf, a book per juz', /shelf|book/i], ['days since revised', /since|days|waited|wait/i], ['late = past a round of the plan', /late/i]],
  'coverage', 'ACT-60');
add('coverage', 'Why is one of the books on the Coverage shelf pulled out?',
  'It\'s late: its least recently revised page has waited longer than the plan takes to go round once. A tap says when it comes round.',
  [['late', /late/i], ['longer than a round of the plan', /plan|round|cycle/i]], 'coverage', 'ACT-60');
add('coverage', 'How is "40 days" on a juz worked out?',
  'It\'s the days since its least recently revised page was revised (Last revised\'s days). A juz with a page not revised yet counts from when it was memorized ("not yet" for 30 days).',
  [['least recently revised page', /least|oldest|longest|last (?:revised|time)/i]], 'coverage', 'ACT-60, ACT-30, ACT-25');
add('coverage', 'Why are some books thinner?',
  'A juz memorized in part is a thinner book.',
  [['part of the juz memorized', /part|partly|some of/i]], 'coverage', 'ACT-60');
add('coverage', 'How do I find a specific surah on the Coverage shelf?',
  'The magnifier in Coverage\'s top bar: type a juz number or a surah\'s name; a tap picks it on the shelf.',
  [['magnifier / search', /magnifier|search|🔍/i]], 'coverage', 'ACT-61');
add('coverage', 'Can I see what my coverage looked like at the start of the month?',
  'Yes: Coverage → "As of today" under the sentence → a week ago or the first of a month (12 back at most): the shelf as it stood at the end of that day. Nothing is late on another day.',
  [['As of today', /as of/i], ['earlier day / first of the month', /week ago|first of|earlier|month/i]], 'coverage', 'ACT-62');
add('coverage', 'Where is Gaps now?',
  'Inside Coverage\'s page on the one Activity tab; it has no row of its own.',
  [['in Coverage', /coverage/i]], 'coverage', 'ACT-60, ACT-35');
add('coverage', 'How do I see when I last revised each juz?',
  'Coverage → the list button in the top bar: Last revised by juz, longest waiting first (chips for surah, hizb, page).',
  [['Coverage → list button', /list/i], ['Last revised', /last revised/i]], 'lastRevised', 'ACT-30, ACT-60');
add('coverage', 'What does "Revise these first tomorrow" do on Coverage?',
  'Puts the late pages first in tomorrow\'s session, for that day only ("First tomorrow ✓").',
  [['first tomorrow', /tomorrow/i], ['that day only / plan unchanged', /only|that day|once/i]], 'coverage', 'ACT-24');

// --- Pace -------------------------------------------------------------------------------------------------------------
add('pace', 'What does the Pace page show?',
  'How long things take them, as a sentence on a clock: "Revising Juz 30 takes 50 minutes" (on N days in the period). Revising | Reading | Memorizing; ask about A page, A surah, A juz, or All their plan\'s pages; the coloured words change the thing, the days and the period.',
  [['how long it takes', /how long|minutes|takes/i], ['clock', /clock/i], ['page/surah/juz/all', /surah|juz/i]], 'pace', 'ACT-63');
add('pace', 'Where do the minutes on the Pace page come from?',
  'Only time the app kept: revising (Count my time or the timer), reading (timed sittings), memorizing (the page\'s session or the day\'s entry), over three months at most. A page\'s time is the middle of its own timings; a day\'s minutes split over its pages say "about".',
  [['Count my time / the timer', /count my time|timer/i], ['three months', /three months|3 months/i]], 'pace', 'ACT-49, ACT-58, ACT-63');
add('pace', 'How long would it take me to revise everything I\'ve memorized?',
  'Activity → Pace → "All N pages": a page\'s time over the plan\'s pages, and what it asks of a day ("at 10 pages a day, 25 minutes a day, for 8 days"); other amounts a day show what they\'d be. Nothing changes the schedule there.',
  [['Pace → All pages', /all \d+ pages|all (?:your|of)|pace/i], ['a day at your amount', /a day/i]], 'pace', 'ACT-63');
add('pace', 'Why does Pace say my time isn\'t counted?',
  'Time isn\'t counted: turn on "Count my time" (Settings → Revision), or use the timer.',
  [['Count my time', /count my time/i], ['Settings → Revision', /settings|revision/i]], 'settings', 'ACT-53');
add('pace', 'Can I change my daily pages from the Pace page?',
  'No: Pace shows what other amounts a day would take, but changes nothing; the schedule is Edit schedule (Settings → Revision → Schedule).',
  [['no', /\bno\b|doesn[’']t|can[’']t|nothing/i], ['Edit schedule', /edit schedule|settings/i]], 'planEditor', 'ACT-63');
add('pace', 'What does the Pace row in Activity mean, "25 min a day"?',
  'A usual day\'s minutes of what they do most.',
  [['a usual day\'s minutes', /usual|typical|a day/i]], 'pace', 'ACT-63');

// --- Consistency, Weak spots, Recitation, Memorization ----------------------------------------------------------
add('insights', 'How is consistency calculated?',
  'Consistency\'s page: Revising is the days with a revision out of the range\'s days ("85 of 90 days"), with the trend against as many days before; also Full cycles and Reading.',
  [['days with a revision of the range', /days/i], ['range / trend', /range|before|trend|of \d+/i]], 'consistency', 'ACT-43, ACT-4');
add('insights', 'How do I change the time range in Activity, like 3 months?',
  'The range chip ("30 days ⌄") by "Your revision" or on a section\'s page: 7 days, 30 days, 3 months, All time. Coverage has none (it is about today; "As of" goes back).',
  [['range chip', /chip|30 days|range/i], ['7 days / 3 months / all time', /3 months|all time|7 days/i]], 'activity', 'ACT-22, ACT-35');
add('insights', 'How does the app decide a page is weak?',
  'From the strength ratings in a session (Smart Tracking on): 1–2 weak, 3 moderate, 4–5 strong; Weak spots lists pages weak now or skipped twice.',
  [['ratings 1–2', /1.?2|rating|rate/i], ['Smart Tracking', /smart tracking/i]], 'weakSpots', 'Insights');
add('insights', 'How is my recitation score in Activity worked out?',
  'Activity → Recitation: each take\'s score (the share of the words reached said right), weighted by the words it recited, over the range; plus mistakes a page against the period before.',
  [['share of words said right', /share|percent|words (?:said )?right|right/i], ['weighted by words', /weight|words/i]], 'recitation', 'RINS-2, RECITE-2');
add('insights', 'What does "At this pace, Juz 29 is done in mid-January" mean?',
  'On Memorization\'s page: the juz in progress finished at the pages memorized over the last 90 days.',
  [['pace of recent memorizing', /90|recent|pace|month/i]], 'memorization', 'MEM-11');
add('insights', 'What does "Full cycles" mean in Consistency?',
  'How often they went all the way round their plan (every memorized page revised once).',
  [['all the way round the plan', /round|cycle|every memorized page|whole plan/i]], 'consistency', 'ACT-43');

// --- Memorizing -------------------------------------------------------------------------------------------------------
add('memorizing', 'How do I mark ayahs I just memorized?',
  'From the memorizing page (Home\'s Memorize or Memorization → Pick up): "Mark" in its header: the ayah reached, or the whole page. Or Activity → the day → + → Memorized.',
  [['Mark', /\bmark\b/i], ['+ → Memorized', /memorized/i]], 'memorization', 'MEM-16, ACT-5');
add('memorizing', 'What does "Worked on" mean on my timeline?',
  'A memorizing session (a minute or more on the page, or timing, a recording or a take) where nothing was marked: it counts and keeps the memorizing streak but adds nothing.',
  [['nothing marked', /nothing (?:was )?marked|without marking|no(?:thing)? mark/i], ['keeps the streak', /streak|keep/i]], 'memorization', 'MEM-19, MEM-18');
add('memorizing', 'Where do I see my memorization history?',
  'Activity → Memorization: where they left off (Pick up), the timeline of stretches and breaks, the figure and "At this pace".',
  [['Activity → Memorization', /memorization/i], ['timeline', /timeline|stretch/i]], 'memorization', 'MEM-14');
add('memorizing', 'I marked the wrong ayahs as memorized today. How do I fix it?',
  'Undo right after marking; later, hold the day\'s Memorized header in Activity → Edit: change the ayahs and minutes. Or Settings → Memorized pages.',
  [['Edit the day\'s entry / Undo', /edit|undo/i]], 'dailyLog', 'MEM-15, MEM-16');
add('memorizing', 'How do I edit my memorized pages?',
  'Settings → "Memorized pages": Show by Surahs, Juz or Hizb; a row\'s circle marks it all.',
  [['Settings → Memorized pages', /memorized pages/i]], 'memorized', 'MEM-1');
add('memorizing', 'Does the memorizing timer count?',
  'A timer started on the memorizing page holds its time for the session; with a mark, its minutes join the day\'s entry. A goal in minutes uses it, or the page\'s own time on screen.',
  [['joins the entry / session', /entry|session|counts?/i]], 'memorization', 'MEM-16, MEM-17');

// --- Recite -----------------------------------------------------------------------------------------------------------
add('recite', 'What do the red, amber and violet highlights mean?',
  'Red: a word wrong, skipped or a hesitation; amber: a wrong haraka or letter, and Not clear; violet: a tajweed note (Strict, Beta). Green: a word corrected at once.',
  [['red words', /red/i], ['amber harakat/letters', /amber|haraka|letter/i], ['violet tajweed', /violet|tajweed/i]], null, 'RECITE-2');
add('recite', 'How is the score after a recitation calculated?',
  'The share of the words reached said right; tajweed notes, Not clear and Corrected aren\'t counted.',
  [['share of words said right', /share|percent|words|right/i], ['tajweed / Not clear not counted', /tajweed|not clear/i]], null, 'RECITE-2');
add('recite', 'It marked a word I said correctly. What do I do?',
  'Tap the word\'s highlight → "Not a mistake" (Undo for a few seconds; after the take, "Put back").',
  [['tap the word', /tap/i], ['Not a mistake', /not a mistake/i]], null, 'Recite');
add('recite', 'What does "Not clear" mean? Is it a mistake?',
  'It couldn\'t hear the word clearly: amber, never counted in the score; remembered until said clearly in 2 takes on 2 days.',
  [['not counted', /not counted|never counted|doesn[’']t count/i]], null, 'Recite');
add('recite', 'How do I turn off the sound when I make a mistake?',
  'Settings → Mushaf and Recite → "Sound on a mistake".',
  [['Sound on a mistake', /sound on a mistake/i], ['Mushaf and Recite', /mushaf and recite|settings/i]], 'settings', 'Recite');
add('recite', 'Can it check Warsh?',
  'Not yet: Mark mistakes checks Hafs ʿan ʿĀṣim only.',
  [['Hafs only / not yet', /hafs|not yet|no/i]], null, 'Recite');
add('recite', 'How do I get tested on random places?',
  'Hold the mic → "Test me": a spot test on a random verse, the page hidden but for it; Settings → Mushaf and Recite → Spot tests sets how far and where from.',
  [['Test me', /test me/i], ['hold the mic', /mic/i]], 'reader', 'Recite');
add('recite', 'Does reciting in a revision session mark the page revised?',
  'Turning the page while reciting marks the page left revised, as a swipe does; ✓ or Pages takes it back.',
  [['turning the page marks it', /turn|swipe|revised/i]], null, 'Recite');

// --- Settings and the rest ----------------------------------------------------------------------------------------
add('settings', 'Where do I change my reminder time?',
  'The times can\'t be set: revision reminders come at fixed times (morning, after Asr, before the day ends) until today is done; Settings → Reminders turns them on or off.',
  [['Settings → Reminders', /reminders/i]], 'settings', 'REMIND');
add('settings', 'How do I make the day start at Fajr instead of midnight?',
  'Settings → Revision → "Start day at fajr" (needs a location for the prayer times).',
  [['Start day at fajr', /start day at fajr|fajr/i], ['Settings → Revision', /revision|settings/i]], 'settings', 'DAY');
add('settings', 'How do I switch the app to Arabic?',
  'Settings → Appearance → "Language": English or العربية; it restarts Revisely.',
  [['Appearance → Language', /language/i], ['restarts', /restart/i]], 'settings', 'LANG');
add('settings', 'How do I change the mushaf?',
  'Settings → Mushaf and Recite → Mushaf: the 1405 pages or the Madani 1441 print (Recite needs the 1405).',
  [['Settings → Mushaf', /mushaf/i], ['1441 / 1405', /1441|1405/i]], 'settings', 'Mushaf editions');
add('settings', 'How do I delete my account?',
  'Settings → your name (Account) → "Delete account" (confirmed twice).',
  [['Delete account', /delete account/i], ['your name / Account', /name|account/i]], null, 'ACCOUNT-1, SET-1');
add('settings', 'How do I turn on counting my time?',
  'Settings → Revision → "Count my time": counts revising and memorizing while a page is open.',
  [['Count my time', /count my time/i]], 'settings', 'SET-9');
add('settings', 'How do I get badges?',
  'By pages revised (each revision counts), two a tier: Bronze 10/50, Silver 100/250, Gold 500/1K…; Settings → your name → the bar opens Badges.',
  [['pages revised', /pages revised|revis/i], ['tiers', /bronze|silver|gold/i]], null, 'Account and badges');
add('settings', 'Where do I choose which tafsir you quote?',
  'Settings → Revo AI → Tafsir: al-Tabari, Ibn Kathir, al-Qurtubi, al-Sa\'di.',
  [['Revo AI → Tafsir', /tafsir/i]], 'settings', 'Revo tafsir');
add('settings', 'How do I download the whole mushaf for offline?',
  'Settings → Downloads and storage → "Offline mushaf" → Download now (Wi-Fi unless "Download over mobile data").',
  [['Offline mushaf', /offline mushaf|download/i]], 'settings', 'Offline mushaf');
add('settings', 'What is Smart Tracking?',
  'Settings → Revision → Smart Tracking: rate each page\'s strength in a session (1–5) to see weak spots and strength; off, Activity shows when things were last revised instead.',
  [['rate pages', /rate|rating|strength/i], ['weak spots', /weak/i]], 'settings', 'Insights');

module.exports = B;
if (require.main === module) {
  const by = {};
  for (const b of B) by[b.area] = (by[b.area] ?? 0) + 1;
  console.log(B.length, 'questions', by, 'with a screen:', B.filter((b) => b.screen).length);
}
