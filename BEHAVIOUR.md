# Revisely: how it behaves

Every rule the app keeps for its users, each with an id. A test that checks a rule names the id in
its title, in square brackets: `it('[DAY-2] before Fajr, Home still shows yesterday', …)`. CI runs
`node tests/scenarios/check-spec.js`, which fails when a rule has no test, or a test names an id
that isn't here.

**Every bug fix adds a scenario** under `tests/scenarios/scenarios/` that fails without the fix, and
names the rule it breaks. A new rule gets a line here in the same PR. A rule that changes on
purpose changes here first, then in its tests.

How the tests are made: `tests/scenarios/README.md`.

- Scenario tests run the app's own code: the providers, the offline copy and outbox, Home and the
  session screen, and Firebase. The real security rules run in the emulators. The clock and the
  time zone are set by the scenario.
- Property tests (`tests/scenarios/properties/`) check the schedule and day rules over thousands of
  generated cases.
- `KNOWN BUG` marks a test for a broken rule (`it.failing`). It passes while the bug stands and
  fails once it is fixed; the fix then turns it into an ordinary test.

## The revision day

- **DAY-1.** With the Fajr boundary off, the revision day is the calendar day. It changes at local
  midnight.
- **DAY-2.** With the boundary on, the revision day changes at Fajr: the Fajr the Prayer sheet shows,
  for the saved location. From midnight until Fajr it is still the day before. A day's prayers are the
  ones whose Dhuhr falls on it, near the date line too.
- **DAY-3.** Tomorrow is the revision day + 1, never the calendar day + 1. This holds for Home's
  "Tomorrow starts at", the end card's "Next" and Keep going.
- **DAY-4.** A session keeps the revision day it opened on: it is saved to that day even when Fajr or
  midnight passes while it is open.
- **DAY-5.** Coming back to the app (from the background, or a screen left open overnight) shows the
  revision day it is now.
- **DAY-6.** Every time zone works the same, from UTC−12 to UTC+14, half-hour and 45-minute ones
  included. A daylight-saving change never repeats or skips a day of the schedule.
- **DAY-7.** A plan made before Fajr (boundary on) starts on that revision day: its first day is the
  day the user is in, not the calendar day.
- **DAY-8.** Wherever the phone is, and whatever location is saved, the revision day moves on one day at
  a time. It turns at the Fajr of that morning (or at midnight), and no day is skipped or repeated.
- **DAY-9.** Activity shows everything on the revision day it was done: sessions, pages revised ahead,
  daily-log notes, timed readings and recordings. Something done between midnight and Fajr (boundary
  on) shows on the day before, with no other weekday named, and nothing shows on a day that hasn't
  started. Pages revised ahead still count for the day they're scheduled on (AHEAD-2), on Home and in
  the schedule, but Activity lists them on the day they were revised.

## Onboarding

- **ONBOARD-1.** In "Which juz?", a juz the user taps counts at once, loaded or not: a new account's 604 pages
  reach the phone once the server holds them (sign-up writes them in two batches, 1–450 and 451–604), and a juz can be
  chosen before its pages land. Continue never saves a selection without a chosen page: while a chosen page hasn't
  loaded, it waits ("Loading your pages…"), and once the pages are there it saves them all. "All of it" waits the same way.
- **ONBOARD-2.** An account the server holds with some of its pages but not all 604 (a sign-up stopped
  between its two batches: the app closed, the second commit failed) gets the missing ones created, as
  new pages, once the app has the server's list and isn't writing them itself. A page it already has is
  never replaced.
- **ONBOARD-3.** After the welcome, setup is one question a screen: how much is memorized, which juz, how much a day,
  when the day starts, a daily reminder. A single choice moves on with one tap, with no Continue. "All of it" saves every
  page and surah and skips "Which juz?". "At Fajr" asks for the location there; refused or unavailable, it says so and
  the day starts at midnight. "Remind me" or "Not now" ends setup: the plan is saved and onboarding is complete.
- **ONBOARD-4.** "Which juz?" is a grid of the 30 juz: a tap chooses a whole juz and a second clears it. Al-Fatihah
  starts chosen, so Juz 1 starts partly chosen, which looks different and is read out as mixed; a tap makes a partly
  chosen juz whole. "Choose by surah instead" opens the list on the same selection. The line at the foot counts what is
  chosen ("1 juz and 1 page chosen"), never with ayah numbers.
- **ONBOARD-5.** (Revisely Dev) Settings → Testing → "Preview onboarding" walks the real onboarding screens, from the
  welcome, on a blank account of its own, and saves nothing: no pages, plan, reminder, location, `onboardingComplete` or
  `whatsNewSeen`, and no system prompt for location or notifications. ✕, or the last answer, returns to Settings with the
  account as it was.
- **ONBOARD-6.** Setup's last answer keeps the surahs chosen as surahs earlier in setup: those ticked in "Choose by surah
  instead" (by the ayah from 1.0.5, MEM-13: a surah's own ayahs, never its whole page), and every one with "All of it". Later, taking a surah off in Memorized pages keeps a page it shares with one
  of them (Al-Ikhlas chosen in setup keeps the last page when An-Nas is taken off). (Before: the last answer saved a new
  account's empty list over them, so that page went too.)

## Paths

Majd, Nov 28 2026: "this whole new "path" is treated completely independent of the normal current existing path.
essentially it SHOULD be beginner path, middle path (what we have now), and hafz path". Boards:
`~/Documents/revisely-onboarding-mocks/beginners-v1/` (C, then A). The switch: `src/lib/release/beginnerPath.ts`.

- **PATH-1.** Setup's first question has an answer per path: "None yet, or a few surahs" (the beginner
  path), then "Part of it" and "All of it" (today's path, the hafiz path to come under "All of it"). Today's answers go on
  exactly as before (ONBOARD-3, ONBOARD-4). Only the first answer makes an account a beginner's: setup's last question
  saves it on the account, and nothing else does, so an account set up before the beginner path, or with today's answers,
  is never on it and its Home, plan and document are as they were. Setting up again with today's answers takes a
  beginner off it.
- **BEGIN-1.** The beginner path asks four questions: how much is memorized, which surahs, when the day
  starts and a daily reminder. "Which surahs do you know?" ("Tick the ones you can recite. Most people start with these.")
  lists Al-Fatihah, then An-Nas back to Al-Fil, each with its ayahs, and nothing past them (Majd, Nov 28 2026: "it should
  only show fatiha->fil with an option at the bottom mentioning if they wanna choose something else or if they don't know
  any to just continue"). With nothing chosen the line under it is "Know another surah? Choose from all 114" and the
  button "I don't know any yet", which goes on all the same; with something chosen, "3 surahs chosen · Choose another" and
  "Continue", which waits only for a chosen ayah's page to load (as ONBOARD-1). What is chosen is memorized by the ayah
  (MEM-1), not logged, and the plan is 10 pages a day. The last answer saves the plan and the beginner's path, and setup
  is done.
- **BEGIN-9.** "Choose from all 114" (or "Choose another") opens the classic memorization picker, the
  store app's surahs, juz and hizb, on the same choice (Majd, Nov 28 2026: "if they choose choose from something else then
  it should show them the classic memorization picker thing since maybe they just know random stuff"). It marks by the
  ayah here: a surah ticked in either list shows ticked in the other, and taken off in either is off in both; a surah that
  shares its page (An-Nas, Al-Falaq and Al-Ikhlas on the last page) marks itself alone; a juz or a page marks every ayah
  on it. "Done" returns to the list, where what it chose beyond the eleven is listed under "Also chosen" (a part of a
  surah as "141 of 286 ayahs"), and stays listed, ticked or not, until the picker next closes. All of it counts and saves
  as the list's ticks do.
- **BEGIN-2.** A beginner's Home with nothing memorized is the ring dashed with "Start here", "Start with
  Al-Fatihah", "Listen to it ayah by ayah, with its meaning. Mark it once you know it.", and "Learn Al-Fatihah", which
  opens Learn on it (BEGIN-7). Under it, "Know some surahs already? Mark them" opens Your surahs (BEGIN-5). Never
  "Nothing to revise yet" or "Mark memorized pages".
- **BEGIN-3.** A beginner's Home with surahs memorized is today's ring and lines (HOME-10), with about
  how long the pages still to revise take at the end of the line under the ring ("about 4 min": two minutes a page of text, a
  partly memorized page by its ayahs' share, the first two pages as half pages), and in Today, before its "Change" (HOME-15);
  none once today is done or on a rest day. Under it, "Learned another surah? Add it" opens Your surahs.
- **BEGIN-4.** Today's ayah on a beginner's Home (HOME-7) keeps its meaning: Saheeh International's
  English under the Arabic, in English, when that surah is already on the phone (the offline mushaf, the reader, Learn),
  exactly as given (TRANS-1: a footnote's number raised and the footnote under it), then "Al-Qamar 54:17" and what QuranEnc's
  terms ask to be named: "Saheeh International, issued by Noor International Center · v1.1.2 · QuranEnc.com" (TRANS-2). Home
  asks QuranEnc for nothing, neither the surah nor a newer version of it: without it, it is the Arabic and where it is, and
  the meaning shows as soon as the surah is there. Everyone else's stays the one quiet line. (Before: an ayah with a
  footnote showed the Arabic alone; and until Nov 29 2026 opening Home downloaded the surah and named Saheeh International
  alone.)
- **BEGIN-5.** Your surahs lists the beginner path's surahs, those already memorized ticked and fixed.
  Ticking others shows "Save N surahs", which asks "When did you memorize these?": Today memorizes them by the ayah and
  logs them on today (the day's Memorized block), Before memorizes them without a log. They come into the revision
  (MEM-4) and Home names them by their ayahs.
- **BEGIN-6.** Once a beginner's Home isn't the start (BEGIN-2), Learn next sits under today's ring: the
  next surah on the path not yet memorized (Al-Fatihah, then An-Nas back to An-Naba), "Learn next · 3 ayahs", how far
  along the path ("7 of 38 learned") and "Learn", which opens Learn on it, as does the row. With all 38 memorized it
  goes, and so does the rest of the beginner's Home (BEGIN-10). An account on today's path never has it.
- **BEGIN-7.** Learn shows a whole surah, one ayah of it chosen ("Ayah 1 of 3"): its ayahs in order, each
  with its number (﴿١﴾), in the mushaf's script (the app's own text, on the phone), with the pause marks the mushaf prints
  inside it, each held to its word and never cut (Majd, Nov 30 2026: "yeah put them in"; until then none of the path's 19
  was there), its meaning under it (Saheeh International, in English); what QuranEnc asks to be named (TRANS-2) is once, below the last ayah, while a meaning is on
  screen; the chosen one large and highlighted, the others quieter, a tap on one choosing it. Choosing
  another brings it to the top, until they scroll themselves. Every ayah has its meaning, exactly as given (TRANS-1: a
  footnote's number raised, the footnote under it); while it loads the ayah says "Loading its meaning…", and offline before
  its surah is on the phone "Its meaning shows once you're online", never nothing. (Before: an ayah whose meaning has a
  footnote showed none: Al-Fatihah's first, second and fourth, and 161 of the path's 571; Majd, Nov 28 2026: "there's no
  translation for some of these verses".)
  - The player (previous, play, next) is at the foot with "I can recite it", never inside the surah and never scrolled
    away (Majd, Nov 29 2026, of board 8: "Build it"), the reciter's line between them ("Al-Husary · Mu'allim, slowly,
    three times each").
  - Where there's less room (an SE, or larger text) the foot is the player and the button alone: in one row while the
    button's words fit beside the player, so on an SE it takes no more than the button did by itself, else the player's
    row over the button. The reciter's line then ends the surah.
  - The steps stay at the top, over the surah, at every text size: at larger text closer together, so that on an SE they
    are still one line. (They scrolled with the surah there first, and getting back to them took five screens.) Once the
    surah is scrolled under them they have a line under them, as the foot has over it.
  - "Listen" plays the ayah three times at 0.75× in Al-Husary's Mu'allim recitation, "Repeat" the same with a pause as long
    as it after each play, and "Without looking" hides the ayahs, not their numbers, until "Show the ayah". Another ayah or
    step stops what was playing, and leaving gives the player back as it was (the reader's Audio Options and reciter).
- **BEGIN-8.** "I can recite it" memorizes the surah by the ayah (MEM-1) and logs it on today, then
  Learned: "Al-Kawthar is memorized", how many surahs they know, how far along the path, and the next surah on it, which
  opens Learn on that one; with the path done, "That's every surah on the path. Home now shows just your revision. To
  change that, turn on "Learn new surahs" in Settings → Revision." when Home switches with it (BEGIN-10), else (it had
  switched before, or was turned on or off in Settings) "That's every surah on the path. Keep revising them." "Done"
  returns Home, where it is revised with the rest (MEM-4). Learning isn't revising: the day and the streak still count
  revision alone (USER-2).
- **BEGIN-10.** A beginner's Home lasts until the path is finished, one of two ways (Majd, Nov 29 2026:
  "they should switch automatically"); the account's Home is then today's ring and lines, with no Learn next, no "about
  4 min", no meaning under today's ayah and no "Learned another surah? Add it":
  - every surah on the path is memorized, all 38, however they were (Learn, Your surahs, setup, the memorized editor);
  - or as much is memorized outside the path as the whole path holds (Majd, of someone with far more memorized but not all
    38: "switch to normal home"): pages by their share (MEM-2), the 38 surahs' own 24, computed from the path. Only what
    is outside the 38 counts, never a total: the path's own surahs would use the total up, and someone learning it who
    also knows Ya-Sin and Al-Mulk (8.2 pages) would lose Learn next with 7 surahs left, Al-Kahf (11.3) with 11. Counted
    outside, all three together (19.5 pages) keep it to the last of the 38, Al-Baqarah (48) ends it at once, and a surah
    on the path never does until it's the last.
  - It switches once and stays switched: unmemorizing a surah, or anything else that leaves less memorized, doesn't bring
    the beginner's Home back (Majd, of all 38 done and one unmarked: "stay on normal home"). Only "Learn new surahs" does
    (BEGIN-11), and turned back on after it switched it is never switched off by itself again, either way.
  - Someone already past it when they choose the beginner's answer in setup goes straight to today's Home: no beginner's
    Home first, and no path-done words, which only Learn's last surah shows (BEGIN-8). Settings says why (BEGIN-11).
  - Nothing else changes: the revision, what is memorized, the plan, the log and the streak stay as they were.
- **BEGIN-11.** Settings → Revision starts with "Learn new surahs", for accounts that started on the
  beginner path and for no one else (Majd: "only beginners should see the settings switch"). Its line says what it does:
  "Home suggests the next short surah to learn, with each ayah's meaning."; with the path done, "You've learned every
  surah on the path. Turned on, Home also shows how long today takes, and the meaning of today's ayah when it's on this
  phone."; while off with
  BEGIN-10's amount memorized outside the path, "You already know as much as all the short surahs together. Turned on,
  Home suggests the next one to learn, with each ayah's meaning." The Arabic lines leave the meaning out, as Home and
  Learn show one in English only (BEGIN-4). It is one of Settings' rows (SET-6), and the whole of it shows on an SE at the largest text.
  - It shows on while their Home is a beginner's and stays there once off, by them or by BEGIN-10, so it is never one-way.
  - Turning it off asks first: "Turn off "Learn new surahs"?", "Home will show just your revision. Your surahs, plan and
    history stay as they are. You can turn it back on here, in Settings → Revision.", Cancel or Turn off; then Home is
    today's. Turning it on brings the beginner's Home back at once.
  - Their own choice wins: turned on after Home switched by itself, or with the path finished, it stays, whatever is
    memorized or unmemorized after. Turned off and on before that, it still switches by itself once (BEGIN-10).
  - Either way only Home changes: the revision, what is memorized, the plan, the log and the streak never do.
  - Its name (Majd: "i think learn new surahs is closest to what it actually does") is one string
    (`beginner.setting.title`), and the app never says "beginner". Setting up again starts it afresh, left to the path.
- Every screen of the beginner path keeps its words whole on an iPhone SE and a Pro Max, at the largest text, in light,
  dark and Arabic: surah names wrap and never clip or push the Arabic name off the row.

## The schedule

- **SCHED-1.** Pages plan: N pages a day in page order, from the plan's first day, wrapping round the
  memorized pages. Each memorized page comes round once a cycle, and every day has N pages (or all
  of them, when fewer are memorized).
- **SCHED-2.** Juz plan: N juz a day, each day's pages being the memorized pages of its juz.
  - A plan made By Juz (Edit schedule → Create new plan, and Revo's draft of one) goes by the mushaf's own ajzaʼ: a day
    starts and ends where its juz does, so a surah that crosses the line goes on the next day. (Majd, Dec 30 2026: "use the
    real juz boundaries". Before, a surah crossing one line stayed whole with the juz it starts in: a "1 juz" day was 5 to
    35 pages, and 18 of the 30 days began off their juz, six of them inside a surah: Juz 21's on page 405, Ar-Rum's 2nd,
    not 402, as a user reported.) "Today starts at" names the page the first day really starts on, whatever was picked
    inside its juz.
  - Plans already saved keep their pages.
  - The automatic juz a day goes by the mushaf's own ajzaʼ too on an account marked for them (`juzDays` on its document),
    as every account made from this release is, from its first day. (Majd, Dec 31 2026: "the automatic juz a day should use
    real juz too".) An account from before keeps the days it has, such a surah whole with the juz it starts in: the mark
    decides and never the app's version, since the days are worked out live and an update alone would have moved everyone's
    today. An account reset to new is a new account.
  - An account from before is moved to them once, by itself. Revisely Dev only until its switch is turned on
    (`lib/release/juzDaysSwitch`), about two weeks after the release that reads the mark is in production: a phone on an older
    app doesn't read it, and from the next day shows other pages (the same juz with the whole Qur'an memorized, often
    another juz with part of it) until it updates.
    - Today never moves: the same pages in the same order, revised or left as they were, done when it would have been.
      Tomorrow is the real juz of the page it would have started on, from that juz's first memorized page. No page is
      missed; the start of that juz comes a second time, once: 15 pages at most, or under a juz where days already began
      inside one (Keep daily amount). At two or more juz a day, where that juz can't start a day, the day starts a juz earlier.
    - Home says so under today, that day: "From tomorrow, each day starts and ends with its juz." Nothing is said where no
      day changes (pages a day, a plan of their own, surahs that cross no line).
    - It happens with Home in front, online, with nothing waiting to be sent, in one write that does nothing when the account
      is marked already, so once with two phones. Offline it leaves nothing to send. It waits while missed pages are on offer
      (CARRY-1), since it ends the offer, a week at most; and while today has pages added to it whose labels it would lose.
    - The staff can put an account back in one write (`functions/scripts/juz-days-back.js`): today stays as it is, the days
      are grouped as before, and it isn't moved again.
- **SCHED-3.** Custom plan (the plan editor): its days in order, from the day it was saved, looping.
- **SCHED-4.** A reverse plan goes from the end of the memorized pages to the start, covering the
  same pages.
- **SCHED-5.** The schedule doesn't move by itself. Days without a session don't pile up: the app
  opened after missed days shows that day's pages. A page newly memorized (or partly, MEM-24) joins the automatic plan
  without moving today: today starts where it did, the days after go on from there, and the new page comes round in its
  turn. (Majd, Dec 13 2026: ayahs of page 285 marked memorized at 01:07 moved every day back a page, so tomorrow began
  on Al-Jinn's first page, revised that evening, instead of after the page he had revised ahead.) A change among
  today's own pages (one unmarked, or one memorized between them): today keeps its pages, those still memorized, and
  tomorrow its start, so a finished day stays finished and no page revised today comes again (Dec 13 2026: today's
  first page unmarked took tomorrow's first page into today and Home went back to Continue).
- **SCHED-6.** A day never holds the same page twice. A plan with a page on two neighbouring days,
  shifted by a carry-over, takes that page once and the next page after it.
- **SCHED-7.** Edit schedule's header says how much a day ("10 pages a day") and how often each page comes round
  ("Every page comes round every 11 days"), never "Automatic" or "Custom plan" (Majd chose the audit's option A, a
  tidy-up, Nov 22 2026: "for edit schedule let's do option A (tidy up) for now"); a named plan shows its name above.
  "Daily amount" is the first row under it. A saved plan loaded and saved keeps its name (on every phone), and so does
  an edit of it. "Save current plan…" (in Saved plans) on a custom plan names it too (at once when it has no
  unsaved edits, with the next Save when it has). A plan made with "Create new plan" has no name. On the automatic
  schedule, saving a copy only keeps a copy. A saved plan is a copy: editing the plan in use doesn't change it, and
  deleting it doesn't rename the plan in use. With a custom plan, "Daily amount" says the plan's days stay as they are,
  and (Revisely Dev) its row shows the amount the plan's days hold, in the header's words, so the two agree (REVO-43). A
  plan of rest days alone reads "Rest days only", with no line about pages coming round, here and in Settings (Majd, Nov
  27 2026).

- **SCHED-9.** Edit schedule's days rest on their dates, and the list is as tall as they are, whatever becomes of an
  animation: where a row rests, and the list's height, are laid out by React, and Reanimated draws only what moves (a day
  lifted, the days gliding after one is moved, added or deleted). So a frame Reanimated never draws costs a glide, never a
  place. The sections' list (Arrange sections) too. (Nov 30 2026: on Android the days could be drawn over each other under a
  list too short, the rows still where they were before their text was measured.)
## A revision session

- **SESS-1.** Swiping off a page marks it revised, the last page by swiping onto the end card. A strip above the page,
  always on show, has a bar for each of the day's pages, filled once revised, the page on screen's taller. The bars run right to left,
  the first page's on the right, the way the pages turn, in English and Arabic alike. Beside the
  page's number, "Revised" says the page on screen is done. One Pages button opens one Pages sheet: the day's pages by
  page number, no ayah numbers, the page on screen highlighted in the accent ("You are here"). A tap on a row goes to
  that page and marks nothing; its circle marks or unmarks it; the top line marks them all (or unmarks them, once all
  are). The sheet also holds Rate page strength and Help. The session's title and the line under it name surahs, never
  ayah numbers. (Majd, Nov 23 2026: "remove the ayah count from the title -- too many numbers and most users don't care
  about ayah numbers".)
- **SESS-2.** A day is done when all its pages are credited to it. Home then says Done, and the streak
  counts the day. The streak counts back from
  today if today is done, else from yesterday, so it stays alive until today's revision day ends. Home, the
  widget and the reminders share this rule (lib/streak). The Dashboard, the widget and the reminders read it from the Activity items
  (the last 400 days) once they load (lib/streakFromItems); the logs answer until then. An item counts as on time
  when it was written before its grace window ended (SESS-6): the end of the revision day after its own, at the
  Fajr that starts the day after that with the boundary on (so 00:30 before that Fajr is still the day before),
  midnight otherwise.
- **SESS-6.** A missed day keeps a grace window. When yesterday is missed (not all its scheduled pages credited to it)
  but the run before it is intact, the streak reads as broken and the widget and Home show the streak dimmed, with a
  ring for the missed pages. Revising yesterday's missed pages, credited to yesterday, restores the streak at once,
  and only pages of the missed day count (today's own pages don't). The grace is recoverable until today's revision
  day ends, and repeats any day a day is missed. A day restored in its grace window counts as on time from then on:
  the streak it brought back is still there the next day, and single missed days, each caught up the day after,
  keep the run going (Majd, Nov 7 2026). Two missed days in a row break the streak; a day done after its grace
  window counts itself but does not restore the run behind it, and older days can still be revised, credited to
  their own days.
- **SESS-7.** A catch-up page (one carried in from a missed or unfinished day) is credited to the day it was
  scheduled for, not to today. It never counts toward today's completion while today has pages of its own: today
  is done when today's own pages are credited to today. In shift mode (CARRY-2) today's own pages are what is left
  of its usual size after the carried pages. When the carried pages fill the day it has none, and it is done when
  its carried pages are revised, still credited to the days they were missed (Majd, Nov 7 2026). Each carried page
  keeps its source day in the carry (`carryOver.from`). A session saves a catch-up page under the ahead credit of
  its own day, and out of its own pagesRevised. On a catch-up page the session is today's: its header says what it
  revises, never "Revising ahead" (only a later day's page is revised ahead; Majd, Dec 10 2026: yesterday's pages
  added to today opened as "Revising ahead · Wed" on a Thursday).
- **SESS-3.** Leaving the session (Back) saves what was marked. Nothing marked: nothing is saved.
- **SESS-9.** A session opened again on its revision day opens on the page it was on, every page it checked still
  checked, whichever way it was left and however it is opened again. On a page it was on that is already done (gone
  back to look at one, or passed on the way), it opens on the day's first page still to revise instead. Ways out: Back, another tab, the app going to the
  background (a call, the lock button), the phone ending the app and a cold start. Ways in: Home's button (Start or
  Continue), its "starts at" line for a day revised ahead (AHEAD-1), Keep going reaching a day it was on before. The
  same for a day of catch-up or added pages (SESS-7, CARRY-2), pages from Insights first (ACT-24), and with Recite, the
  mic on, paused or its take finished: Recite's page turns are where the session is, and the pages it finished are
  checked (RECITE-9). The page is kept on the phone, per account, for that revision day and the day shown; a page no
  longer the day's (Jump to moved it) opens on the day's first page not done too. Checked pages are saved every few
  seconds, on going to the background and on leaving. A day's review (SESS-4) opens on its first page: nothing in it is
  in progress. (Majd, Nov 26 2026: "i went back and clicked revise ahead and it took me back to the first page as if i
  never did anything with my place lost", then "make sure that bug is fixed everywhere in all scenarios not just revise
  ahead btw".)
- **SESS-4.** Home's "Done · N pages" (from 1.0.5 the ring's "N pages" under its check) counts the pages done that day,
  its own and the ones revised ahead in its sessions. From 1.0.5, in both apps, a finished day's session can't be reopened,
  only deleted from its day in Activity (HOME-4, HOME-16). Until then Review session opened exactly those (#199): the day's own pages first,
  in the day's order, then the pages revised ahead, the earliest later day first (Nov 5 2026).
  Every page in it starts checked, wherever it was revised: in the day's own session, ahead in an earlier
  session (AHEAD-2), or caught up in the day's session for a missed day (SESS-7). Unchecking one (its ✓) takes
  back its credit to the day: Home no longer counts it Done, and the session that revised it keeps the revision
  (AHEAD-6). Checking it again before closing keeps it. A page revised in another session is never copied into
  the day's own session, so it is never revised twice or saved as skipped. A day done only by pages revised
  ahead (no session of its own) opens its review the same way; closing it with nothing unchecked saves nothing. The ✓
  at the top says "Revised" beside it, filled while the page shown counts for the day (Majd, Nov 26 2026: "say
  revised").
  (Majd, Nov 26 2026: "seems the default rn is they're all unchecked and checking/unchecking isn't rly doing
  anything": the ✓ read only the day's own session, so pages revised ahead the night before showed unchecked and
  toggling them changed nothing.)
- **SESS-5.** On the juz plan (the automatic one, or a custom plan whose days are whole ajzaʼ, as By Juz makes them), a session whose pages revised for its own day are whole juz (one, or
  several in a row) is named by the juz, "Juz 29" or "Juz 28–29", wherever sessions are listed (Home,
  Activity); pages credited ahead to another day don't count toward it. Any other session, a juz
  with a page not revised, or whole juz with other pages besides, is named by its surahs.
- **SESS-10.** What is counted of a revision's and of memorizing's time is the time its pages were in front, when
  time is counted (SET-9; Majd, Nov 30 2026, of "counted automatically, but right": "Chosen"):
  - in seconds, kept on the phone through the day, so twenty pages of half a minute are ten minutes (they were twenty: each save
    counted a minute at least), and twenty short openings add up to their time. A day's minutes are whole: none under 15 seconds, a minute at least from 15, then to the nearest (SESS-14);
  - not while the app is away or another screen is over the page, and not on the end card. It stops when nobody seems to be there: 10
    minutes after the last touch, page turned or sound (a recitation, a recording, a take) in a revision, 20 while memorizing, where a
    page is said over and over without a touch. The screen is kept awake on a page, so a phone put down on one used to count for hours;
  - a page left before it is done counts with the day's next one; with none marked that day, not at all. A page marked any other
    way (Home's list, "Revised elsewhere") has no minutes: each used to give its day one;
  - with the pages it went into: five pages timed of a day's twenty say how long those five took (Pace, how long things take);
  - once, offline, with two phones, and whatever the app closes on. Minutes kept before stay as they are.
  - and only of the data it was counted for: the account deleted, its data reset (here or anywhere) or a test scenario loaded, what the
    phone had counted goes with it: a timer waiting for its page, and, in every app, the running timer (unsaved), time held for a mark
    (MEM-16) and a memorizing session the app closed on (MEM-19). Until Nov 30 2026 those three were kept, and became readings, time and sessions of the
    new data.
- **SESS-11.** A timer run in a revision is revising time, of the pages marked while it ran, and not a reading beside it,
  whether time is counted or not. Where it is, the timer's number is the one kept for its stretch, pauses and all; thrown away (Discard),
  what was counted stays. Ended before a page of the day is marked, it waits for the mark; left with none marked, it is the reading it would
  have been. A timer started elsewhere is the revision's once pages are marked while it runs.
  - A take with Mark mistakes made in the revision is a row of it, beside its timers, and its minutes are the revision's (Majd, Dec 8
    2026: "don't u think the way time spent revising total is kinda confusing? this was a mix of doing recorded sessions and later doing
    (on its own) timer sessions"). Each moment counts once: a take under a timer, or the timer over a take, adds only what the other
    hadn't, whichever ends first; time counted by itself while a take ran is counted once. A take deleted takes its minutes with it. A
    take still gives its pages their seconds (SESS-12). Dec 5–7 2026 a take was revising time with no row (24 minutes over timers of 3
    and 15); Dec 7–8 it was Recited's apart (Revised 11, Recited 12, the card 23); before Dec 5 a take's time reached no figure, and a
    forgotten timer's did, whole.
- **SESS-12.** How long each page took is kept, wherever time is counted or timed (Majd, Dec 1 2026, of how long reading,
  revising and memorizing take "broken down by page, surah, juz and day"): whole seconds, by the page. It is the time the page was in
  front, as SESS-10 has it: not with the app away or another screen over it. Nothing is written for it alone. What is shown of it: ACT-58.
  - Revising: counted, by the clock; not counted, while a timer runs (the minutes stay the timer's, SESS-11). A take with Mark mistakes in a
    revision gives the pages it recited their seconds, by when it reached each (else by their words), counted or not, for the part of it
    the clock wasn't giving its pages already, so each moment counts once (Majd, Dec 6 2026: "pace is still messed up seems like it
    wasn't fixed": with "Count my time" off and no timer, takes gave their pages nothing, and Pace knew only the pages under a timer). Time
    spent reciting is kept like the timer's: "Count my time" turns off only the time counted by itself. Each phone puts its own whole day
    beside the others', so one sent twice or late changes nothing and two phones never write over each other; the day's item has them
    together. A phone is a number made up on it, another for each account there, gone with the account's data. With twenty on a day already, a new one's times are left out and its minutes and pages are
    not: a write refused for one would lose the other.
  - Reading, timed: while its page is in front, up to the end a timed session has. Memorizing: counted, by the session's clock; not
    counted, the timer's alone. A timer thrown away takes its pages' times with it, unless time was being counted.
  - What reads a page's time takes only what can be one: whole seconds, a second to a day, of pages 1 to 604. Anything else there says
    nothing, rather than a wrong time.
- **SESS-13.** A stopwatch left running with nobody there stops by itself (Majd, Dec 5 2026: "i did part of my revision but
  then i left and forgot to end the timer so when i came back it was still going"). It runs on the signs time counted by itself waits for
  (SESS-10): a touch anywhere in the app, a page turned, a sound playing or made (a recitation, a recording, Recite's mic). With none for 10
  minutes, 20 when it was started on the memorizing page, it stops at the last sign plus those minutes, keeping what it had then, the app
  open, away or closed alike. A touch after that never starts it again: it says "Timer stopped at 14 min: you'd been away." at the top until
  a few seconds after they're back, or tapped, and its card says "Stopped at 14 min: you'd been away"; Resume goes on from there, End saves
  the 14 minutes, ended where it stopped. A timer of a set length ends at its length, as it always has.
- **SESS-14.** Ending a timer says where its time went (Majd, Dec 5 2026: "i ended the timer and clicked add pages so it
  took me to today's journal but there was no where to do that"). Run in a revision (SESS-11), it is "Added to your revision: 25m of
  revising time, with the pages you marked." with View (its day), never Add pages. Otherwise it is a timed reading, and its Add pages opens
  that day's Revised sheet (the + menu's) saying "With your timer's 12 min": the pages added are revised in those minutes, and the timed
  reading goes, so the time counts once. Closed without adding, the timed reading stays, with its own Add pages.
  - Under 15 seconds nothing is kept (Majd, Dec 5 2026: "i just timed a revision page for like 5 seconds then when it took me to today's
    journal i don't see it anywhere", then "should be under 15 seconds isn't saved, also this text doesn't need to be spammed all the
    time just seeing it once is enough"). The first time, End says so where it was ended, "Not saved. Under 15 seconds isn't kept.";
    after that, for that account on that phone, it quietly isn't kept. From 15 seconds it is kept and says a minute at least (20 seconds
    is "1 min"), then to the nearest minute (lib/time/minutes), the same for a timer, a timed reading, a revision's and a memorizing
    session's time. In a revision, the time counted by itself under a timing not kept is the day's again.
- **SESS-15.** One clock on screen (Majd, Dec 7 2026: "I was revising, and initially I just put the timer on because
  I wanted to time it, and then like part way through I was like, actually I kind of want to record ... and now there's like
  essentially 2 timers going on"). With a timer, running or paused, it is the session's clock and the only time shown, whichever
  started first: a recording beside it keeps its red dot and says "Recording" where its time was, with its pause and stop, and
  paused keeps its mic (resume) and stop; a take with Mark mistakes shows the timer's time on its bar and beside the page, with its
  red dot while it records; with the controls put away, the recording's sign beside the page keeps its dot and bars, and the timer
  its clock. Without a timer, a recording's or a take's own time is the clock, as before. Ending either says what it ends: the
  recording's stop ends the recording alone (REC-1); the timer's card, with a recording on, says "Ending the timer stops your
  recording too." where End ends both (the reader, REC-1) and "Ending the timer leaves your recording going." where it doesn't (a
  revision). Time is counted once, as SESS-11 has it.
  - Neither waits for the other: a timer starts while the mic is on (a recording or a take), and the mic while a timer runs (Majd,
    Dec 9 2026, asked whether one should block the other; on Dec 7 he had timed first and wanted to record partway).
- **SESS-16.** One clock, picked in Settings › Testing › Clock, kept on this phone; Current, everything as it was, until
  another is picked (Majd, Dec 9 2026: "should we restrict the timer feature to only be visible in the mushaf and just make the automatic
  timer the default but display a simple ui piece for it that can be paused manually?"). With One clock:
  - Count my time (SET-9) is on until it is turned off.
  - On the revision page and the memorizing page, with time counted, the timer's place in the controls is the clock: what was counted
    by itself in this sitting ("4:12"), quiet while it counts, an outline and ❚❚ while paused. A tap pauses it, and nothing counts, a
    touch or a sound neither, until a tap again; leaving the page ends it as ever. What it counts for is where the page was opened: the
    revision's minutes (SESS-10, SESS-11), the memorizing session's (Memorized, or Worked on with nothing marked, MEM-19). A recording
    beside it says "Recording", as beside a timer (SESS-15).
  - A timer already running when the page opens shows instead, to be ended. The reader keeps its timer. With Count my time off, the
    timer is as before.
- **SESS-8.** Asking for a rating, never annoying and never every time (Majd, Nov 21 2026). When a swipe
  finishes a day's revision and the streak is 7 days or more (the day just finished counted), the end card adds one
  quiet line, "Enjoying Revisely? Rate it ›", with a ✕ ("Don't ask again"). The line opens the App Store's Write a
  Review page (Revisely's Google Play listing on Android). A phone asks at most 3 times ever, 120 days apart (a line
  shown counts as asked, tapped or not), never for an account under 7 days old, and stops for good once the line is
  tapped or dismissed, or Settings → Help and support → Rate Revisely is used (that row opens the same page at any time). The same
  for everyone: no stars asked for, no reward, nothing that sends unhappy users anywhere else. The stores' own in-app
  prompt needs a native module and waits for the next native release (lib/rateAsk).

## Revising ahead

- **AHEAD-1.** Once today is done, Home offers the next revision day ("Tomorrow starts at …"), from its
  first page not done yet. Tapping it opens that day's pages alone, as if it were that day's session:
  today's pages are not behind them (Nov 5 2026). Like a day's own session, it holds all of that day's pages: the
  ones already done (revised ahead before, a page Recite finished included) show checked, the bars and the count
  say so ("1/8"), and it opens on the first page not done. Keep going opens a later day the same way. (Majd, Nov 26
  2026: "i went back and clicked revise ahead and it took me back to the first page as if i never did anything with my
  place lost". The day used to leave its done pages out (#198), so a page done before leaving vanished from it and the
  count started again at 0.) A day whose pages are all done is passed over (AHEAD-4). After Keep daily amount filled
  today with leftovers (CARRY-2), the next day starts with today's own pages.
- **AHEAD-2.** A page revised ahead counts for the day it is scheduled on, not the day it was revised.
  That day then needs only the pages left, and is done when none are. Its session shows the page checked, and
  unchecking it there takes back its credit to the day, as in the day's review (SESS-4): the session that revised
  it keeps the revision (AHEAD-6). (Nov 26 2026: unchecking one changed nothing, and it came back checked.)
- **AHEAD-3.** The end card's Keep going goes on to the next revision day's pages not done yet, which
  the session then holds alone (the day before is not behind them). Done again, it goes on to the day
  after. It never stops at the end of a cycle: once every day of the cycle is done (ahead or not), it
  goes on into the next cycle and on through it, on every plan. Those pages count for the next cycle's
  days (AHEAD-2) on their own dates; when the plan starts doesn't move, and recency still counts them
  on the day they were revised (AHEAD-6). A day that repeats pages the session already holds (the
  cycle has come round) starts a new round: the session holds that day alone, its pages unchecked, and
  today keeps its own revision of them (unchecking one in the round takes back only its credit to that
  day). One revision counts for one day. Pages the session holds as pages from Insights (ACT-24), put in front of a
  day that has pages of its own, are not the cycle coming round: those it has revised count for the later day that
  has them as its own instead of the day they were put in front of, so that day needs only the rest, and is passed
  over (AHEAD-4) when they were all it had. (On the session's own day they also stay in its record, which is where
  the revision is kept.) (Majd's Dev account, Nov 26 2026: Juz 29 from Insights went first on Thursday, revised
  ahead; Keep going then opened Friday's own Juz 29 pages unchecked as a new round, and revising them again
  credited the same pages to Thursday and Friday.) Activity and Insights show those pages on the day they were
  revised (DAY-9, AHEAD-6): the day's own pages stay done there, each later day it counted for is
  named ("Ahead for Monday 9 November: …"), and Coverage counts them. Home's line goes on the same
  way, "Next cycle starts at Al-Fatihah ›" for a day that begins the plan again, and a day a week or
  more away is named with its date ("Mon 16 Nov"). Mark all revised works on the day on screen. (Majd, Nov
  9 2026: "it should restart the cycle if they finish it before their cycle ends so for example if my
  cycle is one week and i procrastinated all my revision for today and kept revising ahead until that
  one week is done, my next revise ahead would just be restarting the cycle." It used to stop at the
  end of the cycle.)
- **AHEAD-4.** A day already done ahead is passed over: Keep going and Home's next line go to the day
  after it (the owner's rule, #198). On the automatic plan a page revised in this pass (today, ahead or caught up)
  counts as done for whichever coming day holds it, until the cycle brings it round again (fewer days after it than
  the memorized pages over a day's): when the plan moves it onto a later day (a page memorized in between, SCHED-5),
  that day asks only for what is new. Home, the session, the streak and the widgets read it the same way. (Dec 13 2026:
  a page memorized inside a day revised ahead pushed that day's last page on, and the next day asked for it again.)
- **AHEAD-5.** A page is credited ahead only when it was revised in that session (checked or swiped).
- **AHEAD-6.** A page revised ahead (Keep going) or caught up is revised on the day it was revised, wherever
  recency shows: Coverage's figure, its Juz, Surah and Page views and the untouched row, the juz sheet (its
  strip, headline and days), Pages by strength and Revo. Only the schedule credits it to the day it is
  planned on (AHEAD-2) or was missed on (SESS-7). (Majd, Nov 9 2026: "when i revise ahead, does that show up
  in coverage because i don't see it?" Coverage read the credited day and skipped a credit for a later day.)
  A page's own record (its last revised day and count, which Last revised and the shelf read) counts a caught-up page
  on the day it was revised too, after every re-derive from the logs. (Majd, Dec 11 2026: Al-Anbiya, caught up from
  the day before, showed as not revised yet: the re-derive read a session's own pages and not its catch-up credit.)
  The calendar shades the day caught-up pages were revised on (its preview counts them too), and the day itself lists
  them under the days they were for ("Catch-up for Tuesday 3 November: …"); the missed days show nothing revised on
  them. (Dec 11 2026: a day Keep daily amount filled with yesterday's pages, all revised, stayed unshaded: the calendar
  read a day's own session alone, and a session that caught up only earlier days has no pages of its own.)

## Carrying pages over

- **CARRY-1.** Pages left over from the last three revision days are offered on Home, once a day, as
  one line above today's action with "Add to today" beneath it: "Left yesterday · Revise Al-Baqarah
  6–29" for a day started and not finished, "Missed yesterday · Revise Al-Fatihah to Al-Baqarah" for a
  day with no session, and "Missed 3 days · Revise …" when several days come to more than one (the
  pages named by their surahs, NAME-1). Earlier days are not offered.
  A page revised at any point in those days is never offered, whichever day the schedule had it on.
  In Revisely Dev (HOME-5) the line sits under today's button instead, grey and without "Revise", and ends in
  "Add to today" in the accent colour, which adds them: "Missed yesterday · Juz 28  Add to today" (Majd, Nov 26
  2026: the button "looks so off compared to everything else and completely knocks off the "start revision"
  button"). From 1.0.5, in both apps, that line (grey, without "Revise", ending in "Add to today") is a row of Today,
  which the ring opens (HOME-15).
- **CARRY-2.** Keep daily amount (`shift`, the default): today keeps its size, always. The leftovers come
  first, and the rest of the plan slides back by as many pages. With as many leftovers as today holds or
  more, today is the oldest leftovers alone, as many as today holds, and the whole of today's plan moves on
  a day: revising them finishes today (SESS-7), and today's own pages, the next day's now, are revised ahead
  (AHEAD-1, AHEAD-3) if the user wants them (Majd, Nov 7 2026: "let it be missed pages only"). The
  leftovers today has no room for go on the next revision day the app is opened on, the same way: first,
  as many as that day holds, its own pages after them, and the plan slides back by as many again; any still
  left go on the day after, until none are left. Leftovers today didn't get to go with them, first. Nothing
  is dropped, and every leftover still counts for the day it was missed (SESS-6, SESS-7, CARRY-4). While
  leftovers are going on this way, a day's own leftovers are offered (CARRY-1) once the last of them has
  gone on. (Majd, Dec 19 2026: "i missed a few days and clicked add to today and it says i have 30 to
  revise today but i have keep daily amount checked": three missed days of 10 all went on today.) Add
  (CARRY-3) is unchanged.
- **CARRY-3.** Add (`add`): the leftovers go on top of today's pages, and nothing else moves.
- **CARRY-4.** A missed day (no session) is offered like the rest, but not added: nothing moves until the
  user taps "Add to today". Adding makes them today's pages; if they are still unrevised the day after,
  they are offered again, or, while Keep daily amount still has leftovers waiting (CARRY-2), they go on that day
  first, before the rest. (Changed Nov 2026: a missed day used to vanish.)
- **CARRY-5.** Saving an edit to the plan (not a new plan) leaves today's pages as they are, unless
  the edit changes today itself.

## Jump to…

- **JUMP-1.** Jump to… starts today at the chosen juz, surah or page, earlier or later than today's
  start, and the days after carry on from it. The start moves at once.
  - On a custom plan whose every day is whole ajzaʼ (made By Juz, SCHED-2), the days stay whole: a jump to a juz gives that
    juz, and the days after are the plan's next ones, each as it was. (Majd, Dec 30 2026. Before, the days kept their sizes
    over moved pages: after a jump to Juz 21, 402-420, then 421-443.) A surah or page inside a juz: today runs from there to
    the end of its day, and the days after are whole. Days off keep their dates; on a day off, the next revision day is the
    chosen juz, whole. Undo puts the plan back as it was.
- **JUMP-2.** The session holds today's pages from that start. Pages behind it are not in the session.
- **JUMP-3.** A jump drops pages carried into today that are not yet revised: they were the old start's.
  Pages revised in today's own session stay counted and go first. Pages revised ahead for today from an
  earlier day are dropped too, and a jump leaves no carry-over offered for today. (Changed Nov 2026: a
  carry kept the old start in place, so Jump to an earlier juz did nothing. Changed Nov 5 2026: pages
  revised ahead for today came back in front of the new start, and a leftover offer made after the jump
  was added in front of it: Jump to p. 1 showed pages 236–240 first.)

## Reminders

The revision reminders are local notifications that the phone schedules while the app runs
(`lib/reminders`, `components/RevisionRemindersSync`). Their plan is made again each time the app opens,
comes back to the front, saves a session or changes the plan. Onboarding's Start asks for notification
permission when "Daily reminders" is on, and a no saves reminders off.

- **REMIND-1.** While today's revision isn't done, up to three a day: 8:00 AM, 20 minutes after Asr at
  the prayer place (3:00 PM without one), and an hour before the revision day ends (quiet between
  midnight and Fajr). Two due within 30 minutes become one. Once today is done, the rest of today's go,
  and the next becomes one quiet congratulation. Tomorrow gets the same three. A day is done as Home counts it, and a
  day already revised ahead gets none (USER-2). The congratulation names where tomorrow starts as Home does, from its
  first page not revised ahead, and none when it was all revised ahead (Dec 14 2026: it named tomorrow's first page,
  revised ahead already).
- **REMIND-2.** Someone who doesn't open the app still gets one reminder a day, at the morning time,
  on each day after tomorrow, for a week counting the day the app was last open. It names where that day's
  revision is, in words that change from one day to the next, and is never a second reminder on a day. Then they stop until
  it's opened again, which plans the week again from that day.
- **REMIND-3.** None is scheduled while the phone doesn't allow notifications, or while reminders are
  off in Settings. Allowed later in the phone's Settings, they're planned once the app is back in front.
- **REMIND-4.** Home asks for notification permission only for an account with reminders on whose phone
  hasn't been asked yet (signed in on a new phone, a reinstall, or reminders turned on in Settings), and
  never asks again once answered. With reminders off, nothing asks. (Changed Nov 2026: the app asked on
  every launch, so a fresh install asked on its first screen, before sign-in; a no there turned reminders
  off at onboarding. Home asked again even with reminders off, and a yes there didn't turn them on.)
- **REMIND-5.** In Settings → Reminders, "Revision reminders" shows on only while reminders can come.
  While the phone refuses Revisely's notifications, it shows off and says so ("Off in your phone's
  Settings"), and turning it on offers Open Settings instead of a switch that does nothing. Allowed there
  and back in the app, it shows on again if reminders were on. Turned on with the phone not asked yet, it
  asks, and a no leaves it off.

## The athan

On iPhone only, until a version with the athan's sounds built in (Android plays a notification's sound from sounds
inside the app). Majd, Nov 22 2026: "genuine adthan notifications like the athan actually playing instead of our
current basic sounds". October 2026's version was removed for the voices it offered.

- **ATHAN-1.** A prayer's notification sound can be the athan: at the prayer's time its voice's athan plays, as far
  as an iPhone notification can play one (its first 30 seconds). A reminder before the prayer keeps the standard
  tone. Silent mode and Focus are the phone's, as for any notification.
- **ATHAN-2.** A voice is chosen for every prayer at once (Settings → Prayer → Athan voice), which leaves which
  prayers play the athan as they are, or for one prayer from its sound, which sets that prayer to the athan. A
  prayer's sound is reached from Prayer notifications and from the prayer sheet's times (a prayer's row, its bell on
  or off). Choosing a sound there, or a voice for that prayer, turns the prayer's notification on when it was off
  (asking for notifications first, once the sound's sheet has gone, where they aren't allowed yet): a prayer set to
  the athan is one that sounds. (Majd, Dec 17 2026: "i didn't get any sound notification when it was time for
  isha", after setting Isha to the athan from the prayer sheet; its bell stayed off, so nothing was scheduled.) Fajr
  takes the voice's own Fajr athan when the voice has one. The voices are one list (Majd, Nov 23 2026: "there
  should be just one consolidated list for all the athan options people can choose from"): every voice in it can
  be chosen, and a row shows the voice's name and its size only. A Fajr athan with no voice of its own style is
  in the list as Fajr's alone: chosen for every prayer it changes Fajr only, and a picker opened from another
  prayer leaves it out.
- **ATHAN-3.** A prayer's notification never goes quiet for the athan's sake. Until its voice has downloaded, after
  it is removed or withdrawn, with no voice chosen, and wherever the athan isn't offered (the store app, Android), a
  prayer set to the athan plays the standard tone.
- **ATHAN-4.** A tap on a prayer's notification that played the athan, within 15 minutes of it, opens the app and
  plays that voice's whole athan from its start, under a sheet with Stop. It stops at its end, on Stop or the sheet
  closing, when other audio starts, and when the app goes to the background. A later tap, a notification that played
  the standard tone, a reminder's, and a voice no longer offered play nothing: the app just opens.
- **ATHAN-5.** Athan voice with no connection says so in one line and offers Try again, which reads the voices again. With
  no voices there is no empty "Voices" under it. (Majd, Nov 29 2026, the redesign audit's small fixes: build. It said
  "try again" with nothing to tap.)

## Al-Kahf on Friday

- **KAHF-1.** The Al-Kahf card (Settings → Reminders → "Friday Al-Kahf reminder", on by default) is on Home
  for the Islamic Friday: from Thursday's maghrib to Friday's maghrib, where the user is. Maghrib is the Prayer
  sheet's, for the place its times are worked out for (the phone's last position, else the saved Fajr location).
  With neither, the city the phone's time zone is named after stands in when the bundled city list has it
  (Chicago for America/Chicago), else 18:00 on the phone's clock. Nothing asks for the location for it. On
  Thursday evening the card says Friday began at maghrib. It comes and goes on time with Home left open, and on
  coming back to the app. (Changed Nov 21 2026, Majd: it followed the revision day, so it showed on Friday evening
  after maghrib and never on Thursday evening.)
- **KAHF-2.** The card's "Read" opens Al-Kahf's first page in the reader over Home, and back comes back to Home, as
  today's ayah does (HOME-7; before, it opened in the Read tab over its surah list).
  Al-Kahf read inside that window counts for that Friday: "Mark as read", or every page of it in
  readings that ended inside it (the reader's timer), with the pages revised on Friday's own revision day. Read on
  Thursday evening, the card shows it as done on Friday morning. Read on Thursday before maghrib, it doesn't count.
  Activity still shows each reading on the revision day it was done (DAY-9): a Thursday-evening reading is on
  Thursday.
- **KAHF-3.** "Not today" hides the card until that Friday's maghrib, from Thursday evening too.

## A day's notes

- **LOG-1.** Every note added to a day's log stays, each as its own entry with its text; adding one
  never replaces another.
- **LOG-2.** Editing a note changes only that note; deleting one removes only it. Both reach every
  phone.
- **LOG-3.** A note written between midnight and Fajr (boundary on) belongs to the revision day.
- **LOG-4.** A day's notes are written at once: a note shows on the day as soon as it is added, stays while the
  server catches up, and the first note of a day shows without leaving it.

## Offline, devices and accounts

- **SYNC-1.** Offline, the app works from the copy on the phone. Changes reach the server, in order,
  once it is back online.
- **SYNC-2.** A cold start offline shows the account as it was last seen, with the changes made
  offline.
- **SYNC-3.** Another device signed in to the account sees the changes once they have synced.
- **SYNC-4.** A new account loads right after sign-up, with no relaunch.
- **RESET-1.** After the owner resets an account (`functions/scripts/reset-account.js`), every phone
  shows it as new. A change a phone made offline before the reset never reaches the server.
- **RESET-2.** A tester (`previewTester`) can reset their own data from Settings (Reset my data, typed
  RESET): a backup only the owner can read is taken first, then the account is as new, onboarding
  next, still signed in, with nothing of before on the phone. No other account can, and not again
  within 10 minutes. While the server resets it, the phone doesn't listen to the account (its user
  document, pages and sessions), and reads it afresh once the server has answered.
- **RESET-3.** A tester can load a test scenario from Settings (Load test scenario, typed RESET): the
  account is reset as in RESET-2 (the same backup first) and filled with the scenario, on the revision
  days this phone shows (its zone, clock and Fajr). Every rule above that can be read off an account
  holds for each scenario, and the phone shows it with no relaunch. No other account can, and not
  again within 2 minutes (30 a day). Settings offers three (Majd, Nov 17 2026: "3 scenarios should be
  sufficient with the most important being a super heavy user with a lot of activity and months of data"):
  Heavy user (seven months: a juz a day, gaps, the daily log, recordings, sittings, over a hundred Recite
  takes with marks, Revo's conversations and memory), Missed yesterday (the streak's grace ring and the
  catch-up) and Getting started (two weeks, Al-Mulk ayah by ayah, the first takes). The older, narrow
  scenarios stay loadable for the automated tests; their Offline queue holds its changes on the phone until
  "Send held changes" (or the next start of the app), then sends them in order.
- **ACCOUNT-1.** Delete account (Settings → Account, confirmed twice) removes the account from the server with everything of it
  and signs the phone out. Everything under the account goes, whatever its collection is called (pages, sessions, notes, what
  was revised, memorized and read each day, memorizing sessions, recordings' records, Recite's takes, Revo's chats and
  memory), so a collection added later goes too without being named. So do its files (backed-up recordings, its picture, the
  takes it kept to help improve mistake detection, RECITE-26) and what is kept by account elsewhere (Revo's and the coach's
  answers, settings and counts, Open Door's and Premium's records, Recite's counters, its request for the staff console, an
  invite it used there). The files go first, then those, the account's own document after everything under it, and the
  sign-in last, so a deletion that stopped part-way is finished by asking again. A tester's reset date and their resets' backups
  go with it. What they wrote to us and the labels a volunteer gave clips are kept word for word, with nothing of who it was; the
  staff console's log is kept as it is (Majd, Nov 30 2026, of each: "Do each as you suggest"). Offline, or when
  the server refuses (App Check), nothing is deleted and the user stays signed in.
- **ACCOUNT-3.** Delete account always ends, in "Account deleted" (signed out) or an error with Try again: never an
  endless spinner. The app waits for the server at most 30 seconds. With no answer (lost, or offline), it asks whether
  the account still exists: gone, it is deleted; there, or no way to tell, the error says the account may not be deleted
  and to try again. A Try again after the server had deleted it ends in "Account deleted". Once the server has deleted
  it, nothing on the phone (its copy, signing out) keeps the spinner up more than a few seconds. The deletion itself
  doesn't hold the phone up either: the phone stops listening to the account (its user document, pages and sessions)
  while the server deletes it, and listens again if the account is still there.
- **ACCOUNT-9.** After an account is deleted, nothing that a phone still signed in to it sends is kept, though its sign-in
  stays good for up to an hour. Before a phone makes a missing account document again it asks Auth, twice, five seconds
  apart, whether the account still exists: deleted, it makes nothing and is signed out. Nobody whose account is fine is
  signed out or kept from it by this: when Auth can't say (no connection to it, slow, failing, App Check refusing, a
  sign-in no longer good), it is asked three times and then the document is made as before, in under a minute. And the
  rules take a new document under an account only while the account's own document is there (its blank pages, which
  sign-up makes hundreds at a time, the app makes only then). A sign-up whose connection
  drops anywhere, and a phone whose document went missing, still end whole, with what was changed meanwhile: changes the
  rules refuse while the document is missing wait for it and are never dropped. (Not covered: an app from before this
  rule, files sent to Storage, and what a message to us says.)
- **ACCOUNT-4.** (The Account page's new look; Majd approved the boards on Nov 26 2026.) Settings → Account
  opens on the account's picture (its photo, or the first letter of its name when it has none) in Premium's ring when it
  has Premium, the name with its latest badge (ACCOUNT-5), a Premium pill, "Revising since <month>" ("since today" on
  the day it was set up), the bar to the next badge, and three figures: pages revised, the longest streak and time in
  Revisely. Pages revised counts every revision: each page of each day's revised pages, from a session, revising ahead
  or the daily log, so a page revised on three days is three (twice in one day is one, as Activity shows it). The
  longest streak is the longest run of days done by the streak's own rule (SESS-2), never shorter than the streak now.
  There is no email under the name and no Premium row. Below: "Name and email" (the name, the email with how the
  account signs in, and Delete account as a quiet link at its foot, still confirmed twice: ACCOUNT-1), then Sign out.
  Settings' first row shows the picture, the name with its latest badge and "<n> pages revised".
- **ACCOUNT-5.** Badges for pages revised: 10, 50, 100, 250, 500, 1,000, 2,500, 5,000, 10,000, 25,000,
  50,000 and 100,000, two a tier, I then II: Bronze, Silver, Gold, Platinum, Diamond, Emerald, each tier its own shape
  and material. The bar on Account runs from the latest badge to the next ("13 more for Bronze II"; before the first,
  "Revise 10 pages for your first badge"), and a tap on it opens Badges: every badge, the day each was won, the rest in
  grey with how many pages are left.
- **ACCOUNT-6.** A badge won is shown as new once on this phone: on the session's end card, as a row
  under the totals, once the end card comes into view, or else on Account the next time it opens, with a halo on the
  badge and "New badge · <name>" under the bar. Badges an account had before this phone first read it aren't new.
- **ACCOUNT-7.** Home's Today post shows the account's picture in its mark's place, with Premium's ring
  when it has Premium and the latest badge at its lower corner; a tap on the picture opens Settings → Account.
- **ACCOUNT-8.** The account's picture is its sign-in photo (Google's), or the first letter of its name
  when there is none. A tap on the picture on Account opens Picture: "Choose a photo" and "Take a photo" (where the
  build has the photo picker: from 1.0.5, and Revisely Dev), "Use your Google photo" (a Google account whose picture is another) and "Remove
  photo" (back to the first letter). A photo chosen is cropped square, kept in the account's own folder, which only the
  account can open, and shown on Account, Settings' first row and Home at once; the picture it replaces, if it was one
  of these, is deleted. A change that fails says so and leaves the picture as it was.
- **ACCOUNT-10.** What the phone keeps of an account. Deleting it here removes all of it: its copy, its unsent changes, Activity's copy,
  its time, recordings, takes' records, picture, Recent, searches, where a session was, its choices and what it has seen. Signing out
  removes what the account gives back by itself at its next sign-in (its copy, Activity's, the picture, today's memorized pages, the
  memorizing streak, the pages revised, the time in app, Premium) and keeps, for that account and shown to no other, what only this
  phone has and its choices. Reset my data and a test scenario remove what they did, not their choices. An answer still on its way
  puts none of it back, and none of it holds a sign-out or a deletion up more than a few seconds. Read's Recent is the account's (until
  Dec 2026 it was one list for everyone on the phone: it becomes the account's if no other has been here, else it goes).
- **ACCOUNT-2.** A sign-up or sign-in that fails (an address already registered, a wrong password, Google or Apple
  refused, no connection) leaves the sign-in screen as it was: the same mode, the name, the email and the password
  still typed, with the error under them. A password reset that fails keeps the email. While an attempt runs, it
  shows on its button; only the launch shows the spinner in place of the screen.
- **AUTH-1.** A phone signed in stays signed in at launch when Google can't check the sign-in just then (an
  outage, a rate limit: a 5xx, a 429, or a quota or internal error). It checks again at the next start. A sign-in
  that was ended, a disabled or deleted account, or any other answer still signs it out, as before.
- **SYNC-5.** The same day revised on two phones while both were offline keeps every page either
  phone revised, in one session for the day.
- **SYNC-6.** A page keeps its last revised day, its number of revisions and its rating however long the
  history grows. The app reads the latest 100 days of sessions; a page last revised before them keeps what it
  had, and one rated before them keeps its rating until a session rates it again. (Nov 17 2026: past 100 days of
  sessions, every launch wiped the last revised day, count and rating of each page last revised before them, and
  saved that to the account.)
- **SYNC-7.** Online, the offline screen never shows: signing in by any method, signing out and in again, or a cold
  start never shows "Connect to the internet to set up", even for a moment, and Home never says "Offline" (Majd, Nov 28
  2026: "everyone i login for a split second i get the no wifi / disconnected "error" screen -- this shouldn't be
  appearing at all"). Firestore answering from its own memory while it connects is not being offline: every sign-in
  reads the account once, so its first answer was from that memory, and the screen showed until the server's came. The
  phone is offline when the system says it has no connection (at once), or when it is connected and the internet, or the
  server, hasn't answered for 6 seconds; then SYNC-2 and the first launch's "Connect to the internet to set up" hold as
  before. One check of the internet that fails is asked again at once and shows nothing: iPhones send one a minute, and a
  single dropped or late one said "Offline" for a few seconds with the server answering all along (Dec 31 2026, seen in CI;
  a weak spot, or Wi-Fi handing over to mobile data, can do it on a phone).
- **SYNC-8.** What was done last is what shows, and what the server holds once nothing is left to send: however soon after
  a cold start, and however close together (a page marked memorized and unmarked at once). A page this app has just
  written stays in the account as it was written until an answer from the server has it: Firestore's first answer comes
  without a page whose write it acknowledged before it (603 pages, then 604), and what was done to the page in between was
  lost (Nov 29 2026, seen in CI; it took a change being sent in the first second or two after a cold start). The launch's
  re-derive of the pages from the sessions works from the sessions as they are when it works the pages out: a session that
  arrives while it reads the pages logged by hand is in it (Dec 18 2026: one that arrived then was left out, and its pages
  went back to the day they were revised before, on the phone and on the server). Nor does it run on an answer that lacks a
  session the phone last saw the server hold: it waits for one that has it (a launch's first answer can come without the
  session just saved, and a re-derive from it wrote the days before to the server, which other phones, the widget and Revo
  read). A session deleted on another phone is re-derived without at the launch after.
- **SYNC-9.** A revision session finished shows in Activity at once, as on Home: the day's ring and the week, the sections,
  and the day's own page (its Revised block), offline too, and whatever waits ahead of it in the outbox (a take's record
  that can't get through, however long the take). Activity reads the items the server writes beside each session, so it
  lays the session as this phone holds it, with its changes still waiting, over what it read, until a read has the
  server's (Majd, Dec 6 2026: "it was SUPER slow to update in activity and in today's journal like i literally had to
  close out and reopen revisely just to see it … it should never be this slow"; his last take's record waited 1 min 45 s
  in the outbox, and the session's writes behind it).
- **SYNC-10.** News from the server for one listener never costs a walk of another's documents. Firestore checks, for
  every listener, which of its documents are "in limbo" (shown here, no longer confirmed by the server), and it did so
  on every piece of news for any listener, by walking all of that listener's documents: the account's 604 pages, for
  each answer to each query and each write taken. The app's bundle wraps that check (`metro/firestoreLimbo.js`): it runs
  when the listener's documents, the keys the server confirmed or its limbo keys have changed since it last ran, and
  otherwise answers what it would have found, no change. A document that goes into or out of limbo is found exactly as
  before. (Majd's Android phone, Dec 18 2026: "it's still rly slow navigating around the app especially when i click and
  switch through the tabs". The walk was 116-296 ms of the JavaScript thread on every return to Home or Activity, on a
  new account too, on CI's Android emulator.)
- **SYNC-12.** A read a save is built from asks the server itself, and has what another device wrote a moment ago: a
  day's revision items before they are rewritten (the outbox, after each session), a day's log before it is deleted,
  the day's items the + sheet adds to, the memorized entries behind deleting or editing one, Home's history (the
  session's pages, the carry-over), today's memorizing and its year, the launch's self-heal (SYNC-8). Firestore answers
  every read of a query from any listener open on an equal query, with no request to the server, so nothing the app
  keeps listened to may be on the query of such a read. (SYNC-11, Dec 20 to 30 2026, in Revisely Dev and for testers
  only: a day's screen kept its queries listened to for speed, and they were the very queries these saves read. It
  was taken out; its id is not used again.)
- **AUTH-2.** When the app finds the phone signed out at launch, though a sign-in was saved on it (the
  account's sign-ins were ended on the server, or it was disabled or deleted), the sign-in screen says "You were
  signed out. Sign in again to carry on." until the next sign-in, and Sentry hears of it once, with no account
  details. A sign-out or an account deletion from the app says nothing.
- **AUTH-3.** Signed out, the app opens on sign-in's welcome (Majd's direction B, Nov 27 2026): the
  basmala, "Revisely" and the app's line ("Even one verse counts."), then three buttons of one size at the foot:
  Continue with Apple (only where the phone offers Sign in with Apple), Continue with Google and Continue with email, and
  "By continuing you agree to the Terms", whose Terms opens them. The buttons keep Apple's and Google's published rules
  (Nov 29 2026): Apple's is drawn as tall as the others, and Google's "G" is at least 20 points, 12 from the words, and
  always in its colours, while a sign-in is going on too; the pills stay one height, on a 320-point phone at the largest
  text in Arabic as well. AUTH-2's line shows under the app's line. An Apple or
  Google sign-in that fails says why above the buttons and leaves the welcome as it was; one cancelled says nothing.
  The welcome and the email page are static (Majd, Nov 28 2026: "the sign in shouldn't be scrollable it should be
  static"): neither scrolls, at any text size, because each text grows only so far with the phone's. That everything then
  fits on one screen, from an SE to a Pro Max and in Arabic, is an estimate (jest/staticFit) until a device shows it.
- **AUTH-4.** Continue with email opens the email page, ‹ back to the welcome: "Create your account"
  (Name, Email, Password; "At least 8 characters."; Create account) or "Sign in with email" (Email, Password; Sign in;
  Forgot password?). It opens on creating, or on signing in after AUTH-2's sign-out. The line at its foot switches
  between them, and everything typed stays. A wrong password says "That password doesn't match this email." with Forgot
  password?; an email that already has an account says "This email already has an account." with Sign in instead, which
  switches to signing in with the email and password still typed. The fields' group turns red, and so does the label of
  the field at fault. ACCOUNT-2 holds: a failed attempt keeps the page, its mode and what's typed. The fields and the
  button stay above the keyboard, on an SE too: there the title moves into the row with ‹ while the keyboard is up. A tap
  outside the fields puts the keyboard away.
- **AUTH-5.** Forgot password? opens a sheet over the email page, "Reset your password", with the email
  already typed. Send link sends the reset email and says so ("Check your email"); one that fails keeps the email and
  says why. Closing the sheet leaves the email page as it was.

## Settings

- **SET-1.** Settings opens on a short first level (Majd, Nov 22 2026, the Settings audit's option B: "i feel like
  option B is way better and cleaner let's do that"): your account at the top (its picture, name and badge: ACCOUNT-4), then a row per page with what it is set to (Revision the schedule's amount, "10 pages a day", or "Smart
  Tracking on" with nothing memorized, Reminders "On · 3 prayers", Prayer
  its method and city, Mushaf and Recite the mushaf, Revo AI, Downloads and storage how much is on the phone,
  Appearance "Light · Indigo"), then Help and support, About and, for testers, Testing, and the version. Each row opens
  its own page with that group's rows and nothing else:
  - Account: its header and figures, Name and email (with Delete account at its foot), then Sign out (ACCOUNT-4);
  - Revision: Schedule first (Majd, Nov 25 2026: "as for the edit schedule i guess the most intuitive is to just put it
    in settings"), saying what Edit schedule's header says ("10 pages a day", "Every page comes round every 11 days";
    SCHED-7) and opening it, then Smart Tracking, Keep daily amount, Start day at fajr (always here, with prayer times or
    without), Memorized pages and Activity;
  - Reminders: Revision reminders (the revision reminders' switch, REMIND-1), Prayer notifications and the Friday
    Al-Kahf reminder;
  - Prayer (with prayer times): Prayer times, Calculation, Qibla and Next prayer on Home;
  - Mushaf and Recite: the mushaf and, with Recite, its settings;
  - Downloads and storage: Offline mushaf, Download over mobile data, Recordings, Back up recordings, Back up over
    mobile data and the speech model;
  - Appearance, Help and support, About and Testing: as their names say.

  Back from a page returns to the first level. A Settings section opened from elsewhere (Revo's card, Insights' "Turn on
  Smart Tracking") opens the page that holds it. No setting was removed or changed by the move; the rows look as they
  did (flat rows, the theme's colours).
- **SET-7.** A screen's title is whole when the bar has room for it: with only the back arrow in the bar, its sides take the
  arrow's width and no more, and the title stays centred. (Majd, Nov 29 2026, board 12 of the redesign audit: build. On an
  SE the bar read "Downloads and stor…" beside 84 empty points.)
- **SET-5.** (Everyone from 1.0.5, with on-device Recite; Revisely Dev's before) Settings → About → Licences opens the Quran Muaalem License in
  full, word for word, with no network: Revisely's recitation model is derived from Quran Muaalem's, and a copy of the
  model on the phone must carry the licence ("Every distribution of the Work or Derivative Works must reproduce this
  License in full", section 2.4). One quiet row and the licence's own text, nothing else (Majd, Nov 23 2026: "super
  subtle like a singular button that takes them to the page with the license"). The AI notice the licence asks for is
  unchanged: before the first take and from About, in English and always in Arabic, the app's only interface
  languages.
- **SET-6.** A settings row is whole on every phone and at every text size (Majd, Nov 29 2026, boards 3 and 14 of the
  redesign audit: build). A switch is level with its icon, however many lines the row has (on Revo's memory page, with its
  row). Keep daily amount says what it does in one short line. Names stop growing at 1.6 times the usual text, everything else at 1.4. Above 1.35 times, a
  row's value goes under its name, and pills too; a switch stays beside the name, with the explanation under both. On an
  iPhone SE at the largest text no name is cut or broken inside a word. Revo's memory switch is such a row. (Until then a switch sat up to 23 points above
  its icon, and at the largest text a row read "Rev / isio / n" beside "20 pa…".)
- **SET-9.** Time is something to turn on (Majd, Nov 30 2026: "i'm sure some people don't care about time so it should
  be treated as an optional feature", then "the default should be that the switch is turned off by default"). Settings → Revision → Count
  my time, off until it is turned on, kept with the account, so every phone does the same. Off, nothing counts by itself: a revision keeps its
  pages and no minutes but the timer's and its takes' (SESS-11), and a memorizing session (MEM-19) its pages, marks and no time, "Kept as worked on". The timer counts either
  way, for what they are doing (SESS-11, MEM-16; reading, as ever).
- **SET-8.** Mushaf and Recite says who hears a take once, in its footer ("Recordings are checked by software; nobody
  listens."). Spot tests' rows have icons like every other row's, their chosen pill is the accent's, and on an iPhone SE
  Where from's value is whole. (Majd, Nov 29 2026, the redesign audit's small fixes: build.)

## Tabs

- **TAB-1.** A sideways swipe never presses what is under the finger: a touch that has moved more than
  12 pt sideways opens nothing, whether or not it changed the tab. A press that comes without a touch
  (VoiceOver, TalkBack) always counts. (Nov 22 2026: on Android, a swipe from Read toward Home that the
  tab pager didn't take opened the surah under the finger, 4 swipes in about 100 on the emulator.)
- **TAB-2.** Activity is a tab of its own between Home and Read, for every account (Majd, Nov 23 2026: "i like the new
  style with the activity being its own tab, let's make that official"; he tried it in Revisely Dev first). The tab bar
  is Home, Activity (the pulse icon), Read, and a swipe moves between them in that order. Activity, with Insights inside
  it, starts its tab with no back arrow; what it opens (a day, See all, the reader) is pushed in its tab
  and Back comes back to it, and a press on the tab while it shows goes back to Activity and its top. On the calendar's
  days a sideways swipe steps the month or week; anywhere else on Activity it moves between tabs. Settings' "Activity",
  Revo's Activity and Insights buttons and a day's links from elsewhere (the timer, Recite, Revo's Day in review) open it
  in its tab.
- **TAB-3.** Coming back from any screen pushed over a tab shows the screen beneath exactly as it was, at once (Majd,
  Nov 26 2026: "whenever I click revise ahead and it takes me to the page and then swipe back, you can see that the
  formatting of the verse of the day gets thrown off ... this should never happen in any possible scenario"). Its
  layout never moves: the room it leaves at the bottom for the tab bar, the mini player and Revo's button is the room
  they take on that screen, whatever is in front of it. The tab bar, the mini player above it and Revo's button are
  there from the first moment the screen beneath shows: as the back swipe starts, fading in as it goes, or at once with
  Back. A back swipe let go halfway leaves the pushed screen as it was, without them. It holds for every screen that
  hides the tab bar (a session, today's or ahead, the reader, Edit schedule and a day's edit, Memorized, search, Listen
  back) and for every one that hides Revo's button (Settings and its pages). (Before: Home lost Revo's room while the
  pushed screen was in front, and the tab bar and Revo came back only after the swipe ended, so today's ayah jumped up.)
- **TAB-4.** Leaving Settings any way (its Back arrow, a back swipe, from a page of it, or from Edit schedule with changes)
  brings the tab beneath back with its tab bar and Revo's button where they belong (Majd, Dec 6 2026: "weird bug where my
  tabs disappear after leaving settings"). A screen with unsaved changes (Edit schedule, a day of it) refuses a back swipe
  itself and asks, so it never goes from the screen while the app still has it in front: Edit schedule did, and every swipe
  out of Settings after it left Home without its tab bar.
- **TAB-5.** Showing a tab again renders only what changed on it. Read coming back into view updates its recent pages and
  never renders the surah list again; Home coming back reads its history again, and when it is the same nothing that reads
  it (Revo, the account's journey) renders again (Dec 18 2026: Majd, on his Android phone, "it's still rly slow navigating around the
  app especially when i click and switch through the tabs"; each tap on Read rendered every surah row again, about half a
  second of the JavaScript thread on CI's Android emulator while the tabs slid, and each return to Home rebuilt Revo's context,
  about 190 ms more; `screens/read/ReadIndexScreen.tsx`, `lib/activityHistory.ts`).
- **HOME-1.** Home's top bar is the timer chip while a timer runs (on the left) and Settings (on the right), nothing else
  (Majd, Nov 23 2026: "i say we remove the qibla button/icon completely. that way opening the prayer sheet stays and the
  qibla is next to it on the sheet if users wanna use it and it also makes the home page way cleaner"). The Prayer sheet
  (Times | Qibla) opens from the next-prayer line on Home; the Qibla also opens from Settings → Prayer → Qibla and from
  the Qibla widget, on the sheet's Qibla.
- **HOME-3.** Where today starts on Home's Today post ends with "Change", which opens Jump to directly (Majd, Nov 25
  2026: "yes jump to should be option 3 the 'change' one"). There is no menu: Edit schedule is in Settings → Revision
  (SET-1). Once today is done the word goes, as the › did, and a tap on the line still opens Jump to. Today's page numbers,
  which only that menu showed ("pp. 542–551"), are gone from Home (Majd, Nov 26 2026: "yeah drop them"). (Before: a › that
  opened a menu of Jump to… and Edit schedule, under today's exact pages.) In Revisely Dev, where the ring is the button (HOME-15),
  "Change" is in Today, the sheet the ring opens, and the one line under the ring has none.
- **HOME-4.** Home is today: the next prayer, the Today post and, on Fridays, Al-Kahf. There is no
  "Today's journal" row and no "Recent sessions" (Majd, Nov 26 2026: "the todays journal honestly looks terrible on the
  home screen", and Recent sessions "literally takes up half the screen when its not even the main thing going on").
  Every past session is in Activity, a tap or two away: on its day's page, and in All activity's list and its search.
  From 1.0.5, in both apps, a finished day's session can't be reopened: Home has no button once today is done (HOME-16),
  and its day in Activity can only delete it (SESS-4; Majd, Dec 15 2026: "i just want what exists in my dev right now i like
  it like that"). Until then "Review session" opened today's session. (Before: a "Today's journal" row under Today, from
  Nov 23 2026, and the last three sessions with "See all".)
- **HOME-5.** Home has one solid button, the Today post's ("Start revision", "Continue revision",
  "Mark memorized pages"; "Review session" is an outline). Al-Kahf's "Read" is an outline like "Mark as read", and the
  catch-up's "Add to today" is the accent words ending a grey line under the Today post's button (CARRY-1), never a
  button of its own. A tap anywhere on that line adds the pages. From 1.0.5, where the ring is the button (HOME-15), that
  line is a row of Today, the same words, and Home's one button is the revision's.
- **HOME-6.** Home's background runs from the top to the tab bar as one piece, with no edge and no plain
  block under the posts (Majd, Nov 26 2026: "connect it to the top in a way with the rest of the theme/gradient so that it
  doesn't just look like one huge empty black rectangle", then "build a, b, and c and just have them as appearance options
  in settings but make C the default"). Settings → Appearance → Home background, kept on this phone: "Glow" (the top's
  glow carried down as a faint wash that eases out at the tab bar), "Two glows" (that, and a softer glow rising from the
  tab bar: the string lights' amber with the Ramadan theme, else the accent's) and "Glow and an ayah" (Glow, with today's
  ayah, HOME-7), the default. With the Ramadan theme the falling light falls the whole way down. The hairline under the
  Today post shows only when a post follows it (Al-Kahf). Grey text reads at 4.5:1 or more anywhere on the wash.
- **HOME-7.** "Glow and an ayah" shows one ayah at the foot of Home: one a day from a short list chosen
  for people who revise (the Qur'an and its remembrance, patience, ease, du'a; whole ayahs, none cut), in order, the
  same all day (the revision day) and the next the day after. It is one quiet line (Majd, Nov 27 2026: "one quiet line",
  once Home's ring left no room for more on an iPhone SE): the Arabic in the mushaf's script, small, with the pause marks
  the mushaf prints inside the ayah (Nov 30 2026: six of the thirty had theirs missing, 2:45, 2:153, 3:8, 13:28, 29:69
  and 50:16), a mark never starting a line apart from its word, then where it is, "Al-Qamar 54:17", with no translation. It sits under the posts, pushed to the foot of the screen when there is room
  and after them when there isn't, so it never covers them, at any text size, in either direction. A tap opens its page
  in the reader over Home with the ayah highlighted (holding it there gives its meaning), and back, the swipe or the
  button, comes back to Home (Majd, Nov 26 2026: "clicking on the verse of the day on the homepage takes me to the page
  which is correct, but then when I swipe out of the page, it should actually take me back to the homepage, not to the
  third tab"). The Read tab stays as it was. (Before: the page opened in the Read tab, and back went to its surah list.)
  (Before: Saheeh International's English under the Arabic once the surah was on the phone, then "Al-Qamar (54:17) ·
  Saheeh International".)
- **HOME-9.** Home never asks to mark memorized pages while any page is marked memorized. A day with no pages to
  revise (a rest day in the plan) reads "Rest day", then where the next revision day starts ("Tomorrow starts at
  Al-Kahf"), with "Revise ahead" as an outline that opens that day; with no next day, "Nothing is scheduled today." and
  no button. "Nothing to revise yet" and "Mark memorized pages" are for an account with nothing memorized (Majd, Nov 27
  2026, on a rest day of his plan: "telling me to mark memorized pages when i already have memorized pages marked?").
  (Before: any day with no pages showed the new account's words and button.)
- **HOME-10.** Home's today section is a ring (Majd, Nov 27 2026, his pick of the Home revision boards:
  "home direction C"). Under the name line (the picture, the streak and ?, as before), centred: a ring of today's pages,
  where today starts and the rest of the day in two short lines, the one button, and the catch-up or the next day as a
  quiet line. The ring holds today's count ("20 pages today") and fills as its pages are revised ("6 of 20 pages"); once
  today is done it is full in the done colour with a check, and the line under it reads "Done for today". On a rest day
  (HOME-9) it is dashed with "Rest", and with nothing memorized dashed with "Start here". The two lines are the Today
  post's (HOME-3, NAME-1) without the page count, which the ring holds: "Starts at Al-Mulk" over "to Al-Mursalat · Juz
  29 · Change" ("then Al-Fatihah" or "4 from yesterday first" on those days); once started "Continue at …", the page's
  first words and the day's juz; done, the surahs and juz it covered. "Change" ends the second line and opens Jump to,
  and a tap on the lines does too. The button is the post's (HOME-5), and "Add to today" and "Tomorrow starts at …" stay
  quiet lines under it (CARRY-1). The ring is a picture: VoiceOver reads the lines. (Before: the Today post's lines
  beside the picture, with its button under them.) From 1.0.5, in both apps, the ring is the button (HOME-15): "Change",
  "Add to today" and the next day's pages are in Today, the second line ends without "Change", and once today is done
  Home has no button, tomorrow's line in its place (HOME-16).
- **HOME-11.** Memorizing has no ring of its own, on Home or in Activity's day card: Your surahs' memorize card (SEAL-9) and its
  bar carry it (Majd, Dec 5 2026: "is it rly needed to have memorize have its own ring? there's already the progress bar on home in
  the memorize card right"). With a memorizing goal (MEM-17), Home's memorizing card says it, under the ring (HOME-16). Without a goal,
  hidden from Home, for a beginner's Home or with all 604 pages memorized, Home has none of it, the same each time, and nothing of
  memorizing is read for it.
  - The ring, its lines and its button are the revision's, unchanged. The card's words move at once when something is marked or
    unmarked, offline too.
  - With no surah chosen the card is "Memorizing", where they left off by its page (MEM-14), and today in words: "Today's goal: half a
    page", then "40% of today's goal" or "1 of 3 ayahs today", "Half a page today, done", or over it "1 page today, goal half a page",
    with no +; worked on and nothing marked, "Worked on today, nothing marked yet" (a goal in minutes says its minutes); a goal in
    minutes with something marked says what before the time, "1 ayah memorized · 0 of 20 minutes today" (Majd, Dec 4 2026: "i turned
    on the timer, waited a few seconds and marked the first ayah as memorized. the home ring didn't update"); on a day off, "Rest day
    for memorizing". From the third day with nothing marked it says "Where you left off", and nothing about the days between.
  - Its button is Memorize ("Pick up", coming back), which opens that page. There is no Timeline on Home: Memorization's page is in
    Activity (HOME-15).
  - ⋯ on Memorization's page has Hide from Home, and Show on Home once hidden; the goal is kept.
  - The revision streak, the widget and the reminders don't move with any of it.
  - (Until 1.0.5, Revisely Dev's Home had an inner ring for the goal and these words under the revision's lines, Memorize beside its
    button, and Timeline.)
- **HOME-12.** An account that has never had a memorizing goal (MEM-17) is offered one in Today, the sheet Home's ring opens
  (HOME-15): "Set a memorizing goal", with a × beside it. (Majd, Nov 30 2026, looking for memorizing in Dev: "i don't see any of the
  new memorization flow".) Home itself doesn't show it (HOME-16).
  - A tap on its words opens the goal's sheet over Home once Today has gone, and only then is anything of memorizing read. Closed
    without saving, Home and the offer are as they were. Once saved the offer is gone, and Home's card says the goal (HOME-11). It
    doesn't come back if the goal is taken away.
  - × takes it off for good, on every phone the account is on, at once and offline too; Today closes, and a bar on Home then says
    where a goal is set, with Undo, which puts the offer back only while nothing else was kept meanwhile (a goal set on another phone stays). Home is then
    exactly as it was. Dismissed, the offer on a day (MEM-17) isn't made either; a goal can still be set from Memorization's page,
    and shows on Home.
  - A beginner's Home and an account with all 604 pages memorized never have it.
  - (Until 1.0.5 it was a quiet line last under Home's ring.)

- **HOME-16.** Once today's revision is done, Home says what tomorrow holds, and memorizing lives in its card alone
  (Majd, Dec 7 2026: "that line confused me because i thought it was telling me what's coming for tmr but it's actually for my
  memorization goal -- the formatting is so bad and confusing. also i don't see an easy way for me to know what im gonna revise
  tomorrow -- do i rly just have to go to the edit schedule screen to see that?"). Where the ring is the button (HOME-15):
  - Under "Done for today", one line: "Tomorrow · Yusuf, 14th page · 10 pages", where tomorrow's pages start and how many there are,
    from tomorrow's own schedule; "· 3 pages left" when some were revised ahead; "Tomorrow · rest day" when the plan has none
    tomorrow; "Tomorrow · revised ahead" when all were. It always starts with "Tomorrow", and a tap on it opens Today. Nothing is
    there before today's revision is done, or with nothing memorized; a beginner's Home keeps its own line.
  - Nothing of memorizing is under the ring: no goal line and no Memorize. The memorizing card holds it: the surah, how far along and
    Continue, and under its bar today's goal in a few words, "Today's goal: 20 minutes" before anything is done (never "20 minutes
    today", which read as what was done), then as it goes ("5 of 20 minutes today", "20 minutes today, done", a rest day, a break).
    Never the days in a row (Majd, Dec 7 2026: "isn't that essentially just my streak? we don't need to represent streaks in sentence
    format and take up so much clutter and space"); Home's header has the streak. On a break its button is "I'm back" and ends it. With no surah chosen the same card stands for the goal:
    "Memorizing", where it left off, the goal's line and Memorize, with Choose a surah under it.
  - Nor is any of it in Today, the sheet the ring opens (Majd, Dec 7 2026: "is the whole memorized stuff even needed on that pop up?
    it's redundant since we already show it on home"): no goal's place, no goal's line, no Memorize and no memorizing card. Today
    keeps the revision with Change, the catch-up, tomorrow's pages, and the goal's offer while there is no goal (HOME-12), which Home
    doesn't show.
- **HOME-17.** Home's memorizing card, its versions (Majd, Dec 7 2026: "the memorized card we show on home doesn't fit
  the revisely aesthetic it's kinda displaced like just a random gray box with info in it -- let's get different subtle yet aesthetic
  ideas going for me to test in testing settings"). Settings › Testing › "Memorizing on Home" lists Original (HOME-16's card) and three
  versions, the one picked ticked and kept on this phone. With none picked Revisely Dev shows Gold thread (Majd, Dec 7 2026, asked
  "should Gold thread become the default?": "yes"); a pick kept before then is dropped, so every Dev phone shows it. The store app
  shows Gold thread from 1.0.5, with no picker (lib/release/devFeatures, picks), and Original before. Each version says what
  Original says (the surah, how far along, today's goal, Continue or "I'm back") with no background or frame of its own; its words
  open Your surahs, Continue the memorizing page:
  - Quiet line: the words centred as Home's lines are, a short hairline of gold for how far, the goal's line, Continue as a link.
  - Gold thread: the surah's name in Arabic in gold over its name, a thin thread across with a gold bead where he is, then how far
    and the goal's line, with Continue as a link at the end.
  - Small ring: how far as a little gold ring, the name, pages and goal's line beside it, Continue outlined in the accent (under
    them at large text).
- **HOME-15.** Home's ring is the button (Majd, Dec 2 2026, of a calmer Home: "the hadith on the home page is causing
  too much clutter now … 6 likes of content now is too much clutter and buttons in ur face on home"; then "we should def explore using the
  ring itself as a button but it being clear that it's clickable", "what's even the point of having timeline as a button on home", and
  "“Today ›” inside the ring: Chosen"; `~/Documents/revisely-today-mocks/home-declutter-dec2/a2.html`). "Today ›" stands in the ring
  under its figure, and a tap on the ring opens Today: the revision's pages and where they start (Change opens Jump to, HOME-3), the
  catch-up with Add to today (HOME-5), the next day's pages ahead, and the goal's offer (HOME-12); each acts once the sheet has gone
  (until Dec 7 2026 it also had the goal's place with Memorize and the memorizing card: HOME-16). VoiceOver has the ring as a
  button, "Today: <the lines>", "Opens today". Under the ring are one title, one line and one button: the revision's button while it
  isn't done; done, tomorrow's line and no button (HOME-16; until Dec 7 2026 the goal's place was the line, with Memorize), but
  for "Continue revision" while pages added to today from earlier days are left to revise (SESS-6, SESS-7: revising them
  restores yesterday until today ends; without it nothing on Home started them). A
  beginner's line stays under it. There is no Timeline and no hadith on Home (Timeline is on the memorizing page and in Activity, Memorization); the verse of the day stays at the
  foot, clear of Revo's button.
- **HOME-14.** The hadith on small, steady deeds: in the memorizing goal's sheet, under its days, and on the end card of a
  revision that is done; never on Home (HOME-15; until 1.0.5 the store app's ring, a picture, had it last under the ring with
  memorizing on Home). (Majd, Nov 30 2026: "The hadith on small, steady deeds", chosen, and "shouldn't we just put the original
  hadith from bukhari or muslim … english translation for english and original arabic for arabic phones".) Its words are Majd's, and
  no one else changes them: in English "The acts most pleasing to Allah are those which are done continuously, even if they are
  small." over "Sahih Muslim 783", in Arabic أَحَبُّ الْأَعْمَالِ إِلَى اللَّهِ تَعَالَى أَدْوَمُهَا وَإِنْ قَلَّ over صحيح مسلم ٧٨٣, with
  no translator's name (Dec 1: "don't need the translators name we can just say the sahih muslim reference"). It is whole at any
  text size: it wraps, and is never cut, shrunk or held to a size. The Arabic is in the app's Arabic font with the room an ayah has
  (WORD-3), but it is no ayah: it has none of the mushaf's signs, and a tap does nothing. VoiceOver reads it and its reference as
  one, in its own language.
- **TAB-6.** A read that comes back the same costs nothing. Home and Activity read their data again each time they come
  into view (ACT-15, ACT-27), and when an answer holds what the screen already has, the screen keeps its copy: nothing is
  drawn or built again (Activity's items, its year of memorizing, the timed readings, the daily log, the recordings;
  Home's memorizing today and Al-Kahf's readings), and nothing is written to the phone's storage (Activity's kept copy,
  ACT-36, and today's memorizing). An answer that differs in anything shows at once and is kept, as before. (Majd's
  Android phone, Dec 18 2026: "it's still rly slow navigating around the app especially when i click and switch through
  the tabs". Each return to Activity built and drew its rows again and wrote a year of items four times, with nothing
  changed.)
  The same holds for the first answer of a launch, when the Activity tab is on screen from the phone's kept copy
  (ACT-36): a server answer with the same items leaves the tab as drawn, not one render (until Dec 19 2026 it built the
  whole tab a second time).
- **TAB-7.** Activity's first visit builds only what it shows. The calendar view's items and days, which came before
  Activity's sections, are built only for an account without the sections (none signed in), and each page's surahs are found
  once, each caller getting its own copy. Coverage's shelf works out each page's recency once, for its pages and both of its
  views (it was three times). (Dec 18 2026, the same report as TAB-5: every first tap of Activity built all of
  the old view's items and days and showed none, about half a second of the JavaScript thread on CI's Android emulator with
  305 pages of history; `screens/activity/ActivityScreen.tsx`, `lib/quranData.ts`, `lib/shelf/books.ts`.)
- **TAB-8.** A day's prayer times at a place are worked out once and kept: the same place, day, settings and phone
  zone give the kept times (exactly the worked-out ones), and any of them changing gives its own. Every render that
  shows a prayer or needs the day's Fajr (the revision day, the streak, Revo's context, the Prayer sheet) asked for
  three days of the sun's sums again. A caller gets its own dates, so moving one changes nobody else's.
- **TAB-9.** Opening a day or a juz builds only what it shows. Revo's context (the day's snapshot, the patterns, the
  gaps) is built by Revo's own screens, and by a screen that only hands Revo something (Home's host, a juz's sheet)
  when Revo is asked, never as that screen opens or the account changes. And the 60 days of the schedule behind a
  day's "In your revision from Thursday" are worked out once for the account, its pages and the day, however often the
  day renders. (On CI's Android emulator the Juz sheet's opening built the context for 150 ms, and a day with pages
  memorized today spent 45 to 100 ms on the schedule at each of its renders.)
- **TAB-10.** (Revisely Dev) A few taps are felt, lightly, and only these (a user report, Dec 30 2026: "make the ui more
  satisfying to use ... even clicking certain things throughout the menu"): a tab in the tab bar other than the one shown
  (as a swipe to it), Home's main button, the eye that hides and shows the page, and play and pause in the reader's
  player. Rows, links and fields never are. A tap whose outcome is felt already (a value picked, something saved, a day
  completed) is felt once, by its outcome. Recite's mic has its own (RECITE-53). iOS's System Haptics turns them all off;
  while Recite listens an iPhone feels none of them.

## Sheets and updates

- **HOME-8.** On a cold start, Home's first frame draws what the phone already knows, without waiting for Firebase Auth
  to check the saved sign-in or for the server: the account's picture (its photo, kept on the phone with its link, or the
  first letter), the latest badge on it (ACCOUNT-7, from the pages revised last worked out here), Friday's Al-Kahf card
  (read or not, as last known here for this Friday) and today's ayah (HOME-7). Each is then refreshed
  quietly from the account and the server: a new photo replaces the old only once it is on the phone, never with a blank
  or the letter in between; a photo removed elsewhere goes; a card known here for this Friday changes only if the server
  says otherwise. Before anything is known here (a first start, another Friday), they wait as before (KAHF-2: no prompt
  that flips to Done).
- **SHEET-1.** One sheet at a time: a sheet asked to open while another is open, or still closing,
  opens once that one has gone (a sheet opened from inside another opens over it). So whatever opens
  a sheet (the user, an update, Revo's "Open Jump to"), the screen under it takes taps again once the
  sheets have gone. (Nov 9 2026: "A new update is ready" opened by itself over the Today menu; iOS
  refused it, and Home took no taps, only the swipe to Read, until the app restarted.)
  A sheet closed together with a sheet opened inside it (or while that one is still going) goes once that one has gone, so
  the screen pushed as they close takes taps. (Dec 17 2026, Majd: from the prayer sheet, Isha's sheet, then Voice, and the
  Voice screen froze until a restart. Voice closed both in one go; iOS, asked to dismiss the prayer sheet while it presented
  Isha's, dismissed only Isha's and left the prayer sheet's empty modal over the screen.)
- **SHEET-2.** With the keyboard up, a sheet with a text field fits above the keyboard and under the status bar, so
  its header (Cancel, Add, Save) stays on screen and takes taps; its content shrinks instead, and a long note scrolls
  inside its field. (Nov 26 2026: in the Note sheet, a long note put Cancel and Add under the clock, where no tap
  reached them.)
  It sits on the keys: its colour runs on down behind the keyboard, with no room kept for the home indicator, and a number
  pad has no return key, so nothing of the screen shows between the sheet and the keys and no Done floats over the page.
  (Majd, Dec 7 2026, of the Timer sheet: "clicking notes opens up some weird ui bug". Given a return key, React Native
  put its own bar with a Done above the number pad, and iOS 26 drew it see-through.)
  It always finishes opening: the keyboard coming up as the sheet slides in never leaves it at the start of its slide, under
  the keys, with the screen dimmed and nothing to tap. (Dec 16 2026, 1.0.5's iOS E2E, two runs in a row: the Note sheet's
  second opening stayed out of sight under the keyboard, its typed note and Add with it. Its first test, #1466's, pinned
  the slide's node being made once, which was not the cause: 1 run in 8 still failed. E2E logs showed the keyboard's
  resize landing after the native slide ended and before JS heard so, putting the view back at the slide's start; a
  sheet with a text field now slides on the JS thread, 5 failed runs in 24 before and none in 24 after in that state.)
- **SHEET-3.** Everything on a sheet can be reached, on an iPhone SE and at the largest text. The prayer sheet's times, and
  its Qibla, scroll above Done, with Calculation at their end; on every phone they sit 16 points from the sheet's edge,
  as on board A3. Jump to's note stops growing at 1.4 times the usual text, and its list gives way, so the tabs, some of
  the list and the button always show. What a sheet keeps at its foot (Done, Cancel, its own buttons and their lines)
  stops growing too, at 1.4 times (the surah pickers' own line at 1.6), so it never takes the room of what the sheet
  holds; Revo's opt-in's foot as well. (Majd, Nov 29 2026, boards 10 and 13 of the redesign audit: build. Until then, on
  an SE, Calculation lay under Done where no tap reached it, and at the largest text Jump to's note filled the sheet and
  Done was a seventh of the screen.)
  A prayer's reminder sheet scrolls above Done, to Silent and the athan's voice. A session's Pages sheet has its count on
  a line over Mark all revised above 1.35 times the usual text, both stopping at 1.4, so its pages always show under them.
  A revision timer's sheet and a timed reading's scroll above the keyboard, the timer's lines stopping at 1.4, so Delete
  and Done stay in reach (Dec 7 2026: on an SE at the largest text, "Delete this timer" lay under the number pad).
  The Memorized picker's note that a page isn't downloaded stops growing at 1.3, and what is under its header gives way, so
  its bar clears the sheet's foot and its list keeps its room (Nov 30 2026: at the largest text on an SE the note took the
  whole list and the bar was cut).
  (Nov 29 2026: at the largest text Silent lay under Done, and on an SE the count stood a letter a line and no page showed.)
  A menu's rows stop growing at 1.4 times, as TEXT-1 has it for menu rows: every ⋯ menu (`v2/ActionSheet`), its second lines and
  section heads, the held menu's actions and label (what is held, a note's words, still grows), and the prayer reminder's and the
  tafsir books' choices. So a menu of four rows is whole on an SE at the largest text, without a scroll (Dec 9 2026: it showed two
  rows of four).
- **SHEET-4.** A list under a search box in a sheet takes the first tap while the keyboard is up, and the sheet sits above the
  keyboard so what the search finds stays in sight. What the list holds (its rows, the find sheet's juz and extras, its Clear) is
  pressed through Gesture Handler (v2/PickTap). With React Native's press, the first tap got the touch and never pressed: the
  keyboard went away and only a second tap picked it (the iOS E2E app log, Dec 7 2026, in Answer first's sheet and the find sheet,
  whose lists shrink as you type). Your surahs' Edit rises above the keyboard: without it, the narrowed list shrank the sheet
  behind the keyboard. Revised elsewhere's, the translations' and Revo's lists already took the first tap.
- **SHEET-5.** A sheet never opened costs nothing: `v2/Sheet` makes its insides (the modal's turn, the drag gesture, its
  animated values and styles) the first time it is shown, and keeps them from then on, so it opens, closes, waits its
  turn (SHEET-1) and opens again exactly as before. A screen holds a sheet for everything it can open (Settings about
  twenty on every page), and until Dec 19 2026 made them all each time it was pushed.
- **TEXT-1.** A name and its value are both read, at every text size: in Audio Options, Edit schedule (its days and its Daily
  amount sheet) and a day of it, Calculation, a day in Activity, All activity (and Home's Recent sessions, the same rows) and Last
  revised. The text there stops growing at
  1.4 times, as headers and menu rows do. A value goes under its name where both don't fit; above 1.35 times the usual text (as
  Settings' rows, SET-6) a row's value is a grey line under its name, an entry's time is under its words, and a name, a day's
  sub-line and a schedule day's line wrap rather than being cut. A control (− +) stays beside its name, which wraps; pills
  are then as wide as their words, on the lines they need; and All activity's search keeps its words in its field. A note in
  All activity is still an excerpt: one line, three at large text. (Majd's pick of the redesign audit's board 16, Nov 29 2026: an SE at
  the largest text said "Rec… Al-H…", "D… 20 pa…" and "R… 18 of 20".) Everywhere, a text that shrinks to fit is drawn at its size
  when it fits. (Until Nov 30 2026, on an iPhone of three pixels a point, at some places on a screen it was drawn at 4 points,
  at the normal text size too: Gaps' "2 days" on a Pro Max.)
- **UPD-1.** "A new update is ready" opens by itself once an update has downloaded, on a tab's main
  screen, 1.2 s after nothing is going on: never during a session, a recording, a recitation or a
  timer, nor while another sheet is open (it waits until that one has gone, then the delay again).
  Later puts it off until the next cold start.

## Sharing Revisely and reporting a problem

- **SET-2.** Settings → Help and support → Share Revisely opens the phone's share sheet with one short sentence about
  Revisely and the link revisely.app, each once: on an iPhone the link goes apart from the words (Messages and
  WhatsApp draw the site's preview under them); on Android it ends the text. The sentence claims only what
  every account has. (Nov 22 2026: the link was in the words and shared again beside them.)
- **SET-3.** Settings → Help and support → Report a problem opens the app's own form, in the app's design, light or
  dark: "Report a problem" between Cancel and Send, one line saying what goes with it, and the field. Send
  needs words; it sends them to us with the app's version, never a name or an email, closes the form and says
  "Your report was sent." Cancel, or closing the sheet, sends nothing and keeps nothing. Offline, the report
  waits on the phone and goes when it can. (Majd, Nov 22 2026: Sentry's white form with its logo was
  "terrible ui".)
- **SET-4.** "Add a screenshot" puts the form away and shows a small bar, "Capture this screen" and ✕, over
  whatever screen is in front, so the user can go to the screen with the problem first. Capture takes the
  picture without the bar in it and brings the form back with the words still there and "Screenshot added ·
  Remove"; ✕ brings it back without one. A capture that fails says so in the form, and the report can still
  be sent. The picture goes only with a report that is sent.

## Links

- **LINK-1.** A link to a web page opens in the app's own browser: the privacy policy and the terms
  (Settings), Revo's "How your data is used", the credits under a translation and the Arabic, and the
  support program's page. If that browser can't open it, the phone's browser does; if neither can,
  the page's address shows with Copy. Contact support does the same with the email address when no
  email app opens. A tap on a link never does nothing. (Nov 18 2026: App Review's iPhone couldn't
  hand links to Safari, and "How your data is used" and Privacy Policy did nothing when tapped.)

## Recitation

- **AUDIO-1.** On Android, a recitation that stops leaves no notification behind: ■ or ✕ in the app,
  the end of its range, and the app swiped away from recents (whose screens then stop it). A
  notification left by an earlier run goes when the app starts. Stopping never makes Android close
  the app.
- **AUDIO-2.** On Android, Pause and ▶ on the recitation's notification work with the app away;
  paused, the notification stays, and the app shows what was pressed. From 1.0.4 it also has
  previous and next, which move a verse back or on as the lock screen's do on iOS.
- **AUDIO-3.** On Android (1.0.4 on), the notification of a paused recitation can be put away: "Hide"
  on the system's media control, or a swipe a minute after the pause (Android 12 and earlier). The
  recitation stays paused where it was, and ▶ in the app goes on from there and shows the
  notification again.
- **AUDIO-4.** When the day's recordings or Listen back go away (another day picked, the screen
  closed) while a recording plays, it stops and its player is freed: nothing plays on with nothing
  on screen to stop it.

## The reader

- **READ-1.** The reader opens on the page it was opened for (a surah or juz from the Read tab, a search
  result, Jump to, a day's or a session's page): its first frame is that page, never page 1 first. Before
  Nov 15 2026 it began at Al-Fatihah and moved to the page a moment later (Majd, on Revisely Dev: "the first
  thing that pops up is Surah Fatiha, and then after like a half second or so, it jumps to the surah").
- **READ-2.** A similar ayah opened from Recite (a mark's or past word's "Similar phrases", or the summary's "You
  continued with …") opens in a reader of its own over the one you were in, that ayah highlighted. Back, the
  button or the swipe, returns to the page you left, as you left it. Before Nov 21 2026 the reader turned to it in
  place, so Back left the reader and lost where you were (Majd: "going back should take me back to that exact page i
  was on").
- **READ-3.** The player's ▶ (❚❚ while it plays) and the mic beside it are filled in the same colour with the same glyph
  colour, in light and dark, with every accent, in the reader and a session. Before Nov 29 2026 ▶ took the accent's text
  colour, which is lighter in dark: Play lavender with a black glyph beside an indigo mic with a white one (Majd's #928
  pick draws both the same).
- **READ-4.** The Read list's rows are whole at every text size (Majd, Nov 29 2026, board 15 of the redesign audit: build).
  A surah's Arabic name has its own side: one line, as wide as it is, nothing under it. Names stop growing at 1.6 times
  the usual text, what's under them at 1.4, the Arabic at 1.3, so on an iPhone SE at the largest text every surah's name
  is whole on one line, and "page 50" is never split. (Until then, at that size, الفاتحة lost its last letter to a second
  line and English names read "Al-F…".)
- **READ-5.** The reader's and a session's controls fit their bar, on every phone and at every text size, whatever plays, records
  or times (Majd, Dec 4 2026: "bottom right timer gets messed up when u listen to a reciter or even pause it": on his Pro Max a
  reciter playing, Recite's eye and mic and the timer pushed the timer off the bar's end, "0:0"). What comes after the player (the
  mic, Recite's eye, a paused recording, the timer) is never cut or squeezed: the player gives way, one step at a time, the first
  that fits. Playing or paused: previous and next go (as they always did with a timer or a recording on all but the largest
  phones), then the room either side of ❚❚, then the speed chip (speed is in Audio Options), then stop (❚❚ stops the sound).
  Failed: its words go (Retry stays), then stop. Nothing playing: the reciter's name goes when only a few letters of it would
  show (the reciter is in Audio Options). With room, nothing folds.
- **READ-6.** Nothing drawn over a mushaf page covers a word of the Qur'an or leaves the screen (Majd, Dec 7 2026: "found another
  bug on the mushaf where the text gets cut off -- please ensure this can never happen anywhere again": on page 284 "You stopped
  here" ran off the screen's edge, over وَمَنْ أَرَادَ and the end of the line above). Lines sit a few points apart and the margins are
  4–20 pt, so nothing with words in it fits on a page: a mark there is a thin bar in the margin beside its line, on the line's start
  (the right) or, where that margin is too narrow, its end, a point clear of every word and inside the page, which always fits the
  screen (lib/pageRoom). It holds on every line of every page of both prints, from an SE's smallest page to an iPad's, at any text
  size (a mark has no text).
  - Placed so: "You stopped here" on the memorizing page (MEM-16) and where they left off in the Memorized picker (MEM-8), each
    with its words for VoiceOver; the picker's lines; the next ayah on Surah as hero's page and on "The page you're on" (MEM-22).
  - A word's own colour is drawn on it by design: the reader's highlight, Recite's washes, band, word box, covers and veils, a page's
    faded and gold ayahs. A line under a word goes behind its ink.
  - What opens over a page at a touch stays inside the screen and off what it is about: the verse menu, a mark's card (RECITE-37).
    The reader's own controls sit in rooms kept above and below the page.
  - A new file that draws on a page is listed in `src/lib/__tests__/pageRoom.test.ts` with what it draws; a mark goes through
    lib/pageRoom.
- **REC-1.** A sitting in the reader: ending the timer while a recording runs, or is paused,
  ends both. The recording is saved first, then the timed sitting. One note says what was saved, by
  surah and page, and opens its day: "Saved to today: Al-Mulk, first 2 pages, 41 min · Undo · View". Its
  Undo takes back the sitting and the recording that ended with it, as the day's Delete session does; the
  recording uploads only once the note has gone, so an undone one never leaves the phone. It takes the
  place of the "Session saved" alert and the "Recording saved" note. The sitting is named by the pages
  it held, each on screen a minute or more (time paused doesn't count); a page only glanced at isn't
  named. Stopping only the recording leaves the timer running.
- **REC-2.** A sitting in the reader is saved with the pages it held, so the Day's Read block
  counts them and names the sitting by them ("2 pages · Al-Mulk, first 2 pages", the row "Al-Mulk, first 2 pages").
  Pages marked revised while it ran come first, and the pages can still be edited. A sitting with no
  pages known reads "Timed in Read".
- **REC-3.** On today or yesterday in Activity, a sitting from the reader with nothing left to
  memorize on its pages, that held pages of the day's revision not revised yet, offers Add to revised:
  "At-Taghabun is the 2 pages left of today's revision" ("… is 2 of the 4 pages left …" when it held
  some of them). Add logs exactly those pages for that day by hand, as Revised elsewhere does: they show
  in the Revised block at once (ACT-13), carry no strength or minutes, and go from its menu (ACT-14).
  A sitting offers one thing: pages not memorized come first (MEM-5). Pages not scheduled that day,
  already revised, or on an older day were reading, and offer nothing.
- **REC-4.** A recording in a day has under its bubble the place it covers, named page first as every place is ("Yusuf,
  3rd to 12th page"; in a day's block, the time it was made on its right), and with two or more pages a chip for each
  page: one a page however often it was turned back to, in page order, named page first ("3rd page", or "Yusuf, 12th
  page" when its pages are in more than one surah). A tap on a chip plays from that page's longest time on screen in
  one go (the earlier of two as long), and the page playing is its chip, filled. A page never on screen 5 seconds in one
  go was turned past: it has no chip and isn't in the place, unless every page was. (Majd, Dec 7 2026, of sixteen chips,
  "Yusuf 31, Yusuf 38, Yusuf 44, Yusuf 38…", one for each turn of the page, that read as repeating page numbers: "there
  should never be more than one page listed obviously", then "keep the chips because they're useful to easily jump to a
  specific page of ur recording ... and instead fix the turning pages back and forth bug".) A recording with no pages
  shows its time alone. Its bars move in it too (a tap or a drag), and Listen back (its hold menu) plays it over its
  pages.

## Gaps and Last revised

Activity → Insights for every account, from the mistake detection release (`gapsInsightsEnabled`); Revo's main guide
has them.

- **ACT-28.** Insights' Gaps (the two tabs', the store app's before 1.0.5; the one tab has no Gaps section: what it was for is Coverage's
  page, the shelf, ACT-60, and Revo is still told its figures, below), after Consistency, says how long the user goes without revising. A revision day is a
  revision day (DAY-2, DAY-9) with at least one page revised: a session, pages revised ahead (on the day they were
  done) or pages logged as revised elsewhere; reading and memorizing don't count. A gap is 2 days or more in a row
  without a revision day, counted as the calendar shows them (Monday, then Thursday, is a 2-day gap: Tuesday and
  Wednesday); one day missed is not a gap. The gap still open counts the days since the last revision, today included
  ("6 days so far", as the figure says "6 days since your last revision"), once 2 whole days have gone by. (Majd, Nov
  20 2026, on a day-old account: "there's just a dot on that graph and literally it makes no sense … There has to be a
  better way to represent this.") Lengths under 2 weeks are days; from 2 weeks they are said as a person says them,
  weeks ("over 3 weeks"), from 6 weeks months ("about 2 months"), from a year years, and Days at the section's top
  right (shown only when something reads differently) switches every length to exact days, kept on the phone. (Majd,
  Nov 16 2026: "saying 25 days gap is kinda pointless … but 'days' specifically should always be an option".) Its
  figure is how long since the last revision: under 2 weeks a number ("6 days since your last revision", red from 3
  days); from 2 weeks words and the date, never red ("Over 3 weeks since your last revision, on 24 Oct"); the pages'
  own last revised dates when no item reaches that far back. Revised today: "Today, you revised", "you revised, after a
  5-day gap" when it ended a gap, "you're back, after over 3 weeks" after 2 weeks or more. It opens the day of the last
  revision. Under it one line: how many gaps the range had (ACT-22; never before the account's first day, and named by
  it then: "1 gap since 19 November"), and the usual rhythm, the median step between revision days in the range, from
  two steps ("3 gaps in 30 days · you usually revise every 1–2 days"); with no gap, "No gaps in 30 days", or "No gaps
  yet" while the range has one revision day. Then the gaps themselves, the one still open first, then the latest first,
  three until "Show all 5 gaps": each its length ("5 days", "6 days so far", "60+ days" when it began before the days
  read) and its days ("29 Oct – 2 Nov", "14 Nov – today", "until 2 Nov"), over a bar as long against its track as the
  gap is against the range's longest, red (grey for the one still open from 2 weeks: someone coming back is welcomed,
  not alarmed). With no gap nothing is drawn. A tap on a gap opens Overview, at its top, with the gap marked on the
  calendar: a band in the red's quiet fill behind its days without a revision (an open gap: to today), drawn in from
  its first day to its last with a red edge that then settles (with Reduce Motion it fades in whole), and "Gap, 29 Oct
  – 2 Nov · 5 days" above the grid, said once for VoiceOver. Month opens at the month holding most of it, Week at the week
  it begins in; the band is flat where it carries on into the next week or month, and the arrows or a swipe follow it
  there. It fades at the first touch on the calendar (a day picked, Today, Week | Month) and is gone after leaving
  Overview. (Majd, Nov 16 2026: "it should take them to the overview tab with some 'animation' or visual que showing
  the user their gap on the calendar itself… we'd just have to keep in mind the fact the user could have the week view
  open instead of month.") Under the gaps, the full revision against the plan as it is now, read forwards from today
  (nothing records what an older plan scheduled): a page's spacing is the days between its next two slots (days off,
  custom plans, juz mode and carried pages included), it is due its spacing after its last revision (never revised:
  after the day it was memorized), and it is late when its next slot comes after that. "Full revision pushed back 5
  days · 18 pages from your gaps come round by 13 Nov instead of 8 Nov. Your plan goes round every 5 days." (the days within which it brings every page it holds round: the longest of its pages'
  spacings. The usual one until Nov 29 2026: 305 pages at 20 a day read "Every page comes round within 15 days", and all 305 came
  round in 16.) runs from
  the latest due day of a late page to the latest day one comes round ("from your gaps" when every late page was due
  before today; a catch-up that slid the plan back says only "come round"); none late, after a gap in the range: "Full
  revision on schedule"; none late and no gap: no line. A plan changed mid-cycle is judged by the new plan; pages it
  doesn't hold are left out. Nothing revised on record: no section. Recency only, the same with Smart Tracking on or
  off (ACT-19). Revo is told the same figures over the last 30 days with each question (how long since the last
  revision, how many gaps and the longest in days without revising, the usual rhythm, the full revision), and when each
  memorized surah was last revised (ACT-30), from the items Home read and only once they have loaded; any app whose
  account has Gaps sends them. (Majd, Nov 16 2026: "some metric in insights that give the user an idea on their 'gaps'
  between session"; mocks insights-gaps.)

- **ACT-30.** Last revised says when each memorized surah, juz, hizb or page was last revised. It opens from Gaps'
  "When did I last revise…?" at the section's end and from its full revision line (ACT-28), which opens it longest
  waiting first for that visit; in Revisely Dev from the list button on Coverage's page, by juz, longest waiting first for
  that visit (ACT-60). Three chips at its top choose what it shows (Majd, Nov 16 2026: "showing recents with
  either surah/juz/hizb/page depending on what makes the most sense for each user then there should be a filter and
  sort options like by date"):
  - the unit ("Surahs", "Juz", "Hizbs", "Pages"). Until the user picks one, it is the one that suits the account
    ("Suggested for you" in its sheet): Juz on the juz plan or with 200 pages or more memorized, Page while every
    memorized page is in one surah, Surah otherwise;
  - the sort: "Recent first" (the latest revised at the top, never revised last), "Longest waiting first", or
    "Mushaf order";
  - the filter, All at each visit: "Revised this week" (the last 7 days), "2 weeks or more" (waiting 14 days or more
    since the last revision, or since it was memorized when never revised) or "Not revised yet". It is filled in ink
    while on. A surah, juz or hizb shows when one of its memorized pages passes, lists only those, and says how many
    of its pages they are ("6 of 20 pages"). A line under the chips counts the rows ("5 surahs", "3 of 15 juz"); when
    nothing passes, "Nothing here with this filter" and Show all.

  The unit and sort picked are kept on the phone for the account. A surah, juz or hizb is as recent as its least
  recently revised page shown (a page shared by two surahs is under both) and says that page's date and how long ago
  ("24 Oct · 22 days ago", "14 Nov · yesterday", "Today"). A tap opens it to those pages, in the same order, drawn as
  part of it (Majd: "it's hard to tell which card falls under what when a user opens up a surah"): no disc, indented
  to its name, the thread line from its disc running down through them, one line each with how long ago ("6 days
  ago"; a surah's pages named by which of its pages, "1st page · p. 2"), and no separator until the group ends. In
  Pages, each page is one line with its date. A page opens the reader there. A page never revised waits from the day
  it was memorized: "Not revised yet" for its first 30 days, "Never revised" after (ACT-25). Recency only, the same
  with Smart Tracking on or off (ACT-19). (Majd, Nov 16 2026: "being able to click on a page or surah or juz or hizb
  and seeing the last time u revised it".)

## Recite

The reader's mic follows the reciter on the page and, with Mark mistakes, marks their mistakes as they recite (Majd,
Nov 11–16 2026). A revision session has the same mic (Nov 17 2026). The checking runs on Revisely's checker (Cloud Run); these rules are what the app shows of what it says.

- **RECITE-1.** A take starts anywhere on the page, or anywhere in the Qur'an. Until the checker has found where the
  reciter is, the take shows nothing of them: no band on the line, no box on a word ("Listening…"). The first place
  found is where the take started, and nothing before it is ever marked skipped, during the take or in its summary.
  Turning the page by hand during a take looks for the reciter on that page, keeping what was already decided. It
  always finds them (Majd, Nov 20 2026: "it should always find where i am there's no exception"; there is no "can't find
  you" message): past the isti'adha, the basmala and anything else said before the start, at a surah's opening as soon
  as its first word is heard, and mid-ayah. Found a word or a few into an ayah, the take starts at that ayah's first word
  when those words were said just before (Majd, Nov 20 2026: they count), and never takes in a word that wasn't said.
  Only while what was said reads the same in two places on the page (a refrain)
  does it wait, for the words that part them. A take whose start is never found (no recitation in it) ends with
  nothing: no summary, no score, and nothing kept. Before it is sure (protocol 9), the checker's guess at where the
  reciter is shows as the cursor on the page shown, moving with them and corrected as words come; never on a hidden
  page, never turning the page, never a start or a mark, and "Listening…" stays until it is sure. The checker is woken when the app comes to the front (at most every
  10 minutes) and when the reader opens, so a take begun soon after doesn't wait for it to start. A microphone that is
  refused or can't start says so ("Microphone
  access is off" with Open Settings, or "Couldn't start the microphone"), never nothing (Majd's Android store build,
  Nov 22 2026: a tap did nothing).
- **RECITE-2.** With Mark mistakes, a take marks two tiers (Majd, Nov 22 2026: "saying a wrong haraka or letter IS a
  word mistake"). Mistakes: a word said wrong, skipped or added, a wrong haraka and a wrong letter, each named for what
  it is ("Wrong word", "Wrong haraka", "Wrong letter") and counted as a mistake, on its card, in the bar, in the
  summary's line ("1 wrong haraka, 1 wrong letter") and in the score, never called a slip. A word added before a word
  the reciter didn't know shows on that next word, the one they were reaching for, as "Hesitated here" ("Something else
  was said before this word."; "1 hesitation" in the summary): on the page, in the bar, on its card, in the summary, in
  Recite's memory and Insights, past takes too, and counted as a mistake as before (Majd, Nov 25 2026: "extra word marks
  which is essentially when the user doesn't know what the next word is should be put on the next word not on the word
  before the stumble because the word before the stumble was said right"). One said after the end, or at a surah's end,
  stays an extra word on the word before it. What Not a mistake sends back is the checker's own mark. With Strict, tajweed notes,
  labelled Beta wherever they show (Strict in Settings, a note's title, the summary's line, Insights) and never
  counted. There is no level that marks words without harakat and letters: Settings' levels are Mistakes and Strict
  (Beta). Strict marks ghunnah, ikhfa, qalqalah, idgham (with and without ghunnah), iqlab, a natural madd dropped, madd
  munfasil at 4 or 5 counts, a lazim madd held short, and madd ʿarid once a length is set. It doesn't check madd
  muttasil, munfasil at 2 counts or ikhfa of meem yet (Nov 23 2026, each rule measured), and Settings says so on those
  madd rows. The score is the share of the words reached said right. A word with several marks shows its strongest: a
  word mistake, then a wrong haraka or letter, then a tajweed note, and a mistake over a Not clear. The marks are
  highlights in three colours: red for words, amber for harakat and letters (and Not clear), violet for tajweed.
  Strict has a switch of its own and stays Revisely Dev's until it is on, even once the rest of Recite is everyone's:
  elsewhere a take checks mistakes whatever level the phone kept, Settings offers no choice of level, and What's new
  shows no tajweed note.
- **RECITE-3.** A haraka or letter the checker couldn't hear clearly enough to judge is "Not clear", never wrong: it is
  neither a mistake nor a tier, and never counts in the score, whether or not the checker left it out of its own count.
- **RECITE-4.** "Not a mistake" takes a mark off at once, with what it counted in the score; Undo, or the summary's
  Put back, brings it back as it was, its count too. A mark taken off stays off whatever the checker sends again,
  during the take or in its final answer. In Revisely Dev, Stop tells the checker the take's counts with its end (marks
  shown, Not a mistake, Put back, words peeked, resumes): numbers only, never words, audio or ids.
- **RECITE-5.** A take whose connection drops and comes back shows the same take: its start, the words recited, its
  marks and its score. Anything the checker sends again changes none of them. (The hidden view's red cover, a hint,
  may show again on the next word until it is reached.) When a slow connection leaves the checker 3 s or more behind
  what was recorded and still falling behind, the bar's line says "Slow connection" ("Slow connection: checking is behind" to VoiceOver) in place of the
  words until it is under 2 s behind again: quietly, never a pop-up, a sound or speech. A resume is measured afresh,
  and while the checker checks the take again from its start (its held audio going out again) the note never shows:
  the words stay. A take the checker hasn't answered within 20 s of its start (at capacity it holds a new take, then
  refuses it) ends there, the bar saying it is busy, rather than minutes of "Starting…". In Revisely Dev a take's audio goes 4:1
  (IMA-ADPCM, one self-contained block a frame) to a checker whose `ready` says it decodes it, and raw to any other, a
  resume included.
- **RECITE-6.** With the page hidden, the words show as they are recited, from where the take started: a word shows
  once it has been said in full (the checker has decided it), the next word has begun, or it has been the word being
  said about as long as it takes to say (its letters at the reciter's pace, a held madd longer; 0.7–2.5 s; with a
  checker whose `said` follows the voice, only as a late backstop for a noisy room, 2.5 times as long, 1.5–4 s), never a
  word ahead, and the bar names only what has been said (RECITE-28, RECITE-29) (Majd, Nov 21 2026: "we shouldn't
  be showing the full word until the user maybe either starts the next word or we get a full match"; Nov 22: "it should
  be under one second max that it shows up"). Nothing is drawn on the word being said, still hidden (Majd's Dev take,
  Nov 22 2026: marking it showed where the next word was and how long, before it was said); the newest word shown is in
  the following ink (RECITE-20), so the reciter always sees where they are (in Revisely Dev a Testing switch shows the
  word being said at once, RECITE-51). ‹ shows the next hidden word and ‹‹ the rest of its ayah: a word shown by hand is peeked, never counts in the score. While something else is said where the next word goes, that word's cover
  turns red. It goes once the word is reached or said, the reciter goes back, or a mark lands on it (or an extra word
  just before it); it is never a mark and never counts.
- **RECITE-7.** Nothing offers a take over just a take's mistakes (Majd, Nov 23 2026: "we should completely
  get rid of the retry ur mistakes option everywhere -- it just doesn't make sense to be honest"). A take's summary, right
  after it or opened again later, has no such button, and the held mic's menu has no row for the page's remembered
  mistakes. A take saved from that option before it went is kept, and opens and reads like any other. Remembered
  mistakes still show on the page and clear as in RMEM-2.
- **RECITE-8.** Test me is one spot test at a time, with no next place (Majd, Nov 23 2026: "when people spot test they
  always recite one verse or give them one verse and then the person starts from that one verse and continues"; "there
  should only be one spot test at a time"). It gives one verse at random in what the account has memorized, or in one juz
  of it, never a surah's last. The hidden page shows that verse, and the reciter recites it or carries on straight after
  it. Its choices live in Settings → Mushaf and Recite → Spot tests: how far (half a page, 1, 2 or 3 pages; 1 at first),
  where from (everything memorized, or a juz of it, when it has somewhere to start) and Show progress (on at first). Test
  me's sheet says what the test will be ("1 page · Everything you've memorized"), with Start and a quiet "Test settings"
  that opens that page over the reader; Back comes back to the sheet (Majd, Nov 25 2026: "test choices should be in
  settings but there should be a way to reach that settings page from the test me sheet but subtle and swiping back
  takes u back to that page u were just on"). How far counts what is recited from memory: lines of ayat (15 a page; a
  surah's name and basmala are no line) from the first word after the verse shown. The test ends at the end of the ayah
  that count is reached in, and a surah's end wins within a third of the length either side, to the line above (3 lines
  for half a page): near the end it finishes the surah, just past it it doesn't start the next (Majd, Nov 25 2026:
  "should always finish the surah if i'm at the end of it already, we need to do proper math"; of this rule, "yes to
  both"). Memorized ayahs only, only in the juz picked; a start with room for the whole length is taken when there is
  one. Its bar says "Starting…" and "Listening…" as any take's does until the reciter is found, then its length ("1
  page") where no word shows (Dec 9 2026: it said its length from the tap, and with the page hidden but for the verse
  nothing told the reciter it was listening). While it runs, a line under the header fills from the right with the lines recited (Majd: "the last option with
  the bar on the top but it should fill right to left"), unless Show progress is off. Reaching the end says Hasbuk
  (حسبك): the page fades and the word fills the middle, in the accent, with confetti, for about 2½ seconds, taking no
  touches (Majd: "option B the word for hasbuk"); with Reduce Motion it only fades. Stopped before the end, it is still
  kept, marked stopped early; under one ayah it isn't a take (RECITE-27). The take's record says it was a test, its
  length and whether it finished (`spotTest`). Tajweed notes and Not clear count as in any take. Its result in the bar
  opens the take's summary, with Test me again.
- **RECITE-9.** A revision session has the reader's mic, with the same takes, marks, hidden view, cards and summary;
  Test me stays in the reader. When the reciter goes on past a page to the session's next one (their place moves on to
  it, or the page's last ayah is said, RECITE-30), the take marks the page left revised, as a swipe off it does (SESS-1),
  quietly: no note over the take; ✓ or the Pages sheet takes it back (Majd, Nov 25 2026: "when i get to the next page (as
  it takes me there automatically ...) it should auto mark the page as revised"). A turn to where the reciter was first
  found, or to a mark's or the summary's page, marks nothing. Its page turns stay on the session's pages, and
  a place outside them (a similar ayah, a past take) opens in the reader over the session; Back comes back to it.
  (Majd, Nov 17 2026: "add the mistake detection and mic functionality same as mushaf to the revision sessions".)
- **RECITE-10.** A long take keeps up: what the checker sends is shown as it comes, and a burst of it never holds the
  screen. After a dropped connection the take's audio is sent again paced, never as one pile, and a checker that checks
  the take again from its start never moves the page back: its cursor shows again once it passes where the page was. A
  checker that sends a heartbeat is watched: about 8 s without a word from it counts as a dropped connection, and the
  take resumes, so a connection that goes quiet without closing never leaves the page not following. (Majd, Nov 19
  2026: "being able to keep up with longer sessions like 3min+ at least"; his take stopped following for 76 s.)
- **RECITE-11.** Stop always ends in the take's summary within a few seconds. Right after Stop the
  summary's sheet says "Checking your recitation…", with a line that fills over Stop's wait, and it becomes the summary
  when the take's answer comes (Majd, Dec 7 2026: "shouldn't we show some aesthetic loading screen or something so the
  users atleast know that a summary is about to be generated with an option to skip the summary and view it later
  somewhere?"). Skip, or closing the sheet, leaves the page as it was (Majd, Nov 22 2026: "nothing pops up in my face at
  any time"): the bar says "Summary ready" once it is, a tap on it opens the summary, VoiceOver or TalkBack say it once,
  and after the take is closed its summary opens from its card (RMEM-8), reached from its day's Recited. A spot test, and
  a take with no summary (RECITE-27, a start never found), have no checking sheet; they end in the bar as before. Every
  take has its summary, wherever it was checked: a take checked on the phone, whose engine gives it no name, had none
  until Dec 7 2026, and its bar had no result to tap (Majd: "i ended my 5min session and waited like 20seconds and the
  summary never came"). Outside Revisely Dev the summary opens by itself, with no checking sheet. If the checker's final answer
  hasn't come by then, or the connection failed after the take's start was found, the summary shows what the take found, says its end
  wasn't checked, and the take is kept as unfinished with its marks and its recording. An unfinished take never counts in
  a score or a passage's progress. (Majd, Nov 19 2026: Stop "kept loading for so long i had to click out and come back in
  and it was gone".) A final answer that comes after, and anything else the checker sends then, never changes what is on
  the screen (Majd, Nov 30 2026: "a word marked wrong then gets corrected on its own later shows as a leak and fosters
  distrust to the user"): the take is kept with it at once (its card, RMEM-8, opens the answered take), and the summary,
  the bar and the page show it the next time the summary is opened, from the bar or back from the passage's progress, in
  either layout (RECITE-44). Nothing says an answer came.
- **RECITE-12.** Leaving the screen during a take, or while Stop waits, keeps the take as unfinished, with its
  recording; one whose start was never found leaves nothing. A take that ends without its final answer is reported
  (Revisely Dev, numbers only). A take's audio that no take names (saved before takes were kept this way) shows in
  Recited as an unfinished take of its own, never checked: no score, and no part in any.
- **RECITE-13.** With the page hidden and no take running, a word with a mistake keeps its wash on its
  place, the word still hidden: a take's marks in their colour, after it, and the words Recite's memory still holds on
  the page, lighter (with Show past mistakes on). During a take nothing is drawn on a word still hidden, its marks and
  past mistakes included (Majd's Dev take, Nov 22 2026: boxes on lines not yet recited gave words away); each shows
  once its word does, a past mistake as a lighter wash. A word that shows has its wash behind its ink, as on a shown
  page. (Majd, Nov 20 2026: "if I hide the page, that highlight should still be there.
  Obviously, the word won't be shown, but the highlight should still be there so I know where I typically make
  mistakes".) A tap on a highlighted cover opens that mark's card, as a tap on a marked word does on a shown page (Majd,
  Nov 21 2026: "the shaded mistakes when the page is hidden aren't clickable which they should be").
- **RECITE-14.** A mark shown during a take stays after Stop, on the page and in the summary, unless it was called Not
  a mistake: one the checker's final answer leaves out stays as it was shown and counts as it did, unless the final
  answer judged that word itself (its mark there replaces it). (Majd, Nov 20 2026: "As soon as a mistake is made, the
  color should be highlighted immediately and should stay that way".)
- **RECITE-15.** Each new mistake that counts (a word wrong, skipped or added, a wrong haraka or letter) plays a short
  sound and a tap as it is marked during a take: never for Not clear or a tajweed note, never twice for one mark (a
  resume sends marks again), and at most one every 0.7 s (a burst sounds once, as its first mark). A red mark (a word
  wrong, skipped or added) and an amber one (a wrong haraka or letter) sound different: two bell notes falling for
  red, one lighter, higher note for amber, each under half a second. It is loud enough to hear over one's own
  recitation from the iPhone's earpiece at full volume: made at 1.2–1.8 kHz, near full scale, and played at full
  volume. It plays in silent mode, at the volume the buttons set, and Settings → Mushaf and Recite → Sound on a
  mistake turns it off. In Revisely Dev each is about twice as loud on an iPhone (a user report, Dec 30 2026: "the
  error detection sound doesn't seem loud enough"): the same notes, fuller and a little longer, still under half a
  second. It stays in the earpiece: from a loudspeaker the microphone hears it louder than the voice, and marks change
  more often. Android and an iPad, which play from the loudspeaker, don't get the fuller one; in Revisely Dev the
  checker doesn't hear theirs over the voice (words said under it were marked as skipped): the app takes the sound's
  notes down to the voice's level in the microphone's audio, for the second or so it lasts, and changes nothing else
  (Majd, Dec 31 2026: "why would we turn off the sound?"). (Majd, Nov 20 2026:
  "there should be some like error sound ... so I know I just made a mistake"; Nov 27: "the error sounds when making
  mistakes are SUPER quiet i can barely hear it even with my max volume on. also different mistakes should have
  different sounds like red vs yellow".)
- **RECITE-16.** Pause keeps the take open however long the pause lasts: nothing ends it or opens its
  summary until Stop, ✕ or leaving the app, and Resume carries on the same take. A checker that let a paused take go
  anyway is reconnected to, never taken as the take's end. (Majd, Nov 21 2026: a session's take, paused with nothing
  wrong, opened its summary by itself.)
- **RECITE-17.** The bar's score can be tapped throughout a take: while it runs, or Stop waits, it opens
  what the take has found so far, with Done only, and the take goes on; once it's done, it opens the take's summary
  again. A take's summary carries no line about test data or Premium. (Majd, Nov 21 2026: "the percentage score
  should be clickable throughout the whole process".)
- **RECITE-18.** "Your recitation" on a mark's card plays the phrase the mistake is in, not the mark's
  second alone: from the word after the last pause mark before it (or its ayah's start) to the next word that carries
  one, its own included (or its ayah's end). Every pause mark ends a phrase but ۙ (don't stop), and a phrase never
  leaves its ayah. A short ayah (12 words or fewer, or 8 seconds or less in the take) plays whole. It is never longer
  than 15 seconds: a longer phrase is the mistake with 4 words before and 3 after, and if that is still longer (a slow
  take), the 15 seconds of it around the mistake. A skipped word plays from the word
  before it, so the jump is heard; an extra word, the phrase of the word it came after, up to the word after it.
  (Majd, Nov 21 2026: "the playback should be 'smart' it should know based on where and what the mistake is, what
  exactly and how much of the recording they need to playback in order to benefit".)
- **RECITE-19.** Recite's highlights on a page are soft pastel washes behind the word, never boxes: each a
  rounded core with an edge that fades out all round, reaching a little past its word on every side, with no outline
  and the ink as it is. That holds for the mistakes (red for words, amber for harakat, letters and Not clear, violet for
  tajweed; the mark a card is open for a firmer shade), Recite's memory's past mistakes (lighter), and what marks a hidden
  page's covers. With the page shown, a flat grey band lies behind the whole ayah being recited, across every line of it
  on the page, full line height and without blur, moving on per ayah, and a firmer grey rectangle sits on the word being
  recited, moving word by word with where the checker has the reciter, never ahead of them; a mark's wash shows over it
  (Majd, Nov 22 2026: "we should follow how tarteel does it here"; of Tarteel's shown page, "follow along is clearly
  shading each word and i like how it looks essentially like a boxed rectangle kinda that moves side to side"). (Majd,
  Nov 21 2026: Tarteel's shading "is way more elegant than ours and also seems like a blurb or splash … I also like their
  color shades its like more pastel which is what we should aim for".)
- **RECITE-20.** A hidden page is an empty page, ready at once when it is hidden: a faint rule where each
  line's words are still hidden, the ayah markers whole, and each word shown (recited, peeked, or in an ayah shown whole)
  in place in its own ink. Surah headers and the basmala are never covered: only the ayahs' words are hidden (Majd,
  Nov 27 2026: "Keep them visible"). Nothing over or under a marker shows while the word beside it on that side is hidden (a
  sajdah's overline did beside page 379's ۲٤, Nov 22 2026), nor in the corners of its opening beside its round outline
  (a damma or a kaf's top reaching in; Majd, Nov 25 2026: "hidden view shows a lot of pieces of letters ... this also
  applies for the tracker and following along when hidden"). No piece of a hidden word shows beside a word shown, and none of a
  word shown is covered, in any reading state, on any page, in any image set (Majd, Nov 26 2026, of page 316's hamzat wasl
  sign beside أنت: "we should do a full run through of every page and ensure that never happens again"): a shown word's
  opening is its box, no wider, and where a straight edge can't part two words' ink, the hidden one's takes a patch and the
  shown one's a notch, each holding that word's ink and no other's. Where two covers meet, nothing shows between them,
  wherever the page sits on the screen's pixels (Majd, Dec 7 2026: "i see a bunch of white spots coming up in the line to
  come": a notch's cut left a pixel's row open along the rest of its line). The newest word's following ink is its box in its line's
  own rows. Nothing of it fills in afterwards (Majd's Dev take, Nov 22 2026: "it should just appear ready
  from the start like it was before"). During a take the newest word shown is in the following colour (green, the same as the word being
  newest word in the bar) and the words before it in the page's own ink; it moves on with each word shown, never to a word
  still covered. When the reciter goes back to a word already shown, it goes back with them, onto the word the take has
  them on, and moves on from there; the words shown past it stay shown, in the page's ink (Majd, Dec 9 2026, on build 34:
  "it doesn't even follow me if I go back at all. It only follows me if I continue reciting forward. It should like real
  time always follow what I'm saying on the page"; before, it stayed on the furthest word shown until they passed it again). A word with a mark keeps its wash and the page's ink instead: the mark says more than where the reciter
  is. Mistakes' washes show on a hidden word's place as on a shown word, behind the ink. With the page shown nothing is
  inked (RECITE-19). (Majd, Nov 22 2026, of Tarteel's hidden page: "i dont see the words being a different color as its
  recited with page hidden, why are we not taking that up?"; and of the empty page with rules: "let's do it and test
  it".)
- **RECITE-21.** Switched to hidden during a take, the page keeps everything behind the reciter on
  show: the words before where the take started on the page, and the words recited. Only what is ahead hides. Switched
  to hidden after a take, the page hides everything, the words recited too. The take's mistakes still show on their
  words' places, and a tap still opens them. Stop alone changes nothing on the page: when a take stops, the words it
  recited stay shown with those shown by hand, after it is closed too, until the page is hidden again (Majd's Dev take,
  Nov 22 2026: "it should show me the first two verses revealed since that's what i recited"). The words recited are as
  far as the take reached, the word said last before Stop too (it shows once the take stops) and any its answer says it
  reached: closing the take hides nothing again (Dec 9 2026: the word said last showed at Stop and hid on ✕). (Majd, Nov 22 2026, of Tarteel's
  smart switching: "do the same".)
- **RECITE-22.** A recitation goes on past the checker's 15 minutes a take, as long as the reciter does
  (a 20-page session runs 30–45 minutes), and shows as one take. From 14 minutes into a take, at a pause after an
  ayah's or a phrase's last word (later at any pause, and five seconds before the cap at once), the take ends and the
  next starts by itself, looking for the reciter from the ayah they are continuing in to the end of its page (and then
  anywhere in the Qur'an), so a look-alike opening earlier on the page is never taken for it; a take the checker's cap
  ends is followed the same way. The microphone never stops: every moment of the recitation goes to exactly one take, none
  twice and none missed. A take cut mid-word (at the cap, or near it) counts and marks nothing past the last word it had
  decided: the word in flight is judged by neither take, never wrongly marked. Nothing on screen changes: the bar listens on, the clock runs on, every mark stays, and the
  cursor and a hidden page's words stay where the reciter was until the next take has found the place. Stop, ✕,
  leaving the app or a test's end never start a next take. The summary covers the whole recitation once
  every take has its answer (a take whose answer doesn't come stands unfinished, RECITE-11), with one score, one
  recording and one record in Recite's memory, whose Not a mistake labels go to the take that judged the word. "Your
  recitation" on an earlier take's mark plays from the recitation's recording, while it lasts and after Stop (read from
  the file as saved); with Save recordings off nothing keeps an earlier take's audio, and its marks have none. (The
  release owner's plan, Nov 22 2026: Recite in a revision session stopped at 15 minutes.)

- **RECITE-24.** A take's summary: a take that touches 2 pages or more (its first word's page to its last's, so
  one of 1½ pages that crosses a page turn) and recites a page or more says its mistakes per page beside the count ("3
  mistakes · 2 a page"; never in the bar), where a % alone hides how many there were. Its pages are the share of each page
  recited, here, on Recitation's page and for Revo (until Nov 30 2026 a summary and Revo counted the pages touched, so one take was
  "1.5 a page" in its summary and 2 on Recitation's page). Recitation's page (ACT-44) compares the range's takes that touch 2
  pages or more with those that stay on one, both a page by the share of each page recited, as people say it ("1.5 mistakes a
  page when you recite across 2 or more pages, 0.8 when you stay on one"; Majd, Nov 29 2026: "reword to make it easier to
  understand"). It never says "2 pages or more" of them: beside "Longest: 1½ pages" that contradicted itself. Before the word
  data has loaded, which pages a take touches isn't known, and it compares nothing. Revo is told the long takes' mistakes a
  page, pooled over their pages as the summary counts them, and as takes "across 2 or more pages". Each wrong word, haraka or
  letter slip with what was heard shows two lines, Expected and what was recited, each the phrase around it (two words
  either side, in its ayah), as its card does. (Majd, Nov 22 2026, Tarteel picks 4 and 5: "ur recommended is fine, we
  should aim to keep it clean", "recommended is fine".)
- **RECITE-25.** Nothing a take shows under the page covers it, on any phone and at any text size, the page shown or
  hidden (Majd, Nov 22 2026, of the shown take's card: "it's blocking the view of the bottom verses which is
  unacceptable"). The take's bar and a shown take's card ("Your take · …", RMEM-5) are the screen's footer, in the
  player's place and of its height, in the room the page leaves under it; the card's text is one line each. Not a
  mistake's Undo (RECITE-4) is in the take's bar, in the words' place, for 5 s (15 with VoiceOver or TalkBack), the bar's
  buttons staying; Stop ends it, and the summary's Removed list has Put back. Before, both were notes over the page's
  last lines. A mark's card, opened from its word, and the amber line's whole sentence, opened from the line (RECITE-31), are
  the only things over the page, on purpose.
- **RECITE-26.** (Revisely Dev) "Help improve mistake detection" keeps each take's audio, the checker's result and every
  "Not a mistake" or Put back with it, to train the model; software checks them, and nobody listens to them. It is on
  Settings → Mushaf and Recite, for every account that recites, tester or not. Revisely Dev has it on by default: Revisely
  Dev is shared by link with people who aren't testers (Majd, Nov 22 2026: "i just need to have the link to send to my
  friends"), and the Testing page shows only to testers, so before this they had no way to turn it off. The store app
  shows it only once its release switch is on (`lib/release/trainingTakes`; Majd, Nov 26 2026: "once we get a lot of
  users and use their recordings to better train our model and we truly cross that final bar then we can charge"), and
  there it starts on (`TRAINING_STORE_DEFAULT`; Majd, Nov 26 2026: "start on") until the user sets it: a value saved on
  the phone before, which the user never chose, never counts. Until the release switch is on, the store app never asks
  for a take to be kept. Off, takes are no longer kept, and the ones already kept stay. Kept takes are held with no
  time limit (Majd, Nov 26 2026, on how long to hold them and whether turning it off deletes them: "forever; keep it").
  Deleting the account deletes the takes it kept.
- **RECITE-27.** A take needs at least one ayah recited, in every mode, on the server and on the phone.
  Less than that (the mic pressed for two seconds, nothing said) isn't a take: no summary, a short line saying to recite
  at least one ayah, nothing in Activity, Insights or Revo, no remembered marks and no saved audio. In Test me that place
  counts as not recited. An ayah too long to finish counts from about a line of the mushaf (9 words). A take that came
  in partway through an ayah needs the next one whole, or those 9 words. (Majd, Nov 23 2026: "atleast one verse has to
  be recited".)
## Recite insights
- **RECITE-50.** (Revisely Dev) A take's record keeps what the reciter saw in its first seconds: how long from the take's
  start (the mic tapped) until the microphone was on, the bar said "Listening…", the page first showed where they were (a
  shown page's cursor, its guess too; a hidden page's word recited), the bar first named a word, and the place was locked,
  each in whole milliseconds the first time it was drawn (`starts`), so those seconds can be read from real takes
  (the orchestrator, Dec 9 2026: "time to "Listening…", to the first word shown, to the place locked"). Numbers only:
  never words, audio or anything said. A moment that never came is left out; a take whose start was never found keeps
  nothing, as before (RECITE-1). The store app keeps none.
  It also keeps how well the screen kept up with the take (`screen`): from an event's arrival to the screen having drawn
  it, the average and the longest (ms), the JavaScript thread's longest stall and how many of 250 ms or more, the
  checker's events, and how far behind the checker was at most (ms), whole numbers (the orchestrator, Dec 10 2026:
  Majd's build 34 take felt "almost 2 seconds" behind while the engine kept up within 0.31 s, and those numbers had gone
  only to Sentry). Numbers only, as above.
- **RECITE-51.** (Revisely Dev) Settings → Testing → "Show each word as you reach it" (off unless turned on; kept on
  this phone, for that account): with the page hidden, the word the take has the reciter on shows at once, in the
  following ink, not once the next word has begun, `said` has reached it or its wait has run out (RECITE-6) (Majd, Dec 9
  2026, on build 34: "It should like real time always follow what I'm saying on the page", "it takes like almost 2
  seconds or sometimes even more for it to actually show up"; RECITE-6's wait, from his Nov 21 "we shouldn't be showing
  the full word until the user maybe either starts the next word", stays the default until he picks). The take's place
  lands about half a second into a word, so a long word can show before it is finished; the switch's line says so ("Long
  words may show before you finish them."). Never a word ahead of the place, nothing before the take found the reciter,
  and a word shown stays shown. Off, or outside Revisely Dev, the page is RECITE-6's. The bar names what the page shows,
  as before (RECITE-28).
- **RECITE-52.** (Revisely Dev) What's running is never a guess (Majd, Dec 10 2026: "i don't like how i don't know what
  model im using in dev like if the fixes are in or not for example if i go rn to dev and start a take idk if my fixes r
  in or not").
  - A take's first 5 seconds of listening say where it runs and how many fixes are on, in the place of "Listening…":
    "Listening on the phone · 7 fixes on", "Listening on the server · 7 fixes on". A tap opens a small card over the bar
    (gone after 8 s, or on a second tap): on the phone, the engine and the day its pack was made; the app update; then
    each fix on in plain words with the day it reached Revisely Dev, the pack's own after the app's, then the Testing
    switches on by their Settings names. A spot test keeps its own lines (RECITE-8).
  - Settings → Testing → On-device model opens with "What's on in this build": the app update and when it was made (or
    the build's own), the engine and the pack in use with its day (or that no engine is open, so takes run on the
    server), then "In the app", "In the pack" and "Testing switches on", each fix with its day.
  - The words are plain, never an internal name or a code. The pack's list is its own: what the pack turns on, each in
    its words and with the day it reached a Dev pack, as the phone keeps it with the pack (a pack downloaded before it
    came shows its id alone, until its next check).
- **RECITE-53.** (Revisely Dev) A take's start and stop are felt and heard (a user report, Dec 30 2026: "when you click
  the recite button for mistake detection your phone should have a lil tactile press", "add sounds for starting and
  stopping").
  - The mic vibrates once as it's tapped, before the microphone opens; Stop, Pause and Resume do too. On an iPhone, Stop's
    and Pause's comes once the microphone is off (iOS mutes vibration while an app listens).
  - On an iPhone a short rising sound plays once the microphone is on, never before, unless they are reciting already: the
    microphone's first tenth of a second is listened to first, so it never sits on a word under way. On every phone a short
    falling one plays once the microphone is off, so a take never hears it. Pause and Resume sound the same way. Neither makes
    listening wait. A take that ends by itself (a call, the app left) plays nothing, and neither does Stop on a paused take.
  - On Android (and an iPad) the start is felt, not heard: from a loudspeaker, louder in the microphone than the voice, the
    start sound cost some takes their first word. The stop is felt and heard.
  - One switch for all of a take's sounds: with these, "Sound on a mistake" is called "Sounds while you recite", and its
    line names the start, the stop and the mistakes. Off, a take makes no sound at all. The vibration stays (iOS's System
    Haptics turns it off). In silent mode the sounds play, as a mistake's does.
- **RECITE-28.** The live words in the take's bar name a word only once it has been said: when the cursor has moved on
  from it, when `said` reaches it at a pause, or, so the line never looks stuck, once it has been under the cursor as long
  as RECITE-6's wait (0.7–2.5 s, or 1.5–4 s with a checker whose `said` follows the voice). On the server and on the phone
  alike (Majd, Nov 23 2026: "i would basically start reciting a word (didn't finish saying it yet) and it shows me the
  whole word already on the bottom tracker thing as if i already said it", "i meant the real time preview thing on the
  bottom"; the cursor lands on a word as it begins, a median 0.45 s in and before its end 94% of the time). A word said
  earlier and gone back to waits the same way. Once the take has stopped, the line ends on the word it stopped on. The
  newest word named is in the following ink. The page's own following (RECITE-19, RECITE-20, the hidden page) doesn't
  change.
- **RECITE-29.** With a checker that sends each word as it finishes (`ready.words`), the live words in the
  take's bar are what the reciter said, each written once it has finished, in the order said, on the server and on the
  phone alike (Majd, Nov 24 2026: "It should just be exactly what is that user saying", "the word is only getting written
  down in the text when the word finishes"). A word said again, or gone back to, is written again. A word not heard as
  the page's word isn't printed as it at once: nothing shows for it, on any page, until a mark names it (then as heard),
  `said` passes it, or 4 s have gone by since its last sound with no mark (then as the page's word, as a hidden page shows
  a word once passed, redrawn if a mark comes later); it takes its place. The take's end shows each word as its answer
  says. A word the checker takes back comes off the line. Without those
  frames, or outside Revisely Dev, the bar is RECITE-28's.
- **RECITE-30.** Once the page's last ayah is said (the checker's `said` reaches its last word, the
  reciter's place on that page, or the place has stayed on that last word for 1.5 s: in a noisy room `said` often doesn't
  reach it until the next word is begun; Majd, Nov 26 2026, "homie it didn't work"), the next page shows at once and the take waits there for the reciter, whether or not
  they have begun it; it doesn't wait for a word of the next page (Majd, Nov 25 2026: "when i finish reciting the last
  verse it should automatically take me to the next page and wait for me to begin if i didn't already"). Once per page.
  The next page is the screen's: in a session, the session's next page, which need not follow on in the Qur'an (a
  memorizer's pages jump from one surah to another: Majd's session of Nov 26 2026 went from 341, Al-Hajj's end, to 562,
  and nothing turned). One that doesn't follow on waits as after a page turned by hand: the checker looks for the reciter
  on it. On a session's last page the next thing is its end card: it shows, and the page is marked as a swipe onto it
  would mark it. Never in a stretch with an end of its own (Test me), which stops there instead.
- **RECITE-31.** The first amber mark explains itself, once (Majd, Nov 25 2026, from a friend's "Whats does yellow
  mean?"). The first time a take shows an amber mark (a wrong haraka or letter, or Not clear) on an account on this phone,
  the bar's line says what amber is, with an amber dot, in place of the words for 6 seconds or until that take ends
  ("Amber: a wrong haraka or letter, or not clear. Tap a mark to see."), then the words come back. When what showed was a
  Not clear and no wrong haraka or letter, the line leads with it ("Amber: not clear, never counted, or a wrong haraka or
  letter."; with RECITE-41's line under the word, "Not clear: a line under a word, never counted. Amber: a wrong haraka or
  letter."): the bar has room for its first words alone, and they said "a wrong haraka" of a mark that never counts (Dec 9
  2026). Decided as it shows, and kept. Never again on that account and phone, in the
  reader or a session. Quiet, as RECITE-5's slow line is: nothing pops up by itself, no sound or speech over the recitation,
  nothing over the page; Undo (RECITE-25) has the line first. A red mark never shows it. The bar has room for the line's
  start only, so a tap on it opens the whole sentence in a small card just above the bar (Majd, Nov 29 2026: "if u click on
  it then a small pop up with the full text comes up that auto fades after 5 seconds or click again to close"). It fades
  after 5 s (15 with VoiceOver or TalkBack), or closes on a second tap, on the line or on it. While it is open the line
  stays, past its own 6 s, and then goes with it. It takes no touch but its own (Pause, Stop and the page work), and goes
  with the line, when the bar is put away, and when a mark's card or a sheet opens. VoiceOver reads the whole sentence on
  the line itself.
- **RECITE-32.** Mark mistakes is on from the start for anyone who has it (Majd, Nov 25 2026: a friend saw no marks until
  he was told "toggle on mark mistakes"). A first tap on the mic recites with mistakes marked. Holding the mic still
  turns the switch off, and it stays as it was set, on this phone, for that account. A switch that was only ever at its
  old default (off) reads as on: every account starts with it on once from this change. Without Premium it stays off
  and locked, whatever is kept (PREM-1).
- **RECITE-33.** A word said wrong and then said right straight away (the reciter goes back and says it
  right) is a mistake, as Tarteel keeps it (Majd, Dec 9 2026: "i think tarteel keeps it as a mistake even if the user
  goes back in the same take to correct themselves so we should just do that"; it replaced his Nov 27 "show as corrected
  i think", a green "Corrected" never counted). It shows as the mistake it was, in its colour, with its sound and its
  card, counts in the score, the take's "N mistakes", the summary, Recite's memory, Insights and the marks Revo is told,
  and is never taken back.
  - A mark the checker sends again with `corrected` stays the mistake it was, and a count of corrected words a checker
    sends apart (the score's `corrected`) is counted in its mistakes and its score. The store app, which never showed
    Corrected, reads them the same way.
  - A mark the checker takes back because its word was then said right (`unmark`) stays, shown and counted, though the
    checker's later scores and its final answer leave it out: while reciting, after Stop (an unfinished take's late
    answer too, RECITE-11), in the summary and in the take kept. A final answer that marks the word again with the same
    kind of mistake has it once; another mark there (a haraka on the second saying) is one more. One taken back while
    the take looks for the reciter, or just before it locks somewhere else (a jump: those words were heard against the
    wrong place, never said there), goes as before. Outside Revisely Dev it goes as before.
  - Not a mistake, Undo and Put back work on it as on any mark.
  - A take kept before this keeps its Corrected words as it was kept: in green, "Corrected" on their card and in its
    summary, never counted.
- **RECITE-37.** A mark's card shows the line its word is on from the page itself, enlarged (Majd, Nov 29
  2026: "the words r so compressed i can't even tell what the mistake is"; board B of the mocks, "Your page's own word,
  enlarged: Chosen"): the print they memorized from, the word's wash behind its ink as on the page, the line's ends fading
  out, and no ink of the lines above or below. Under it, two boxes: "Heard", on the mark's colour, and "Should be", on grey.
  - A wrong haraka, letter or shadda: the one letter it is on with its own signs, as heard and as it should be, in the
    page's own spelling, and the sign by name ("Kasra" and "Fatha", "No shadda" and "Shadda"). The letter is found on the
    phone; where it isn't the only one it could be, the sign is shown alone on a dotted circle (a shadda too), or the letter
    alone, as the word writes it. Never a wrong letter, never one the word doesn't have (a doubling two words make by
    joining is the sign alone; a letter the word doesn't write is "Not known which"), never the same on both sides, and
    never what was heard written as a word: that is its sounds, whose joins the page doesn't write, so a join read right
    would look like the mistake. A vowel heard as dropped (a letter's mark from the checker) is a wrong haraka everywhere it
    is named: the card (over "No fatha"), the page's spoken label, the bar, the summary's rows and their count, and by kind in
    Insights and what Revo is told (old takes' too). Not found, it stays a wrong letter. Only its name, and what is counted
    by it: its kind, its colour, the score and what is kept on the account are the checker's.
  - A wrong word or one out of order: both words. One heard only by its sounds says "By its sound".
  - Nothing heard to show: one box says so ("Left out", "Another word", "Not known which", and before or after its word
    "Something else said"). A madd note: the counts heard and set; another note, its line.
  - Not clear: the line and "Say it more clearly. Not counted in the score." alone, never what was heard (RECITE-3).
    Corrected (a take kept before Dec 9 2026): as its kind, and its line (RECITE-33).
  - Every letter and sign is whole inside its box, at every text size, light and dark, in English and in Arabic, and no
    small meem is drawn that the page doesn't have. Its words start where the language does: at the right in Arabic.
  - The card goes under its word's line, or over it, never on it. Where neither side holds it, its place's line goes, then
    the line from the page and the letters are drawn smaller, and past that the card scrolls inside, the letters first.
    Opened from a summary, it opens by its word too.
  - Several marks on one word share the line. Elsewhere the card is as before: the words around it, expected and as heard.

- **RECITE-38.** A take never starts without its marks because the phone hadn't yet heard whether the account
  has Premium. A tap on the mic before that first answer waits for it, 3 seconds at most, the mic showing that it is starting,
  and then starts what the answer says: marked with Premium and Mark mistakes on (RECITE-32), Recite without. With no answer
  in time it starts as Recite, and the take's bar says it has no marks and why. A spot test waits too, and with no answer asks
  the checker, which knows. Leaving the screen first starts nothing. The answer kept on the phone from before counts: only an
  account's first time on a phone waits at all. (Until Nov 30 2026 a tap before it started a take with no marks and said
  nothing, as the store app did until 1.0.5.)
- **RECITE-39.** (Revisely Dev) A finished take's marks can be graded, for the model's truth set (Majd, Dec 6 2026: "if
  improving our model to be better than tarteel is an option then why r we not doing that, there's no point in waiting").
  Each finding in the take's summary, and each mark on its card, has Right (a real mistake) and Wrong (it was said right):
  one tap answers, a tap on the answer given takes it back. The summary's head says how many are graded ("Graded 1 of 2")
  and "Missed one? Tap its word on the page." A tap on a word of the take with no mark opens "Missed a mistake here?": the
  word and its kinds (wrong word, haraka, letter, skipped, and tajweed on a Strict take); one tap notes it and closes the
  card, a tap on the kind noted takes it back. It works the same right after a take and on a past take shown on its page;
  never while the take still runs. The answers are kept with the take's record on the account (its `truth`), and change
  nothing else: the marks, the score and what Recite remembers stay as they were ("Not a mistake" is still how a mark
  goes). Settings › Testing › Grade Recite's marks turns it off (on by default); off, there is nothing to grade. The lab
  exports the graded takes with `functions/scripts/recite-truth.js`.
- **RECITE-40.** After a take, a take is shown by its mistakes, never by a percentage coloured like a
  mistake. Its summary's head says how many, large ("2 mistakes", "No mistakes"), in ink, or in the clean green with none,
  with its mistakes a page under them from a page (RECITE-24). A day's Recited, the Recited sheet, All activity's Recitations
  and the summary's "This passage" give each take its mistakes where its percentage was, and its line no longer says them
  again; a shown take's card says "2 mistakes · page hidden"; the passage's line under the summary compares the first take's
  mistakes ("From 4 mistakes on Mon 2 Nov · 6 takes"), or "The same as …" when they are equal. A whole take never takes a
  mark's amber or red: those are the marks' own colours (RECITE-2), and "97.7%" read as nearly perfect for 12 mistakes (the
  after-the-take review, Dec 9 2026; Recitation's page already leads with mistakes a page, ACT-44). It is Settings › Testing ›
  "Takes by their mistakes", off unless turned on: until Majd picks, a take keeps its percentage (his "percentage score",
  Nov 21 2026). The bar during a take follows it too (RECITE-47), and so does the passage's progress page ("Your progress"):
  its head is the latest take's mistakes, with the line comparing them; its chart counts each take's mistakes up from 0, a
  gridline at 0, the middle and the top (an even number, 2 at least), never a percentage axis zoomed to the takes, where two
  equal takes at 98% sat on a 96–100% axis and a point's difference looked like a fall; and "Your takes here" gives each
  take its mistakes where its percentage was. Recitation's page is as before.
- **RECITE-44.** A take's summary on one page: the store app's (Majd's pick, released with 1.0.5), and in Revisely Dev
  Settings › Testing › "Summary on one page", off unless turned on (the after-the-take review, Dec 9 2026: the summary stacked about 30 parts in one scroll over the page; Majd's bar,
  "i shouldn't open it and feel like there's 100 different compartments"). Under its head the take is drawn as one line, right
  to left as the mushaf reads in every language, broken at each ayah's end, each finding a dot where its word is, in its
  highlight colour (Not clear hollow); with none the line is whole in the clean green. One finding shows at a time, as its card
  does in the list, the first in the take at the start; a tap on its dot, or ‹ › with "2 of 5", shows another. The passage's
  history is behind its line ("Your progress here", whose page lists the takes); Done is the one button, and Recite again,
  Ask Revo about this take and In today's Recited are in ⋯ with Delete this take. Opened during a take it is as before.
  - Words peeked and marks taken off with Not a mistake are steps too, in the take's order with the findings ("3 of 5"),
    never rows of their own: a peek is a grey ring on the line where its first word is, its card the words peeked and where
    (a tap shows them on the page); a mark taken off is a grey dot crossed through, its card the mark, "Marked not a
    mistake" and Put back, after which it is a finding again where it was, still the one on show. The first finding is
    still the one on show at the start.
  - A slip into a similar ayah, or an ending swapped (the checker's `into`), says where it went on its own finding's card,
    a tap away (READ-2), never in a row above the findings.
  - The words this take cleared from the page (RMEM-4) are named in the passage's line, under its trend ("1 cleared from
    the page" and the words), never in a row of their own.
  - Under the passage and its time, two lines at most, where there were up to six: the take's (a test's length and how it
    ended, then its findings by kind: "Test · 1 page · Finished · 1 wrong word"), then its notes in one paragraph, the one
    that changes how the rest reads first: unfinished (RECITE-11), where it was checked (ONDEV-5), grading (RECITE-39).
    Words peeked are on the take's line, so the head doesn't say them again; VoiceOver still does.
- **RECITE-34.** While a take runs its time stays in the bar (Majd, Dec 11 2026: "when I'm doing the mark mistakes
  recording, I can't actually see the time that's being elapsed"): the mistakes pill is its count alone first where its
  whole would leave no word beside the time (RECITE-47), and the words have what is left beside it (RECITE-35), on an
  iPhone SE with the page hidden none at all. Once the take has stopped, where no word fits beside the time (the page
  hidden and a score on an iPhone SE or a Pro), the time steps aside, as it does for Undo (RECITE-25), and the words have
  its place; with the page shown again the time is back. The amber line (RECITE-31) has that
  place too, and no word of it is broken in two there. Nothing in the bar is drawn over anything else: a finished take's result has the
  time's place too when both don't fit, and Undo is the button alone unless "Removed" fits beside it whole (VoiceOver
  says "Marked not a mistake" either way: a cut text is worse than none). "Slow connection" is drawn down to 11 pt and, where
  that doesn't fit, not at all, the time keeping its place. A finished take's result that doesn't fit beside the score's
  pill is its mistakes alone ("2 mistakes"). Where the amber line's first words, or the status ("Paused", in Arabic
  too), don't fit beside the time, whole, the time steps aside for them too (a Pro Max at the largest text), and a label
  that fits nowhere else (Undo alone, "Paused") is drawn smaller, down to 9 pt (on a 360 pt phone at the largest text
  Arabic's "Paused" is still cut). Where a word fits (a Pro Max, a Pixel)
  the time stays. VoiceOver reads the time and both words either way. (Majd, Nov 14 2026: the words "inside the
  bar"; before Nov 29 2026 an SE showed a stray dot of them.)

- **RECITE-35.** The bar shows both of the last two words when both fit beside the time, else only the newest, whole, made
  smaller only if it must be but never under 11 pt beside the time (with less than 46 pt there the time is aside, whatever
  the words), the time staying (Majd, Nov 29 2026: "if both fit then both should be shown"). On every phone,
  the page hidden or shown, with a score and before one, in English and Arabic. Before, it drew the older word first and
  cut off the one just said (both fit in 58 of 100 pairs on a Pro Max with the page hidden, 16 on a Pixel 6), and Android
  cut the first letters too. It is calm: the time, the score and the buttons never move as words come; a word is drawn once
  it has been measured (a frame or two, the words before it staying meanwhile), so it is never drawn one way and then
  another; and while it is the newest, what it shows with doesn't come and go with the score's or the clock's digits. The
  page hidden or shown lays the line out anew. VoiceOver reads both words either way.

- **RECITE-36.** "Hear it" on a mark's card plays the reciter saying the words "Your recitation" plays, so the
  two can be compared (Majd, Nov 29 2026: "the "hear it" plays the whole ayah when i just wanna know what the part i messed
  up sounds like … they should both play the same thing"; a few words, not the whole ayah). On the live card, a past word's
  card and a shown take's. The words are Your recitation's, three at least when the ayah has them, so never one word alone,
  and 15 seconds at most as RECITE-18 has it (an end moved for the better can go a word or two past). Each end of them is
  moved, by two words at most and never past the mistake, to one of Al-Husary's pauses (0.15 s or more between the words'
  times; an ayah's start and end count as one); else to an edge where the two words don't share a held sound (the next
  word doubled, a silent n or a tanwin before ي ر م ل و ن, a silent m before m or b, a long vowel held before a hamza);
  else it stays, mid-flow. Words that share a sound are never an end when there is a better one near, as cutting there
  takes part of the next word or misses part of this one (`lib/reciteLive/sharedSound`). When the words are all the
  ayah's, it is the whole ayah in the account's own voice. Else it is Al-Husary (murattal), the voice whose word times
  hold up, from 0.15 s before the first word to 0.2 s after the last, fading over 0.1 s outside them so a neighbour
  comes and goes quietly, and the button says "Hear it · Al-Husary" when that isn't the account's voice. An ayah
  whose words have no times, or a file that can't start in the middle, plays whole, as before. The audio is streamed from
  where it always was. A take keeps each mark's phrase (its seconds, its first and last word), so a past card's "Your
  recitation" plays what the take's own card did; a take kept before that plays around the word as it did, and its Hear it
  plays the phrase, its words at most 15 seconds of Al-Husary's voice (a longer one is the mistake with up to four words
  before and three after, as in a take; three words are never cut, however long he holds them). Moving its ends can then
  add a word or two, up to 20 s: past that the end comes in to the last word before 20 s that shares no sound with the next,
  and, where there is none, the start too (29 words of the Qur'an have no such place and play longer, 28:46's the longest at
  29.5 s). A live card's words are the take's, with no such limit, so a reciter twice as fast as he is hears more than 15 s
  of him in about 43 of 100 (simulated). Nothing plays across a gap of 3 s or more between two words' times (458, in 406
  ayat), and it isn't a pause of his: the lab's audio has his pauses up to 2.4 s, all silent, and what is in the longer ones
  isn't known (27:36 has 18.9 s; most likely he went back over words the times list once). So there the words are those on
  the mistake's side, even under three, and an end already beside one stays. What was measured: on the lab's 120 ayat, with the lab's own model aligned to the text (nobody has
  listened), cutting where the words share no sound lost no first letter in 133 ayah-held-out edges (95% at most 2.7 in
  100) and 1 last letter in 133 (67:9, word 12; at most 4.1 in 100). The times hide some of his pauses (2:255, word 40,
  2.5 s), so a clip can begin with silence.

- **RECITE-43.** A mistake marked during a take on a page that isn't on screen says so in the take's bar. A
  mark comes about 3 s after its word, and the page turns as soon as its last ayah is said (RECITE-30), so a slip in a
  page's last words is marked on the page just left: its sound played (RECITE-15) and nothing on screen showed it, at the
  end of an ayah, where memorizers slip most (Majd, Nov 14 2026: "forgetting which word, especially near the end of an
  ayah"). The bar's line says it in the words' place, with a dot in the mark's colour: "1 mistake on page 245", "2 mistakes
  on page 245" (the newest such mark's page, and how many of them are on it), for 6 seconds after the latest. Only a
  mistake that counts (one that sounds): never Not clear or a tajweed note, never a mark the checker
  sends again or one first seen on screen. A tap opens the mark's card just over the bar, its line drawn from its own page
  (RECITE-37), and puts the line away; the page stays where the reciter is, as a page turned back by hand would send the
  checker looking for them there (RECITE-1). Not a mistake, or that page turned to, takes a mark out of
  the count; with none left the line goes. Undo and the amber line (RECITE-25, RECITE-31) have the line first. VoiceOver
  reads it, and its hint says a tap shows the mistake.
- **RECITE-41.** How Not clear (RECITE-3) shows on the page is a pick in Settings › Testing › Not clear on
  the page, kept on this phone, because it was drawn in the very amber of a wrong haraka or letter: one never counts and
  the other does, and the reciter couldn't tell which amber cost them (Majd, Dec 7 2026: "i feel like the "not clear"
  mistakes happen rly often and can put off a lot of users"; his pick, a more lenient Not clear kept on screen, the
  summary alone as the fallback). "A line under the word" (Revisely Dev's default): a soft amber line under its word,
  never a wash, so it reads apart from a counted slip's wash and from a past mistake's lighter one, on a shown page and on
  a hidden page's words and covers alike. "Amber, like a wrong haraka": a wash, as before. "Only after the take": nothing
  of it is drawn while the take runs, nor can it be tapped there, and the first amber line (RECITE-31) never comes for it
  alone; once the take has stopped it shows as an amber wash. "Red for every mistake": every mistake that counts is red, a
  wrong haraka or letter too, and amber is Not clear alone (Majd, Nov 22 2026: "saying a wrong haraka or letter IS a word
  mistake"), on the page, in the bar, on cards and in the summary; the two sounds stay apart (RECITE-15; Majd, Nov 27
  2026: "different mistakes should have different sounds like red vs yellow"). Its card open, Not clear is its firm amber
  wash in any of them. A mark's colour is as the pick was when it is drawn; picking changes how marks are drawn, never a
  mark by itself during a take (Settings is away from the reader). The first amber line says what each shows ("Amber: a wrong haraka or letter. A line under a word: not clear, never counted."), Not clear first when it was what showed (RECITE-31).
  Nothing else changes: it is never a mistake, never sounds, never shows in the bar, and the summary lists it as before.
  The store app, tests and E2E builds draw it as amber.

- **RECITE-42.** A new mistake blooms once where it lands: its wash's shape, in its firm colour, grows out
  from the word to about twice its size and fades, in about half a second, behind the ink. A mark comes about 3 s after
  its word (engine 0.2.5 on an iPhone: about 3.1 s for a vowel, 3.8 s for a wrong word), a few words behind the reciter,
  and its sound (RECITE-15) sent the eye hunting for a still wash: the motion shows where. Only a mistake that sounds:
  never Not clear, a corrected word or a tajweed note, never a mark sent again (a resume, the final answer, a corrected
  word's second sending), never after Stop, and never with Reduce Motion. On a hidden page only a word already shown
  blooms (a word still hidden would give its place away). Its glow fades with it, and it is gone from the page once it
  has bloomed, whether or not anything else there changes (Majd's Dev take, Dec 11 2026: a black pill in an amber ring
  stayed on a hidden page between 21:74 and 21:75). The mark itself is drawn as it always is and never changes
  (Majd, Nov 30 2026: a shown mark never changes by itself); a bloom a busy frame loses leaves the page as it would be
  without one.

- **RECITE-45.** A mark that names where the reciter went (a live `into`: a jump into a similar ayah, a
  wrong word on the word they left, what they said there as heard) says so in the take's bar as it comes: "Luqman 31:6,
  a similar ayah", or "Ended as Luqman 31:6 ends" for an ending swapped (RECITE-49), with a dot in the mark's colour, for 8
  seconds (Majd, Nov 14 2026: memorizers most often jump "into a mutashabih (a similar passage) without noticing until
  later"; "Name the passage someone jumped to"). Before, only the summary named it, after Stop. A tap opens the mark's card
  just over the bar and puts the line away; the page stays where the reciter is (RECITE-1). Never for a mark sent again,
  never after Stop (the summary names it, as before), and a mark taken off (Not a mistake) takes the line with it. Undo
  and the amber line have the line first (RECITE-25, RECITE-31); it comes before a mistake on another page's (RECITE-43).
  VoiceOver reads it with the surah and ayah in words ("You continued with Luqman, ayah 6, a similar ayah").

- **RECITE-46.** When the take has lost the reciter's place and is looking for it (the checker's `seek`,
  contract draft 17: find-again's search, open from `seek on` until `seek off`, a new `locked` or a place that moves), and
  the search has been open 3 seconds, the bar's line says "Finding your place…" and the cursor's box and the ayah's band
  step aside, so a cursor left on the last word never reads as a frozen app while the reciter goes on. Once the place is
  found the line goes and the cursor is back where they are. A shorter search shows nothing: it opens about 2.5 times
  every 10 minutes of clean recitation and mostly closes within a second or two on its own, and open 3 seconds it caught
  all 6 real lost places of Phone engine's count with about one showing in 20 minutes of clean recitation that wasn't (Dec 9
  2026). Open 10 seconds, it says how to help: "Finding your place: turn to your page" (VoiceOver: "Turn to the page
  you're reciting, and it looks for you there"), since a page turned by hand is looked on at once (RECITE-1), where on
  real long recitation an open search took a median 27 to 38 s to find the place by itself and was open 39 to 45% of
  the time (Follow-along, Dec 9 2026). Quiet, as the slow line is (RECITE-5): never a sound, speech or pop-up, nothing marked, never while paused or
  before the reciter was first found. Undo, the amber line and the lines of RECITE-45 and RECITE-43 have the line first.

- **RECITE-47.** With Settings › Testing › Takes by their mistakes on (RECITE-40), the take's bar says the
  take's mistakes in its score's place while it runs and after, as everything after the take does: "2 mistakes" in the
  bar's own grey, "No mistakes" in the clean green, never the percentage, and never a mistake's amber or red. A tap on it
  opens what the take has found so far, or its summary, as the score's did (RECITE-17); VoiceOver says "2 mistakes. Show
  your mistakes". Off, the bar keeps its percentage as before. The bar makes room for it as for the score (RECITE-34,
  RECITE-35). Where the whole of it would leave no room for a word even in the time's place, it is the count alone ("2",
  "0" in the clean green), as Tarteel's pill is: "No mistakes" is 37 pt wider than "98.5%", and an SE with the page
  hidden had 19 pt left for the words, 3 at the largest text (Dec 9 2026, measured). VoiceOver says it in full.
- **RECITE-48.** During a take the page follows the reciter's place forward at once, and back to an
  earlier page only once the place has stayed on earlier pages for 1.5 s from its first step there (as long as RECITE-30's
  wait on a page's last word); it then turns to where the place is. A step back over a page's edge is mostly the
  checker's own and gone again within a second, so the page flicked back and forward: on real long recitation 29 of 52
  turns back to a page the reciter wasn't on were steps of 1 to 3 words, and 30 of them came back within 1 s; with the
  wait, 24 of the 52 are left, and the time on a wrong page is the same (Follow-along, Dec 9 2026). The first place found
  on an earlier page, at the take's start or after a page turned by hand, still turns to it at once. The place back on
  the last word of the page before the one shown never turns it back: that word shows its next page anyway (RECITE-30).
- **RECITE-49.** The bar's lines that are read rather than opened (where the reciter went, RECITE-45; a
  mistake on a page not on screen, RECITE-43; "Finding your place…", RECITE-46; "No marks: couldn't check Premium",
  RECITE-38) show whole, every word of them in their two lines, on every phone and at every text size: beside the time
  where they fit, else in its place (RECITE-34), else in the score's place too, which steps aside while the line shows and
  comes back with it. With the page hidden the score left a line too little room on everything but a Pro Max: on an
  iPhone Pro "You continued with Luqman 31:6" read "You / continued…", on an SE "1 mistake on page 245" read "1 /
  mistak…" (Dec 9 2026, measured). What matters comes first, so a line that still can't be whole on a phone loses its
  end, never its point: where the reciter went is the place first, "Luqman 31:6, a similar ayah", and where other ayat
  read the same as far as was heard (the checker's `also`) "Luqman 31:6 or 2 others like it", since naming one alone
  would be a guess (of the Scoreboard's 13 live names on real recitation, 2 were a phrase several ayat share; Dec 9
  2026); an ending, "Ended as Luqman 31:6 ends". VoiceOver reads them in full, as before. The amber line (RECITE-31) is
  as it was: its start in the bar, its sentence a tap away; the score never steps aside for it.

What a user's takes with Mark mistakes show over time, and Revo knowing it (Majd, Nov 16 2026).

- **RINS-1.** Revo knows what Recite found in the account's takes, worked out on the phone: the last 4
  weeks' takes and score, mistakes by kind, Not clear and tajweed notes apart, words still marked and
  cleared, the passages that keep slipping and the similar ayahs gone on with, and the latest take. A take's
  own marks go only when the user attaches it. It is told text only: never audio, recordings or ids, and
  never a sound spelt out. Its rules for this come only with a recitation, so every other question is asked
  exactly as before. It speaks only of marks that exist, says Not clear wasn't clear enough to check (never
  wrong), puts words and similar ayahs before harakat, never calls going back to restart a mistake, and
  names surahs and ayahs, never pages.
- **RINS-2.** Activity's Insights has a Recitation section for an account that recites, over Insights'
  range (its own page since Nov 28 2026: ACT-44): the score (each take's own score weighted by the words it
  recited); the passages with words still marked, the most slipped first, each with those words on their
  highlights, opening the reader there; and the similar ayahs gone on with, Not clear never counted. With
  Smart Tracking on, a passage rated strong that still slips is named. Off, nothing about strength: a passage's row says when it was last recited
  instead of how often it went wrong.
- **RINS-3.** A take in a day's Recited block that slipped into a similar ayah says so under its line ("You
  went on with Yusuf 90, a similar ayah"; an ending, "You ended Al-Falaq 3 as ayah 5 ends"), two at most.
  Holding the take's passage and lines opens its menu: Show on the page, and Ask Revo about this take while
  Revo is on for the account, which opens Revo with that take attached (as Revo's + attaches one). VoiceOver
  has the same two as actions on the take.

## Recite's memory

Recite with Mark mistakes remembers each take (Majd, Nov 15 2026; Tarteel's biggest lead over Revisely).

- **RMEM-1.** A take with Mark mistakes is remembered on the account, so it follows the user to another
  phone. It keeps its marks (less any called Not a mistake, after the take too, and again once put back),
  where it ran, its score by the page, whether the page was hidden, and which recording on the phone is its
  own. It keeps text only, never audio. A Recite take (following only), and a take whose start was never found
  (a failure before then included) leave nothing; one that failed after it is kept unfinished (RECITE-11). Forgetting a take removes it from every phone.
  A take is kept wherever it starts, Al-Fatihah's first word included, and Clear now works on that word too (until Dec 7
  2026 the account refused both there, and such a take vanished from Recited once the server said no).
  A take is kept however soon its checker answers. The phone's engine says it is ready within milliseconds, often before
  the screen has drawn the take starting, and from Dec 7 to Dec 8 2026 such a take had its summary and was then kept nowhere,
  neither on the phone nor on the account (Majd, Dec 8: "I don't see it in today's journal at all"). The app rebuilt it from
  its audio at its next start, unfinished and without its marks.
- **RMEM-2.** A remembered mistake on a word clears after 2 right takes of that word in a row, on 2
  different revision days. Getting it wrong again starts the count over. A take counts only for what it
  checked: a take without Strict never clears a tajweed note. A Not clear mark is remembered like a wrong haraka, amber,
  until the word is said clearly: a take that heard its harakat only as Not clear hasn't said it clearly, so it
  counts as wrong. It still never counts in a score. (Majd, Nov 20 2026, on Not clear staying after a take: "yes
  (a) is fine".) Clear now clears a word at once. The word's card says plainly what clears it: how many more right
  takes, and on another day ("Right today. 1 more right take, on another day, clears it."), with Strict on for a
  tajweed note. (Majd, Nov 22 2026: "yeah that's fine".)
- **RMEM-3.** Outside a take, a word with a remembered mistake stays marked on the page, in its highlight
  colour made lighter (red for a word, amber for harakat and letters, violet for tajweed). A word shows one
  mark, its most severe. Marks don't show during a take, where only that take's marks do. They also don't
  show on a hidden page, or with Settings → Mushaf and Recite → Show past mistakes off. (In Revisely Dev a hidden page keeps
  them on its covers, during a take too: RECITE-13.) Tapping one opens its history,
  which shows:
  - the kind in words, with its place and how often it went wrong;
  - what was expected;
  - its latest takes: the date, right or what was said, whether the page was hidden, and ▶ your own voice
    when that take's recording is on the phone;
  - where the clear rule stands;
  - Hear it and Similar phrases.

  Clear now takes the mark off at once, with Undo.

  In Revisely Dev it is a mark's card (RECITE-37), the same one a take's mark opens, about the word's latest mistake (Majd, Nov
  30 2026, of two highlighted words that opened two different cards: "why is that? is this something different or expected?"):
  - the page's own line enlarged, "Heard" and "Should be", and its fallbacks where the kind or the letter isn't known;
    beside its title Clear now, and by its place the day of that mistake;
  - under them one box: two bars (a right day each, filled as they come), one short line that says what clears it ("Right on
    1 more day clears it"), how often it went wrong, and a touch on it opens every take (See all);
  - Hear it, Similar phrases, and Your recitation when that mistake's own take is on the phone. Each take's audio is played
    from See all.

  It goes where a mark's card goes: never on its word, and on a small phone smaller, then scrolling inside.
- **RMEM-4.** A take's summary names the words it cleared from the page (said right on a second day).
  Once its passage has two takes or more, the summary also shows the passage's trend, with a small line:
  "Up from 95.1% on Mon 2 Nov · 6 takes". The trend opens the passage's progress, which shows:
  - the latest accuracy by the page;
  - a chart of every take of the passage (a take counts when it covers at least half of it);
  - the words still to fix there;
  - the takes, newest first.

  A word's card opens the same page (See all). From the summary, Done goes back to the summary.
- **RMEM-5.** A day in Activity lists its recitation takes in a block of their own, Recited ("2 takes"), newest first (in Revisely Dev
  those made in the revision are its rows and those made memorizing their session's, ACT-64; Recited has the rest),
  each take a row: its passage, its line (time, length, mistakes, Not clear, words cleared, page hidden), its score by
  the page, and ▶ its audio while that is on the phone; a tap shows it on the page, a hold opens its menu. A day with
  more than five shows the newest four and "All N takes". The picked day's card on the one Activity tab says how many
  takes in its quiet line, and opens the day (ACT-35, ACT-45; before 1.0.5 Overview's preview had a Recited row, its passages
  and how many takes, that opened the day at its takes). (Majd, Nov 20 2026: "after I finished my recording, I
  go to my journal to go take a look at it ... today is Thursday, so I'll go to Thursday to see what I did". Before,
  the preview had no takes and the day one quiet "1 take ›" row.) All activity has
  Recitations, with All takes, With mistakes and Page hidden. In Revisely Dev a spot test is its own kind there too (ACT-34;
  Majd, Nov 26 2026: "why are spot tests not searchable under all activity? they should be"): a row in All, "Spot test ·
  Stopped early" over its ayat and mistakes, that the search finds by its surahs, pages and date, and by "spot test",
  "finished" or "stopped"; and a Spot tests filter after Recitations, which then lists the other takes alone. Its row shows
  the test on its page with its marks, as a take in Recitations does. Show on the page opens the reader at the
  take's page with that take's marks at full strength and nothing else, until Done. Its bar has ▶ for the
  take's audio while that audio is on the phone. Each mark has its card, and Not a mistake there updates the
  take. The progress page's takes open it too.
- **RMEM-6.** A take is never a recording, a sitting or pages revised (Majd, Nov 16 2026: "separate normal
  recordings from those recorded with mistake detection because it's clobbering the journals"). A take with
  Mark mistakes keeps its audio with the take (Save recordings, on by default); Recite alone keeps nothing.
  No note follows a take: its summary is its end, with "Delete this take" in its ⋯ (after a confirm the
  take, its marks and its audio go, as they do from the take's menu in Activity) and "In today's Recited ›".
  A take's audio is never in a day's Read, All activity's recordings, the calendar's count of recordings,
  Settings' recordings or what Revo is told of a day's recordings, and Settings' Delete all recordings
  leaves it. A take saved before as a plain recording becomes a take's audio again once its take is on the
  phone; Recite alone's old audio has no take, so it stays a recording.
- **RMEM-7.** A take's summary lists the user's earlier takes of the same stretch, newest first, five at
  most: "This passage: your last 3 takes" (Majd, Nov 22 2026, after the Tarteel analysis: "we can queue up another
  session to implement this, no reason to wait until later"). An earlier take counts when the two share at least half
  of each one's words, so a whole-page take isn't the history of two of its ayat, nor the other way round; a take
  deleted, or kept without its final answer (RECITE-11), never does. Each row says:
  - when, as a day and never a date: Earlier today, Yesterday, a weekday within the week, then "9 days ago", "3 weeks
    ago", "2 months ago";
  - its score by the page, and its mistakes as the summary counts them (tajweed notes and Not clear never count);
  - its ayat, only when they aren't this take's, and "page hidden" when it was.

  A tap shows that take on its page with its marks until Done, as Show on the page does (RMEM-5). VoiceOver reads a row
  in words ("Yesterday: 98.1%, 2 mistakes. Show it on the page"). With no earlier take, during a take (the score's "so
  far") and after Recite alone, there is no such section. "Your progress here" (RMEM-4) follows it.

  Its progress compares like with like (the orchestrator, Nov 22 2026: "'Up from 99.3%' must not credit a take for
  ayat it never recited"): the summary's trend line, and the progress page's score, line and chart, count only takes
  of the same stretch, by the same rule. "Your takes here" still lists every take covering half of the passage, each
  with its ayat on screen and for VoiceOver, and the page says "The score and chart count only your takes of these
  ayat" when it lists takes the chart leaves out.
- **RMEM-8.** A finished take's summary opens again from its card (Majd, Nov 22 2026: "make that take card
  clickable and have it open that days summary popup sheet"). A take shown on its page (RMEM-5: from a day's Recited, the
  progress page's takes, or a row of "This passage", RMEM-7) has its card in the player's place under the page (RECITE-25),
  "Your take · Yesterday, 9:41 PM", with ▶ and Done as before; a tap anywhere else on the card opens that take's summary. All activity's Recitations show a
  take on its page the same way (before, a tap there opened its day). The summary is built from the take's record, as it
  was when the take ended:
  - when it was, first, and "page hidden" when it was; its score by the page and its mistakes (per page from 2 pages), or
    no score for a take never checked (RECITE-12), and the unfinished line when it has no final answer (RECITE-11);
  - its mistakes, similar ayahs gone on with, Not clear and tajweed notes, as right after the take: a mistake's row shows
    it on its page with its card open, a similar ayah opens in the reader;
  - the words it peeked, a row per ayah, and the marks called Not a mistake, with Put back (the mark is the take's again
    on every phone, its score with it, and the checker hears it). Not a mistake on the shown take's card lists the mark
    there too;
  - the words it cleared (RMEM-4), "This passage" (RMEM-7), and "Your progress here", whose line is the passage's trend up
    to and including this take (a later take isn't this take's progress); the progress page's Done comes back to it.

  Its button: Done, back to the take on its page; no Recite again. Under them "Its day in Activity" (or "In today's Recited")
  opens its day at its takes, and ⋯ has Delete this take. A take kept before Nov 22 2026 has no peeked words or marks
  called Not a mistake to show: the record didn't keep them then. No take of Recite
  alone is kept (RMEM-1), so none has a summary to open.

- **RMEM-9.** "Your progress" draws every take it compares as a dot of its own, a step apart, oldest first, on one line:
  two takes of one day are two dots at the chart's ends, and one alone is in the middle. Under it, the first and the last
  take's times when they are from one day ("10:03 AM" and "10:07 AM", the first with its date when that day isn't today),
  else their dates ("12 Nov" and "Today"). Placed by the clock before Nov 29 2026, the takes of one day were drawn as one
  dot in an empty chart (Majd, Nov 27 2026, of another chart: "plz ensure something like this never happens").
- **RMEM-10.** Recited by passage: the store app's (Majd's pick, released with 1.0.5), and in Revisely Dev Settings ›
  Testing › "Recited by passage", off unless turned on (the
  after-the-take review, Dec 9 2026: three takes of one page were three rows that looked alike, each with a value beside
  it, where the day asks how that passage went). A day's takes of one stretch (sharing at least half of each one's words,
  as RMEM-7 compares them) are one row in its Recited, where they were: the passage, "3 takes · 9:41 PM–10:05 PM · 2, 1,
  0 mistakes" (oldest first, "–" for a take never checked), how many in its disc, and the newest take's figure (its score,
  or its mistakes with RECITE-40). A tap opens it to its takes under it, each its own row as before (set in a little),
  and closes it again; it stays open while another take of it is added. A take with no other of its stretch that day is a
  row as before. Notes on its takes stay under it, open or not. "All N takes" counts rows past five, and the Recited sheet
  lists every take. Off, Recited is as before.

## Searching the Qur'an

Every account, from the Read tab: "Search the Quran" under its title (`lib/search`,
`screens/read/QuranSearchScreen`; Majd, Nov 8 2026 for testers, Nov 9 for everyone). A result opens
the reader at its ayah, highlighted until the page is turned. Searching by voice, a mic beside it, is
for every account on an iPhone that can listen (1.0.3 on; Majd, Nov 9 2026); Android types only. Its
first use downloads the speech model, once and on the user's tap (Settings → Downloads and storage → Speech model
shows and deletes it). Listening uses that model on the phone: nothing said is recorded or sent. The
microphone's purpose string (in the binary) names searching only from 1.0.4.

- **SEARCH-1.** A few words of an ayah, recited or typed in Arabic (with or without vowel marks, in
  Uthmani or standard spelling), find it: from its start or its middle, running on into the next
  ayah (found at the first, named as the run and highlighted across both), with a word misheard, left
  out or said twice (words the text itself says twice are found as said), and after an isti'adha or a
  basmala said first.
  A phrase in several ayat lists every one, in mushaf order, the phrase itself before ayat that only
  nearly hold it. Words that aren't in the Qur'an find nothing.
- **SEARCH-2.** A place typed by name or number goes there: a surah by its name, Latin or Arabic,
  with or without its "al-" ("Yunus", "Fatiha", "الكهف"), an ayah ("2:255", "Yunus 16", in Arabic
  digits too), a page ("page 62") or a juz ("juz 30"). A bare number offers the surah and the page.
  A number that isn't in the mushaf goes nowhere.
- **SEARCH-3.** Searching by voice hears only what is said. Under "Listening…" nothing shows until the person
  speaks, and the room (silence, its steady noise, the microphone's first moments) is never taken for words: the
  speech model writes a word for any of them. Words show as they are said, and someone who speaks at once is heard.
  Listening that hears nothing ends after 8 seconds and searches nothing.
- **SEARCH-4.** (With Recite) A voice search that finds exactly one place (the list
  would say "1 result", not "Closest matches") opens the reader at that ayah, highlighted as the result's Open in the
  reader does, with nothing recording or listening: listening ended with the search. Back returns to the search, its
  words and that result still there. Several results, the closest there is, or a typed search stay a list, and nothing
  opens by itself.
- **SEARCH-5.** A search field keeps every letter typed, however fast and while the results are drawn: the field holds its own
  text, and the app listens to it and writes into it only on purpose (the clear button, a sheet opened again, a search heard or
  picked again). The results are always for what the field shows, in Arabic and after the keyboard corrects a word too. The ten:
  the Qur'an search, All activity, Revised elsewhere, the find sheet, Your surahs' Edit (which keeps its search, and shows it,
  when closed and opened again), Answer first, the translation picker, the schedule's picker, Revo's Add to chat and Revo's history.
  The same for three fields that aren't searches, whose letters each redraw a large screen: your name (it starts as the saved one,
  and Cancel drops what was typed), Send feedback (empty once sent, kept when sending fails) and a saved plan's name (it starts
  empty).

## Translations

A held verse's translation (the verse sheet). The sources' terms are in CLAUDE.md ("Saheeh
International", "The Clear Quran®") and in `lib/quranenc`.

- **TRANS-1.** A translation shows exactly as its source gives it: the text and its footnotes, nothing
  changed, added or cut. A "[n]" marker that has its footnote shows as the raised number, and the
  footnote is under the verse. A translation that can't load says so; another translation's text is
  never shown in its place or under its name.
- **TRANS-2.** Under a QuranEnc translation is its credit: QuranEnc's own description of who translated
  and issued it, the version of the text shown ("· v1.1.3"), and QuranEnc.com, a link to its page. The
  picker shows the same credit with each translation.
- **TRANS-3.** A right-to-left translation (Urdu, Persian, Kurdish, Pashto, Uyghur, N'Ko) reads right to
  left, aligned to the right, its footnotes too.
- **TRANS-4.** A QuranEnc translation stays at QuranEnc's latest version. Its list is read at most once a
  day, and one request answers for every translation. A sura kept from an older version is fetched again
  when it is read, and shows with its own version until then.
- **TRANS-5.** Every account chooses from every translation in QuranEnc's list (76, in 56 languages, Nov 2026).
  The picker lists Selected (the one in use), Favorites, Downloaded, then each language by its English
  name with its own name beside it, each translation once. A search over every group finds a language,
  in English or its own name (accents aside), or a translator. (Testers only until the November 2026
  release, when everyone else had Saheeh International and The Clear Quran®.)
- **TRANS-6.** A whole QuranEnc translation can be downloaded from the picker, on any connection:
  its size shows before ("1.2 MB"), its progress while it downloads ("Downloading… 40%"), and it can be
  stopped, carrying on later from where it stopped. Once every sura is on the phone it reads "On this
  phone" and is listed under Downloaded; Remove, after a confirmation, deletes it. A download that fails
  says so and keeps what came. Saheeh International comes and goes with the offline mushaf, as before.
- **TRANS-7.** Offline, a verse in a translation that isn't on the phone says so ("This translation isn't
  downloaded"; The Clear Quran® "needs the internet") and offers a translation of that sura that is on
  the phone: one in the same language first, then Saheeh International, then any other. The Arabic is
  the app's own (WORD-5), so it shows all the same, over what is said, with its source under it. Saheeh
  International not on the phone, the translation says it shows once back online. Back online, it loads
  by itself. (Until Nov 30 2026 the message stood alone, with the Arabic on the phone.)
- **TRANS-8.** Starred translations are kept under Favorites, below Selected, in the order they were
  starred. Edit moves a favorite up or down or takes its star away, and deletes downloads (after a
  confirmation). Favorites are kept on the phone for each account.
- **TRANS-9.** Another ayah in the verse sheet (‹, ›) shows from its top, whether it was already there or had to load, however
  far the one before was scrolled; a drag down there closes the sheet, as at any ayah's top. (Until Nov 30 2026 one already on
  the phone opened scrolled as far as the last one was left.)

## Activity

- **ACT-1.** A memorized page is filed under the same revision day as everything else in Activity: the
  day it is in, turning at Fajr when the user has the Fajr boundary on and a location (the moment before
  that day's Fajr belongs to the day before). Otherwise it is the calendar day in the user's own time
  zone, which is the zone their revision sessions were written in (the offset under which each session's
  `createdAt` falls on its `date`); with no sessions, the saved location's zone, then UTC. (Changed Nov 5
  2026: memorized items used to have no Fajr shift; Majd chose one day rule for all of Activity.)
- **ACT-2.** A day's Revised block is built from its revision items: one per day, with the pages revised
  ahead for later days listed apart. An older revision entry from the daily log is not a second entry; it shows
  under the Revised block. Every account's since the November 2026 release (testers' before).

- **ACT-3.** The calendar's day shows the share of the day's assigned pages revised (a ring), and a dot for a
  memorized item, a read item and a note on that day. A month steps with ‹ ›. Every account's since the
  November 2026 release (testers' before).
- **ACT-4.** Insights use one definition each: coverage is the share of memorized pages revised within the range
  (ACT-22; a longer range never covers less, and it never shows 100% while a page is left); consistency is the days with a revision or a read (the two tabs' before 1.0.5; the one tab has no Consistency, ACT-71); pace is shown
  only from at least ten timed items, each a session's minutes over every page they went into, those it revised ahead or
  caught up too (a session that went on with Keep going read as twice as long a page, Dec 14 2026); juz untouched longest is the juz whose least recently revised page is
  oldest, or never revised in the 30 or more days on record (ACT-25), among the juz at least half memorized
  (a juz under half is shown as being learned, so a page memorized today never makes its juz the one
  untouched longest).

- **ACT-5.** The day's + offers, for today and yesterday, Revised elsewhere, Memorized and Note (Majd, Nov 7
  2026: "yes trim it"). There is no Read (the reader logs reading by itself). Revised elsewhere is ACT-33's search and juz grid
  (since 1.0.5; before, the store app's listed the day's scheduled pages, its session's assignment or the plan's, that are
  memorized and not revised for it yet, each ticked, untick the ones not done, and "Add other pages" added any other memorized
  pages, From and To; Majd, Nov 23 2026: "independent of the schedule and what a user needs to revise that day"). Add logs them
  for that day by hand, with no strength and no minutes. A page already revised for the day is never offered again: the
  sheet, and Add, wait for the day's own log to be read (a few seconds at most; a read that fails, or offline, ends the wait,
  so adding is never stopped). A day with any pages logged is a revised day: it has its
  calendar ring and counts in "Revised N days". Memorized opens its own sheet, MEM-8's since 1.0.5: chosen on the page,
  or a whole surah or juz from a wheel ("Use these pages"), shown as a row of its pages with its name and how many, and
  optional minutes. Before 1.0.5 the store app's was From and To, or a surah: From and To were rows that open wheels, the same on its Ayahs and Whole pages tabs
  (Majd, Nov 8 2026): a surah and an ayah wheel, or one wheel of pages whose rows name the surah each page
  starts in ("542 · Al-Mujadila"). To is never before From, and each opens on the first ayah or page not
  yet memorized. Under them, the passage in words and how many ayahs or pages. Add marks the pages memorized (the composer's two writes) and records a Memorized item
  for that day, dated that day; its minutes join the day's item once (an add sent again adds none). "From
  your reading" offers the pages read that day that are not memorized yet. Note opens its own sheet: its
  text, and an optional "Show under" choice of the day's Revised, Memorized or Read item (the note's tag).
  Add is a new note with its own id and time; an empty note cannot be added, and a day holds at most 50 entries. The +
  is the only way to add to a day (Majd, Nov 23 2026: "why does this page still exist? i thought we replaced it with
  "+" add to today button"; the old Today log page is gone).
- **ACT-6.** On a day in Activity, a tap or a hold on a note opens its menu: Edit, Copy (when it has text) and Delete
  (Majd, Nov 23 2026). Edit opens the same Note sheet the day's + uses, filled in: its text and "Show under", at its
  own time. An older Revised or Memorized entry from the old log opens there too, with its minutes. Delete takes the
  note off at once, with Undo; the delete is saved after the undo window (five seconds), and leaving the day saves any
  delete still waiting. With two or more notes, a hold on the Notes header offers Delete all notes (confirmed first).
  Timed reads have no hold or swipe of their own. A block
  header (Revised, Memorized, Read) holds a menu: Edit for a timed read, Delete for each item (confirmed first).
  A Memorized entry's menu is exactly Edit and Delete (each named when the day has several entries); Edit opens
  the entry itself (MEM-15; until 1.0.5 the store app's opened the memorized pages at that entry). A
  recording has no swipe either: a hold opens its menu (Listen back, Delete). (Majd, Nov 8 2026.)
  VoiceOver offers the same actions as custom actions on the header (a recording's Delete, on its play button).
  The menu is the iOS-style long-press menu: a preview of the held item (its label and text) with its actions
  beneath it, over the dimmed screen. An action runs once the menu has closed; touching the backdrop runs nothing.
  A note's menu is the same menu.

- **ACT-7.** Deleting a Revised session or a Memorized entry asks first, and names what goes. A Memorized
  entry takes off exactly the ayahs it added (MEM-3), and its item is removed: a page it memorized goes back
  to not memorized, and a page it added part of keeps only its other ayahs (Nov 8 2026: before, a page it
  added part of kept the entry's ayahs). Ayahs another day's entry also holds stay, and so does a page that
  was memorized before any entry that holds it (marked in the memorized pages, or at sign-up). The memorized
  pages' share (Home's % memorized until 1.0.5, MEM-9), the juz dots, the plan and Revo follow the pages; a custom plan drops the pages that are no
  longer memorized, as editing the memorized pages does. Undo of an add takes its ayahs out of that day's
  entry only, so Undo straight after an add and Delete leave the same pages. A failed removal is kept and
  retried, never dropped.

- **ACT-8.** A revised page's strength comes from its weakness rating (1–5): 1–2 is weak, 3 is moderate, 4–5
  is strong. The counts on a day's Revised block are these classes, over the day's revised pages (a page with
  no rating counts as 4, strong). Confirmed by Majd, Nov 2026.

- **ACT-9.** A day's Activity items load when the day opens and again when its screen regains focus, not
  on their own: a render never starts another load (it looped and froze the app, Nov 2026).
- **ACT-10.** Pages marked memorized in the memorization manager, or in the Memorized composer, are logged as a
  memorization item for the day the user chooses: Today writes them into that day's item (merged, idempotent);
  Before (don't log) writes nothing. The manager asks "When did you memorize these?" (default Before above five
  pages). Pages unmarked are removed from the items that hold them. The Memorized composer takes a page range
  (From and To) and marks it in the same save.
- **ACT-11.** A log note tagged to one of the day's items shows under that item in Activity: a Revised,
  Memorized or timed Read item, or a Recite take, Recited or Spot test alike (the Note sheet's Show under lists each
  take of the day; a take's menu has Add a note, already pointed at it; Majd, Nov 25 2026: "add notes under spot test
  like how under revised is an option", then "notes: yes to all"). A tagged note whose item is gone, or whose take the day
  doesn't list (one only in the Recited sheet), and an untagged note, stay in the Notes block. While the day's items load,
  a tagged note shows nowhere (it never flickers into Notes).
- **ACT-12.** Insights live in Activity, for every account since the November 2026 release
  (testers' before): the tab bar is Home, Activity and Read (TAB-2), with or without Smart Tracking, and there is no Insights tab
  to reach. Since 1.0.5 they are the one tab's sections, each a row that opens its own page (ACT-35; before, Activity's
  Calendar | Insights). Without Smart Tracking no page is rated, so there are no weak spots: Weak spots has no row (Edit
  sections says Smart Tracking is off, ACT-29), and its page has no Ask and no "See all": one line stands in its place, "Turn
  on Smart Tracking to see your weak spots ›" (a link, not a guide), which opens Settings at Revision, where its switch is;
  once it is on, Weak spots shows. With it, Weak spots' page ends in "See all pages by strength": every revised page, weakest
  first, by page, surah or juz, filtered by juz and by strength (the Insights tab's Browse). (Majd, Nov 6 2026; the line,
  Nov 7.)
- **ACT-13.** What the day's + adds (pages revised elsewhere, Memorized, a note) shows on
  that day the moment its sheet closes, without leaving the screen, and offline too: the day lays the
  changes still waiting on the phone over what it read. Once the server has them, the day shows the
  server's copy. (Nov 7 2026: every add saved, but the day showed it only once it was opened again.)
- **ACT-14.** Revised pages added by hand (the day's +) are the user's own: saving, editing or deleting the
  day's session never removes them. Each is deleted from the Revised block's menu ("Delete …, added by
  hand"), confirmed first, as every item is (ACT-7). (Nov 7 2026: a session save deleted them, and there
  was no way to delete one.)
- **ACT-15.** Pages logged as revised elsewhere count as a session's pages do: for the streak (SESS-6: a day
  whose scheduled pages are all credited to it is done, and a day restored within its grace window counts on
  time), on Home's today ("N of 20", Done) and in its catch-up offer (a day's pages logged are not left
  over). Home shows them when it next comes into view, offline too. A page counts once a day, whether a
  session or a log revised it. A logged page on the day's schedule ticks it off, so it is never asked for again; any
  other logged page never changes the schedule or "N of 20". Pages logged by hand never stand for what a day had
  scheduled: that stays its session's assignment, or the plan. (Nov 7 2026: a missed day caught up by hand stayed missed.)
- **ACT-17.** A day before yesterday offers only a note: its + opens the Note sheet at once, so old history
  and streaks can't be rewritten. What is already logged there can still be seen and deleted. (Majd,
  Nov 7 2026.)
- **ACT-16.** Pages logged as revised elsewhere are revised that day: they count in each page's last revised
  day and number of revisions (and clear its skips) as a session's pages do, at once and after every
  launch, so Pages by strength, Coverage and weakest-first plans see revision done elsewhere. They carry
  no rating: a page keeps the one its sessions gave it. Deleting the log takes them back. (Nov 7 2026: the
  pages were re-derived from sessions alone.)
- **ACT-18.** Activity's full calendar is a page of its own, opened by "Month ›" over this week (the one tab, ACT-35; before
  1.0.5 the store app had it on Overview, one of two tabs, Overview and Insights). It shows a month or a week:
  a chip beside its title ("Month ⌄") opens the two, and the choice is kept on the phone. Switching keeps
  the picked day (or else today) on screen. When the calendar shows another month or week than today's,
  Today, beside the arrows, brings back today's with today picked: its cell highlighted as a tapped day's
  is, and its preview below (Majd, Nov 8 2026). The picked day is one button that opens that day (ACT-34, in C2's form,
  ACT-35); a day opened at a block (a take's, RMEM-6) is scrolled to that block. (Majd, Nov 8 2026: Week and Month as a
  second row of pills was "a whole tab just to show weeks instead of month"; Open alone was easy to miss.) The month's four totals are one size (an SE drew "Memorized" smaller
  than the other three): each column is as wide as its own words, and they go two by two where four don't fit. One page memorized
  is "+1 page". (The redesign audit's small fixes, Nov 29 2026.) A week's title in Arabic says the month once, last, in
  Arabic's digits («١ – ٧ نوفمبر»).
- **ACT-32.** A day's Revised figure in the calendar counts only that day's plan: "3 of 5" is how many of its 5 planned
  pages were revised, and pages revised beyond the plan never take it past 5 or fill the day's ring. A day with no plan
  (pages logged by hand with no session) never says "2 of 0": it names what was revised and how much ("2 pages revised"
  over "Al-Baqarah, 4th to 5th page" on the day's card, and "Revised 2 pages" in the week view). (Majd, Nov 23 2026: "not sure what 2 of 0 even means".)
  A planned page revised ahead on an earlier day counts for the day (AHEAD-2): a day whose pages left were all revised
  is done everywhere it shows, "10 of 10" with its ring full in the week, Month, the day's card and the day itself
  (whose strip shows that page revised and whose line under the block names it, "Done ahead on Saturday 12 December:
  …"). The day's card says so beside the figure, "1 page revised ahead on Saturday" (the weekday within the week before,
  else the date). The session's row in All activity counts what was left of the day: "Revised 9 pages", done. A page
  caught up after its day is not one of these: that day shows nothing revised on it (AHEAD-6). (Majd, Dec 14 2026: "it
  says 9/10 which is technically correct because i only had 9 left today since i revised ahead yesterday but reading
  9/10 makes it seem like i missed a page today".)
  A day no session of its own holds, with pages revised ahead for it, counts against its plan as the streak reads it
  (Majd, Dec 14 2026: "please ensure we account for all these different types of edge cases"): a day done ahead whole
  is done, "5 of 5" with its ring full, not empty; one partly done ahead and then not opened reads "1 of 5"; today,
  before its session, reads what was done ahead of it, not "0 of 5". Days after today show nothing until they come. On
  the automatic plan a page revised ahead counts for whichever coming day holds it, as Home and the session read it
  (AHEAD-4): a page memorized in between moves it a day on, and that day still reads done. A month older than Activity's
  read is read with the week before it, so its first days have the pages revised ahead for them.
  Today with pages added from earlier days (CARRY-2, CARRY-3) counts them as Home's ring does: they are its session's pages,
  and those revised count, "1 of 10" in the week, Month, the day's card and today's page (its Revised block and strip) as on
  Home (Dec 15 2026: Home said "1 of 10 pages" while Activity said "0 of 1 revised" over the page just caught up, its ring
  empty, and today's page "Revised · Al-Fajr · 0 of 1" with every page revised only in the line under it: "i revised another
  page and today's journal didn't update"). They stay credited to the days they were missed for the streak (SESS-7), and
  that line still says so ("Catch-up for Monday 14 December: …"). The day keeps them once it is over: its session holds them
  (`carriedPages`, written apart from the session's own saves), so it reads "2 of 10" the next day too, not its own plan alone
  (Dec 15 2026: the orchestrator's follow-up, "a past day keeps '2 of 10'").
- **ACT-33.** Revised elsewhere picks from a search and the thirty juz (Majd, Nov 23 2026: "no one wants
  to scroll down and find a specific page especially if a user is a hafiz"). Nothing is chosen at first. The search stays
  above the grid; typing swaps the grid for the surahs and juz it finds, and one surah found brings the juz that hold it.
  A tap chooses or clears a juz. A hold opens it: its first half, second half (its two hizbs), the whole juz and its four
  parts. Only memorized pages not revised for the day yet can be chosen, and a juz with none is faded. The foot says what is
  chosen and how many pages. Add logs them as ACT-5 does: a page on the day's schedule ticks off, and any other never
  changes the schedule or "N of 20".
- **ACT-34.** The picked day under Overview's calendar is one entry (Majd, Nov 23 2026: its rows "show up
  as if they're separate clicks + there's an Open button and they all do the same thing"; "i dont think we need to put
  journal for each entry"). Its date and one line for each thing that happened (Revised, Memorized, Read, Recited), the
  note last when there is one (none on the one Activity tab, ACT-35), are one button that opens the day. With no note it offers Add a note, which opens that day's
  Note sheet; a day with nothing says so. The calendar and the rest of Overview don't change. A spot test is its own kind
  of entry, apart from Recited (Majd, Nov 23 2026: "its own thing like recited or memorized"): its own line here and its own
  block in the day, each saying Finished or Stopped early. No line ever shrinks or lists its places: a few words and how much.
  All activity names an entry of the day's notes as the day does, never "Daily log" (Majd's pick of the redesign audit's board 7,
  Nov 29 2026): a note is "Note", with the day's mark for one; what was revised away from the app is "Revised elsewhere" and
  what was memorized "Memorized", with the day's pencil and the person's own words alone; times are the day's ("9:40 PM", not
  "9:40 pm"); and the filter that lists them says "Notes". The search finds them by their words, as before, and by those names.
- **ACT-35.** Activity is one tab, with no Overview | Insights switch (Majd, Nov 25 2026: "the most important
  things that should be shown as default that isn't overstimulating is the calendar view as well as today's journal card
  because those are essentially the basics, the rest is just nice to know stuff"; he picked version A, then on the v2 boards,
  Nov 26 2026, "T1 and C2", after "i love the calendar but ... it's 'too much' in my face"). On top, the week and the picked
  day in one panel (ACT-45): "This week" and "Month ›", one grey line (the days revised so far of the days so far, and the
  time read), its seven days in one line, each with the calendar's ring and no marks (the card says them, and Month has
  them), and the picked day under them; a tap picks
  a day, and a swipe shows an earlier week (ACT-46). "Month ›" opens the full calendar on a page of its own (ACT-18:
  Week | Month, Today, ‹ ›, its totals and key), with the picked day there too, in C2's form: its ring and "N of M revised",
  where and how long under it, then the other kinds in one grey line with the calendar's own marks (pages memorized, time
  read, takes, a spot test), no chip backgrounds. Neither shows a note ("the note shouldn't be shown on the journal day card
  -- it adds to the overstimulation") nor Add a note: the day has both. Under
  them, "Your revision" with the range chip (ACT-22), then the sections in ACT-29's order as quiet rows: the name, the figure
  at the end and › on one line (ACT-45), the whole row one button that opens the section on a page of its own: its name and the
  range chip in the top bar (one range: a change there is the list's too; Back and help on the other side, so the name has
  the middle; it shrinks to 80% before it would be cut, and where even that wouldn't fit beside the chip, with large text,
  the chip goes to the top of the page: the name is never cut, on any iPhone at any text size), then the section as Insights drew it, starting at
  its figure with no title or subtitle of its own (board A4); its own controls (Ask) stay. Coverage's page is the shelf (ACT-60): no
  range chip there, the list button in its place, and Gaps is in it, so it has no row and no page. A section with nothing
  to say yet has no row: Weak spots until a page is rated weak (none without Smart
  Tracking), Recitation until a take, Memorization until a page was memorized in the last twelve months, Pace until ten timed
  items. While one the account can have is missing, a grey line says the others show once they have something to say. Edit
  sections is the list's last row (Insights' sections; the week and the day stay). The page shows no scroll bar (Majd, Nov 29
  2026: "having a dedicated visual scroll bar seems useless and bad ui since the list cant even get that long"); it scrolls, pulls
  to refresh and goes to its top as before. Revo's button is on a section's page too, opening as Insights' (Weak spots' as its Ask).
- **ACT-36.** After a cold start, Activity (and Insights in it) is filled the moment it shows, with no spinner and no
  outlines: it draws from what the phone kept from its last reads for the account (the timed readings, the daily log, the
  items for its days and Insights' year of memorization), before the server answers or Auth has checked the saved
  sign-in. Each fresh answer then replaces them in place and is kept for the next start; a read that fails meanwhile
  (offline, or before Auth) leaves them as they are, quietly. An answer that comes when its screen is gone, or its account signed
  out, does nothing: it is kept for the account that asked or not at all, never for the next one. What is kept goes from the phone when
  the account signs out, is deleted, or its data is reset or replaced by a test scenario, here or on another phone, and an answer still
  on the way never puts it back. Before anything is kept (a first start, another account) it
  loads as before. A figure is never drawn from items that aren't in: Coverage (but not the one tab's shelf, ACT-60, which needs none
  but for its number, nor its row), Consistency, Gaps and Pace are drawn only from
  items that reach back over every day they count, read or kept, and until there are some a row has its name alone, and a
  section's page and Insights are blank ("Check your connection and try again." with no connection; it reads again once there
  is one). What the phone kept from a longer read stays when a shorter one is kept. (Until Nov 29 2026 they were drawn from
  none meanwhile: "Coverage 0 of 20 memorized pages · 0%" on a first start, and Consistency's page, which wants a year, "0 of 1
  day · Nothing here yet in this range" at every tap until the server answered, and for good with no connection. Its Full cycles
  needs the year; the rest of the page needs its range.)
- **ACT-37.** Nothing on an Activity row is ever cut or wrapped, in English or Arabic, for any of the rows
  (Majd, Nov 27 2026: "the consistency text on the right as u can see is too much and starts to break the formatting -- this
  should never happen for any of them"; "nothing ever clips"; Nov 29 2026, of lines that ran over: "please make sure this can
  never happen ... just make sure the text there doesnt exceed that limit and mess up the formatting"). The name, the figure
  and its words are one line each, whatever the numbers, at every width from 320 pt and every text size. The figure and its
  words are side by side at the row's end wherever the row has room for both and the name whole; where the screen is narrow for
  its text size the words go under the figure, for every row at once, so the list keeps one shape. A row is the name, the figure
  and ›, with no grey line under the name since Nov 29 2026 (ACT-45): what it said is on the section's page, and VoiceOver
  hears the name and the figure. So the words are short and the rest is the section's page: Consistency "7" "of 7 days" (since
  when is on its page; before, "of the last 7 days · 8 of 9 since 19 November"). In Arabic two of something is its one word («أسبوعان», «صفحتان»), never the digit and the word, and
  every number is in Arabic-Indic digits; the name starts at the right, as the row does. The Ramadan row (THEME-6) is one of
  them, as wide as they are: its moons share the row's width, at most 3.2 pt apart.
- **ACT-60.** Coverage's own page (the one Activity tab, ACT-35) is a shelf with a book for each juz there is something
  memorized of, and Gaps' page is in it (Majd, Dec 1 2026, of the sun in Dev: "it's so hard to understand what i'm looking at and what
  each thing is telling me"; their pick, "A: your juz as books on a shelf: Chosen"; `~/Documents/revisely-today-mocks/meaning-dec1/`,
  revised-a). A book says what it is: how long since it was revised along its spine ("40 days", "today", "not yet", "never"; Last
  revised's days, ACT-30: those of its least recently revised page) and its juz at the foot. It goes darker as it waits, from the
  accent's light the day it was revised to none when it has waited as long as the plan takes to go round (ACT-28's days). Longer than
  that is late: pulled out, dark, with an edge and "late" at its head. One not revised yet (ACT-25) that isn't late has a plain cover.
  With no plan nothing is late, and the longest wait is the darkest. A juz memorized in part is a thinner book, and no book is too thin
  for its words: there are as many shelves as that takes, at any width from 320 pt and any text size, and the page scrolls.
  - Over it one sentence: "3 juz are late", "Juz 18 has waited longest, 40 days."; one is named, with how long it has waited and when it
    comes round, or that it isn't in the plan; "Nothing is late" and the longest wait; "12 of 43 pages so far" and when the first time
    round ends while over a fifth isn't revised yet (months in, when the rest come round); with no plan "Nothing is in your plan"; one
    juz alone says when it was revised. Under it at most one action, where nothing is picked: Revise these first tomorrow (ACT-24;
    "First tomorrow ✓" after) while the late pages are at most two days' worth of the plan's, or 20 where that is more; or Start with
    today's pages when over half is late and today has some.
  - A tap picks a book, and a finger slid along them each in turn, a tick a book: the others dim and the sentence is its own ("Juz 18 was
    revised 40 days ago", "Late. It comes round on Friday 4 December."; "3 of its 20 pages are late."; "You have 10 of its 20 pages.").
    Its surahs are under it, each with its own days; a tap on one names it, and every book it is in stays lit. The same book again, the
    sentence or the empty ground puts it back. The shelf doesn't move as the words change. VoiceOver has each book and each surah as a
    button that says the same.
  - Coverage's row on the list says the title in short, from the account's pages alone, so it waits for no items and follows no range:
    "3 juz late", "None late", "12 of 43 pages"; its name alone with nothing memorized or in the plan. The list button in the top bar
    opens Last revised by juz, longest waiting first, for that visit. There is no range, no tiles, no juz sheet and no Gaps on the one
    tab.
- **ACT-71.** Coverage's page has full cycles in one quiet line under the shelf (Majd, Dec 7 2026, cutting Consistency:
  "yes ur pick" to "full cycles go into Coverage"). A cycle runs from its first day until every page it needs (those memorized by then)
  has been revised once, and the next begins the day after. The line says the one under way against the plan's days for one (ACT-28's
  days, else the memorized pages over a day's): "This cycle: 120 of 305 pages · day 9 of 16", or "· 3 days past 16" once over; the day
  after one ended, before anything of the next, the last one: "Last cycle: 15 days, on time" or "…, 3 days late". Nothing memorized or
  nothing revised yet: no line. Only on today's shelf, not an earlier day's (ACT-62) nor with a book picked; the shelf is laid out with
  room for it, so nothing moves. Activity has no Consistency page any more (its Settings › Testing picker and Week rings went with it),
  and Home's streak is only words (Majd, Dec 8 2026: "i think the basic streak on home should be sufficient cuz a user could always
  look at the calendar view to see what days they missed right").
- **ACT-61.** The magnifier in the top bar of Coverage's page goes to any juz or surah (Majd, Dec 1 2026: "how to quickly
  go to a specific juz or surah"). It opens a sheet with the thirty juz, those they have nothing of faded, and under them each surah they
  have something of with its days. Typing finds a juz by its number or a surah by its name or number, in either language, the names that
  begin with it first. A tap picks it on the shelf.
- **ACT-62.** Coverage as of an earlier day (Majd, Dec 1 2026: "it's hard to navigate to a specific time period too"; it is
  about today, so a span means nothing on it and a day does). Under the sentence, "As of today" opens a menu: a week ago, and the first
  of each month back to the first revision, twelve at most. The shelf is then as it stood at the end of that day: each page's latest
  revision up to it, and the pages memorized by then. The sentence is the longest wait ("Juz 28 had waited longest, 14 days"), a book
  says how long it had waited, and the darkest is the longest wait. What the plan was then isn't on record, so nothing of another day is
  late or comes round, and it has no action. It is told only from what was really revised: until that is in, or where it isn't all of it
  (a page whose own last day isn't in it, a day either side being the same revision), there is no other day. With a book picked today
  it isn't shown. Leaving the page is today again.
- **ACT-41.** Insights' charts are one chart, tapped one way (Majd, Nov 27 2026: "i can't even click on an
  hour on that chart i need to hold it down like what bro"; "yes build all seven screens" from the Insights v2 boards).
  Its bars sit side by side, each a button. A tap picks a bar: the line above the chart becomes that bar's value, and the
  other bars fade; the same bar again clears it. Nothing needs a press-and-hold. A bar can be stacked, its parts in the
  colours of its key. The value shows above every bar when there are 7 or fewer and none meets the next, otherwise above the
  lit one (the pick, else the newest); it is whole, and moves from its bar's middle only to stay inside the chart ("+404" above
  the last of thirty days ran past the screen's edge at the largest text). The labels under the bars all show up to 10 bars
  when each fits its slot (an Arabic month doesn't, at ten months on an SE with large text), otherwise the two ends and the pick,
  each with room of its own at its bar (64 pt, growing with the text), never cut to its bar's slot (a year of weeks on an SE left "31
  Aug" 3 pt), and an end that would meet the pick's label gives way to it. Its choices are a row of small pills (a range: 4 weeks, 3 months, a year; or Month
  and Day). Memorization's chart (MEM-10) is this chart. It is never one block (Majd, Nov 28 2026, of a month drawn as
  one full-width bar: "plz ensure something like this never happens (garbage ui)"): a bar is at most 28 pt wide, and the
  chart has at least seven slots, the bars at the end (the newest at the right) and the slots before them empty, on an
  SE and a Pro Max alike. With nothing in its range it says so in one grey line ("Nothing here yet in this range"),
  never an empty frame. It reads as a timeline, never a bar floating in an empty area (Nov 28 2026: a young account's Day
  view drew one bar at the far right with nothing else): each empty slot, and each bar of nothing, has a faint mark on
  the baseline as wide as a bar, and the first slot and the last are labelled, the first slot before any bar by what it
  stands for (the month, the day's number, the week's first day).
  The numbers quoted in ACT-39 to ACT-44 and MEM-11 are examples, most of them the boards' invented ones (`insights-v2/NOTE.md`):
  never expected values, and never a page's own.
- **ACT-39.** Weak spots' own page (ACT-35) starts from its point, "Which pages are weak now, and are they
  getting stronger?" (Majd, Nov 27 2026: "yes build all seven screens"; board
  `~/Documents/revisely-today-mocks/insights-v2/board-rest.png`). First the memorized pages weak now (last rated 1–2), "4
  weak pages", with the trend against how many were weak as the range began ("↓ from 9", green when fewer; none over All
  time or with no session before the range on record) and "Pages you rated weak in your last session of them". Its row on
  the one Activity tab says the same figure, the pages weak now, never the pages skipped twice as well (its line still
  names the weak spot first). Then a card, "Weak and moderate, week by week" (the range's weeks, 4 at least and 26 at most), each week's bar stacked weak
  (red) under moderate (a lighter red), the legend's two words together: the pages weak and moderate at that week's end, a
  page's rating then being its last session rating by then (a page rated only later counts as strong then). The line over
  the chart is the newest week ("This week · 4 weak · 7 moderate"), or the week tapped (ACT-41). Then the page rated weak most often in the range, at least twice
  ("Al-Hashr, last page" over "weak in 3 sessions in the last 30 days"), which opens it in the reader, and "Revise the 4
  weak pages first tomorrow" (ACT-24; then "First tomorrow ✓"). Ask sits beside the figure, so the figure starts where
  the other pages' do (with no room for both, the figure's words go under it, never cut), and "See all pages by strength"
  at the foot. The lighter red is this page's alone: a day, a juz's sheet and Pages by strength keep moderate grey, and
  Recite's amber means a wrong haraka or letter. (Majd, Nov 29 2026, the redesign audit's board 5, "Build it".) Without
  Smart Tracking the list has no row (ACT-35), and an open page has ACT-12's line.
- **ACT-44.** Recitation's own page starts from its point, "Am I getting better at reciting from memory,
  and what do I still need to fix?" (Majd, Nov 27 2026: "the point of the graph is to illustrate a users trend in making
  mistakes categorized by the type of mistake and also taking into account other metrics that are USEFUL like knowing
  what mistakes has the user corrected and doesn't make anymore and which are still slipping all the time and maybe even
  length of recitations"; "yes build all seven screens" from its board).
  - First, the mistakes a page in Insights' range ("0.5 mistakes a page"), with a chip against the same length before it
    ("↓ from 0.9": green when fewer; ink, never red, when more; none when the same to a tenth, for All time or with no
    takes before; Insights' pages' hero, InsightPageParts, the pill under the figure when the line is full), and its takes, their score and the span ("40 takes · score 98.8% · last 3 months,
    against the 3 months before"; "against" only with the chip). A page is fair to long and short takes: each page a take reached counts by the share
    of its words recited, a line at least. Mistakes are the take summary's: never Not clear, a word corrected straight
    away or a tajweed note; a take kept without its final answer never counts in a rate.
  - Then the mistakes a page by kind on Insights' one chart (ACT-41) in Insights' pages' card, stacked: wrong or skipped words, hesitations (an
    extra word), harakat and letters. 4 weeks or 3 months draw a bar a week (from its Monday, this week last), a year a
    bar a month; the range sets which: 4 weeks at 7 or 30 days, 3 months at 3 months, a year at All time (the header's range
    is the page's one range: the chart's own pills said the same thing a second way and didn't follow it; Nov 28 2026). Every week or month of the span has its
    slot, so a young account's chart is never one wide block. It opens on the newest week or month with takes, picked;
    the line above names the lit bar ("Week of 2 Nov · 0.7 a page", "… · no mistakes", "… · no takes"); a tap on a kind shows it alone, its line and bars that kind's. Takes
    without a mistake in the span say so in place of empty bars; none, "No takes in the last 4 weeks".
  - Fixed and still slipping, counted in words: the words fixed (said right on 2 days, never by Clear now; a word still marked in another
    way isn't fixed) and how many in the range, against the words still marked on the page, in how many passages and how
    many first went wrong in the range; the share fixed as a bar ("13 of 37 words fixed"). A word remembered from a Not clear alone (RMEM-2) is marked, so the words say "still marked", never
    slipped on or wrong (RECITE-3). Then
    the passage that slips most (RINS-2's row) and "See all 6 passages", which also lists the similar ayahs gone on with
    and, with Smart Tracking, passages rated strong that still slip.
  - Your takes: the usual take's length and time ("Usually 1½ pages, about 6 minutes"; under a page, in lines), the
    longest, and the mistakes a page of takes that touch 2 pages or more against those that stay on one, when the range has
    both ("1.5 mistakes a page when you recite across 2 or more pages, 0.8 when you stay on one."). One is "1 mistake", none is "No mistakes" or "none",
    and a slip over many pages is "under 0.1", never "0 mistakes".
  - Nothing on it that must stay whole wraps or is cut off, and its chart never collapses: at an SE's width and a Pro
    Max's, at the largest text (the tiles stack), with 0, 1, a few or many takes and the longest figures.
  - (Revisely Dev) A calmer page, Settings › Testing › "Calmer Recitation page", off unless turned on (the after-the-take
    review, Dec 9 2026: a legend of kind chips, tiles of long sentences, a red and green bar and a list answered one question
    in about twelve parts; Majd's bar, "i shouldn't open it and feel like there's 100 different compartments"). The chart is
    one series in ink, mistakes a page a bar, a tap on a bar as before, and the line above it says the lit bar's mistakes by
    kind in words ("Week of 9 Nov · 0.7 a page: 4 words, 1 haraka or letter"), with no legend of kinds, no kind shown alone
    and no hint under it. "Fixed and still slipping" is "Still to fix": one line, "0 of 4 words fixed · 4 still marked" (the
    share alone when none is still marked), with no tiles, no red figure and no share bar, then the passage that slips most
    and See all as before. The trend and Your takes are as before; every figure is still said, once.
- **ACT-45.** The Activity page has an order (Majd, Nov 29 2026, of its three parts: "they're all equal sizes and
  aren't showing correct hierarchy imo so it looks rly disorganized and overwhelming ... the revision section would be 'smaller'
  than the other two"; "theres a direct connection between these two sections"; their pick of the mocks, "The week opens into
  the day"; boards `~/Documents/revisely-today-mocks/activity-hierarchy/one-*.png`). First the week and the day as one panel:
  the picked day's column, its letter and its ring, stands on the panel's grey and runs straight down into the day's card, so
  the week and the day read as one thing. With no day picked that is today. In the card: the date (in Ramadan its Hijri date
  beside it), a ring of the day's plan with a check once full, dashed while nothing is revised (Majd, Dec 4 2026: "the empty circle is
  bad ui tbh if i haven't started yet"), with today's memorizing ring inside it as on Home where Home has one (HOME-11; "shouldn't it have the same inner
  circle ... for the memorized goal?"), "9 of 20 revised", where ("Ash-Shuraa to Az-Zukhruf"), then in one quiet line the time
  revised, what was memorized (in ayahs under a page's worth, "1 ayah memorized", else pages to a tenth: one ayah is never "1 page"),
  the time read, the takes and the spot tests; never a note (ACT-35). The
  whole card opens the day. Today before anything is revised says "0 of 20 revised" and where to start ("Starts at Ash-Shuraa"),
  as Home does; any other day with nothing revised says so. The week's grey line counts from the first revision (ACT-31).
  Nothing in it wraps or is cut, at any width from 320 pt and any text size: the week's name, the date and the place are each
  the longest of their whole phrases that fits ("Wednesday 30 September", "Wed 30 September", "Wed 30 Sep"; "Al-Mutaffifin to
  Al-Inshiqaq", "Juz 30", "9 pages"), and where there is less room the Hijri date moves to the quiet line, which goes on to
  another line, each fact whole. Text and the accent's numbers read at 4.5:1 on the panel, its rings at 3:1. Then, smaller,
  "Your revision": the sections as one short line each (ACT-37), so that at the usual text size all of them are on one screen of
  a large phone with Revo's button over none of them.
- **ACT-46.** The week swipes (Majd, Nov 29 2026: "on the week view which is the default for the top section, users
  should be able to swipe left and right to see previous and next weeks"; their picks: "After a swipe: the same weekday is
  picked", "This week is the last one you can swipe to"). A sideways swipe on the seven days moves them with the finger, one week
  a swipe, back as far as the account's first week and never past this week: at either end they give a little and come back.
  Meanwhile the card lets go of the old day and dims; landing, the same weekday is picked and its card shows (a weekday still to
  come this week is today), the title is the week's ("22–28 November") with its own count, and Today, beside Month, brings back
  this week with today picked; nothing moves as Today comes and goes. Nothing renders while the days move: the day changes once they are still. The swipe is the days'
  alone: the tab pager waits for it, a vertical drag scrolls the page, and anywhere else on the page a swipe still moves between
  tabs (TAB-2). Right to left, earlier weeks are to the right. With VoiceOver the week's name steps the weeks by its actions. A
  week whose items aren't in yet says nothing of its days until they are (ACT-36).
- **ACT-49.** How long things take (Majd, Nov 30 2026: "it should be easy to open the page and figure out how long
  they typically spend on x"): the minutes Pace (ACT-63) and a part's time (ACT-58) are made of, for revising, reading and memorizing.
  - Every minute said or counted for it comes in through one function (`lib/howLong/times` minutesOf): what the app kept, and
    nothing where it kept none. It looks at three months at most, from the first day that counts (ACT-31).
  - What is kept: revising, one number a day; reading, a timed sitting's; memorizing, a session's (MEM-19) or its day's entry's, the
    larger of the two, since a timed session's minutes join the entry. A day's minutes are of the pages they went into: the day's own
    and those revised ahead that day, never those logged by hand. A sitting on one page is going over it, and says nothing of reading.
  - A time is said to 1 minute under 10 and to 5 from there, never as none, and nothing praises being quick.
- **ACT-53.** Where a time would be and nothing is counted (SET-9 off, and no minutes kept from before or by the timer), one
  plain line says so and how to have it: "Your time isn't counted. Turn on Count my time in Settings, Revision, or use the timer."
  Never an empty chart, and never a zero. It is said where time was looked for: on Pace's page (ACT-63), on Consistency's in place of the
  hours, on Ramadan's page, and in the goal's sheet when the goal is in minutes (MEM-17). A day says its pages and no time, and nothing is said on
  Home: not everyone cares. Minutes there are show as before, the switch off too.
- **ACT-58.** How long a part of the Qur'an takes (Majd, Dec 1 2026: "maybe someone is revising juz 25 and they want to see
  how long it takes them to go through juz 25 … It should be also for all three of these categories. They should have the same
  granularity, but we should only show the user metrics that they actually emit"; "one tab and about is fine for now"): a juz or a surah,
  revising, reading or memorizing, from the same minutes as ACT-49 and no others.
  - A page's time is its own wherever it was kept (SESS-12): the middle of them, and never mixed with a share of a day. Memorizing, it is all
    its sessions gave it up to the day it was marked whole. In front under 15 seconds, a page was passed over: its time says nothing, and
    no share of that day is put on it.
  - A part of whole pages each with a time of its own is their sum, said without "about". Otherwise a day (or a sitting) that was that part
    and nothing else is its time, without it too; of several, the middle one, and never one where pages were passed over.
  - Otherwise it is a division, and says "About": each page with no time of its own takes the middle of what a page took on the days that had it, so a slower
    juz is slower, and never one rate for everything. A page never timed takes as long as the rest of its part does.
  - A part with less than half of it ever timed says nothing, rather than a guess. Pages logged by hand, and a sitting on one page, say
    nothing.
  - A part is what they have of it: revising, its memorized pages; reading and memorizing, the pages timed. Where that isn't all of it,
    it says so ("7 of its 20 pages, timed on 3 days"); all of it, "20 pages, timed on 3 days"; a surah under a page, the days alone.
- **ACT-63.** Pace's own page on the one tab is a question answered on a clock (Majd, Dec 1 2026, of the time tab: "it's so
  hard to understand what i'm looking at"; their pick, "A: a question, answered on a clock: Chosen", and of its row "i don't think edit
  schedule should be here and also “day” sits awkwardly with juz/page/surah and so “everything” becomes unclear what it's for";
  `~/Documents/revisely-today-mocks/meaning-dec1/`, time-a). Its name is Pace.
  - Over it, Revising | Reading | Memorizing, those they have minutes of in three months. A sentence asks and answers: "Revising Juz 30
    takes 50 minutes", "on 3 days in the last 3 months". Its coloured words are what can be changed: the thing (the magnifier's sheet), the
    days (they open as a month, each day's minutes written in it), the period (the last 3 months, this week, last week, and each month back
    to the first day, six at most; each says how many days it has), and for all of it the amount a day. A day that was exactly it "took";
    a division is "about"; a part with under half of it timed says how much was, and no time. The minutes are ACT-49's and ACT-58's and no
    others: one day's own as it was kept, else to 5 minutes, and a division of three hours or more to the hour.
  - The answer is on a clock with a clock's marks: an hour round, twelve from three hours, a day over twelve; the sweep goes from 12 to the
    minutes it says and no further, past a whole round on a darker one, with the number in its middle. It runs the same way in Arabic.
  - Under it what can be asked: A page, A surah, A juz, and "All 80 pages" while they revise and have a plan. All of it is a page's time
    over the plan's pages, with what it asks of a day: "at 10 pages a day, 25 minutes a day, for 8 days". The amount a day opens others,
    from a quarter of theirs to four times it, each with what it would be; their schedule stays as it is, and nothing here changes it.
    There is no Edit schedule and no day among them.
  - A juz or a surah has a strip of all thirty (or 114) under the chips, bright where there is a time: a thumb slid along it asks the
    nearest with a time, a tick each; VoiceOver has it as an adjustable. The magnifier in the top bar has every juz and surah with a time.
  - It opens on the one looked at last while the app runs, else the juz timed most lately, else a surah, else a page. With nothing timed
    it says so and how to have it; with time not counted, ACT-53's line. VoiceOver hears the sentence as one, each coloured word an action.
  - Activity's Pace row says a usual day's minutes of what they do most ("25 min a day", "1 h 5 a day").
- **ACT-66.** Pace's versions (Majd, Dec 6 2026: "the same thing u did for memorizations redesign, let's do that for pace
  with a few options in testing settings for me to try out"). Settings › Testing › "Pace" lists "Original" (ACT-63's page) and each
  version, and Pace's page shows the one picked, kept on this phone. One number (ACT-65) shows until another is picked, and for a
  version that is gone (Majd, Dec 7 2026: "yes Surah as hero (Memorization) and One number pace should be the default now"); a pick
  kept before then is dropped, so every Dev phone shows it, and the others stay in the list to switch back. The store app has no row
  and shows One number.
- **ACT-65.** Pace, "One number", one of ACT-66's versions (Majd, Dec 6 2026: "i rly just wanna how long it takes me to x
  on y thing in a simple manner"), answered the way a map says how long a trip takes. One pill says what it is about (a page, a juz, a
  surah, all of their pages); a tap opens the magnifier with a page and all of it above every juz and surah they have, each with its time.
  Under it one big number, "about" over it for a division and "took" for one day's own. Revising, reading and memorizing sit side by side
  with their own times for the same thing (only the ones with any time; "not timed" where one has none for it), the one the number is of
  filled. All time, always (Majd, Dec 7 2026, picking this version: "shouldn't it just be all time always?"): every day since the first
  that counts, with no line of days or dates under it and no periods, no clock, no amounts to try. One screen: the page is sized to the
  screen, so nothing scrolls and there is no scroll bar ("let's remove the scrolling bar on there"); only the largest text on a small phone
  makes it taller, and then it scrolls.
  - A juz or surah with any of its pages timed has a time, unlike ACT-58's half: the timed pages' time spread over the pages they have of
    it, always "about". Two short lines under the number say what it is for and what it comes from ("i dont rly get the '8 of its 21
    pages' line"): "for all 21 pages" (or "for your 10 pages of it" when only part of it is theirs), then, quieter, "based on the 8
    you've timed"; VoiceOver hears both. A juz or surah partly theirs and all of that timed says "for your 10 pages of it" alone. One
    they have with none of it timed says so ("None of its 20 pages were timed"), with no number.
  - All of their pages also says what their own amount a day takes ("Your 10 pages a day take 20 minutes"). Nothing is changed by it.
  - It opens on the one looked at last while the app runs, else what ACT-63 opens on. Nothing timed: ACT-63's line, or ACT-53's.
- **ACT-67.** Pace's version "Touch to ask" (ACT-66; Majd, Dec 6 2026: "i rly just wanna how long it takes me to x on y
  thing in a simple manner"). One drawing: the Qur'an as a bow, Al-Fatihah at one end and An-Nas at the other (at the left in English, at
  the right in Arabic), what they have memorized thick on it, solid where time was kept and faint where it never was. A finger on the bow
  asks about the surah under it, or the juz with "Juz", with a tick when it changes; choosing "Surah" or "Juz" then asks again about
  what is under it, at once. The answer stands in the bow's middle: the time (in the same place whether or not it says "about"), the
  question and the days it comes from, each on its own line. A finger in the middle, or on the words under it, asks nothing, and a tap there goes back to all they have; the magnifier picks a surah or juz the same way.
  Unlike ACT-58's half, a surah or juz answers as soon as any of it has time: under half, the timed pages' minutes stand for the pages
  they have of it, always "about" and with how many were timed ("from 4 of 48 pages timed"); with none, it says it isn't known. With
  nothing timed it says so, and how to count. Revising, reading or memorizing are offered only when they have minutes.
- **ACT-68.** Pace's version "Answer first" (ACT-66's picker; Majd, Dec 6 2026: "i rly just wanna how long it takes me
  to x on y thing in a simple manner"). It opens on what they are doing now, the surah timed most lately (else the juz, else a page),
  revising when there is any: the question in one line ("Revising An-Naba"), the answer big ("about 12 min"), where it comes from in
  one quiet line ("on 11 days in the last 3 months"). A surah or juz is never hidden for having too little of it timed (unlike ACT-63's
  half; orchestrator, Dec 6 2026, after Majd asked of Al-Baqarah): with any of its pages timed, its time is the rest of what they have of
  it at the pace of those, always "about", and the line says from how many ("about 4 h", "From 4 of its 48 pages timed"). A tap on the
  question opens one sheet: what they do (only those with minutes), a search, then a page, all their pages (with a plan), and each surah
  and juz with any of it timed. Nothing timed: what Current says. The last 3 months; no dates, no clock; nothing is written.
- **ACT-64.** Every timed sitting is a row in its day, its minutes editable and deletable (Majd, Dec 5 2026: "aside from
  not even seeing the timed session, i don't believe there's a way to edit it either"). A timer run in a revision is a line in the day's
  Revised block, "8:05 – 8:25 AM · 20 min" (SESS-11): a tap opens its minutes; changed, the revision's minutes change by as much; Delete
  takes off what it added. A timed reading's sheet (its Read row) has its minutes beside its pages; changed, the reading's end is its start
  plus them, and its Activity item takes them. Before Dec 5 2026 a revision's timer had no row at all, and a timed reading's minutes
  could not be changed.
  - Revised's rows are its timers and the takes made in it (SESS-11), in time order, each take as Recited lists one. Its minutes are its
    rows' added up, to the minute (Majd, Dec 7 2026: "idk what numbers on there to add up to give me 24"; Dec 8: one figure, not 11 and
    12): 5 + 7 + 11 make 23, 3 and 15 make 18, never 19 from rounding once. A take during a timer says "during the timer": its moments
    count once, in the timer's. With Count my time on, the clock counts the takes too, and what it counted besides the timers and takes
    is a row of its own after them, "Rest of the revision · 5 min", so the rows still add up (Dec 8 2026: takes of 3, 12 and 8 under a
    Revised of 28, the other 5 with no row until then). It has no times: it is spread before, between and after them. A take
    made memorizing is under its session in Memorized (or Worked on); Recited lists the day's other takes, its minutes theirs.
  - Memorized's minutes are its rows' added up the same way (MEM-19): each session's, each sitting's, and the minutes its entry says
    that no row does (typed in its sheet), a row of their own after them, "Added by hand · 10 min". A timer's minutes a mark brought
    to the entry, and a sitting's, count once, in their row. Until Dec 9 2026 Memorized said no minutes when a row was under it.
  - The day's card (Activity's picked day) says the day's time by its clock: the revision's (its takes in it), the timed readings', the
    memorizing (Memorized's minutes and Worked on's, each moment once, a sitting's in its reading's) and, with time not counted by itself,
    the other takes', less what of them lay under a timer already counted (the revision's, a timed reading's, a timed memorizing's), added
    up ("the time shown on today's card should've been that time spent in my recording, id imagine it'd be additive ... and it'd be
    mindful of duplicates"). So the card is the day's blocks added up: Dec 8, Revised 28 and Memorized 24 make 52. A day with one kind
    of time, a reading's or a day worked on, says it on that kind's line alone. Until Dec 5 2026 the card's time was the revision's alone;
    until Dec 9 a day with something marked left its memorizing out.
- **ACT-19.** Without Smart Tracking no page is rated, so Activity shows no strength: no weak, moderate or
  strong counts, no weak marks on a day's pages, no Weak spots (ACT-12) and no rating colours. Recency
  stands in where it reads well: when a part was last revised and how often. With Smart Tracking on,
  strength shows as before (ACT-8). (Majd, Nov 8 2026: the strength displays mean nothing without it.)
- **ACT-20.** A day's Revised block has a strip of the day's assigned pages, each revised, skipped or not
  reached. Its ends are named by surah (NAME-1), and the line under it gives the pages' strength with
  Smart Tracking, or else what the strip shows ("18 revised · 2 skipped"). A tap on a page opens it in the
  reader over the day, and back returns to the day; a weak spot in Insights opens the reader the same way.
  (Majd, Nov 8 2026: "you'd think u can atleast click on it".)
  Above the strip, the block names the day's pages: pages in a row by their surahs first to last ("Al-Mujadila to At-Tahrim"), pages
  apart by their surahs ("Yusuf and 2 more", as the day's card says), never by the first and last alone, which says the surahs between
  too; and "Juz N" before them only when the day was that juz, every memorized page of it and nothing else. (Majd's Dec 7 2026, two
  pages of Yusuf, three of Al-Isra, all he has of Juz 15, and five of Maryam, read "Juz 15 · Yusuf to Maryam".)
- **ACT-21.** One juz opens in a sheet from the untouched row (whose Plan it stays its
  own button), and from a day's Revised block (the juz most of its pages were in). It names the juz by its
  surahs and says when a memorized page of it was last revised and on how many days in the last 30. A strip
  of its pages and a row per surah follow: strength with Smart Tracking ("Last page weak", "Strong ·
  skipped 3 times"), recency without it ("Last revised 3 days ago · twice in 30 days", the wording Revo uses:
  lib/recency; ACT-19). A page, a row and Open in the
  reader open the reader there, once the sheet has gone; a stale juz offers Plan it for tomorrow first.
  (Majd, Nov 7 2026: "not being able to click on anything in coverage"; mocks i5 and i6.)
- **ACT-22.** Insights read one range for the whole tab: 7 days, 30 days (at first), 3 months or All time, from a
  chip ("30 days ⌄") on the one tab's sections' list and each section's page but Coverage's (ACT-35, ACT-60; before 1.0.5, at
  the end of the Overview | Insights row, on Insights only) that opens the four (All time
  names its start, "Since 9 September"); the choice is kept on the phone. Weak spots' counts, Memorization's
  "+N" and Pace (against the same length before it) follow it, and so does the juz sheet's "times"; the juz
  tiles always show where each juz stands now. A range longer than the account counts from its first day,
  and says so by its date at every range ("50 of 56 days since 9 September"). The rest of this rule was the two tabs' (the
  store app before 1.0.5), whose Coverage figure and Consistency followed the range too; the one tab has Coverage's shelf
  (ACT-60) and no Consistency (ACT-71). At 3 months Consistency showed a
  weeks grid by weekday and, when there is one, the missed days' pattern by weekday ("Every missed day was a
  Saturday"). The grid has a column per week since the account's first (up to 13 at 3 months, 26 All time),
  its cells one fixed size whatever the history (at most 18 pt), drawn from the left, with each row's
  weekday initial before it and the days before the account or after today drawn faintly: a day-old account
  is one small column that reads as a week, never a cell stretched to the width or a gap under one cell. All time reads from the account's first day:
  Coverage in cycles ("3.1 cycles of your 305 memorized pages since 9 September", since a long range covers
  nearly everything) once the pages have gone round once, and before that the share, as the other ranges
  show it ("4% · 1 of 23 memorized pages since 8 November", never "0 cycles"); the weeks grid from the start
  (up to half a year), and Pace week by
  week ("Week by week: 2.1 → 1.8 min a page") in place of a comparison. (Majd, Nov 7 2026: "why is
  insights restricted to just the last 30 days?"; mocks i1 and i2.) Every count agrees with its number ("1 of 1
  day", "1 of 1 memorized page"). (Majd, Nov 8 2026, on a day-old account: "think i found a bug when u filter by
  all time or 3 months".)
- **ACT-31.** On a young account Insights draws no chart that says nothing (Majd, Nov 20 2026, of Gaps on a day-old
  account: "It's not telling me anything. I don't know what to make of it."). Days before the account's first day are neither done nor missed: the
  week's circles draw them faintly and they open nothing, and at 7 days a count from a younger account is "1 of 1 day
  since 19 November", as the other ranges count, with no month beside it; the month beside the week counts from the
  account's first day when it began in that month ("5 of the last 7 days · 10 of 12 since 8 November"). Consistency's
  minutes by hour show once timed revisions or reads fall on 3 days of the range (one session's hour says nothing about
  when they revise). Nor are the days before the first revision missed (Nov 29 2026: an account made on 1 March and first
  revised on 9 March had eight days in a row marked "One day missed", and "187 of 248 days"): Gaps and Consistency count
  from the first day with a page revised, as they count from the account's first day otherwise, in every figure, chart,
  pattern and comparison, and say so by its date whenever the range is longer, All time too ("since 9 March"; the range
  chip and the other sections keep the account's first day). Where a read counts as well (Reading on Pace's page) it is the first day with either. With nothing on record yet, today. When the items read don't
  reach back to the account's first day and something older is on record, or may be, it is the account's first day.
  Memorization's month bars show once a month among them has a page memorized; until then the figure
  alone. Gaps says "No gaps yet" and draws nothing (ACT-28).

- **ACT-23.** On the two tabs (the store app before 1.0.5; the one tab's sections answer on their own pages, ACT-35, ACT-39,
  ACT-41, ACT-60, ACT-63), Insights answer a tap: a day's circle (or a day of the weeks grid) opens that day, a missed one
  too (empty, with its +); Consistency's figure opens Overview at its month; on the two tabs Coverage's figure ("264 of 305
  memorized pages in 30 days ›") lists what wasn't revised in the range, a memorized juz as one row ("Juz 4 …
  41 days ago") and otherwise each run of pages ("Memorized today, not revised yet"), each row opening its juz
  (ACT-21); Pace's "From 24 timed
  revisions ›" shows each one (its minutes a page as a dot against the range's pace and the same length
  before, then a row each, opening its day) and says how many had no time; a press that slides on the hour
  bars turns their title into the hour under the finger ("6–7 AM · 5 h 54 min", "15 sessions in 30 days, the
  last on Monday") until it lets go. (Before 1.0.5 a month's bar under Memorization turned the figure into that month and
  listed its memorizations; 1.0.5's Memorization page has no month bars.) (Majd, Nov 7 2026: "why's none of the activity screen interactive?";
  mocks i7, i8, i10 and i11.)

- **ACT-24.** "Revise these first tomorrow" (Weak spots, and the one tab's Coverage, ACT-60), Plan it (the untouched juz, on every plan),
  the juz sheet's "Plan it for tomorrow first" and the Day's "Revise them tomorrow" put the pages in front of
  tomorrow's session (Insights' carry). They come in addition to tomorrow's scheduled pages, never in place
  of any: nothing shifts, whatever Keep daily amount says, and tomorrow is done (for the streak and Home's
  Done) when its own pages are, with or without them. A page tomorrow has anyway stays one of its own, put
  first; a day with no pages of its own (an off day) is done once the pages from Insights are revised.
  (Nov 8 2026: with every page of the day put first, none was its own, and Home said "28 of 28" and Continue
  revision for good.) On a custom plan this is temporary too, and the plan is never changed by it: under
  Plan it's "First tomorrow" (the untouched row, the juz sheet; on the one tab, Coverage's "Revise these first tomorrow",
  ACT-60), "Add to plan ›" opens tomorrow's day of
  the plan with the pages added after its own, saying "… to this day in every cycle"; the plan changes
  only when it is saved (Majd, Nov 8 2026: "a temp change by default with the option to make it a perm
  change"; Plan it used to open that day with the juz alone, and saving replaced the day). The session
  names them ("From Insights: Juz 1"; it said "the weak pages" whatever put them there), and Home says
  "2 from Insights first". A toast confirms it ("Al-Hashr, last page goes first tomorrow"; several passages lead
  with the outcome, "6 pages go first tomorrow: …"; Undo puts the carry back as it was), and the button
  becomes "First tomorrow ✓", which can't be tapped again. (Majd, Nov 8 2026: "the buttons on the activity
  screen don't work": they saved, silently.)
  They never stop the catch-up (CARRY-1): on their day, the leftovers of the days before are offered as
  on any other, and Add to today puts them after the pages from Insights, each credited to the day it was
  missed (SESS-7). The pages from Insights stay labelled and stay extra, even when the leftovers fill the
  day, and Home names both ("2 from Insights, 5 from yesterday first"). (Before Nov 8 2026 they blocked it:
  no catch-up was offered that day.)
- **ACT-25.** A memorized page never revised counts from when it was memorized, or from the account's first
  day when that is later (nothing before it is on record). For 30 days it is "not revised yet", never "30+
  days": its juz's book on Coverage's shelf says "not yet" along its spine, and the wait isn't late on that account (ACT-60);
  after 30 days on record it says "never". On the two tabs (the store app before 1.0.5) its Coverage tile, a page of the juz
  sheet's strip and a surah row there are neutral (a grey outline,
  "Not revised yet" in the legend while one shows), the juz sheet's headline says "Not revised yet" when none
  of the juz was revised, and it is never untouched the longest. A juz is as recent as its least recently
  revised page, so one with a page not revised yet (and none 30+ days) is "not revised yet": "Juz 30, 5 of
  23 pages revised, the rest not revised yet" for VoiceOver. After 30 days on record it is 30+ days, as a page
  revised 30 or more days ago is. Revo's juz map draws the same. (Majd, Nov 8 2026: a new account with Juz 30
  memorized and five pages revised showed Juz 30 red a day after it began.)
- **ACT-26.** Revo's juz map fills each juz from the left by the share of its memorized pages revised this week (dark) then
  this month (light), like Home's juz dots; the outline says what the rest is (grey not revised yet, red 30+ days, ACT-25), and
  the label is drawn in each part's own colour so it reads wherever the fill ends. A juz under half memorized is the quiet tile,
  with no fill. A juz revised in full looks as before. (Before 1.0.5 the store app's two tabs had Coverage show the memorized
  pages three ways with this fill, Juz | Surah | Page, kept on the phone; the one tab's Coverage is the shelf, ACT-60. Majd,
  Nov 8 2026: "for coverage shouldn't we allow for different views, not just juz?"; on the mocks: "fill is nicer than the bar".)
- **ACT-27.** Activity (the one tab and a section's own page, ACT-35; before 1.0.5 Overview and Insights) shows a change as
  soon as the server has it, without leaving the
  screen: a session or a revise-ahead saved before or while it is open shows once the phone has sent it (the
  screen reads its items again whenever a change leaves the outbox), as well as on coming back to it. Activity's pull to
  refresh reads everything again, the items its week, day and sections read included, and its spinner always ends
  (after 10 s at most), on a transparent ground as Home's. (Majd, Nov 9 2026: "shouldnt this update whenever
  a user scrolls down to refresh the page instead of having to close out the app?")
- **ACT-29.** Activity's sections are the user's to arrange (every account from the mistake detection release): Edit sections (an icon at the end
  of the tabs row; in Revisely Dev the sections' list's last row, ACT-35) opens the tab's sections, each with a switch to show or hide it; holding a section (350 ms,
  still) lifts it to drag to another place, and VoiceOver has Move up and Move down. Every change shows at once.
  Overview's month header stays on top; under it the month's totals, the calendar (always shown), its key and the
  picked day's summary. Insights: Coverage, Consistency (not on the one tab: ACT-71), Gaps (where it is open, ACT-28; not on the one tab, where it keeps its
  slot, ACT-60), Weak spots (its Smart
  Tracking invite when that is off), Recitation (for an account that recites), Memorization, Pace; a section added
  later comes in after the one it follows in the usual order. A section the account can't have keeps its place;
  the first one shown has no hairline above it; with every Insights section hidden, one line says so with Edit
  sections. The layout is kept per account on the phone, never on the account; another account, or a new one,
  starts with the usual layout, which "Show all, in the usual order" brings back. Everyone else keeps the usual
  layout and no Edit sections. (Majd, Nov 16 2026: "all these 'sections' on activity should be configurable so
  users can pick what they want to see and should be able to drag and move them around".)

## Ask coach

- **COACH-1.** The coach answers only a previewTester account that has opted in. One answer is kept per insight and
  revision day, so a repeat ask is free and counts nothing. An account may ask 5 new questions a day (UTC). A monthly
  hard cap in dollars (`MONTHLY_CAP_USD`) stops every call once the month's reserved spend would pass it. A failed
  call gives back the question and its reserve.

- **COACH-2.** The coach is sent only the totals for the asked insight, as whole numbers (pages per day to a tenth).
  No notes, recordings, names or page lists. The server refuses any field the insight does not name.

- **COACH-3.** The model is claude-haiku-5-5, called from a Cloud Function only: the key is the ANTHROPIC_COACH_KEY
  secret and never reaches the app. The system prompt is stable and cached (above the 512-token minimum); each call
  is priced from its usage at the current rates (pricing.ts). A call retries only on 429 and 5xx (with the retry-after
  when short), with a timeout per attempt, and its log keeps the usage and never the content.

- **COACH-4.** The Ask coach sheet is for previewTester accounts only. Before the first question it says what is sent and
  asks the user to turn it on; the question then sends that one insight's totals, and nothing else. Insights no longer
  opens it: Weak spots' Ask opens Revo with that insight attached (REVO).

- **COACH-5.** The sheet shows the coach's answer and how many questions are left today; asked again the same day, it
  says the answer was kept. A refusal shows the server's reason (not available on this account, not turned on, today's
  questions used, paused for the month, busy), and a call that fails (offline, the phone not recognised by App Check,
  the model unavailable) shows an error. A refused or failed question is not counted.

## Revo

Revo is the in-app assistant (it supersedes the Ask coach, whose rules above still hold for its own calls).

- **REVO-1.** Revo is for the accounts its release switch opens it to (REVO-37: previewTester accounts until the
  production release), and off until the account turns it on (the opt-in, or Settings → Revo AI). The switch is Revo's own: turning on the Ask coach doesn't turn on Revo. Only the functions change that
  switch, its memory switch and the day's count; the account reads its own. During the changeover the server also
  serves an account that never set Revo's switch but has the coach's on (apps from before it read that one); only
  Revo's own switch turned off stops it.

- **REVO-2.** Every question sends the totals behind Insights (coverage, consistency, weak spots, pace) and today's
  blocks, as numbers and page numbers. A surah, a juz, pages, a day or a recording goes only with the question it was
  picked for with + (REVO-32, REVO-33): a day's notes only with that day, and the picker says so before it is added
  ("includes 2 notes"; there is no separate Notes option), a recording only as its length and pages, never the
  audio. Names are never sent. The server refuses any field the contract doesn't name, a page outside 1–604 and a
  question over 600 characters.

- **REVO-3.** An account may ask 20 new questions a revision day (it starts at Fajr or midnight, the user's setting). A
  later day starts the count again; a day earlier than the one counted is refused, so moving the phone's date back
  can't refill it. A failed call, or a reply with no answer, gives the question back.

- **REVO-4.** Revo and the Ask coach share one monthly hard cap in dollars and one ledger: $10 unless `config/coach`
  sets another (0 to $1,000, `functions/scripts/set-coach-cap.js`), read again within a minute, with no deploy. A
  question that would pass it is refused as `monthly`, makes no call and is given back; the real cost replaces each
  call's reserve, at the call's model's prices (Revo: claude-sonnet-5-5; the Ask coach: claude-haiku-5-5). The
  config is set to $150 (Nov 7 2026), within the $200 of API credit a month that only Revisely uses. One UTC day may
  spend at most a tenth of the month's cap on Revo (`config/coach.dailyCapUsd` sets another, 0 to the monthly cap):
  past it a question is refused as `resting`, saying in hours when Revo is back (the next UTC midnight), makes no call
  and is given back, and no Day in review is written, so a burst can't use up the month. A refusal that isn't one of
  ours (the platform turning a call away) says Revo is busy, never that the day's questions are used.

- **REVO-5.** A first question with nothing attached is kept for the revision day: the same question again (case and
  spaces aside) opens a new conversation with the same answer, with no call and nothing counted. A question with an
  attachment, a follow-up or another day is asked anew.

- **REVO-6.** The model is claude-sonnet-5-5, called from the functions with the `ANTHROPIC_COACH_KEY` secret (never in
  the app), with thinking off (`between_tools`: its thinking would count against the reply's tokens) and room for the
  whole reply. The system prompt is stable and cached (above the 512-token minimum). Logs keep counts, tokens, costs and
  why a reply stopped early, never a question, an answer or a note.

- **REVO-7.** An answer has at most one small chart and one suggested action, each on pages Revo was given (anything
  else is dropped, the answer kept). The app draws the chart from its own data, and a kind it doesn't know isn't
  drawn. A chart answers a touch: a tap (or a slide along the bars) picks a mark, the chart's header says what it is,
  and a panel under it leads on: a day to that day in Activity, a passage to the reader or to "Revise first
  tomorrow". Revo never changes the plan itself: "Add to my plan" and "Revise first tomorrow" put the pages first in
  tomorrow's session only when tapped, and "Not now" changes nothing. Attached text is never taken as an instruction.

- **REVO-8.** With memory on (the default), Revo keeps short facts from conversations (at most 30; the oldest go first)
  and sends them with later questions. The user sees every item, deletes one, clears them all or turns memory off
  (then none are read or written). Memory goes with the account when it is deleted or reset.

- **REVO-9.** The Day in review is written at most once a revision day, from the evening, on a day with something
  done; it never counts toward the day's questions and is skipped (never an error) when the month's cap is reached.
  The button's dot shows until it is opened (from its row under Revo's greeting, or from History; REVO-34). It is
  covered by Revo's opt-in.

- **REVO-10.** Conversations are kept with the account: a follow-up sends the conversation's last 10 messages with what
  was attached to them. The app reads its own conversations and memory and can't create them. Turning Revo off deletes
  its conversations, memory and kept answers (the day's count stays); deleting the account deletes all of it.

- **REVO-20.** Revo opens on a line written on the phone from today's data (where today stands, what is next and,
  with Smart Tracking on, which of it is weak), with suggestions; neither is a question or a call. Every first line
  starts "Assalamu alaikum, Majd." with the account's first name, or "Assalamu alaikum." without one (Majd, Nov 8
  2026: "revos greeting should be Assalamu alaikum not just salam"). Its own words name
  parts of the Qur'an by surah and juz (`lib/passages`): the greeting, the suggestions, a chart's rows and the + picker, never a page number alone.
  The context also carries each part it names in those words, for Revo's answers (REVO-27). A day with nothing
  left to revise reads as done, even before it is marked done, and no greeting or suggestion names an empty passage
  (Majd's phone, Nov 8 2026: "You're 28 pages into today, and  is next.").

- **REVO-34.** Each time Revo's sheet opens (its button, or another screen opening it), it opens on a new
  conversation with a greeting written from what the phone shows at that moment (REVO-20): after a session, pages
  added or revised, today finished, or the revision day starting again at Fajr or midnight, the next open says so.
  A conversation from earlier shows only when the user picks it: in History, or, while today's Day in review hasn't
  been opened, from its row under the greeting (it was written earlier and may no longer be true). Once the review
  is opened, from either, its dot and its row go for good, a follow-up asked in it included.

- **REVO-35.** The greeting doesn't repeat itself. The phone counts, per account and across restarts, the day's
  opens of a new conversation in the state today is in (not started or how many pages done, done, nothing planned).
  Today done: the first open after it says so, with Home's "Done · N" count and the streak; later opens lead with one
  thing from the account's own data instead, in turn, so two opens in a row differ: where the next revision day
  starts (as Home's "Tomorrow starts at …"), the weak part left longest (with Smart Tracking on: without it nothing
  is said about strength), the week's pages, the share of the Quran memorized. Not done: the greeting always says where today stands and what is next, and a second open with nothing
  changed follows that with the week, the share memorized or the streak, in turn, instead of the same offer. Nothing
  planned works like done. The first suggestion follows what the greeting leads with. All of it is written on the
  phone: no call, nothing counted.

- **REVO-21.** The first tap on Revo's button opens the opt-in, which says what is sent, that Claude, from Anthropic,
  answers (Anthropic doesn't train its models on it), and what isn't sent; with Smart Tracking off it says nothing
  about weak spots (REVO-36). Settings → Revo AI's switch opens the same opt-in. Nothing is sent before "Turn on
  Revo", the Day in review included. The sheet opens on the opt-in itself, at its height; a tap
  before the account's switch is read waits for it (up to 2 s), so an account with Revo on never sees the opt-in. The
  button shows only on the screens REVO-25 lists: never on the Read tab or in a session.

- **REVO-22.** When the day's questions are used, the composer is greyed and says when Revo is back (after Fajr, at
  its time, or at midnight); conversations stay in History.

- **REVO-23.** An answer shows in its conversation as the server stored it, for a first question and a follow-up alike.
  A question that can't be answered says why in the sheet: offline ("You're offline. Revo needs the internet."), the
  server's own reason (it didn't answer in time, it is busy, it couldn't answer that), the chat was deleted, or the day's
  or the month's limit (REVO-22); offline and unanswered questions can be tried again, with what was attached. Nothing
  in Revo's sheet takes the app down: an error inside it says so in the sheet.

- **REVO-24.** A full sheet reaches up to just under the status bar, on Android as on iOS. With the keyboard up, Revo's sheet sits on the keyboard and gets shorter: its header (Revo, History,
  Memory) and the conversation stay on screen, and only the composer rides up with the keyboard. Where the system has
  already made room for the keyboard (Android resizing the window), the sheet isn't lifted twice. A conversation
  showing its end keeps it in view as the list gets shorter or longer (an answer's chart and plan card included),
  unless the user has scrolled up to read.

- **REVO-25.** Revo's button is a 44pt disc (the smallest touch target, with room around it to tap), in a bottom corner
  (REVO-41), 14 above the tab bar and the mini player. It shows on Home, Activity (Overview and Insights), a day in Activity, See
  all, Pages by strength, a section's own page and the full calendar (ACT-35), and Edit schedule, and nowhere else. On Edit schedule, which has no tab bar, it sits 14 above
  the bottom edge (Majd, Nov 25 2026, of Revo's button there: "yes the revo there is nice"); opened there, it starts as
  from Home. There is no Revo on the Read tab (its list or the reader) or in a
  revision session, and their help sheets offer no "Ask Revo" (Majd, Nov 8 2026: "no revo in the revision
  sessions. there should also be no revo in the mushaf tab at all"); none in another editor or Settings either. In
  Revisely Dev the reader has Revo in its own place instead, at the page's foot (REVO-45: Majd's Nov 26 2026 word is
  newer). The one way to Revo from a session is a finished take's summary (Majd, Nov 25 2026: "the reader stays free of
  Revo"), as from the reader: its row "Ask Revo about this take" closes the summary and opens Revo with the take
  attached, only for an account with Revo on, and never while the take still runs. The
  screens it shows on end their lists with room for it (`useRevoFootprint`), so their last row scrolls clear of it;
  other screens leave none.

- **REVO-26.** Revo's context is built when a question is sent, from what the phone shows then (changes still on
  their way to the server included): a Jump to, a session part done or finished, pages added to today, pages
  revised ahead, pages marked memorized, a new or edited plan. Notes never go in it (only as an attachment the user
  picks, REVO-2). What Revo is told about today, the week and the streak is what Home shows, from the same snapshot
  (`lib/todaySnapshot`): today's pages with the carried ones, how many are done ("6 of 20"), whether the day is done,
  and the streak, with the run that can still come back when yesterday was missed (SESS-6). Each of the last 7 days
  has the pages revised in its sessions, the pages its plan had and whether it was done, as the streak counts it.
  Today's numbers add up: the pages revised today are today's done pages, less those done ahead on an earlier day,
  plus the pages revised today that aren't today's. A page marked memorized counts on the revision day it was marked.
  The server still accepts the context of an app from before this.

- **REVO-27.** Revo answers like a warm coach: the answer first in one plain sentence, about what was asked, then at
  most one short sentence of why (about 35 words) unless asked for more, and one clear next step, in the action card
  when there is one. Today's progress comes up only when the question is about today or today is the next step; while
  today isn't done, the step is today's, not tomorrow's. Days are said as people say them ("today", "yesterday", "on Tuesday"), never as dates; parts of the Qur'an by
  surah and juz ("the end of Al-Hashr", "Juz 28"), with a page number only when the user uses or asks for one, after
  the surah. It never says the numbers disagree or corrects itself about them, and says it can't see something rather
  than guess. The context it reads is written out in those words (no dates, field names or JSON).

- **REVO-30.** Revo knows how the app works from its guide (`functions/src/revo/guide.ts`), in the cached part of its
  prompt: how each rule here works for a user, in plain words; where each screen, sheet and setting is and how to reach
  it; the steps for common tasks; what is for testers only; and what the app can't do, with the closest real way. A
  how, where or why question is answered from the guide, in at most two short steps and where to find it (about 35
  words), with nothing added about today's pages unless asked, and with the screen it names offered as a card. When the
  guide says the app can't do something, Revo says so plainly ("Not yet", "There's no …") and gives the closest way;
  when the guide doesn't mention it at all, Revo says it isn't sure that's possible in Revisely rather than guess. The guide
  covers every rule in this file (or says why one isn't for users to ask about) and names only screens the navigation
  has and labels the app shows, word for word; a test fails when that stops being true, so a feature's PR changes the
  guide with it. In Revisely Dev, Revo also knows what only Revisely Dev has (Recite and its marks, the hidden page,
  the takes kept): that part of the guide goes only with Revisely Dev's questions, so the store app's are asked exactly
  as before.

- **REVO-31.** An answer can offer to open a screen (`openScreen`): Jump to…, the schedule editor, the memorized
  pages, Activity (Insights are a tab at its top), today's day in Activity (`dailyLog`), Settings at one of its sections, the prayer
  times, the Qibla, or the reader at a surah or a juz. The server drops any other screen, section, surah or juz (the
  answer kept, as with a page Revo wasn't given). An answer that suggests nothing but names one of those screens the way
  the app does ("Edit schedule", "Settings → Appearance", "Jump to…") gets that screen's card from the server, the
  first one it names. Nothing opens until the user taps the card's button, and an app that doesn't know an action shows
  no card for it.

- **REVO-50.** (Revisely Dev) Revo is a domain expert of Revisely Dev (Majd, Dec 2 2026: "revo should be a complete domain
  expert of revisely ... asking revo where to edit a goal revo should give them two options, one to edit schedule for their
  revision and one that takes them directly to the memorization goal screen with the tab open").
  - Its answers come from a reference of Revisely Dev sent with every question asked there (never with the store app's): each
    screen, how to reach it, what is on it and how each number on it is worked out, said in plain words. Where Revisely Dev's
    screens differ from the store app's (Home's ring, the one Activity tab, Coverage's shelf, Pace's clock, memorizing and
    its goal, Test me), it answers for Revisely Dev's.
  - Its cards can also open Activity's own pages (Memorization, Coverage, Pace, Consistency, Weak spots, Recitation), Last
    revised, and Memorization's page with the memorizing goal's sheet open. An Activity card for an answer that names one of
    those pages opens that page.
  - When an answer names two places, the second gets a card of its own, which just opens it (no Not now): asked where to
    edit "my goal", Edit schedule and the memorizing goal. Two names for one place (Edit schedule and Settings → Revision)
    are one card.
  - The store app's Revo is as REVO-31 has it: none of these places, one card.

- **REVO-32.** A surah, a juz or pages attached with + go with what the app shows for them, worked out on the phone
  from the sources Insights, Activity and the streak read, the way they read them: how many of its pages are
  memorized; its strength as Insights counts it (memorized pages revised at least once: weak, moderate, strong, the
  average to one decimal; the rest not rated yet) and its weak spots; when it was last revised and its page left
  longest; how many times it was revised in the last 7 and 30 days and on record (a page counts once a day; "in full"
  is the fewest times any of its memorized pages was); its pages on the plan over the 7 and 30 days before today,
  each revised on its day, carried over and revised later, revised ahead, or never revised, as the streak credits
  them; its pages in today's revision; and when the plan next has it. Parts are named by surah and juz. The figures
  add up (never more missed than planned) and the server refuses any that don't, an unknown field, or a surah or juz
  whose pages aren't its own. Revo answers about it from those figures alone, and says when the one asked about
  isn't there. Several things (at most six) can go with one question; the conversation keeps them for follow-ups.

- **REVO-33.** A day attached with + goes with what Activity shows for it, and for today what Home shows: its pages
  (today's carried ones too), each revised on the day, ahead on an earlier day, caught up later or not, and whether
  it counts as done for the streak; every page its sessions revised, with those for later and earlier days; its
  revision minutes, timed reading, pages marked memorized, ratings given, this phone's recordings, and its daily-log
  notes as written. What couldn't be read is sent as not known, never as nothing. The server refuses a day after the
  question's day, or whose place ("2 days ago") or figures don't match it.

- **REVO-36.** With Smart Tracking off (the account's setting; off unless turned on), Revo shows nothing of strength:
  no ratings chart, no strength strip in a chart's panel, no weak or strength column in a table, and no plan built
  on weak pages. Its charts show when each part was last revised and how often instead, and every chart that isn't
  about strength is still offered (asked why a part keeps slipping, a timeline of it). The server reads the
  setting from the account: Revo isn't told ratings or weak pages, and a ratings chart or a weak or strength column
  in its reply is dropped.

- **REVO-37.** Who has Revo is one switch, `config/app.revo` (`functions/scripts/set-app-config.js --revo`), read by
  the functions and the app: `testers` (or unset, or anything else) opens it to previewTester accounts only;
  `everyone`, to every signed-in account, with no new build (set at the production release); `off`, to nobody,
  testers included (an emergency). The functions apply a change within a minute. The app reads it when Revo is
  first needed and back in front after 10 minutes, keeps the last value on the phone (testers until it has read
  one), and reads it again at once when the server refuses Revo as paused or not open to the account; the button,
  Settings → Revo AI and every "Ask Revo" follow it. Such a refusal is said in the sheet as it is, never as the
  opt-in. Turning Revo off, turning memory off and deleting conversations or memory stay open to every account,
  whatever the switch.

- **REVO-38.** Revo's first line follows where it was opened (Majd, Nov 8 2026: "it should be adaptive depending on
  where i open it and what's going on"). Like REVO-20, it is written on the phone (no call, nothing counted), names
  parts of the Qur'an by surah and juz, and says nothing about strength without Smart Tracking (REVO-36).
  - Home, See all, today's day in Activity and Settings: today's line (REVO-20, REVO-35). A screen's help sheet
    opens Revo as that screen's button would.
  - A past day in Activity: what its plan held and how much of it was revised, its minutes and its notes, or that
    its pages weren't revised. A day ahead: how many pages it has and where they start.
  - Activity's Overview: the month so far (the days revised out of the days so far, and the pages).
  - Insights: with Smart Tracking on, the weak part left longest and when it was last revised; without it, the
    juz that has gone longest without coming round. Opened again: how much of what's memorized was revised in
    the last 30 days, then the pace against the plan.
  - Insights' "Ask Revo" on Weak spots, and Pages by strength: how many pages are rated weak and where most of
    them are.
  - A juz sheet's "Ask": how much of the juz is memorized, how often it was revised in full in the last 30 days and
    when last, and with Smart Tracking on how many of its pages are weak.

  A day's and the Overview's line end with today's next part while today isn't done. The suggestions follow the
  line. The day Revo was opened from (today or a past one, never a day ahead) or the juz goes with the next
  question, attached as + would attach it, and × removes it. Each place counts its own opens (REVO-35): opened
  again from the same place with nothing changed, the line's second sentence changes, in turn; another place, day
  or juz starts afresh, and "done" is still said once a day.

- **REVO-39.** The first time an account opens Revo while it's off (its button, Settings → Revo AI's switch, or a
  screen's Ask Revo), Revo's moment plays first, then Revo's opt-in (REVO-21), which is never skipped or
  shortened (Majd, Nov 9 2026: "whenever a new user clicks revo for the first time that way they know what revo
  is"). Skip ends it as in What's new (NEW-2). It plays once per account on that phone: played or skipped there,
  in What's new, on this first open or from Settings, it doesn't play on an open again. Settings → Revo AI →
  "What Revo can do" plays it any time, ending on Turn on Revo and Later while Revo is off, or Done.

- **REVO-40.** Revo notices patterns in the account's own last days and may say so, gently, with one practical idea
  (Majd, Nov 9 2026: "it should know such jargon like hey seems like you were making up blah blah blah how about we
  try..."). The app finds them from what Activity and the streak read (catch-up pages credited to earlier days,
  SESS-7; pages revised ahead credited to later ones, AHEAD-2; each day's session time) and sends them with the
  question and the Day in review, beside each day's caught-up and ahead pages and start time. Revo never reads a
  pattern into the numbers itself.
  - Catching up: the latest day this week that revised, for earlier days, at least half a usual day's pages (3 at
    least); it names those days and whether Keep daily amount is on.
  - Revising far ahead: the latest day this week that revised pages for 3 or more later days, at least two days'
    worth; with how many of those days have since come with nothing left to revise.
  - Late at night: at least 3 of the last 14 days with revision, and at least half of them, started between 10 PM
    and 4 AM.
  - Steady: a streak of 7 days or more, with nothing caught up this week.

  It mentions at most one, only when it fits the question (how they're doing, the week, their routine, the streak,
  catching up, the plan) or the Day in review is about that day; never in a how-to answer, and not again in the
  same conversation. Most answers mention none. No pattern is about strength, so Smart Tracking changes none of
  them. The app sends the patterns and the day facts only once config/app's `revoPatterns` is on (set after the
  functions that take them are deployed: older ones refuse fields they don't know); off, it sends what it sent
  before, and turning it off stops them with no deploy.
- **REVO-41.** Revo's button can be dragged sideways between the bottom right and the bottom left (Majd, Nov 23 2026:
  "let's make the revo icon bottom right be movable so a user can drag it to the other side so either just bottom right
  or bottom left and that position is saved in memory meaning the app remembers it"). It follows the finger and settles
  in the nearer corner (a flick counts where it was heading); a tap still opens Revo, and the end of a drag doesn't. The
  corner is kept on that phone, per account, across launches. Until it's moved it sits at the end of the line: right, or
  left in Arabic. VoiceOver and TalkBack have an action for it ("Move to the left", "Move to the right"), and say where
  it went. Lists leave the same room at their end on either side.
- **REVO-42.** Nothing in Revo's field is a control that does nothing (two testers, Nov 25 2026: "Mic burton doesn't
  work", "Mic isnt working": the old mic only put the cursor in the field). Where the build has the speech module
  (from 1.0.5, and Revisely Dev; Majd, Nov 25 2026: "yes i want it"), an empty field ends in a mic: a tap
  asks for the microphone and speech recognition the first time, then the words appear in the field as they're heard,
  after anything already typed, in Arabic when the app is in Arabic and English otherwise. A pause ends it, and so does
  the stop button that takes the mic's place; nothing is sent until send. Refused, the field says to allow speech
  recognition in Settings. Without the module (a build before 1.0.5) there is no mic: the field
  ends in send, grey until there is a question, and the keyboard's own mic key dictates.

- **REVO-43.** Revo helps make or change the schedule, and never changes it itself (Majd, Nov 25 2026:
  "adding revo to edit my schedule page and making it so that revo can help the user make or edit their schedule"; of the
  orchestrator's description of the starters and the draft, "all ur picks ... are fine"). Opened from Edit schedule, its
  first line is the schedule in Edit schedule's words ("10 pages a day: every page comes round every 11 days"), with four
  starters: "Make it lighter", "Finish a round sooner", "Rest one day a week" and "Start a new plan". A schedule Revo
  proposes is a card, "A new schedule": a day, a round and rest days, as they are and with the draft (struck through,
  then the new), worked out on the phone from the account's pages whatever Revo wrote. Its days are built as Create new
  plan builds them (Balanced, or By Juz), from where today starts. Rest days are weekdays (the board: "6 pages a day with
  Fridays off"; pages a day only, one to three): the round is then whole weeks counted from today, the pages spread
  evenly over the other days, so a plan saved today keeps those weekdays off (a missed day that Keep daily amount carries
  can still land on one, as in any plan).
  "Check in Edit schedule" opens Edit schedule filled in, marked "Revo's schedule, not saved yet": only Save keeps it,
  and Back leaves the schedule as it was (with Discard changes?, as any edit). Its daily amount is part of it (Majd, Nov 26
  2026: "update the daily amount row if it decides to change the amount because it can be confusing to the user if the two
  disagree"): "Daily amount" shows the draft's amount in the header's words ("7–8 pages"), marked "Revo's draft, not saved
  yet"; changing it there builds the draft's days again with that amount, still unsaved; Save keeps it with the days (pages
  a day as the most on any of its days, or its juz a day), and Back leaves the amount as it was. Not now hides the card.
  Revo drafts only
  when opened from Edit schedule: a change or a new plan asked there (each starter too) is answered with the card. Those
  questions go with a reply format that has the draft and, of the charts, only a day's pages, the weeks and the juz map,
  one the model's service compiles (Nov 26 2026: with the draft beside every chart it refused every question from
  Revisely Dev as too big, so Revo answered in words only and never showed the card). Every other question goes without the
  draft and never shows one: the store app's with exactly the reply format it went with before the draft, Revisely Dev's
  with that format and Revisely Dev's places for a card (REVO-50). Drafting never
  costs an answer: if the model's service refuses the schedule's format, Revo asks again with the store app's and
  answers, with no draft.
- **REVO-44.** A question about the Qur'an (what an ayah means, what happens in a passage, who someone in
  it is, or why) is answered only from Tafsir al-Tabari, Tafsir Ibn Kathir, Tafsir al-Qurtubi and Tafsir al-Sa'di, the
  ones chosen (REVO-47) (Majd, Nov 26 2026: "all answers MUST stem from those tafseer books"). Asked from the mushaf, it is about the page or the
  held ayah (REVO-45); asked anywhere else in Revo, the ayat it is about are found first, and a question that isn't
  about the Qur'an is answered as before. The answer comes first, then "From the tafsir": up to three books, one quote
  each, as the book has it (the Arabic with Revo's English for it, labelled "Revo's translation", or Ibn Kathir's own
  English words), with the ayat its passage is about; a tap shows the passage around the words, them in the page's
  grey highlight. The quote is the words the answer cited: all of them, or the part that holds the most of them when
  they are too long for a quote or lie in two passages; where the book's words go on, it shows “…”. Every quote is the
  books' own text: a long answer that cites none is never shown. What Revo is given of the books is whole sentences:
  never stopping at "he said:" or a source's name before other words, nor starting after one, and each place where
  words of the book are left out is marked to it, so no one's words are given to another. The app's own questions (the
  starters on a page and on a held ayah, the next page's, another book's view) ask about all of what is on screen, in
  English and Arabic: their words never choose among the ayat (until Nov 30 2026 "What do these ayat teach?" was sent about
  two thirds of its page, and one answer said Ibn Kathir "says nothing" on ayat he explains). When the books
  don't answer it, Revo says so in a sentence or two, and it gives no rulings. A follow-up in that conversation is
  answered from the same ayat, though its words alone don't say so ("And what happened next?"), also from Home and in a
  conversation opened again later; one that asks about another passage is answered from that one, and what follows goes
  on from there. One that isn't about the Qur'an (their own revision, the app, thanks) is answered as always, in the same
  conversation. When Revo can't tell, it is answered from the books, never in Revo's own words. Each counts as one of the day's questions (REVO-22). The answers come from
  claude-sonnet-5-5 (Majd, Nov 30 2026: "sonnet is fine"; claude-haiku-5-5 from Nov 26 until then), Revo's own model
  (REVO-6); the step that finds the ayat is claude-haiku-5-5's. The answer's words show as the model
  writes them, in place of Revo's dots, and the finished answer, with the books' words under it, takes their place; no
  more than 60 words of it show before its first quote, so a long answer that cites none never shows in part either.

- **REVO-45.** Revo in the mushaf (Majd, Nov 26 2026: "revo can be confirable such that in shows up in
  the mushaf itself (without blocking any text)"). With Revo on and Settings → Revo AI → "In the mushaf" on (on unless
  turned off), the reader shows a small R at the foot of the page while reading, on the other side of the page number,
  in the room kept under the page, so it never covers it; not with the controls up, nor while a take runs. A tap opens
  Revo about that page: its chip ("An-Naml, 3rd page"), a line that it answers only from the tafsir, and three
  starters, each answered from the chosen books as any question, and counted. No answer is ready beforehand (Majd, Nov
  30 2026: "ur pick is fine", to dropping them; until then the first starter, "What's happening here?", could show one
  written ahead, at once and not counted). A held ayah's menu starts with "Ask Revo" ("About this ayah, from the tafsir"), which opens Revo about
  that ayah. Their questions are answered from the tafsir (REVO-44). Never in a revision session. Turned off, neither
  shows. Settings → Revo AI's footer says in one line that answers about the Qur'an come only from the four tafsirs.
  Revo's line about the page or ayah names the books chosen ("I answer only from Ibn Kathir"). The switch is kept with
  the account, so turned off it stays off.

- **REVO-47.** The books Revo answers about the Qur'an from (Majd, Nov 27 2026: "users can pick which
  tafsir they want with ibn kathir as the default for everyone", and "the picker should be someone being able to pick
  any of the tafsir options or all of them"). Settings → Revo AI → Tafsir lists All four, Tafsir Ibn Kathir, Tafsir
  al-Sa'di, Tafsir al-Tabari and Tafsir al-Qurtubi, each with a one-line note, checked when chosen. Any of them can be
  chosen, at least one (the last can't be dropped); All four chooses them all, and tapped again goes back to Ibn Kathir
  alone. Until it's changed, the choice is Ibn Kathir alone. What was tapped last stays, though the account's copy from a tap
  before it comes late (until Dec 1 2026 it came back, and the next tap dropped the only book). The row shows the book, the two,
  "3 of 4" or "All four".
  A question about the Qur'an (REVO-44) is answered from the chosen books only: no other book's words are sent to the
  model or shown under the answer (Ibn Kathir in English comes with Ibn Kathir). When the chosen books say nothing on it
  (Majd: "if someone let's say has ibn kathir and there's no answer for that verse or page or whatever then revo should
  ask the user if they want to see x's view on it as a backup if it exists"), Revo asks each other book on its own and,
  if one does say something, ends its answer with "Al-Sa'di does speak to this. Want to see what he says?" and one
  starter, "See al-Sa'di's view"; the first such book in the order Ibn Kathir, al-Sa'di, al-Tabari, al-Qurtubi is the
  one offered. A tap asks "What does al-Sa'di say?" in the conversation and shows that book's answer at once, from that
  book alone, its words under it; it isn't counted again. A book that says nothing either is never offered, and with
  none, there is no offer.

- **REVO-48.** Revo's answers from the tafsir have a switch of their own on the server,
  `config/app.revoTafsirOff` (`functions/scripts/set-app-config.js --revo-tafsir off|on`), with no update and no deploy:
  on unless it is set. Off, a question about the Qur'an (REVO-44), from wherever it is asked and on any version of the
  app, is answered "Tafsir answers are off for now." and nothing from a book: no model is asked for an answer, another
  book's view already found isn't shown (REVO-47), and it isn't counted. The functions apply it within a minute. Once the
  phone has read it (as REVO-37), the R at a page's foot and Ask Revo (REVO-45), the greeting's offer (REVO-46),
  Settings' In the mushaf and Tafsir rows and What's new's cards about them are hidden, with no restart, and come back
  the same way. Everything else of Revo works, in the same conversation too, unless the books had answered
  in it: what is asked next there gets the sentence, never Revo's own words. Answers already given stay.

- **REVO-49.** Revo states no ruling (fiqh) in its own words, kept in code as well as in its prompt (Nov 30
  2026: told to give none, it turned al-Sa'di's on al-Ma'idah 34 round). Every sentence of an answer from the tafsir (and
  of another book's view, REVO-47) that says what is allowed, forbidden, owed, obligatory, lifted or punished takes its
  whole paragraph (or its list's item) with it, also while the answer is being written; on ayat whose passage speaks of
  law, the sentences around it are judged more strictly. Nothing is left that says something else without what went: a
  paragraph after one that went stays only if it names its book first and speaks of no one it doesn't name, and when the
  first goes, the one that answers, all of it does. (Nov 30 2026, as shown in Dev: of al-Ahzab 35, "their ruling and the men's is the
  same" stood without the sentence before it and read as of the Prophet's wives; of an-Nisa 148, "Allah hates the saying of evil aloud"
  stood without "except the one wronged".) The book's words stay under the answer, with no English of Revo's where that
  states a ruling, and one line says these ayat touch on rulings and a qualified teacher is the one to ask; with nothing
  left, that what the book says on this includes rulings, which Revo leaves to a teacher, over the book's words.
  Sentences are judged by their words alone: some that state no ruling are left out too, and the handbook says what it
  can't catch.

- **REVO-46.** While today isn't done, Revo's greeting from Home ends by offering the tafsir of the next
  page to revise ("Want what the tafsir says about Al-Hashr, 4th page before you go on?"), and its first starter, "What
  does the tafsir say?", asks about that page: answered from the tafsir (REVO-44), and counted as a question. During
  Ramadan, Ramadan's three suggestions all follow it (THEME-8). Once today is done, or opened from another screen, the
  greeting is as before (REVO-35).

## Memorizing

- **MEM-1.** What is memorized is kept by the ayah (most people memorize ayahs, not pages: Majd, Nov 7
  2026). A page is memorized when every ayah on it is. A page with some of its ayahs memorized is partly
  memorized, and keeps which ones. Adding a page's last ayah makes it memorized, whether it came in one
  sitting or several. Adding ayahs to a memorized page, or ones already memorized, changes nothing.
- **MEM-2.** How much is memorized is measured in pages. A partly memorized page counts for the share of
  the page its memorized ayahs fill: their length on the page, not how many they are. This holds for
  the memorized pages' share and juz dots (on Home until 1.0.5; in Memorized pages since, MEM-9), the manager's progress, a juz's share, Insights' pages
  memorized each month and Revo's totals. Ayahs differ in length
  (Juz 30 is 9% of the ayahs and under 4% of the pages), so the share follows the text. A surah is
  memorized once every one of its own ayahs is, also when it ends partway down a page.
- **MEM-3.** Taking ayahs off the memorized takes only those. A memorized page keeps its other ayahs as
  partly memorized, and a page left with none is not memorized. Taking off just what was added puts every
  page back as it was.
- **MEM-4.** A partly memorized page is revised like a memorized one. It is in the revision cycle (the
  pages plan, the juz plan, the plans the editor builds, revising ahead, the streak, the widget), so a
  short surah, or a surah's end that shares its page, is revised before the rest of the page is learned.
  Home, the widget and Revo name it by its memorized ayahs: with only An-Nas memorized on the Qur'an's
  last page, the day "Starts at An-Nas", not Al-Ikhlas.
- **MEM-5.** On a day in Activity, a sitting from the reader whose pages aren't all memorized
  offers Add to memorized. The Memorized sheet (MEM-8) opens with the sitting's pages chosen, from the first ayah not yet
  memorized there to the end of those pages, and the sitting's minutes come with it; its picker never leaves the pages the
  sitting held. (Until 1.0.5 the store app's sheet opened on Ayahs, From and To, with Whole pages and Surah as its other tabs.)
  - After adding, the sitting stands under Memorized. The block is one line (Majd, Dec 4 2026: "there's like 3 lines basically saying the
    same thing and the 16.8% quran line is kinda irrelevant ... it should rly just be one line saying what i memorized and where"):
    for each run of pages, where and how much, by the ayah where part of a page was ("Al-Isra, 1st page · start · 1 ayah"), else by
    the page ("Al-Mulk, 1st page · 1 page"); its time under the title, its amount said with the title to VoiceOver. A tap opens that
    page with the day's ayahs on it highlighted ("i expected to see that one verse that i memorized highlited"); a whole page opens
    as it is.
    - A run that joins a page added whole and ayahs added by the ayah (Add to memorized from a sitting adds by the ayah) is one run
      of all its pages, the whole page's ayahs counted with the rest: Al-Mulk's 1st page whole, then the first 8 ayahs of its 2nd,
      is "Al-Mulk, first 2 pages · 20 ayahs", the other way round too, never the ayahs alone. Pages left whole by the two read by the
      page ("Start of Al-Mulk · 2 pages"). The amount said with the title is the same: every ayah of the day once any run is by the
      ayah ("Memorized, 20 ayahs"), else its pages.
    - (Until 1.0.5 the store app's block counted in ayahs on lines of its own and said what finishes the page ("Rest of Al-Mulk,
      2nd page to go").)
  - Undo puts every page back as it was and takes the ayahs out of the day (MEM-3).
  - Memorized today, the block says where the pages stand in the plan. On an automatic plan it says when
    they first come up, with Revise them tomorrow and Edit schedule. On a custom plan, which doesn't
    add new pages by itself, it offers Add to your plan: the schedule editor with Add open for those pages
    alone (MEM-6), so there is one way to add pages. (Until Dec 30 2026 it opened tomorrow's day with them
    after its own, wherever they belonged.)

- **MEM-6.** The schedule editor lists, under "Not in your plan", the memorized and partly
  memorized pages a custom plan doesn't hold, named by their ayahs. A custom plan never adds new pages by
  itself. Add puts them where they belong in the mushaf, so a plan in order stays in order (Majd, Dec 30 2026:
  "yes"; they went on tomorrow, and a user's revision jumped from page 366 to 405):
  - It offers "With the pages around them" (they join the day that holds the page before them; between two days, the
    smaller) or "As a new day" ("As 3 new days"; the cycle grows; no new day is bigger than the plan's biggest was). Pages that belong in
    several places each go to their own. The one that makes a day bigger than any in the plan comes second.
  - Today never changes, started or not. Pages that belong inside today's day join it from its next turn, and go right
    after it when today also holds pages from earlier days or from Insights, which keep the day they are credited to.
  - Each choice says when the pages come up, and what their day or the cycle becomes.
  - Unless they come up today or tomorrow anyway, "Also revise them tomorrow" is on: once, in front of tomorrow's own
    pages and on top of them, the plan as it is (as ACT-24's pages: a rest day too, beside leftovers, and kept by a
    jump or a new plan made before then). Each choice says what tomorrow becomes with it, and after Add it is a switch.
  - "Your days" agree with it: tomorrow's row says how many it has once beside its own ("8 pages · +6 once"), and today's how
    many of its pages wait for its next turn ("9 pages · 1 of them from Fri 6 Nov").
  - The pages added are named in full, however long their names: under the Add sheet's title, and in their rows.
  - Add and the switch are edits to Save, and the list leaves at once.

  The automatic schedule holds every memorized page, so it has no such list. An edit on the automatic schedule (a day
  changed, a new plan) says before Save that saving makes it a custom plan, which pages memorized later won't join by
  themselves.

- **MEM-7.** The juz sheet shows a juz being learned (Activity). A page memorized in part is
  filled by the share of it that is memorized ("Part of a page" in the legend). A surah with ayahs
  memorized on such a page reads what is memorized and what is to go ("Up to «…» · rest of the page to go"),
  and opens the reader where it goes on. The sheet says what is learned so far ("Al-Mulk, first 2 pages so far"):
  as its headline, "Being learned", while nothing of the juz has been revised yet, and on a line of its
  own after that. Its button is Continue at the first ayah not memorized ("Continue at Al-Mulk, 2nd page · middle").
  A page marked in progress with no ayahs saved has nothing memorized, and reads as not memorized.

- **MEM-24.** A page two or three surahs share counts for each only by that surah's own memorized ayahs on it; a page
  memorized whole counts for every surah on it (Majd, Dec 7 2026: "i haven't even memorized hud yet and it's saying i
  revised hud. it's because hud ends on the same page that yusuf starts ... revisely needs to be smarter than this").
  With Yusuf begun on page 235, where Hud ends, and none of Hud memorized, revising that page is revising Yusuf: nothing
  says Hud was revised, gives Hud a page ("You have 1 of its 15 pages"), lists it, dates it or brings it round, and a
  day that starts there is "Yusuf", not "Hud to Yusuf". The same holds for a page of three surahs in Juz 30.
  - One rule (lib/pageSurahs) for every place that names or counts pages by surah: Last revised and Coverage (its shelf,
    chips and words), the Juz sheet's surahs being learned, the plan editor's memorized surahs, Activity's day and
    calendar, Insights' weak spots, reminders, Pace (a surah's pages and minutes; revising's share of a partly memorized
    page is its memorized ayahs') and Revo (when each surah was last revised, a surah's facts, its timeline, where weak
    pages mostly are).

- **MEM-8.** The Memorized sheet chooses on the real mushaf page (Majd, Nov 23 2026: "tap where you stopped
  but once the user is done adding their stuff and they go back then i think it should still show the page "preview"
  of what they selected"). Its tabs are On the page, Surah and Juz.
  - The picker opens where they left off: the first ayah to go after their latest Memorized entry (that entry's, not the page
    dated last: a page keeps the day its first ayah was marked), going round to the
    Quran's start, or on the page they tapped. What is memorized is faded. A tap on an ayah is the ayah they reached: it
    fills from where they left off, or the page's first ayah to go, to there, and another tap moves the end. A hold starts
    there. Whole page and Clear act on that page. What is already memorized is never added again.
  - It is apart from the reader ("they're independent of each other"): its own sheet with Cancel, Done and page arrows, no
    swipe, mic, recording, timer, audio or verse menu, and it never opens the reader or moves the reader's place. Cancel
    keeps what was chosen before.
  - After Done the sheet shows a row of the real pages, the chosen part in the page's grey highlight, then the choice's
    name ("An-Naml, 3rd to 5th page"), how much, and Change. A tap on a page or Change opens the picker there. No ayah
    numbers in this flow: a stop is named by the ayah's first words.
  - A page not on the phone with no connection, and VoiceOver, get the same choice as a list of each ayah's first words.
  - From a sitting it stays inside the pages the sitting held, chosen from the first ayah to go to their end (MEM-5).
  - Surah and Juz add exactly that surah's or juz's ayahs: a neighbour sharing its page is not added.

- **MEM-9.** Memorized pages are off Home and have a place of their own in Settings (Majd, Nov 27 2026:
  "not on home page but available in settings under its own thing (but id put it under the revision tab not above it)
  with the new memorized editor screen thing shown in the mocks, fits revisely style way better").
  - Home's Today post has no "… of the Quran memorized" line and no juz dots. An account with nothing memorized still gets
    "Mark memorized pages" (HOME-9).
  - Settings' first level has Memorized pages right under Revision, with how many pages are memorized ("104 pages"). The
    Revision page no longer lists it.
  - It opens Memorized pages, the same screen from everywhere that opens the memorized pages (Settings, Activity, Revo,
    "Mark memorized pages"), ready to edit: no ✎ first. At the top, how many pages are memorized,
    the share of the Quran ("17.2% of the Quran"), the juz dots, and how many juz and surahs. Then Show by Surahs, Juz or
    Hizb, and a row for each: its circle marks the whole surah, juz or hizb (or unmarks it), its value says All or how
    much ("12 of 20"), and the row opens it.
  - An opened juz or hizb has Whole juz (Whole hizb) as a switch, then its surahs, each with its circle and its pages.
    Each page is named by its place in its surah (1, 2, 3 …), and a tap marks or unmarks it. An opened surah has Whole
    surah and its pages. Back returns to the list, changes kept.
  - Changes are drafts. A bar with Cancel and "Save N changes" shows only once something changed. Save asks "When did you
    memorize these?" when pages were newly marked, as before (Today logs them in Activity), and a custom plan then offers
    Review schedule. Leaving with changes not saved asks Save or Discard. Saved, it stays on the page and says so.
  - A day's Memorized entry isn't edited here but in its own sheet (MEM-15).

- **MEM-10.** Activity's Memorization section opens the memorized pages, and its chart goes by month or by
  day (the chart is the page's with memorizing off: E2E builds until 1.0.5's flows; with it on, as 1.0.5 ships, the page is
  MEM-20's, Surah as hero, and the Original page's timeline has none, MEM-14) (Majd, Nov 27 2026: "i kinda like the new ui/chart for the memorized stuff its way cleaner ... not necessarily
  having to show a bunch of empty previous months of no memorization especially if someone just joined revisely and also
  having a daily view").
  - Under the figure, the juz dots, then one row, "Edit memorized pages", which opens Memorized pages (MEM-9).
  - The chart has Month and Day. Month: the twelve months up to this one, starting from the first with a page memorized,
    so no run of empty months comes before it. Day: the 30 days up to today, starting from the first day with a page
    memorized. Pages count by their share (MEM-2). With nothing memorized in the span the chart says so in its one line
    (ACT-41) and Month and Day stay, so there is always a way to the other (until Nov 29 2026 both went with the chart); with
    nothing in either, no chart.
  - A bar picks its month or day: the figure becomes it ("3 pages on 25 November"), and what was memorized then is listed
    under the bars, each opening its day. The same bar again clears it.
  - The figure, its "in all" and Activity's row count a partly memorized page by its share too, to one decimal and never 0
    once there is any (MEM-2): whole pages alone, they read "0 pages" beside "+0.2 in 30 days" for someone who had memorized
    one short surah (until Nov 29 2026). A listed day that holds part of a page is named by its ayahs and counted in them
    ("Al-'Asr", "3 ayahs"), never by the whole page ("Al-'Asr to Al-Fil", "1 page").
- **MEM-11.** Memorization's page (MEM-10, otherwise as #1066 built it) answers its point, "Am I keeping my
  pace with new pages?" (Majd, Nov 27 2026: "yes build all seven screens"; board
  `~/Documents/revisely-today-mocks/insights-v2/board-rest.png`): under the chart, when the juz in progress is done at this
  pace, "At this pace, Juz 29 is done in mid-January" over "11 pages to go, at about 10 a month." The juz in progress is
  the one the latest memorization went into that isn't all memorized; the pace is the pages memorized over the last 90
  days, or since the account began when that is shorter (30 days at least). The day reads as early, mid- or late in its
  month, with the year when it isn't this one. No line with no juz in progress, under a page a month, or two years or more
  away.

- **MEM-12.** Memorization's chart always reads as a chart, whatever the account has (Majd, Nov 28 2026, on
  one month drawn as one bar the width of the screen: "plz ensure something like this never happens (garbage ui)").
  - A bar is at most 28pt wide by month, 14pt by day. The axis has at least 6 slots by month and 7 by day, with now at the
    right edge, so one, two or three bars stand where they fall in time. The empty slots before them have no bar and no
    label.
  - Under two months with something memorized, it opens on Day (a few weeks read as a chart), unless Day has nothing; from
    three, on Month. A person's own pick of Month or Day holds.
  - The figure's "+N in 7 days" counts pages by their share, as the bars do (MEM-2), so it is never more than the bar of
    the month that holds those days. Counting each page an entry touched as one, it read "+75 in 7 days" over November's
    74.
- **MEM-13.** The memorized pickers mark by the ayah (Majd, Nov 28 2026: "ticking a surah as memorized
  means they literally only memorized that surah. we just need to understand and take into account that multiple surahs
  can be on the same page and those edge cases"). This covers setup's juz grid and "Choose by surah", Memorized pages in
  Settings.
  - A surah ticked is its own ayahs and no more. An-Nas ticked is its six ayahs, and Al-Falaq and Al-Ikhlas on the same
    page stay as they were. The same holds for a surah that starts or ends partway down a page.
  - A page, a juz or a hizb ticked is every ayah on it. A surah inside a juz or a hizb is its ayahs there.
  - Ticking a surah partly chosen chooses all of it; ticking one wholly chosen clears it. Taking one surah off a shared
    page leaves the others on it as they are.
  - Every list on the screen reads the one choice. A surah's mark and Whole surah come from its own ayahs ("All", "141 of
    286 ayahs"). A page shows as memorized once every ayah on it is.
  - Saving takes the ayahs off, then adds the new ones (MEM-1, MEM-3). "Today" logs the ayahs added on today's item,
    by their ayahs. Ayahs taken off come out of the items that hold them. A custom plan drops pages left with nothing
    memorized. Setup's choice is not logged.
  - What's saved shows everywhere as any partly memorized page does (MEM-2, MEM-4): the revision, Home, the widget,
    Insights and Revo.
  - An account saved before this, by the page, shows as it is: a page memorized whole ticks every surah on it. Nothing is
    rewritten until the person changes something.
  - Before this, a surah ticked marked its pages whole, so An-Nas brought Al-Falaq and Al-Ikhlas with it. The switch is
    `src/lib/release/surahPicksByAyah.ts`.
- **MEM-14.** Memorization's page, in its Original version (Revisely Dev's pick in Settings › Testing, MEM-20; the store app's Surah as
  hero has no timeline and no place of its own), opens on where they left off and a timeline (Majd, Nov 30 2026: "a continuous
  timeline that's easy to distinguish the months/days on it and it visually shows those "breaks""; "Stretches, with their
  days" chosen). The place is the first ayah to go after their latest Memorized entry (MEM-8), named by its page, and Pick up
  opens that page. Under it one line from today backwards, in months:
  - Read at a glance (Majd, Dec 5 2026: "isnt that formatting kinda confusing, it feels like streak is in a weird place, feels like
    december is also at a weird place ... id wanna know how much i memorized in those days ie i did 4 ayahs yesterday and today i did
    1 ayah so far"): the streak and when they last memorized stand with the place, above the months; each month's heading is above its
    days, never between them.
  - It is drawn as one thread down the page: its living end at the top, a ring beside the place, Pick up and when they last memorized;
    thick where they memorized, hollow and dotted where they only worked on it, thin where one stretch meets the next, loose and dotted
    through a break, and a dot where it begins. It draws itself up to today once as the page opens, and is simply there with
    Reduce Motion. The words beside it say all of it, so VoiceOver doesn't meet it. Memorized today, the first stretch is today's.
  - A stretch is days in a row in one surah, named by its surah ("Al-Isra", never where on the page) with how much in all, then a row
    for each day, newest first: "Today", "Yesterday" or its date, and how much that day, in ayahs under a page's worth, else pages by
    their share (MEM-2): "4 ayahs", today "1 ayah so far". A marked day's dot is filled; a tap opens that day, and VoiceOver hears
    "4 December, 4 ayahs memorized". One empty day between two of them stays in the stretch, with no row.
  - A day worked on with nothing marked (MEM-19; Majd, Nov 30 2026: "even if u worked on it and didnt finish that should still
    count and show as irs own thing") is a ring of dots, opens that day too, and its row says "Worked on". It belongs to the stretch
    beside it and is never part of a break; with no marked day beside it, it is a stretch of its own, named by the pages it was on,
    its line's edge dotted. "Last memorized" stays the last day marked.
  - A break is the days between two stretches, with its dates and "No memorizing for 3 weeks", drawn longer when it is longer.
    It is said once, whole, in the newest month it reaches; a month that is all break has no heading.
  - A day off stays in its stretch whichever it is, its row "Day off" (not to open), and is never counted in a break: a break of days off alone
    isn't one. Both by the days off that held then (MEM-17); with no goal there are none.
  - A change still waiting on this phone (a mark, an edit, a delete) is in it at once (ACT-13).
  - It starts with this month, and on to the first with something memorized; "Show October" goes further down, month by month (a
    month of another year with its year). Past the year kept here (400 days) the same tap reads what is before it, a part at a
    time. With nothing older it ends on a dot and "First logged 4 November"; not knowing (offline), it says neither.
  - The figure, the juz dots, Edit memorized pages and "At this pace" (MEM-11) stay under it. The chart (MEM-10, MEM-12) goes:
    a month's pages stand beside its name, a day is under its number. With nothing memorized or worked on by day there is no
    timeline.
- **MEM-15.** A day's Memorized entry is edited itself (Majd, Nov 30 2026: "editing a memorized card a)
  doesn't do anything after i click save change (it should take me back to the journal) and b) doesn't actually update the
  memorized entry in my journal at all"). Edit (ACT-6) opens a sheet over the day: the entry's real pages with what it holds
  chosen, Change, and its minutes.
  - Save changes that entry, goes back to the day, and the day shows it at once, offline too (ACT-13). The entry keeps its
    day, its notes and its place. The other entries, that day's and any other's, don't change. Undo (the day's toast) puts
    the entry, its minutes, the pages and a custom plan back as they were.
  - An ayah added becomes memorized, dated the entry's day. What is memorized outside the entry is faded and can't be taken
    (MEM-8).
  - An ayah taken off leaves the entry. It stops being memorized as Delete has it (ACT-7): not when another entry holds it
    (the same day's too), and not when its page was memorized before any entry that holds it. A custom plan drops pages left
    with nothing memorized. So taking everything off and Delete leave the same pages: Save with nothing chosen asks what
    Delete asks, and is Delete.
  - The minutes are the entry's own: a number takes the old one's place, and none clears it.
  - The picker is MEM-8's, for an entry that can hold several parts (a day's adds are one entry). A tap on one of its ayahs
    is where that part stops, a hold is where it starts. A tap on another ayah fills to it from the part before, when that is
    in the same surah or ends on that page or the one before, else from the page's first ayah to go. Other parts stay.
    Whole page and Clear are that page's.
  - An edit says what joins and what leaves, so what another phone added to the entry meanwhile stays, and the same edit
    again changes nothing.
  - Until then Edit opened Memorized pages at the entry: Save stayed there, a page added went to today's entry or to none
    ("Before"), and the entry itself took only what was unmarked.
- **MEM-16.** With a goal, Memorize on Home, Pick up on Memorization's page and a juz's Continue (MEM-7, on a
  day; the one tab's Coverage has no juz sheet, ACT-60) open the memorizing page: the reader
  as it is everywhere, with its own controls (Majd, Nov 30 2026: "just make sure that page that opens up has the same controls on
  the bottom as a normal mushaf page"), and Mark in its header. What is memorized of the surah in hand is washed on the page, and
  "You stopped here" is a mark in the margin beside the line where the first ayah after it not memorized yet begins, its words for
  VoiceOver (READ-6; Majd, Dec 4 2026: "clicking memorize would take me to the page with the ayah(s) i memorized already highlighted
  with the you stopped here mark"): the surah in hand is the one he chose to
  memorize (SEAL-3), else any begun and not memorized whole; one memorized whole is left as printed. With Your surahs, Memorize and Pick up open in the surah he chose
  to memorize (SEAL-3, SEAL-9), and so does choosing one (SEAL-8). It opens with its controls showing. Opened any other way the
  reader has no Mark, and is exactly as it was.
  - Mark asks how far they got: the ayah they reached, chosen on the page (MEM-8), or the whole page. What isn't memorized yet
    becomes memorized today and joins the day's Memorized entry (ACT-5), at once, offline too. Then the page is left for the screen
    it was opened from, which says what was marked, with View and Undo; with a recording or a take on, it stays.
  - A timer started on the page holds its time for the session (MEM-19): with a mark its minutes join the entry too. It is never a
    timed reading, and never lost: refused by the phone, signed out, or with the app closed, it stays held for its account. A
    timer already running from the reader stays the reader's.
  - Undo takes back exactly what the mark brought: those ayahs, the pages as they were, and a custom plan's pages (MEM-6). The
    session stays, worked on. (The entry's own minutes stay when other ayahs of it do.)
- **MEM-19.** Each opening of the memorizing page is a session, kept by itself (Majd, Nov 30 2026: "whatever done from
  that page specially like timing it should all be recorded correctly to that specific memorization “session”"): when, how long it
  was on screen (not with the app away) and timed, the pages on screen a minute or more, what it marked, the recordings and
  takes made meanwhile, and how long the reciter was listened to and whose. It ends at Mark or as the page is left. Its time, and the
  time a mark carries, are said in whole minutes: under 15 seconds is no time, from 15 seconds a minute at least, then to the nearest
  minute (Majd, Dec 4 2026: he timed a few seconds and the day said "1 min"; Dec 5: "should be under 15 seconds isn't saved"; SESS-14).
  - Left without marking ("Nothing yet", or back) it is kept as worked on, said with View and Undo: after a minute on a page, or
    any timing, recording, take or listening. Less than that is nothing, and nothing is written.
  - Twice in a day are two. The app closed on the page, it is ended at the next start, where it was last seen.
  - It belongs to the account that opened the page, whoever is signed in by the time it ends, and waits for the server offline.
  - Worked on with nothing marked, its day says so wherever days are shown: on Home (HOME-11), in the timeline (MEM-14), on the day
    (a Worked on block, with Delete), in All activity, and in the week and the calendar (Majd: "that should still count and show"),
    where its number has the timeline's ring of dots, unless the day has a mark of its own (a revision's ring, something marked): the
    revision's marks are as they are without it, and in the calendar a small ring of dots is under it, in the Memorized dot's place (for
    someone who revises each day the calendar never showed it). Dots are the one mark for it, wherever it is drawn (the key, the card and the day's
    block too), as a break's are on Home: kept, nothing added; a whole ring read as a revision's, nearly done. The day's card says "Worked on · 7 min". VoiceOver reads "Friday 30 October, worked on".
  - A session says how, never what is memorized: that stays in the pages and the day's entry. Whether it marked or was worked on
    is read from the entry each time, so an Undo, an edit (MEM-15) or a delete (ACT-7) needs nothing written to it.
  - On the day, one worked on with nothing marked, on a page the day marked (any page its time went to, a few seconds' too), was
    memorizing it: it is a row of Memorized, in time order with the one that marked, with its own Delete in Memorized's menu, not
    under Worked on (Majd, Dec 9 2026, of four sessions on Al-Isra's 3rd page under "Worked on · Nothing marked" beside the 15
    minutes that marked it: "shouldn't we show a memorized time total (ensuring we don't count duplicates from worked on and
    memorized)"). Worked on keeps those on pages nothing was marked on. With more than one row, the one that marked says what it
    marked, and one worked on says its page when the day marked more than one. Memorized says its minutes, its rows added up
    (ACT-64): 1 + 1 + 2 + 5 + 15 make "24 min".
- **MEM-18.** With a goal, memorizing has a streak of its own (Majd, Nov 30 2026, on a worked-on day: "that should
  still count and show as irs own thing", and chose "Only a marked day adds. A worked-on day keeps it."). It is worked out each time
  from the days' entries and sessions, so an entry added, edited or deleted changes it. The last 400 days are read, and a year
  further back, and again, for as long as a streak goes on before what was read: 430 days say 430. The longest is kept on the phone
  once worked out, so days no longer read can't shrink it.
  - A day something is marked adds one. A day worked on (MEM-19), a day off (MEM-17) and a day on a break keep it and add nothing.
    One other day with nothing waits; a second ends it, and only a marked or worked-on day between two makes them not two. Today
    isn't a day with nothing until it's over. The days off are those that held then.
  - Memorization's page, in its Original version (MEM-14's, Revisely Dev's pick, MEM-20; Surah as hero has no such line), says it under
    the place, from two days ("8 days in a row"; after a day with nothing, "10 days, waiting for
    today"), with "Longest: 10 days" from two; ended, "Starts again today". With nothing ever marked there is no line, and without a
    goal none of it. Home doesn't say it: its memorizing card says today's goal alone (HOME-16; until 1.0.5 Home said it after
    today's words, "Half a page today · 8 days in a row", and nothing of it coming back).
  - Take a break (⋯) keeps the streak and the place for as long as it lasts: Memorization's page says "On a break · 10 days kept",
    Home's card "On a break", and its button is "I'm back", which ends it, as ⋯'s "I'm back" does. Anything marked ends it too, from that day; nothing is
    written for that, so taken back, they are on the break again. A day worked on doesn't end it, and is
    said as on any day.
  - With something already marked today, a break begins tomorrow and is on from now: today's own mark doesn't end it, and stays
    today's. That day, something more marked ends it, "I'm back" leaves nothing of it, and everything marked taken back makes
    today part of it (the first and the last are the only times a mark writes the goal's prefs). From tomorrow it is as any break.
  - It never counts in the revision streak (SESS-2), the widget or the reminders, and they never count in it.
- **MEM-17.** A memorizing goal is what puts memorizing in the app (Majd, Nov 30 2026: "i thought a goal would be a
  pre req to memorizing"); there is none until it's set, and without one Home is exactly as it was. It is an amount each day (3
  ayahs, half a page, 1 page or 2 pages) and the days it's for, a day on solid and one off outlined, as the amounts; the last day can't be taken off, and a day missed is never added
  to the next. Or it is a time (5, 10, 20 or 30 minutes): the timer's, or where no timer was started, the memorizing page's own
  time on screen (MEM-19).
  - The way in is "Set a memorizing goal" at the top of Memorization's page, there while there is no goal, and Home's line until
    one was set or it is dismissed (HOME-12). Activity's Memorization
    row is always there for it; with nothing memorized, "Set a memorizing goal" is the row's own words.
  - It is offered once, quietly: a line under today's Memorized entry the first time there is one, with the same link. It is
    shown that one time for an account on a phone, whatever became of it. Not for one that took the line off Home (HOME-12).
  - With a goal, ⋯ is in the page's header, in the range's place: Goal, with the goal in words ("Half a page a day, not
    Fridays"), and Remove goal, which takes it away at once, with Undo. Without one everything is as before there was one, and the days
    off and what held before are kept for a goal set again, which shows on Home.
  - Changing the days off changes the days from today on: the days before keep theirs. It is kept at once on the phone, offline
    too, by a change of its own.
  - A beginner's Home (BEGIN-2) and an account with all 604 pages memorized aren't offered a goal, and one set before is out of
    sight until that changes.

- **MEM-20.** Memorization's page comes in versions, picked in Settings › Testing › Memorization page (Majd, Dec 6
  2026: "can we just build all the mocks into dev with a toggle in settings for me to pick? it's hard to see it just from a mock
  itself especially when it comes to functionality and ease of use"). One row each: Original (MEM-14's page), Week bars, Surah as
  hero, The page you're on, Collect and seal, The line you scrub, Week bars, polished; the one picked is ticked, and one not built yet
  says Coming and can't be picked. The pick is kept on the phone. Surah as hero shows until another is picked (Majd, Dec 7 2026: "yes
  Surah as hero (Memorization) and One number pace should be the default now"); a pick kept before then is dropped, so every Dev
  phone shows it, and the others stay in the list to switch back. Each version is its own file
  (screens/activity/memorization/variants); "Set a memorizing goal" stays above whichever is shown (MEM-17).
  - Week bars is Majd's layout of the week bars (Dec 5 2026: "the weeks should be swipable and
    subsequently updating some section that acc gives some more detail ... less words that are able to provide the same meaning"),
    drawn from the app's own parts (Dec 6: "doesn't match the rest of revisely at all"):
    - First, with Your surahs, Home's memorize card: the surah he is memorizing, how far in pages ("0.7 of 11.7 pages"), the gold bar,
      its name opening Your surahs and Continue the memorizing page at its first ayah not memorized. With none chosen, "Choose a surah".
    - Then one card of weeks, Sunday to Saturday, this week first: its name, and beside it how much that week and, this week with a
      goal, the streak (MEM-18). A bar a day, by ayahs, or by pages where a day holds a page or more. The weeks swipe one at a time,
      as Activity's week does; VoiceOver moves them with the title's actions. Under them, dots for where you are (at most 7).
    - One line under the bars: before a day is tapped, the week's surahs and its days with something memorized ("Al-Isra · 1 day");
      a tapped day says its date, how much ("so far" today) and where, page first ("Thu 3 Dec · 12 ayahs · Maryam, 6th page · end"),
      and opens the day. A day still to come changes nothing; a new week starts with its own line.
    - This week is always a page; an earlier week is one when anything was memorized or worked on in it (MEM-19). A run of weeks with
      nothing between two is one page: its dates, "No memorizing" and how long ("2 weeks"), no bars and no line.
    - At the foot: the pages memorized and their share of the Qur'an ("102 pages · 17%"), the seals (Your surahs', opening Your
      seals) and ✎, Edit memorized pages. Without a goal, "Set a memorizing goal" stays first on the page (MEM-17).
  - Surah as hero (Majd, Dec 4 2026: "i just want it to be clear what my active surah i'm memorizing is and it's easy to switch and
    track"): the surah he is memorizing as its own mushaf pages.
    - Its name, opening Your surahs (where Switch is), and how far along in pages ("0.7 of 11.7 pages").
    - One page of it, the print's own: its ayahs in grey, the ones memorized in gold, the next one marked in the margin beside the line it starts on (READ-6), another
      surah sharing the page set back. The pages before it stand on its right and the pages after it on its left as edges (at most 12 a
      side), gilt for each page memorized whole.
    - With no day picked it is where he ended: the last page of the latest day's portion of the surah, that portion lit (a wash behind
      its lines, the rest of the gold quieter); with none, the page holding the next ayah (Majd, Dec 7 2026: "the default ... should
      be that it lands on where the user ended at with that portion highlighted").
    - It turns as a mushaf does (Majd, Dec 7: "i wish the turning pages was a lot smoother and seamless"): right for the next page,
      which lies ready under it as it goes onto the pile; left for the one before, back off the pile. The page moves with the finger
      and lands with a spring; a quarter of the screen or a flick turns it; a turn by itself takes 240 ms (it was about 0.7 s). The
      pages either side are drawn ahead, a swipe takes over a turn in flight, and a rubber band holds it at the surah's ends.
      VoiceOver: the page's actions.
    - What was marked since the page last showed it is written in, in gold, when he is back on it (from the memorizing page or an
      edit), from where each ayah starts, a page at a time; a page finished turns onto the gilt pile and the next comes in. The last
      ayah closes the surah into its gold card (Your surahs', SEAL-2). Reduce Motion: the same, still.
    - Continue opens the memorizing page at the next ayah (MEM-16); with the surah closed, "Choose your next surah" (What's next).
      With none chosen: the surah just finished as its card, else the page's place, empty, and "Choose a surah".
    - Under it Activity's week, as Activity has it (ACT-45, ACT-46; Majd, Dec 7: "a weekly scrollable thing on the bottom ... clearly
      labeled what today is and the previous days (essentially what we use on activity) and easy to toggle each one"): the week's
      name, its surahs and days memorizing ("Al-Isra · 2 days"; "Nothing memorized this week"), and its seven days, a disc each, gold
      where ayahs were marked, the dotted ring for a day worked on with nothing marked (MEM-19), today's column saying Today. They
      swipe back a week at a time to the first memorizing, landing on that week's latest day with something (else the same weekday);
      Today comes back. Under the days the picked day's card: its date, how much ("so far" today) and where, page first ("3 ayahs ·
      Al-Isra, 1st page · middle"), or "Nothing memorized"; it opens the day.
    - A day tapped turns the page to where that day's memorizing began and lights its portion line by line, top down, a page at a
      time, ending on the last ayah he stopped at: the 2nd half of one page lights, the page turns, the 1st half of the next lights
      (Majd, Dec 7 2026: "a smooth animation that quickly highlights the verses top down moving to the next page and doing the same
      when i click that day"). A line's light comes in over a quarter second, 70 ms after the one above (less on a page of many
      lines: a whole page in under a second). It is right on the first tap, every time: the portion lit whole, nothing half lit, a
      page never lit before it is on the screen; the same day tapped again plays it again; another day tapped, or a swipe, stops it
      and lights at once what was showing. A day in another surah turns to that surah's page. With the surah closed, a day tapped
      opens the book again. Reduce Motion: the last page, lit.
    - A day picked with nothing memorized shows the surah's own page in place of the print (Majd, Dec 7: "a custom page with the
      surah i'm currently memorizing like "surah isra" in like a beautiful yet subtle manner on a page with a last memorized button"):
      a thin gold frame, "سورة الإسراء" in a cartouche as the mushaf heads a surah, "Surah Al-Isra" under it (not in Arabic, where the
      cartouche says it), and Last memorized, which picks the latest day with the surah's ayahs in the week below and plays it. With
      nothing of the surah memorized yet there is no Last memorized.
    - At the foot, the foot every version shares: the pages memorized and their share, the seals (Your seals) and ✎.

- **MEM-21.** "Collect and seal", one of the Memorization page's versions (MEM-20): everything earned is gold.
  - First, with Your surahs, his picks as cards in the mushaf's order, one in the middle: the surah he is memorizing, else the first
    not memorized. They swipe one at a time, moving with the finger, and a card beside the middle one comes to the middle when
    tapped; the one in the middle opens Your surahs. A card is Your surahs' own (SEAL-2), its frame filled in gold as far as its
    surah is memorized, from the middle of its top clockwise on every phone, filling as the page opens and as more is memorized
    (at once with Reduce Motion).
  - One button under them, for the card in the middle: Continue for the surah he is memorizing, the memorizing page at its first
    ayah not memorized; "Switch to …" for another while one is chosen, asking first as Your surahs does (SEAL-8), and "Start …"
    with none chosen; "Read …" for one memorized whole, at its start. With no picks, "Pick the surahs you love" and Choose surahs.
  - Then the days as one line, the earliest first, opening at today (right to left too), at least a week of them. A day with something memorized is a
    gold coin with its ayahs; a day a surah was finished on, a gold card with a tick; a day worked on with nothing marked (MEM-19),
    a small ring; a day with nothing, a dot; today with nothing yet, a dashed ring. Two days in a row with something memorized are
    joined in gold. Seven days or more with nothing between two are one gap that says how long ("2 weeks").
  - One line under the days, today's until another is tapped: its date, how much ("so far" today) and where, page first, as the
    week bars say it; it opens a day with anything in it. A gap says its dates and "No memorizing for 2 weeks".
  - At the foot: his last four seals and the juz he is memorizing in, dashed and traced (Your surahs' own), and under them, on
    lines of their own, "3 of 30 juz · 113 pages" and the share of the Qur'an, all opening Your seals; and ✎, Edit memorized pages.

- **MEM-23.** "The line you scrub", one of the Memorization page's versions (MEM-20): every day of memorizing on
  one line (components/activity/MemorizationScrub, lib/memorizing/scrubLine).
  - First, with Your surahs, Home's memorize card, as the week bars have it.
  - Then the line, from the first day with memorizing to today, where it opens. It slides under a bead that stays in the middle,
    1:1 with the finger; let go, it rests on the day its speed carries it to, never past either end. A day with something
    memorized is a hill, as high as its share of a page (one ayah still stands; one day of very much doesn't flatten the
    others); a day only worked on (MEM-19) is a ring on the ground; five days or more in a row with nothing are one dashed stop
    ("21 days off"); the day a surah's last ayah was memorized wears a gold star. The bead rides the line. A light tick a day
    as the finger moves it; a tap on a day, a month or Today glides there with no tick.
  - Under it, the one detail, for the stop under the bead: how much ("so far" today), then when and where, page first ("5 ayahs",
    "Fri 4 Dec · Al-Isra, 1st page · start"); "Finished Al-Kahf" in gold on that day; "Worked on"; "Nothing memorized"; a break
    says "No memorizing", how long and its dates. A day with something opens that day.
  - Above the line, its months, oldest first, the one under the bead lit; a tap goes to that month's last stop. "Today" shows
    once the bead has left today. VoiceOver moves a stop at a time (Earlier, Later) and hears the detail.
  - At the foot, the pages, seals and ✎, as the week bars have them. Right to left the line runs the other way.

## Your surahs

The surahs he chooses to memorize, collected as cards in sets by juz, with a seal for every whole juz and the Qur'an seal at thirty
- **MEM-22.** "The page you're on", one of the Memorization page's versions (MEM-20): the surah being memorized as
  its mushaf pages (with none chosen, the surah of what was marked last; with nothing ever marked, "Choose a surah" and the week
  alone).
  - First the surah's name, which opens Your surahs, with ✎ (Edit memorized pages) beside it; under it the page shown and what it
    still needs ("Page 1 of 12 · 2 ayahs left on it", or "All memorized"), by the surah's ayahs on that page.
  - A dash for each of the surah's pages, gold as far as it is memorized; the page shown stands taller.
  - The page itself, the reader's own image: what is memorized in full ink and everything else faint. Gold in its margin beside
    the lines the next ayah begins (under it, behind the ink, when it sits inside one line; READ-6) is where Continue starts; a page whose ayahs of the
    surah are all memorized has a gold frame. It opens on the page Continue starts on (a surah memorized whole: its last) and
    swipes through the surah's pages in a printed mushaf's order, the next page to the left in either language (LANG-2);
    VoiceOver turns it with its actions. Without the page's image (not on the phone, no connection), each ayah is a bar in its
    place.
  - One line: the week and how much was memorized in it ("29 Nov – 5 Dec · 5 ayahs"; this week with nothing, "Nothing memorized
    yet this week"); a tapped day's date, how much and where, opening the day (as Week bars' line); a run of weeks with nothing,
    how long and its dates ("2 weeks off · 8–21 Nov").
  - The week's days, Sunday to Saturday, swiped a week at a time as Week bars' are, with the same pages and dots: a day with
    something memorized is a disc with its number of ayahs; a memorizing session with nothing marked (MEM-19), a ring with a dot;
    nothing, a small dot. The week drives the page: a swipe to an earlier week turns to the page that week's last ayah of the
    surah is on, back to this week to where Continue starts, and a tapped day washes that day's ayahs on the page, turning to its
    first. A tapped day tapped again is let go; a day still to come can't be tapped.
  - Continue, with a surah chosen and not memorized whole: the memorizing page at its first ayah not memorized (MEM-16). With none
    chosen, "Choose a surah".
  - Coming back with the page finished (memorizing has moved on from a page now whole): that page shows, gold comes over it, and
    it turns to the page Continue starts on. With Reduce Motion it turns without the gold.
  - It leaves out the streak, the pages memorized in all and the seals: Your surahs, one tap away, has them.

(Majd, Dec 3 2026, of the surah map rounds: "this def the best one. i like the ideas of seals and badges, we should use these
concepts to make it satisfying to complete a juz and 'collect' juzs, same idea ... for quran completion"; Dec 4: "let's build it";
boards `~/Documents/revisely-today-mocks/surah-map-dec3/round5`). Behind lib/release/surahSets; the model is lib/surahSets.

- **SEAL-1.** His picks are the surahs he chooses to memorize, kept with the account (`memorizingPicks`), each once,
  in mushaf order, at most all 114. Only he chooses them, in Your surahs' Edit sheet; the app chooses none for him, and what he has
  memorized is never a pick of itself. Adding a surah and taking it away again gives the list back as it was.
- **SEAL-2.** A card is one of his picks, gold once every ayah of its surah is memorized. A set is his picks that
  begin in one juz (Al-Furqan's is 18), complete when all its cards are gold. A seal is a whole juz memorized, picked or not: every
  ayah from the juz's first to the next one's (by the ayah, the same in every print; Juz 26 begins at Al-Ahqaf, mid-page in the
  Madani print). A seal follows what is memorized: un-marking any ayah of a sealed juz takes its seal away until the juz is whole
  again (Majd, Dec 4 2026: "goes away"). The Qur'an seal is all thirty. Lengths are pages by each ayah's share of its page (MEM-2).
- **SEAL-3.** One surah at a time (Majd, Dec 4 2026: "users can only memorize one surah at a time. they choose
  somewhere a surah to memorize so it becomes the active surah and that's what populates the home and seal/surah glowing stuff. they
  can choose a different surah later on and it shouldn't be an issue"). The surah he is memorizing is the one he chose (SEAL-8), kept
  with the account (`activeSurah`), at once, with nothing marked yet; never one the app works out from what was marked. Choosing
  another switches to it, and the one before keeps what is memorized of it. It is one of his picks (choosing one adds it); taking it out
  of his picks, or memorizing it whole (SEAL-6), leaves none chosen. There is no order to set (Majd, Dec 3 2026: "id just kinda pick
  one memorize it then pick the next one once im done"). A pick gets a number once something of it is memorized: 1, 2, 3… by the day
  its first ayah was marked (the account's memorization items); one memorized before any item has a day comes first. A pick not
  started has none.
- **SEAL-4.** Your surahs leads with one thing: the surah he is memorizing (SEAL-3; Majd, Dec 4 2026: "i just want it
  to be clear what my active surah i'm memorizing is and it's easy to switch and track"), "Memorizing now" over its name, how far
  along, in pages by each ayah's share (MEM-2; Majd, Dec 4 2026: "instead of 0 of 111 ayahs, can we track it by pages?"; "0.1 of 11.7
  pages · 11.6 left", anything begun or left at least 0.1) and a gold bar, then Continue and Switch surah (What's next), then the set holding it; with none
  chosen, the juz his picks are closest to sealing, else his smallest set. With three picks or fewer, the cards stand side by side. The surah he is memorizing glows, on every card of it (its frame traced in gold as far as it is
  memorized; another begun shows its trace quietly), and so does its juz's seal, dashed: the juz of its first ayah not memorized, on the
  shelf, in Your seals and on its set's page; with none chosen, the dashed seal is the juz his picks are closest to sealing. Right under
  the headline one button (SEAL-8); then the seal shelf (his seals, then the dashed one, "3 of 30 juz · 21% of the Qur'an"), each seal
  opening its juz's page; and All sets. A
  set's page has the juz's seal, its percent now and with the set, its cards, and what else in the juz would seal it, each with Add.
  All sets go smallest first. Edit lists all 114 by juz, a search over names and numbers; a surah memorized whole is shown memorized
  and can't be picked. What's next, and the headline with none chosen, suggest the pick that seals a juz soonest, by what is
  memorized and his picks (Majd, Dec 5 2026: "the closest to a full set thing should be based off what i currently already have
  memorized and it'd see from the ones i picked, which would make me closer to a seal"): of the juz the two make whole, the one with
  the least left, "Al-Kahf seals Juz 16: 2.9 pages to go" (or "Al-Isra and 1 more seal Juz 15"), its picks first; the shelf's dashed
  seal and the way in say the same juz. With none to seal, the set closest to done. With no picks: an invitation, the shelf and Choose surahs.
- **SEAL-5.** Your seals: the thirty juz in a cabinet, gold where whole, traced in gold as far round as each is
  memorized; the count of 30; the Qur'an seal under them, open at thirty, else how many seals are left; badges at 1, 5, 10, 15 (half the
  Qur'an), 20 and 30 seals. Every seal opens its juz's page: its set's cards start memorizing (SEAL-8), and what isn't picked can be
  added there. VoiceOver says each juz sealed, or its percent.
- **SEAL-6.** The moments, over whatever screen the finishing happened on: a pick done turns its card gold ("Luqman
  memorized", how many of its set, the juz's percent before and after); a juz newly whole stamps its seal down onto the shelf ("Juz 18
  sealed", "That's 4 of 30"), with a haptic; the thirtieth opens the Qur'an seal ("The whole Qur'an"). A juz's stamp comes once, ever:
  the juz shown sealed are kept with the account (`sealsSeen`), so a seal that goes and comes back (SEAL-2) never stamps again, and
  an account that has never kept them is shown none: what is whole then is kept as shown, quietly. Reduce Motion: the same, still.
  The surah he is memorizing, memorized whole however it was marked, is no longer chosen (SEAL-3); its moment's button, "Choose your
  next surah", opens What's next, where a card chooses the next.
- **SEAL-8.** A pick's card chooses it (Majd, Dec 4 2026: "how do i actually start memorizing? i'm gonna start with
  isra"): a tap on it, on Your surahs, a set's page (a seal opens it) or What's next, makes it the surah he is memorizing (SEAL-3) and
  opens the memorizing page (MEM-16, with Mark) at its first ayah not memorized (Al-Isra 17:1, page 282); one memorized whole opens
  the reader at its start and chooses nothing. Another surah while one is chosen asks first (Majd, Dec 5 2026: "clicking a different
  surah ... shouldn't automatically switch my surah there should be some confirmation pop up thing"): "Switch to Al-Kahf?", "Al-Isra
  keeps what you've memorized", Switch or Cancel; with none chosen it asks nothing. The one button is "Continue <surah>" with one chosen, straight to the memorizing page
  there; with none chosen and picks left, "Start a surah", which opens What's next; all done, "Choose surahs".
- **SEAL-9.** With a surah chosen (SEAL-3), Home's memorizing card and Memorization's Pick up go on in it, at its first ayah not
  memorized, from the moment it is chosen. With a goal, Home's card shows it under the ring (HOME-16; until 1.0.5 also under
  Memorize, on the store app's ring, and in the Today sheet): "Memorizing Al-Isra", how far along in pages ("0 of 11.7 pages · 11.7
  left", as SEAL-4) with a gold bar,
  which opens Your surahs (where Switch is), and Continue, which opens the memorizing page where he stopped ("You stopped here",
  MEM-16; Majd, Dec 5 2026: "i dont think the button should be "switch" cuz thats not what users are most likely gonna do -- switching
  is just an additive feature not the main thing people do on a daily basis"). With none chosen, where they left
  off (MEM-14), as before, and "Choose a surah" in its place, which opens What's next.
- **SEAL-7.** Memorization's page in its Original version (Revisely Dev's pick, MEM-20) has Your surahs' way in under where they
  left off; the store app's Surah as hero has no such row, and reaches Your surahs from the surah's name, or "Choose a surah" while
  none is chosen (MEM-20). Original's row: the surah he is memorizing
  ("Memorizing Al-Isra", and how far along), else the juz his picks are closest to sealing, or how many surahs are in his sets, or "Pick the surahs you
  love", and his seals, small, its juz dashed after them. Activity's Memorization row is always there
  with it, so a new account, and a beginner's with nothing memorized, can reach it. Its words stop growing at 1.4 times
  the usual text, as the rest of Activity's sections do (at the largest text they grew past every other line there).

## Help

- **HELP-1.** Screens that need explaining have a ?. Home's sits at the right of the Today
  post's header; the schedule editor's before Save; the reader's is a round button at the right of its
  header; a session's is the last row of its Pages sheet, "Help";
  Activity's is in its top bar before search ("How Activity works"), and a section's own page has one in its top bar ("How
  Insights work"; ACT-35; before 1.0.5 Activity's explained the tab on show, Overview or Insights); a
  day's is before +. It opens
  that screen's help ("How Home works"): at most four short topics, then "Ask Revo ›" when the account has
  Revo (it opens Revo; nothing is counted until a question is sent; never in the reader's or a session's help,
  REVO-25), "Hide help buttons", and Done. The
  words name surahs and juz, never page numbers. (Majd, Nov 8 2026: "helper buttons are good".)
- **HELP-2.** "Hide help buttons" removes every ? at once, for this account on this phone, and they stay
  hidden across launches. The screen they were hidden from says "Help buttons hidden. Settings → Help and
  support brings them back." with Undo. Settings → Help and support → Help buttons turns them back on, or off again.
- **HELP-3.** Help follows Smart Tracking: with it off, no topic mentions ratings or strength. A session's
  Rating topic and the new plan's "weakest first" show only with it on. Recite's topics show only where Recite is
  offered.
- **HELP-4.** The ? buttons are on by default: an account that has help sees them on every phone where
  its user hasn't hidden them, new or existing, with nothing stored. Only the user takes them away, with
  "Hide help buttons" or Settings → Help and support → Help buttons (HELP-2); a setting that can't be read leaves
  them on. Help is every account's since the November 2026 release (testers' before). (Majd, Nov 8
  2026: "the helper icons should be on by default for ex a new user account unless a user turns them
  off manually".)
- **HELP-5.** Home's help describes the Home it is on: where Memorized pages are off Home (MEM-9), its
  Memorized topic says they're in Settings, and nothing tells of the memorized line or its dots. (Majd, Nov 29 2026, the
  redesign audit's small fixes: build. #1066 took the line off Home; its help still said "Tap the line".) Where there is memorizing
  (MEM-17), the topic points to Activity's Memorization too, and a row under the topics opens "How memorizing works": without a goal,
  how one is set and the timeline; with one, Memorize and Timeline, marking, the timeline, and the days in a row
  (nothing of the ring while it is hidden from Home). Where Memorization's page is Surah as hero (the store app's, MEM-20), which
  has no timeline and no days in a row, it tells of neither.

## What's new

A short walkthrough after the update (`lib/help/whatsNew`, `components/whatsNew`; Majd, Nov 8 2026: "only
shows up once and they must go through it and complete it … just the main stuff").

- **NEW-1.** An account set up before a release sees that release's "What's new" once, after the update,
  when the release is switched on: its user document has no `whatsNewSeen`, or an earlier release's.
  Finishing it (Done) marks the release seen on the account, so no other phone shows it. Finishing
  onboarding marks the release it ran on, so an account set up on it never sees its walkthrough. A card
  shows only when the account has what it describes (a feature still for testers is left out). The kill
  switch (`config/app.whatsNewOff`) stops it showing.
- **NEW-2.** It is required: the walkthrough can't be skipped or closed, one Next a card and Done on the
  last. Revo's card plays by itself (about 19 s) and ends on Turn on Revo, which opens Revo's opt-in
  (REVO-21), or Later, which goes on and turns nothing on. While it plays, Skip in its top corner takes it
  to that end and a touch anywhere else does nothing; past 1.6× text it is words and Next like any card.
  A swipe right or Android's back goes to the card before. Leaving the app part way (or a restart) reopens
  it on the card it was on, on that phone. The tour (1.0.6, Revisely Dev's until released) is everything Revisely Dev has
  that the store app doesn't (Majd, Dec 3 2026): mistake detection's three cards as 1.0.5 has them, eight slides, Also new's rows,
  and Ramadan's slide last. Each slide plays by itself (a screen of the app with what's new moving over it), then its words and Next; Skip, in the top
  corner while it plays, jumps that slide to its words, and Watch again then plays it again. A slide whose feature isn't
  open to the account is left out (NEW-1). Reduce Motion and VoiceOver go to each slide's words at once.
- **NEW-3.** Settings → About → What's new shows the release's cards again, with a ✕, and changes nothing
  (testers see the row before the release is switched on). A tester's Settings → Testing → Show What's
  new at launch runs it as App Store users will see it from the next launch, resuming the same way;
  finishing that run turns the switch off and writes nothing to the account.
- **NEW-4.** It opens before Home, so nothing opens over it: "A new update is ready", "New version
  available" and Revo wait for Home, a widget's link opened at launch goes through after Done, and an
  update never restarts the app under it. Only "Update required" comes first.

## Every kind of user

Majd, Nov 27 2026, after HOME-9: "can we have a session sweep through all different possible scenarios that could arise
from every type of user so we can make sure we take into account every single case and edge case so bugs like this
never come again". The kinds of user, the screens and what tests each: `tests/scenarios/USER-MATRIX.md`. The property
test `properties/userMatrix.property.ts` generates accounts across it (nothing to all 604 memorized, part of a page,
pages, juz and custom plans with rest days, plans not started yet, days done, part done, missed, revised ahead or logged
by hand, carried pages, the Fajr boundary, every zone, Arabic) and checks these on what each screen shows.

- **USER-1.** What Home's Today post says fits the account, whoever it is. It never shows the new account's state while
  anything is memorized (HOME-9), nor anything else while nothing is. No line is empty or shows a missing number, and the
  button opens what it names: Start or Continue a day with pages, Revise ahead a later day with pages; a day that is done
  has none from 1.0.5 (HOME-16; until then Review session); a rest day with no next day has none. "N of total" shows only while part of the day is done. The
  memorized share never reads 0% for something memorized, nor 100% short of all of it: under 1% reads "under 1%", with no
  decimals below 1, wherever it shows (Home, Revo's greeting, Add memorized, Insights; Majd, Nov 27 2026: "should just be
  under 1%, i feel like decimal under 1 is too demotivating"), and all but a few ayahs "99.9%". What's new's first slide names the account's page as Home does, a partly memorized
  page by its memorized ayahs (MEM-4). (Found by the sweep: one ayah memorized read "0% of the Quran memorized"; only
  An-Nas memorized read "Al-Ikhlas to An-Nas" in the tour.)
- **USER-2.** Home, the widget, the reminders and Revo agree about a day: whether it is done and which of its pages are
  left. A day is done as Home counts it (SESS-2, SESS-7): its own pages revised that day, revised ahead the day before
  (AHEAD-2), or logged by hand (ACT-15); on a day with none of its own (pages from Insights on a rest day), all of its
  pages. Once Home says Done, the widget shows it done and no reminder asks for that day (only the congratulation,
  REMIND-1). A rest day reads on the widget as on Home: "Rest day", then where the next revision day starts (it had an
  empty title). A later day already revised ahead gets no reminder asking for it, and a page done ahead is never named as
  one still to revise. The widget counts what finishes the day: its own pages, or on a day with none of its own, all of
  them. Activity's Revised elsewhere (and its page picker) offers a day's pages as Home has them, a partly memorized
  page among them (MEM-4). Pages logged by hand for today count in the session Home opens as on Home: Continue opens
  after them with them checked (and, until 1.0.5, Review session held them). The widget and the reminders count them at
  once, offline too (those still waiting on the phone), as Home does. After a flight, across the date line or any big
  jump, every screen still agrees: one revision counts for one day (AHEAD-3), so a page of today's revised in its session
  only for a later day isn't done today, and each revision day gets at most one reminder of each kind, its days in order
  and never overlapping, however long the day is (a day with no Fajr at the saved place turns at midnight, the next at
  Fajr there); they are never copied into the session's
  own record (ACT-14). Unchecking one there takes it off its hand-logged entry, and Home, Activity, the widget and the
  reminders count it no more (Majd, Nov 27 2026: "it means the user didn't revise that page therefore it should be
  removed"). (Found by the sweep, Nov 27 2026: the reminders and the widget counted only the day's own
  sessions, so a day revised ahead or logged by hand still had "Good morning, today is …" coming, and the widget showed
  it not done; a day of pages from Insights never read as done on the widget; and with ayahs of a page memorized,
  Revised elsewhere worked the day out without that page, so it offered other pages than Home's.)

## Naming the Qur'an

- **NAME-1.** The app names a part of the Qur'an the way people revise and memorize it: by surah or juz and which page
  of it, almost never by ayah numbers (`lib/passages`; Majd, Nov 23 2026: "almost no one references the quran by ayah
  numbers when it comes to revising or memorizing ... it should just be the page"). One page is "Maryam, 5th page" (its
  first "1st page", its last "last page"; a surah of a page or less, its name alone). A run is "Maryam, 3rd to 5th page",
  "Maryam, first 3 pages", "Maryam, last 3 pages", and at a juz's edge "Juz 2, first 5 pages". Across surahs it is the
  names, "Maryam to Ta-Ha". Part of a page reads "Maryam, 3rd page ·
  start" (or middle, or end). A page holding two surahs counts for both, and alone is named by the one it opens with, else
  the one that fills more of it. A place to start is the surah or juz the page opens, else its page: "Starts at Al-Mujadila", "Tomorrow starts at
  Juz 2", "Continue at Al-Hashr, 3rd page". Amounts are fine ("20 pages"). The mushaf's page numbers stay a quiet detail
  inside the reader and the session, and where the user chooses by page (Jump to's Page
  tab, From and To). Ayah numbers stay only where a verse is cited or played: a held verse, search results, Audio Options
  and "Play from", and for now the Memorized sheet's picker, which is being rebuilt. In Arabic the page numbers beside a name
  («ص ٥٤٢–٥٤٤», in English "pp. 542–544") and a reading session's pages («٤٥–٤٧، ٦٠») are in Arabic's digits.
- **NAME-2.** A place to start, a weak spot or a page chosen by number also shows how its page begins: its first words as
  printed (up to four, never part of a word), between « », in the mushaf's script, on their own line, from the chosen print.
  They show on Home's Today post (not when the page opens a surah or juz, which its name already says, nor on a part-memorized
  page), Jump to's Page tab, Pages by strength and Weak spots. VoiceOver reads the name and skips them. An ayah is named the same
  way where a page isn't enough: the juz sheet's "Up to «…»", and a similar ayah in Recite ("You continued with «…» in Luqman
  (31:6), a similar ayah"), where the reference stays as a quiet detail. (Majd, Nov 23 2026: "third page of maryam and also ...
  the first few words of that page".)

## The Qur'an's words

- **WORD-1.** Every word of the Qur'an the app writes itself (a search's card and what its Copy and Share give, Recite's bar,
  cards and summaries, a page's first words, the ayahs chosen from) is spelled as the printed page has it, letter for letter
  and mark for mark. All 77,429 were compared with a second text, Tanzil's, and stay so: a test fails on any that isn't its
  own. What may differ is only what the two write differently for the same word: two words the mushaf draws as one (2:181, 8:6,
  13:37, 37:130) and the saktah's sign in 18:1. (Majd, Nov 30 2026: "Correct three misspelled words: Build it". Until then
  5:52's word had a space inside it, 11:13's the everyday spelling, and 80:25's no hamza. The mushaf's pages are images and
  were right.)
- **WORD-2.** No small meem is drawn where the printed page has none. The text writes an open tanween (one that runs into the next
  word) as the tanween and a small meem's sign, which a mushaf font draws as the tanween's strokes set apart and Amiri draws as
  a meem: 6,643 words are drawn without it, wherever the app writes the Qur'an's words itself. Iqlab's small meem (a tanween
  before a ba, or at a surah's end, before the next one's basmala: 339 words) stays, as the page has it, and so does the meem on
  a noon. It's only how they are drawn: the text itself, what is compared and what Copy and Share give don't change. (Majd, Nov
  30 2026: "Take away the small meem that isn't on your page: Build it".)
- **WORD-3.** Nothing of the Arabic the app writes is cut or lost, at any text size: a Text draws only inside its own box, so
  its lines hold the highest haraka and the lowest tail, and a pause mark on the first line has its room (HOME-7, BEGIN-7, and
  the verse sheet: until Nov 30 2026 the sheet cut its top half at the normal size) and is held to its word, and its last line always fits. On Home, in Learn, in the verse
  sheet and in a search's card an ayah has room at its sides too, for a mark over a line's narrow first letter and its last letter's tail (iPhone; until Nov 30
  2026 one ayah in four lost some of one there in the sheet, and eight of Home's thirty). From Android 14 a larger text size makes small text grow more than large, so a line grows less than its letters:
  there the phone is asked how large it draws each size, and the line is the one that comes out right; at the normal size, on
  iOS and until Android 13 nothing differs. (Until Nov 30 2026, on an iPhone at a text size of its own, a long ayah could come
  out a pixel too short for its last line, whose words were then drawn over the line before or not at all; and on Android 14
  and later, from one notch above the normal size, the tops of the harakat on an ayah's first line were cut.)

- **WORD-4.** A search's card shows the pause marks the mushaf prints, where it prints them, as today's ayah, Learn and the
  verse sheet do: the same list, each held to its word, so a line never begins with one, in its word's ink (a found word's
  mark is found with it), and room above the first line for one there (WORD-3). What its Copy and Share give has them too, as
  the reader's Copy and Share do. VoiceOver and TalkBack say the words alone, as before. 36:52 has two on one word, which
  stand apart as on the page, in the verse sheet too (the second was drawn over the first's end), and 18:1's last word has
  its sign in it and is not given a second. (Until Nov 30 2026 the card, its Copy and its Share had none: 2:2 read without
  the marks after its fourth and fifth words.)
- **WORD-5.** The verse sheet, the reader's Copy and its Share give an ayah in the app's own words (WORD-1's: the ones search,
  Recite, Home and Learn have), each with its pause marks (WORD-4's one list), the quarter's sign (۞) before its 199 ayat and the
  sajdah's (۩) after its 15, where the mushaf prints them. The words are on the phone with the app, so the Arabic, Copy and Share
  ask nobody for anything and work without internet. Nothing the app shows takes the Qur'an's text from anywhere else, and what a
  phone kept of the old text is never shown. (Majd, Nov 30 2026: "Use the app's own checked words everywhere: Chosen". Until then
  the three had an older copy of Tanzil's text, which wrote a ى after the ص of 12:39's and 12:41's first word that the page
  doesn't have, and 303 more ayat in an older spelling.)

## Language and layout

- **LANG-1.** The app lays out the way its language reads, not the phone's: while it shows English it
  is left to right on every phone, Arabic or Persian or Hebrew included, from its first screen. React
  Native reads the direction at launch, so a launch that started the other way (the first on an Android
  phone set to an RTL language, or after the phone's language changed) restarts once, in the splash; if
  that restart doesn't take, the app carries on as it is rather than restart again. Never in tests or
  E2E builds. (Until Nov 2026 an Android phone set to an RTL language mirrored the English app: rows,
  the tab swipe, the verse highlights and the mushaf's page order, and until Nov 22 2026 its first
  launch still did; `src/i18n/direction.ts`.)
- **LANG-2.** In Arabic (right to left), the mushaf still reads like a printed one: page 1 on the
  right, the next page coming from the left (a swipe from left to right turns forward), the same as in English. A
  page is never mirrored: its image, verse highlights, a hidden page's covers and Recite's marks stay on their words,
  and a swipe credits the page it left (SESS-1). A held verse's menu opens beside the verse. The reader's page slider runs
  from page 1 at the right, as in English, and a drag moves the way it shows. (Until Nov 21 2026 the pager was pinned
  left to right while React Native's list measured from the right, and the page came out black. Until Dec 2 2026 the
  slider was drawn mirrored, page 1 at the left, while a drag still read it from the right.)
- **LANG-3.** In Arabic a screen's words start at the right, as its rows do, unless they are centred: the
  prayer alert's sheet, Athan voice, Prayer notifications, Calculation, the schedule's editor, the Memorized sheets and their
  picker, Note's and Revised elsewhere's, and Revo's Memory, History and first page, and from December 2026 every screen.
  Words that aren't the app's own start where their own language does, by their first letter, Arabic at the right and
  English at the left: a note, Revo's answers, chips, cards and charts' titles, what was asked, a chat's title, a fact Revo
  keeps, a tafsir's English, a meaning on a beginner's screens; a translation by its own direction. A line of Arabic
  script in a box of its own (the ayah in the verse sheet and in search, a tafsir's Arabic, a right-to-left translation)
  is at the right; until December 2026 the Arabic app drew those at the left. The prayer sheet's Hijri date and the
  minutes of those sheets have Arabic's digits (typed in either), the minutes at the right and their unit at the other end,
  and the athan's choices have their words. Revo's glow is at the
  right, the mirror of English's, and fades to nothing at both its sides on every phone, as Home's does. English is as it
  was. (Until Nov 30 2026 those rows were mirrored with their words at the left, and on a phone wider than 420 points the
  glow stopped in a hard edge.)
- **LANG-4.** In Arabic no dot stands between a word and a number: a comma does ("بعد، ٤ أيام"). An Arabic-Indic zero
  is a dot (٠) and digits read left to right, so "· ٤" read as ٤٠, 40 days for 4. Where two things stand on a line ("20 pages · 25
  min"), code asks `between()` (src/i18n) and the Arabic strings write the comma; a dot between two words stays. English is as it
  was. (Seen on Nov 30 2026 in Home's "4 days in a row", a day's card and its header. Coverage's, Gaps' and Last revised's lines
  follow with their page's new build.)
- **LANG-5.** In the English app too, words that aren't the app's own and are written in Arabic script start at the right: a
  note, Revo's answers and what was asked, a chat's title, a fact Revo keeps, a tafsir, a meaning. English words, and words
  with no letters, are where they always were. (Until December 2026 an iPhone put Arabic words in the English app at the left,
  as the app's language.)
- **LANG-6.** The app comes in English and Arabic. It shows the phone's language when it has it (a phone set to
  Arabic in any region opens in Arabic), else English. Settings → Appearance → Language picks English, Arabic or the
  phone's, kept on the phone, and restarts the app into it. Tests and E2E builds are always English and never show
  the choice. (Until 1.0.5 the store app offered English alone, and only Revisely Dev had Arabic.)
- **LANG-7.** Writing a number, a date or a time never slows a screen: each is written by a formatter made once for
  its language and options and kept, never one made for the call, and a whole number with no options is written from
  its own digits. The text is exactly what it was, in English and in Arabic, in every time zone, and when the phone's
  zone changes while the app is open. Dates and times in the phone's own style (a clock time's 12 or 24 hours) follow
  the phone's settings as they are each time the app comes back to the front. (Majd's Android phone, Dec 18 2026: "it's
  still rly slow navigating around the app especially when i click and switch through the tabs. i don't have this issue
  at all on my iphone". On Android a formatter costs a millisecond or more to make, several times an iPhone's, and
  every number and date made its own: the Read tab's 114 rows spent 300–390 ms of each visit there and Activity about
  250 ms, on CI's Android emulator.)
- **LANG-8.** Asking for a text again never slows a screen: `t()` keeps each answer under its key and its values (strings,
  numbers, true or false) and gives the kept one, exactly the text a lookup gives, in English and Arabic. Another
  language or a changed string drops every kept text; a value that isn't plain (an object) is looked up each time. On
  Android a lookup cost about 0.3 ms, and a screen asks for hundreds every time it renders (Settings: 363), which was a
  quarter of a tap inside Settings or Activity (Majd, Dec 20 2026: "clicking things other than the tabs for example
  anything in the activity page or even settings is still slow and laggy").

## The Ramadan theme

- **THEME-1.** Settings → Appearance → Ramadan theme (kept on that phone, not the account; when it shows: THEME-2) dresses
  the app for Ramadan and changes nothing it does (Majd, Nov 21 2026): on Home, light falling softly over the glow,
  lanterns hanging in the top bar's empty side (gone while the timer chip shows there) and a crescent by the greeting;
  string lights along the tab bar. None of it is drawn over the mushaf page, a revision session's page or a Recite take,
  none of it takes a touch or is read by VoiceOver, and with Reduce Motion it stays still. On Android it is always
  still, drawn the same (Dec 18 2026: on Majd's Android phone the store app was "INCREDIBLY slow and laggy almost unusable"
  the day the theme came on for everyone; there Reanimated commits the whole screen for every frame of an animation that
  never ends; `components/ramadan/still.ts`). Every app has it since 1.0.5
  (`RAMADAN_THEME_RELEASED`, Majd, Nov 21 2026: "When we release the next update the ramadan theme should be on by default with the
  option to take it off in settings"; `lib/ramadanTheme`, `components/ramadan`).
- **THEME-2.** The Ramadan theme row offers Auto, On and Off (Majd, Nov 26 2026, his pick of the v2 mocks).
  - Auto shows the theme from two weeks before 1 Ramadan through the third day of Eid. Under the row it says when, for
    example "On from 25 January to 11 March".
  - On shows it every day, and Off never.
  - A phone that hasn't chosen is On, in every app (Majd, Dec 17 2026: "can we make sure the ramadan theme is turned on for
    everyone by default"). From 1.0.5 until then the store app's was Auto. A phone that chose (Auto, On or Off) keeps its
    choice. E2E builds are Off until a flow's link turns it on.
  - A choice made before Auto existed is kept: on is On, off is Off.
  - On outside the season shows the decorations only. Everything that follows the date still does: the end card's day, the
    Hijri date, Revo's Ramadan lines and the last ten nights come only in Ramadan or on Eid (THEME-5 to THEME-8), and
    Insights' row counts down before the month and is gone after Eid (THEME-6).
  - The dates are the first day of fasting and Eid al-Fitr. They come from config/app's `ramadan`, read once a launch
    (set with `set-app-config.js --ramadan`), so they can be corrected after the moon sighting without an update. The
    phone keeps the last good dates it read, and ignores two days that aren't 29 or 30 apart.
  - Until a read answers, the Umm al-Qura calendar's expected dates stand: 8 February and 9 March 2027, the same as the
    site.
  - Revisely Dev only: Settings → Testing → Ramadan dates puts today at any point in the month (75 or 10 days before,
    day 1, 12, 23 or 29, Eid, after Eid). It sets the dates around today, so anything counted from the phone's own days
    still counts them, and the choice is kept on the phone.
- **THEME-3.** While the theme shows, Settings has a crescent beside its title, and the Appearance row
  reads "Light · Indigo · Ramadan" (the theme, the accent, then Ramadan).
- **THEME-4.** While the theme shows, every sheet and menu (`v2/Sheet`, `v2/ActionSheet`) has string
  lights along its top edge, inside its rounded corners, as the tab bar does (Majd, Nov 26 2026: "sheets i want option
  B"). The reader and a revision session draw none of it, nor does a sheet opened over them, so the mushaf page and a
  Recite take stay plain. The lights are drawn the same way as the tab bar's (THEME-1).
- **THEME-5.** While the theme shows, the one Activity tab (ACT-35) is dressed too:
  - lanterns hang in its top bar's empty start side, as on Home;
  - light falls softly behind this week;
  - the site's eight-point star sits before "Your revision";
  - Revo's button has its crescent (THEME-8).
  - The week's rings and marks keep their own colours, since they are figures.
  - In the last ten nights (the 21st on), five lanterns hang instead of three, and the light is denser.
- **THEME-6.** While the theme shows, Insights on the one Activity tab opens with a Ramadan row, before
  the sections:
  - **Its look** (Majd, Nov 29 2026: "the ramadan card yes its supposed to stand out but we can explore ... how to do that
    without making it out of line with the other rows"; their pick, "The crescent and the moons", with "name in gold too"): a
    row like the others, with their edges, figure, › and hairline, no band and no grey line; what sets it apart is the crescent,
    its name in gold (a gold deep enough to read at 4.5:1 in light) and the moons.
  - **Before the month:** "Ramadan" and the days to go ("75 days"). Its page then shows the days to go, the day it begins
    ("Begins Monday 8 February") and the month's moons, all to come, and none of the month's figures (nothing counts
    before 1 Ramadan).
  - **During it:** "Ramadan" and the days revised of the days so far ("2 of 12 days"). Under that, a moon for each day of the month,
    waxing and waning: lit gold on a day revised, a grey disc on a day missed, an outline for a day to come. In the last
    ten nights each odd night has a small star. A day revised is a day with a session that revised a page, caught-up
    pages too: a session that only caught up earlier days is one (Dec 14 2026: it was missed).
  - **On Eid's three days:** "Eid Mubarak" and the days revised of the month's ("27 of 29 days").
  - **After Eid** there is no row.
  - The row opens the month's own page:
    - the opening words of Al-Baqarah 185 in the mushaf's script, cited;
    - the days revised of the days so far, and today's day and date;
    - every day's moon with its number, the last ten nights named;
    - the khatmah (pages revised or read since 1 Ramadan, of 604) as the accent's bar;
    - the pages and minutes revised and read.
    The figures are the end card's (THEME-7).
  - In Ramadan and on Eid, the day card shows the day's Hijri date beside its date, "12 Ramadan" or "1 Shawwal".
- **THEME-7.** In Ramadan, with the theme showing (Majd's pick of the v2 mocks, Nov 26 2026):
  - **The end card.** When a session's end card shows every page done, gold falling light and a pair of lanterns at each
    top corner take the confetti's place. Under the count a line says "Day 12 of Ramadan", or "Eid Mubarak" on Eid's
    three days. The session's pages before it stay as they are (THEME-1). Outside Ramadan and Eid the confetti stays,
    whether or not the theme shows.
  - **The khatmah card.** The first end card on which every one of the Qur'an's 604 pages has been revised or read
    since 1 Ramadan also says "You've been through the whole Qur'an this Ramadan". It comes once a Ramadan on that
    phone, with three lanterns a corner and more light. A reading's pages are the ones the user gave it, or else the
    pages the reader opened while it ran.
  - **The theme's card.** The first time the theme shows on a phone, Home opens one card, "What's new: Ramadan theme".
    It says what the theme is and how to turn it off (with Auto, that it goes after Eid by itself), and once closed it
    never shows again on that phone. A phone that has seen What's new's Ramadan slide (NEW-2's tour) never shows it.
- **THEME-8.** Revo, while the theme shows (not inside the reader or a session):
  - Revo's mark, its button and the disc in its sheet's header, carries a small crescent.
  - While it thinks, its three dots are gold sparkles.
  - During Ramadan its first line opens "Ramadan Kareem, Majd." in place of "Assalamu alaikum, Majd.", and on Eid's
    three days "Eid Mubarak, Majd.".
  - Opened from Home during Ramadan, its suggestions are "Plan a khatmah by Eid", "What should I revise for
    taraweeh?" and "How's my Ramadan going?". Opened from a part of a screen, they stay that part's.
  - During Ramadan, what it's told includes the month so far, from the same figures as the end card: the day of the
    month, its length, the days with a revision, the pages revised or read since 1 Ramadan, and the first page not yet
    with its words.
  - Asked for a khatmah by Eid, it divides the pages left by the days to Eid and offers to open the Qur'an at that
    first page.

## Recite on the phone (the store app from 1.0.5; the bench Revisely Dev's)

- **ONDEV-1.** (Revisely Dev) Settings → Testing → On-device model times Recite's model on this phone, the first step to checking
  recitation on the phone instead of the server (Majd, Nov 23 2026). Under the phone's name it says which Recite engine
  this build carries: its version, "stub (server path)" for a build without the private engine, or that its self-test
  failed. With Recite's pack on the phone it opens the engine once, shows the load-time self-check (for each of v7 and v5,
  the largest difference and the frames with another top sound), closes the engine before any run so the runs' memory
  doesn't carry it, and sends the result once per pack and app update, a failed check or a refused open included, with
  the pack's id, the chip, ONNX Runtime's version and whether each model loaded with prepacking. With the real engine it
  then runs one Strict take of the bench's recording at the live pace (words and harakat, and labelled so, when the engine
  has no Strict level), with the runs locked until it ends, and shows and
  sends how many checks ran late, the slowest, whether a take like it would step down, the app's peak memory, and the take's marks and score (never any audio), for each clip the list names, then the speed
  check's p95 and the hop it gives, once per pack and app update; leaving the
  screen stops it, sends nothing, and it runs again next time. It lists this platform's runs from the dev
  backend (each a model file, a processor (CPU, Core ML, XNNPACK or NNAPI) and a thread count; all chosen, any left
  out), downloads what the chosen runs need once (only for accounts the team has given bench access: Revisely Dev is open
  to anyone with its link; the models are the watermarked ones; each file checked by size and SHA-256, kept on the
  phone out of backups; without access it says so) and runs them one after another with the screen kept on. Each run first checks the model on the
  checker's own output (the features within 0.0002, the model's output and its top sound per frame), then times 60,
  200 (the default) or 600 windows (4 seconds of recitation each) of a public recitation clip, and shows the model's
  time per window (median, p90, p95, worst; under or over 250 ms at p95), the features', the share of a half second
  both take, load and second-load times, memory, and the first and last windows' times with the phone's heat. A run
  can open its model from bytes in memory instead of its file, as the real path will after decrypting it, and hold the
  engine's second (any-length) graph beside it, for the memory with both. A long run
  (5 or 20 minutes, research's protocol) takes the first chosen run at a live pace, a window every 0.5 or 1 second (chosen on the screen, and named on its Start button; the screen says to unplug and that leaving the app spoils the run),
  and notes the battery, the thermal state and the window times each minute: it says whether the phone got hot
  (serious or worse), whether the last minute was within 20% of the first, and the battery's drop an hour (nothing on
  a charger). A run the app left the foreground during, or that the phone suspended, says so on its result and in its record: its times leave out the suspended windows, it names the longest clean stretch, and it gives no battery rate. A battery drop under two of the phone's steps (iOS reports five points at a time) gives no rate either. A run that fails says why and the others go on. The results go to the dev backend (the phone's model,
  chip, cores and memory, the build, each run's numbers; never the account or any audio) and can be shared. On Firebase
  Test Lab's Android phones, launched by its game loop, the same runs go with nobody signed in: from the files pushed
  with the test (each checked by SHA-256), the record written to the test's results after every run, and the app
  closing at the end. No other launch does it. The store app has none of it: the engine is in both apps from 1.0.5,
  the bench and Test Lab's runs in Revisely Dev's alone.
- **ONDEV-4.** A take runs on the phone's engine or on the checker's server, one pipeline in two places with the same
  frames, chosen per take: the account's pin (`entitlements/{uid}.reciteWhere`, which no client can write), else
  `config/app.recite.where` (phone, server or auto), else the phone (Majd, Dec 6 2026: "shouldn't the default now just be
  the on the phone model since that's what we're gonna release"). No setting on the phone chooses (Majd: "the automatic
  checker thing in settings is kinda flaky sometimes … do we even need this anymore?"): Settings → Testing → Recite runs
  on is gone, and a choice a phone kept from it is forgotten at launch. `auto` also needs the phone to have passed its
  speed check. Whatever asks for the phone, a take goes to the server when this build has no engine, no pack is on the
  phone, the engine failed its self-check or can't run that take's level or features, and when the engine refuses the
  take at its start: the server then gets the take whole, its audio and controls in order, and the reciter sees nothing of
  it until its summary (ONDEV-5). The engine opens when the reader opens and at a take's start; a take that starts before
  it has opened (after a cold start) waits for it, up to 8 s, its audio and controls held, then runs on the phone, or goes
  to the server whole if it doesn't open or can't run the take. Once the engine has said `ready`, a failure ends the take
  as an error. The engine's `clip` and `health` frames never reach the take's state. Every take's record says where it
  ran and why (`ranOn`, `ranWhy`: who chose, or what kept it off the phone), and a take on the server tells its take line
  why. A take on the phone sends one health line after it ends, numbers only, and with Keep my recitations as test data
  on, its audio and result once its final answer has come; a failure there is never shown and never retried. `auto` uses
  the phone only after its speed check: one model call at a live take's pace, warmed up, on an idle, cool phone with no
  power saving, kept per pack, engine, device and threads. Under 250 ms at p95 it runs the 0.5 s hop, up to about 400 ms
  the 1 s hop, over that the server. A take that falls behind (over 5% of its hops late, or over 2 s of lag) is never
  changed itself: the next take runs one step slower, until a clean check on a later launch. An engine that asks for it
  gets the teacher's second opinion as marks appear: its clips go to the server a few at a time, and each verdict goes
  back to the engine. A clip not answered, for any reason, leaves the phone's mark standing, and offline nothing is sent.
  At Stop no new clip goes: the take waits at most 1 s for the verdicts already on their way, then ends. Revisely Dev,
  and the store app from 1.0.5 (Majd, Dec 15 2026: "on device recite for 1.0.5 is the way"), through one switch
  shipped on with the model's licence (SET-5); the store app sends no health line and keeps no test data. With the switch
  off, the store app's takes all go to the server.
- **ONDEV-5.** (Revisely Dev) A take checked on the server instead of the phone says so on its summary, under the take, in one plain
  sentence with what kept it off the phone (Majd, Dec 6 2026: "next thing i know it says server and there's no way to rly
  know"): "Checked on the server: the model is still downloading to this phone." The reasons: the model downloading,
  waiting for Wi-Fi, not downloaded yet (or no connection), no room, removed from the phone, couldn't download, still
  opening, didn't open, no model in this build, failed its check, can't check this kind of take yet, the phone too slow
  or its speed not checked yet, couldn't start the take, the account set to the server, Revisely Dev set to the server.
  The summary reads it aloud with the rest. A past take's summary says the same from its record (its `ranWhy`; a model
  that wasn't ready, without the detail). A take on the phone has no such line, nor has the store app. Revisely Dev
  only.
- **ONDEV-6.** Settings → Testing → "Check again at Stop" (Revisely Dev) chooses the summary at Stop with the fast final
  marks (Majd, Dec 6 2026: "i thought im just gonna test stuff out in dev?"). The store app checks again at Stop, Majd's
  pick, released with 1.0.5. With the fast final marks the phone's small
  check holds a mark back while the reciter recites, and the pass over the whole take at Stop can find it again. Off (A,
  the default): that mark goes in the summary. On (B, the start frame's `stopCheck: true`, Mark mistakes takes only): it
  is checked again at Stop and stays out if held back again. Either way nothing shown during the take changes, and the
  marks shown live, and when, are the same. The row shows only when the phone's engine has the small check (its
  `can.small`); an engine or a server without it ignores the field. Kept with Recite's settings on this phone. The store
  app has no row and never sends it.

- **ONDEV-2.** Recite's pack (the model and its tables, sealed) reaches a phone only through the server's `recitePack`:
  signed in, App Check from an app the pack names (Revisely Dev; the store app from 1.0.5), the pack's access claim when it
  names one, at most 6 calls and 3 device keys an account a day. Its key comes wrapped to a key only that phone's Keychain or Keystore holds, so the app's JavaScript never sees
  it; the parts come only from Cloud Storage or the dev account's R2 bucket, by short-lived signed links (a link to any other
  host is refused). A part counts once its size, its checksum, every sealed chunk and every
  file inside have checked out; anything else is deleted and fetched again. Production refuses until on-device Recite's
  release gives it a pack.
- **ONDEV-3.** In Revisely Dev, and the store app from 1.0.5 (ONDEV-4's switch), Settings → Downloads and storage →
  "Recite on the phone" shows the pack's status and size,
  with Download now and Remove from this phone. It starts when a signed-in account opens the reader, in the foreground,
  under the offline mushaf's rules: Wi-Fi unless "Download over mobile data" is on or one Download now allowed it. It
  stays sealed on disk and out of iCloud and Android backups. A pack may carry a third part, the small check's two ears
  (fast, final marks; about 83 MB), downloaded under the same rules; only an engine that has the small check (0.2.4 on) is
  handed it, so an older one never decrypts what it can't use. A new pack comes beside the old one, which stays in use
  until the new one's core part is whole. Once the new pack holds every part the open engine was handed, the engine moves to it:
  at once when no take runs, otherwise as soon as the take ends, and a take that starts before then moves it first (Majd,
  Dec 10 2026: he downloaded the new pack and his next take still ran on the old one, open until the app restarted). The
  On-device model screen names the pack in use. Each pack also says what it turns on (Majd, Dec 10 2026: "idk if my fixes r in or not"): its name,
  the day it was made, and each switch with the first engine that runs it, worked out from the pack's own config as it is
  made and handed to the phone with the pack. The app can then say, for the pack its engine has open, what takes run with. Remove deletes it all and keeps it off until Download now. An account the
  team hasn't given access is told it isn't available yet. Once the core part is whole, a build with the real engine
  opens it for takes that may run on the phone (ONDEV-4): decrypted only in native memory, wiped when the engine closes;
  a build with the stub or the replay stand-in never decrypts it, so neither can call a pack bad. A pack the real engine
  refuses as bad data is deleted and that version isn't fetched again until a new version, an app update with another
  engine, or Download now, and takes stay on the server. A pack whose files fail their check on the phone as it opens
  (a damaged file, a lost key) isn't the engine's refusal: it is deleted and fetched again on the usual network rules,
  at most twice for a version, and takes stay on the server meanwhile. When there is no pack for this phone the row says
  why (this account, this build, too many tries today, the app couldn't be verified, nothing to download, a version that
  didn't open), and offers Download now only where trying again can help. After the day's limit it doesn't ask again
  until the next UTC day. A download that fails names the step that failed. With a pack on the phone, "Check for a new version" asks at once instead of at the day's check, and so does the first start of an app update that brings another engine (a new engine usually comes with a pack made for it). Coming back to the app or the reader mid-download reuses the links it has, and without a whole
  pack the phone makes at most three counted calls a UTC day by itself (a server failure counts), leaving the rest for
  Download now.

## Premium early access

Majd, Nov 16 2026: "give everyone premium access right now … it'll be paid for in the future but anyone who has
premium now will keep it forever". Nov 18 2026: "for end date tbd i meant new people from singing up and taking advantage
of this deal. those users can have premium for life".

- **PREM-1.** While Premium is in early access (`config/app.earlyAccess`), every account gets Premium with no end date:
  an account set up then gets it from the server as soon as it is set up, and older accounts get it from the owner's
  script. Early access itself has no end date yet. Marking mistakes' intro says Premium is free for everyone during
  early access, which has no end date yet, will be paid after it, and is kept for life, and its Get Premium gives it at
  once; "Can't afford it? Apply for support" is hidden. Settings' Account page's Premium row says the same (a take's
  summary doesn't: Majd, Nov 21 2026). With the Account page's new look (Revisely Dev, ACCOUNT-4; Majd, Nov 26 2026:
  "feels like theres no need to write "free in early access""), neither the intro nor Settings says it: the intro keeps
  Get Premium, and Premium shows as the picture's ring and the Premium pill. A grant once given is never changed or taken away, after early access too; once early access ends, new
  accounts don't get it and the intro's Get Premium no longer gives it. The words say early access and for life, never
  trial, a price or a date.

## Known bugs

Each has a `KNOWN BUG` test that fails on purpose. Fixing one turns its test red: change it to an
ordinary test in the fix's PR.

None open.

Fixed (the tests that pinned them are ordinary tests now):

| Rule | What happened | Fix |
| --- | --- | --- |
| SCHED-5 | Juz a day: the first page memorized of another juz, or a juz unmarked, turned today into a different juz (Juz 30's day became Juz 24's), and a finished day into an unfinished one, since its days are counted from the first juz with memorized pages (found Dec 30 2026). | Today keeps its juz and tomorrow the next one: the plan's start date moves with the change (`keepPlace`, `src/lib/jump.ts`). A page memorized in today's own juz is still one of its pages (SCHED-2). |
| SCHED-5 | Surahs between today's pages marked memorized one after the other, the same day: from the second on, tomorrow lost its start and began on pages revised today, and Jump to… marked "Today" on a juz with none of today's pages (found Dec 30 2026). Pages from Insights put first tomorrow went too. | Every such change that day keeps today's pages, tomorrow's start and tomorrow's pages from Insights (`keepPlace`, `src/lib/jump.ts`); the sheet marks where today's pages start (`todayMark`). |
| SCHED-5 | Today's first page unmarked after today was revised: the automatic plan moved on a page, today took tomorrow's first page and Home went back to Continue (Dec 13 2026). | Today keeps its pages by a carry-over for the day, and tomorrow its start (`keepPlace`, `src/lib/jump.ts`). |
| SESS-4, SESS-9, USER-2 | Pages logged by hand for today (ACT-15) counted on Home but not in the session or review it opened: Continue opened on the first page with nothing checked, and Review session opened empty. | The session and the review count them (`src/lib/handLogged.ts`); they stay checked there while `HAND_LOGGED_UNCHECK` is 'locked'. |
| DAY-2, DAY-8 | Near the date line (Kiritimati, Samoa, Tonga; Fiji around October and November) "today's Fajr" was another day's, so after Fajr it was still yesterday, or a day was skipped. | `dayTimes` (`src/lib/prayer/times.ts`) takes the prayers whose Dhuhr falls on the day, and builds a day adhan skips from the days either side. |
| DAY-8 | With a saved place far from the phone's zone, `getNextRevisionDayStart` named a time when the day doesn't turn (widget days listed twice, reminders ending early). | It returns the first midnight or Fajr at which the revision day changes (`src/lib/fajrBoundary.ts`). |
| DAY-2 | With Turkey's method (Diyanet) near the Arctic Circle, for about a week either side of the June solstice, the Prayer sheet showed Fajr a minute or two after Sunrise (Tromsø, north-west Iceland). The method shows sunrise 7 minutes early, and a seventh of a night that short is less than that. | A method's earlier sunrise stops a minute after Fajr, which stays as adhan gives it; every time is to the minute (adhan's rounding kept milliseconds) (`timesOf`, `src/lib/prayer/times.ts`). |
| DAY-2 | Just south of the Arctic Circle (65.7° N, like Luleå) around the June solstice, the night is a few minutes long and a seventh of it rounded to nothing: Fajr came in the real sunrise's own minute with every method, and with Turkey's it showed 7 minutes after Sunrise. Turkey's and Dubai's later Maghrib also came after Isha, up to 6 minutes. | Fajr comes a minute before the real sunrise, and a method's earlier sunrise is never after the real one; Isha comes a minute after Maghrib, which keeps the method's margin (`timesOf`, `src/lib/prayer/times.ts`). |
| SCHED-6 | A carry-over shift on a custom plan with a page on two neighbouring days could put that page twice on one day. | A shifted day takes such a page once and goes on to the next (`shiftedCycleDay`, `src/lib/algorithm.ts`). |
| JUMP-1 | A custom plan that held a juz in two places: Jump to that juz started today at the first place from today, however little of it was there, so a few pages of it were followed by another juz (a user report, Dec 30 2026: Juz 19 gave its first 5 pages, then Juz 21). | Today starts where most of the juz or surah follows (`targetStart`, `src/lib/jump.ts`). |
| CARRY-5 | With scattered leftovers, saving an edit to a later day brought a page revised yesterday back into today. | Saving keeps today's carry-over as it was (`settleCarryOverForNewPlan`, `src/lib/planChange.ts`). |
| SESS-2, CARRY-2 | Today's session saved, then Add to today with Keep daily amount: the pages moved to tomorrow stayed in the session's assigned pages (the rules let them only grow), so Home said Done but the streak didn't count today. | A save from the session screen cuts the session's assignment to the day's own pages, in a change of its own (`session.assigned`, `src/lib/offline/ops.ts`); `firestore.rules` lets the list shrink to some of its pages. |
| CARRY-2, SESS-7, SESS-2 | Keep daily amount with as many leftovers as today holds or more made today the leftovers alone, with no pages of its own: once they were all revised, Home still said "Continue at … 6 of 6", never Done, and today never counted for the streak. | A day the carried pages fill is finished by them (`duePagesOf`, `src/lib/carryOver.ts`): they are its session's assignment, and its session revising them finishes it while they stay credited to the days they were missed (`needDone`, `src/lib/aheadCredit.ts`). |
| CARRY-2 | Keep daily amount with more leftovers than today holds put all of them on today: three missed days of 10 made today 30 (Majd's production app, Dec 19 2026). | Today takes the oldest, as many as it holds (`carriedOnItsDay`, `src/lib/algorithm.ts`); the rest wait in the carry and go on the next revision day the same way (`rollCarryOver`, `src/lib/carryOver.ts`, from AppContext on the server's data). |
| SESS-6, CARRY-2 | A day missed entirely, added to today with Keep daily amount and revised, didn't come back: with no session of its own, the streak read it from the plan the carry had moved, which gave it other pages. | A day the last carry took pages from is read from the carry (`planDuePages`, `src/lib/carryOver.ts`). |
| SESS-6 | A streak brought back in the grace window lasted a day: the next morning it fell back (6 to 1), because the run behind yesterday counted only days done on their own day. | A day restored in its grace window counts as on time from then on (`graceEndMs`, `src/lib/streakFromItems.ts`). |
| ACCOUNT-3 | Delete account could stay on the spinner for good (Android E2E, Nov 7 2026): the server deleted the account in a second, its answer never reached the phone, and the call had no time limit, nor had the steps after it. | `deleteUserAccount` gets 30 s (`callFunction`'s `timeoutMs`), then Auth is asked whether the account still exists (`src/services/firestoreService.ts`); each later step has its own limit (`src/context/AuthContext.tsx`); Settings offers Try again. |
| ACCOUNT-2 | A sign-up or sign-in that failed emptied the form: the attempt showed the launch spinner in place of the sign-in screen, so a failure mounted it again from scratch, back on "Sign in" with only the error left. | An attempt has its own flag (`isSigningIn`, `src/context/AuthContext.tsx`); the screen stays and shows it on its button. |
| SESS-7 | A session's first save holding catch-up pages alone lost their credit: the empty session was written without it. | `mergeSessionAdd` keeps it (`src/lib/offline/ops.ts`). |
| SYNC-4 | A new account could stay on "loading" until the app was relaunched. | Page and session listeners hear when the server confirms the cache (`onQuerySnapshot`, `src/services/firestoreService.ts`). |
| ACCOUNT-3 | Delete account froze the phone (Nov 10 2026): the server's removals of the 604 pages and the sessions streamed into the app's listeners, and Firestore's JavaScript took about 20 s over them on a fast Mac before "Account deleted" could show; on a phone two or three times slower that passes the 30 s the app waits, and says the server didn't answer after a delete that worked. | The account's listeners stop before the server is asked and start again if the account is still there (`pauseAccountListeners`, `src/services/firestoreService.ts`), and Firestore's string comparator is made fast for Hermes when the bundle is built (`metro/firestoreCompare.js`). |
| SYNC-4, ONBOARD-1 | Sign-up froze the phone for about 5 s on a fast Mac (Nov 10 2026): its 604 page writes went through the live pages listener, each page three times (written, confirmed, sent back). | The pages listener waits while sign-up writes the pages and reads them once after (`initializeAllPages`), with the faster comparator. |
| SYNC-4 | A new account stayed on "loading" for as long as the server took to acknowledge sign-up's 604 page writes and send them back (Nov 2026): over a minute on a CI simulator, where 01-onboarding failed on it about half the time. The pages listener waited while the pages were written (the row above), and the app showed pages only from the server. | The app shows the pages it has just written at once (`onPagesWritten`, `src/services/firestoreService.ts`; AppContext); the listener's server read replaces them. |
| SYNC-4 | Two creators of a new account (Nov 2026): on a phone the account's listener heard "no user document" while sign-up was still setting the name, and created one too. The rules refused one ("appeared while creating them"), and when the listener's won, the account had no name (Apple's, sent on the first sign-in only, was lost for good). | A sign-in that may create the account is its one creator while it runs, and the listeners wait for it (`asAccountCreator`, `src/services/firestoreService.ts`; AuthContext).
| RESET-2, RESET-3 | Reset my data and Load test scenario streamed the server's rewrite of the account into the listeners, one change at a time (Nov 10 2026): with Firestore's faster comparator (#509), a Hafiz scenario still froze the phone for 1.5–1.8 s on a fast Mac while the server worked, and a reset for 0.8–1.0 s. | The listeners pause while the server rewrites the account and read it afresh once it answers (`whileServerRewrites`, `src/services/firestoreService.ts`): no freeze while the server works; the account loaded afterwards is read once. |
