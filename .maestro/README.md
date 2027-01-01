# E2E flows

The real app on the iOS Simulator and the Android emulator, driven by Maestro, against the Firebase
emulators, at a time and in a time zone each flow sets. CI (`ci.yml`) runs them through
`.github/workflows/e2e.yml`, with the sets its `plan` job picks:

| When | Flows | Jobs |
| --- | --- | --- |
| A single PR into `develop` (and claude-fix's runs) | the smoke set: 02, 04, 05, 06 | two Android (02 05, 04 06) |
| A PR into `develop` that changes code flows share (subflows, scripts, flows) | the flows that use it, once with a retry (Android adds the smoke set) | both platforms: one job for five flows or fewer, else the full run's jobs with only those flows (TESTING.md, "Changing the tests themselves") |
| A PR into `develop` that changes `run.sh`, `config.yaml`, `e2e.yml` or `ci.yml` | Android: every flow; iOS: the smoke set and the flows its other test files touch | Android: the full run's jobs; iOS: one job for the smoke set |
| A lower layer of a GitHub stack, or a PR into `develop` whose commits another open PR into `develop` holds | none (the top tests them all; the lower PR's check is "Required (under #N)", and the top's passed run posts "Required" on it) | none |
| By hand | every flow, or the flows asked for | iOS takes at most two macOS runners at a time |
| The top of a stack into `develop`, a PR into `main`, a merge group | every flow | two iOS, two Android |
| A push to `develop` (what just landed) | every flow on Android; iOS: the native build alone, kept for PRs | two Android, one iOS |
| Every night (testing develop), by hand | every flow | two iOS, two Android |

Every run that ran flows keeps their screenshots of key screens (`subflows/shot.yaml`;
`<flow>/run/takeScreenshot/<name>.png` under the results) as the artifact
`e2e-<platform>-screens-<job>-<run>`, and compares them with the approved baselines: a screen
that changed without its baseline being approved fails E2E (see "Screenshots" below).

**The smoke set:**
- **02 (today's session):** the revision session, the core of the app. Like every flow it starts
  with sign-up and onboarding (`subflows/new-account.yaml`), checking what onboarding saved on Home,
  so 01 adds only its own details.
- **04 (Fajr boundary):** the day and time logic, where the bug that started this suite was
  (revise ahead before Fajr).
- **05 (daily log):** adding, editing and deleting notes. It found two app bugs on Nov 4.
- **06 (offline):** the phone's copy, the outbox and syncing back, where a bug would lose data.

01, 03, 07, 08, 09 and 10 run before a release (the PR into `main`) and every night.

**Why not every flow on every PR:** a macOS runner is the scarce part, five at a time on this plan,
and each iOS job takes 21–39 minutes of flows.
- Nov 4–5: eight macOS jobs were wanted at once, and some waited 36 minutes for a runner.
- So iOS runs only where a whole change is tested (the top of a stack, a release, nightly), and a
  single PR gets the smoke set on Android, which runs on Linux.

**`E2E` is the workflow's last job; CI's required check, `Required`, waits for it:**
- **Skipped flows:** its `changes` job reads the change's files (a stack's top: the whole stack's;
  a push: what it added). When nothing in them goes into the app
  or the flows, the iOS and Android jobs are skipped and `E2E` passes. "Goes into" means anything
  outside `.github/scripts/app-hash.sh`'s ignore list, plus `.maestro/`, `e2e.yml`,
  `firestore.rules`, `storage.rules`, `firebase.json`, `functions/` and `scripts/emulators.sh`.
- **Never missing:** it runs after a failure or a cancellation too, so a PR never waits for a check
  that won't come.
- **Partial runs:** a run by hand on one platform, or with `flows` (a glob such as `06-*`, or several:
  `04-* 06-* 11-*` runs them in that order in one job, on one device), reports
  as `E2E (partial run)` and can't stand in for the check. `debug` there adds Firestore's own log to
  the app's log.
- **Claude's PRs:** `claude-fix` starts CI on its branch (which runs it), since a PR opened by the
  workflow token starts no workflow.

A flaky flow is fixed, not skipped. Each failed flow is run once more (`E2E_RETRIES`). A pass on that
retry is a warning on the run, and the job keeps its results as for a failure.
- **Flakes are counted.** A retry hides a flake (flow 02 needed its retry 13 times in 3 days before
  PR #286 fixed it), so every job keeps each flow's attempts:
  - `run.sh` writes a line per attempt to `attempts.tsv`, and at the end
    `scripts/attempts.js` turns them, with Maestro's own report of each attempt (`report.xml`: why it
    failed), into `results/<platform>/attempts.json`.
  - The job keeps it as the artifact `e2e-<platform>-attempts-<job>-<run>-<attempt>` (14 days),
    from every run, passing or not.
  - **The weekly report** (`.github/workflows/e2e-flakes.yml`, `scripts/e2e/flakes.js`), Mondays
    14:00 UTC and by hand: the last 7 days of those, as a comment on the issue
    **"E2E flakes (weekly report)"** (label `e2e-flakes`). Per flow and platform: runs, passed first
    time, passed on retry, failed both, and the first-attempt pass rate, worst first, with the
    reasons of the first attempts that needed a retry.
  - The rate is passed first time ÷ runs that passed: a run where both attempts failed is counted
    apart, since most are a branch's own bug. The owner is mentioned (GitHub emails it) only when a
    flow with at least 5 passing runs is under 95%.
  - Runs of a fork's pull request are left out. A PR that changes the report prints it in its job
    summary instead of commenting; so does a run by hand with `dry_run`. Like every scheduled
    workflow it runs from `main`.
- **A clean start:** every attempt starts from empty emulators (`run.sh` deletes the Firestore
  emulator's documents and the Auth emulator's accounts first), with the app's data wiped
  (`launch.yaml`), online, and on iOS with no position. A flow makes everything it reads: its account,
  any config or seed. After three seeded accounts, 10-delete-account's deletion took 30 s on iOS
  against 3–4 s on an empty emulator (#217's run 42687083053).
- **Shuffled at night:** the nightly run takes each job's flows in an order seeded by its run id, and
  prints it. A flow that leans on another having run before it fails there. To run a night's order
  again: Run workflow with `shuffle` set to that seed (and the same `flows`), or `E2E_SHUFFLE=<seed>`
  for `run.sh`.
- **Time limits:** `run.sh` stops a flow's attempt after 20 minutes on iOS and 15 on Android, and
  the warm-up after 6 (`E2E_FLOW_LIMIT`, `E2E_WARMUP_LIMIT`). Maestro can hang for good: once its
  iOS driver answered 500, its JVM never exited, and a job waited 55 minutes for it. iOS flows 09
  and 11 pass in 12 to 14.5 minutes on a busy runner; 11's first attempt in run 42649421053 was
  stopped at 15 while still going (560 of its ~586 steps), hence 20 there.
  - A `scrollUntilVisible` timeout is time, not swipes: on the iOS runner each swipe and look takes
    4–6 s, so 20 s reaches only 3 or 4 swipes down. Rows deep in Settings (Theme, Help buttons,
    What's new, Delete account) are 4–6 swipes down. In run 42531940953 the row came into view
    with the last swipe, just after time ran out (flows 16 and 09-activity-dark). With 60 s it
    happened again in run 42565390013 (09-revo-attach): for two minutes the runner was loaded
    (the app answered every look in 0.1 s; Maestro took 5–7 s over each tree it got, and the
    simulator's status bar took 1.8 s instead of 0.12), so a swipe and a look took 20 s.
  - One look at the screen can take longer than a wait. Maestro's iOS view hierarchy snapshot often
    takes 5–11 s on the runner, and once 26.5 s (sign-up, nothing moving). While it runs, the app's main
    thread answers it and nothing else, and a wait whose time runs out during the look fails on what the
    screen was when the look began. In run 49809895910 a 14 s look began just before the Note sheet
    came. The sheet was presented at 13 s, behind the look (the + menu's dismissal went unreported
    meanwhile, so `v2/Sheet`'s fallback replaced it), and the 10 s wait failed with the sheet in place.
    A sheet whose wait failed that way waits 60 s, twice the slowest look measured (`subflows/add-day-note.yaml`,
    05-daily-log). A wait ends as soon as it's met, so a passing run costs nothing.
  - So a long screen is scrolled by counted swipes: `repeat` while the row isn't visible, `scroll`,
    at most so many times, then `scrollUntilVisible` only to centre it. Every Settings row goes
    through `subflows/settings-row.yaml` (by id) or `subflows/theme.yaml` (Theme has none).
- **Maestro's iOS driver is installed once:** the warm-up installs it, and each flow uses it
  (`--no-reinstall-driver`); the attempt after a failure installs it afresh. Before, every flow
  installed it again with xcodebuild, much of the 35–160 s an iOS flow spent before its first step,
  and once the simulator refused to launch the fresh install ("Unknown application display
  identifier"), failing 09-revo-attach before it began (run 42746203992). Maestro still installs it
  when it isn't running. Android keeps the default (it installs its driver only when missing).
  `scripts/e2e/__tests__/driver.test.js` runs `run.sh` against a stand-in Maestro.
- **Caches:** this workflow holds no release secrets, so it keeps `node_modules`, Maestro and the
  Firestore emulator's jar, as it keeps the native builds.
- **The iOS build, once a run:** the job "E2E (iOS Simulator, the native build)" builds the app (or
  finds it kept) before the iOS jobs, which each restore it. A PR's run sees only its own caches and its
  base branch's, so a release PR's first run had none, and each iOS job built its own: 26 of its 90
  minutes, and two ran out (#496's run 42727081470).

They sit on top of the scenario tests (`tests/scenarios`, `BEHAVIOUR.md`): those run the app's
providers and screens in Jest; these run the built app, with its native modules, its navigation,
gestures, permissions, the keyboard, cold starts and the network. Each flow names the `BEHAVIOUR.md`
rules it covers in its first lines; recordings have no rule there yet.

| Flow | What a user does | Rules |
| --- | --- | --- |
| `01-onboarding` | Sign up, onboarding, Home's first day; a cold start; past midnight | SCHED-1, SYNC-4, DAY-1 |
| `02-revision-session` | Leave with nothing marked; swipe; Back; the check; the end card; the tab bar is Home and Read | SESS-1, SESS-2, SESS-3, ACT-12 |
| `03-revise-ahead` | Keep going; "Tomorrow starts at"; a day partly done ahead | AHEAD-1, -2, -3, -5, DAY-3, SESS-4 |
| `04-fajr-boundary` | Settings → Revision → Start day at fajr; Home at 03:00 and 08:00; revise ahead and a note before Fajr (Activity's day, then its log) | DAY-1, -2, -3, -5, AHEAD-1, LOG-3 |
| `05-daily-log` | Two notes from Activity's day (+); one edited and the other deleted from its menu; each kept across a cold start | LOG-1, LOG-2, ACT-5, ACT-6 |
| `06-offline` | A session offline; a cold start offline; back online, the server has it | SYNC-1, SYNC-2, SESS-3 |
| `07-recordings` | Record in a session, find it under Revised on Activity's day, play, delete | none yet |
| `08-time-zone` | Kathmandu (UTC+5:45): the day turns at its midnight | DAY-1, DAY-6 |
| `10-delete-account` | Settings → Account → Delete account, confirmed twice: the account and its data leave the server, back at sign-in | ACCOUNT-1 |
| `11-surah-names` | Every screen that names the Qur'an (Home, its › menu, Jump to, All activity, the schedule, the memorized pages, a session, the end card), in light and then dark (`…-dark`). No position, so Home has no prayer line | NAME-1 |
| `14-help` | An account that isn't a tester: Home's ? opens How Home works, with no Ask Revo (Revo is for testers here), closes; Hide help buttons, Undo, hidden again; still hidden after a cold start; Settings → Help and support → Help buttons brings it back. In the second job | HELP-1, HELP-2 |
| `16-whats-new` | A tester: Settings → About → What's new replays the cards with a ✕; Testing → Show What's new at launch runs them after a cold start, no ✕, Android's back to the card before; a relaunch part way reopens the card it was on; after Done it doesn't come back. In the first job | NEW-2, NEW-3 |

Every account is new: signed up in the flow (`subflows/signup.yaml`) with Al-Fatihah and Juz 30
memorized (24 pages) and 10 pages a day, so the days are 1, 582–590 | 591–600 | 601–604, 1, 582–586.
The test clock starts on Tuesday, 3 November 2026.

The phone has no position the app can see unless the flow sets one with `subflows/location.yaml`
before its first launch: 04 (Chicago, for the Fajr times) and 06 on Android (as its screenshot was
approved). Every other launch allows every permission but location, so a position an earlier flow
left on the device never reaches a later flow's screens (#217's run 42687083053: 06's Chicago gave
11's Home a prayer line). `scripts/e2e/__tests__/location.test.js` keeps every launch to it.

## Screenshots

After the flows, each job compares their screenshots with the approved ones (step "Compare the
screenshots", `.maestro/visual/`), so a screen that changes without anyone approving it fails E2E.
Before Nov 7 2026 nothing did: Activity screens that didn't match the approved mocks shipped.

- **Baselines:** `.maestro/baselines/<platform>/<name>.png`, one per screen and platform. From
  CI's devices only: iOS an iPhone 17 Pro Simulator (1206×2622), Android the pixel_6 emulator
  (1080×2400). Every flow captures Indigo in light today. A capture in another accent or theme is
  its own screen, named with suffixes: `-crimson` or `-jade`, then `-dark` (`r4-sheet-jade-dark`;
  `VARIANTS` in `screens.mjs`).
- **On an iPhone SE:** a run by hand can boot an iPhone SE (3rd generation) instead of the Pro, to check
  small screens without the Mac's one simulator. Use `gh workflow run e2e.yml -f platform=ios -f device=se`
  (add `-f flows='12-*'` for some flows). Its screenshots are kept in the screens artifact but not compared,
  since the baselines are the Pro's size. CI and nightly runs always use the Pro. Flows see which iPhone
  it is as `E2E_IPHONE` (`pro`, `se` or `promax`), for the steps an SE needs done another way (`revo-close.yaml`).
- **On a Pro Max, or at the largest text** (Nov 28 2026): `-f device=promax` boots a Pro Max (Majd's phone's size),
  and `-f text=largest` sets the Simulator's text to Dynamic Type's largest (AX5) before the app starts. Their
  screenshots are kept and not compared, as an SE's are.
- **Activity's rows at their longest** (flow 27; BEHAVIOUR.md ACT-37): a board of the real rows over the app
  (`revisely://e2e/activity-rows?on=1`, `src/lib/e2e/ActivityRowsBoard`), at the phone's width and at 320 pt, in English
  and then in Arabic, right to left (`subflows/language.yaml`). For what a phone draws of them on a small screen or at
  the largest text: `-f platform=ios -f flows='27-*' -f device=se -f text=largest`. It also draws
  each word and figure alone and checks, from the widths the phone drew, that nothing of any row would be cut
  (`activity-rows-fit` says "fits"): what `jest/textWidth` and `jest/arabicWidth` can only stand in for.
- **A mark's card** (flow 31; BEHAVIOUR.md RECITE-37): a board of the real card over the app (`revisely://e2e/mark-card`,
  `src/lib/e2e/MarkCardBoard`), every kind of mark by its word on page 379, a past mistake's card with its history, and every letter a card can draw in a box of its
  own. `scripts/verify/mark-card-letters.py <the screenshots' folder>` checks each letter's ink in them against the font's own
  outlines: none cut, none outside its box. For an SE or the largest text: `-f flows='31-*' -f device=se -f text=largest`.
- **Normalised** before comparing or approving (`lib.mjs`): the status bar cropped, what still
  varies between runs masked (pink), and halved (each pixel the mean of 2×2), which keeps a
  baseline at 40–160 KB. The masks (`screens.mjs`, in the raw capture's pixels):
  - the E2E status line's clock (every screen);
  - a session's minutes in Home's "Recent sessions" (real time spent);
  - the next prayer's countdown ("in 2h 15m");
  - Revo's button on Home (Revo is being rebuilt; unmask it when Revo's baselines are approved).
- **Compared** with pixelmatch (colour distance 0.1, anti-aliasing left out). More than 12 changed
  pixels of the halved image is a change: a changed digit of the 9 pt status line is about 15, and
  two runs of the same code differ by 0.
- **A changed screen fails the job.** The job summary has a table of every screen; the artifact
  `e2e-<platform>-visual-<job>-<run>` has a board of each one that differs (baseline | this run |
  differences in red, the changed area boxed) and the normalised captures.
- **No baseline yet:** reported, not failed. A capture of another size (a new simulator on the
  runner image) is reported as not compared, with a warning: approve again from a run on it.

**Approving an intended change**, in the same PR as the change:

```bash
npm ci --prefix .maestro/visual
node .maestro/visual/approve.mjs <run id>
```

- It downloads the run's `e2e-*-screens-*` artifacts with `gh` and normalises them as the check
  does. It writes the baselines that changed and keeps any a capture still matches (no churn).
- Screens being redesigned (below) are skipped unless named. Name screens to approve only those
  (`approve.mjs <run id> 02-home-done`); `--platform ios` for one platform.
- Look at the new PNGs, commit `.maestro/baselines/`, push; the PR's next run compares against them.
- **Which run:** a single PR into develop runs only Android's smoke flows (02 04 05 06). For a
  change that shows on iOS or in the other flows, run E2E by hand on the branch (Actions → E2E →
  Run workflow, both platforms) and approve from that run. Otherwise iOS fails later: at the top
  of a stack, the PR into `main` or the nightly run.
- `--from .maestro/build/results` approves a local run's captures: for trying the tool only, since
  the baselines must come from CI's devices.

**No baselines on purpose** (`PENDING` in `screens.mjs`), being rebuilt by other sessions. Approve
each once its boards match the approved mocks, then take it out of `PENDING`:
- Activity (Overview, Day, Insights: `07-activity-recording`);
- Revo (`09-revo`'s `r1`…`r10`), **in all six variants**: Indigo, Crimson and Jade, each in light
  and dark (`r4-sheet`, `r4-sheet-dark`, `r4-sheet-crimson`, … `r4-sheet-jade-dark`), each
  against its own mock. Then unmask Revo's button on Home (`revoButton`).

**A new screen:** a `shot.yaml` step in a flow; its first run reports "no baseline yet"; approve
it. If something on it changes from run to run (a time, a duration, a countdown), mask it in
`screens.mjs` rather than raising the tolerance. Masks are fixed rectangles: when a screen's layout
moves, check its masks still cover what varies (the boards show them in pink).

`npm test --prefix .maestro/visual` tests the tool (each job runs it first). The comparison takes
about a second a job.

## The E2E build

`EXPO_PUBLIC_E2E=1` at bundle time makes an E2E build (`src/lib/e2e/`):
- **Firebase** is a demo project, `demo-revisely`, on the Auth and Firestore emulators at
  `EXPO_PUBLIC_E2E_HOST` (default `localhost` on iOS, `10.0.2.2` on the Android emulator, which is
  how it sees this computer).
- **Our Cloud Functions** run for real in the functions emulator beside them (with Storage), built
  from `functions/`: the app calls them as in production (`callFunction`, `src/lib/e2e/functions.ts`
  gives the URL), with the account's sign-in and an App Check token only the emulator accepts (a
  simulator can't attest the app), and the E2E clock in `X-Revisely-Test-Now`, which the functions
  follow there. Inside them only Anthropic answers from a recording (`functions/src/emulator.ts`,
  TESTING.md).
- **The network is hermetic.** JavaScript reaches only the emulators (Auth, Firestore, Functions);
  everything else (the page images in the real Storage bucket, translations, the worker, push
  tokens) goes to a closed local port and fails at once. So the session shows "Couldn't load page" where the mushaf would be; the
  pages still swipe and count. NetInfo checks reachability against the Auth emulator.
- **A fresh install is light** (`pinFreshTheme` in `src/lib/e2e/theme.ts`), the theme the
  screenshots are approved in. The app chooses once, at the first launch, and a key written
  earlier in that same launch (the store check's app config, 3 s in) made a slow Simulator's
  fresh install start dark (run 42336185779); the E2E build makes the choice before the app
  starts.
- **A status line** at the foot of every screen (`e2e-status`): the app's time, the phone's zone,
  "offline" when the E2E network switch is off, and "net down" while NetInfo sees no connection.
  Flows read it; failure screenshots show it. Its accessibility label adds "· 3 to send" while the
  app holds changes it hasn't sent, "· nothing to send" otherwise (`src/lib/e2e/outboxStatus.ts`);
  the line on screen doesn't show it, so screenshots don't change with it.
- Every other build drops all of it. Each use is behind `process.env.EXPO_PUBLIC_E2E === '1'`, which
  the bundler inlines (as `undefined` when unset), so the test and the `require` behind it fold away
  in release bundles. Check: `npx expo export --platform ios --clear` without the variable, then
  `grep -a -c revisely-e2e-build` on the `.hbc` finds nothing (it is 1 in an E2E bundle).

The native side of the build changes only in the generated `ios/` and `android/`: no updates
(`EXUpdatesEnabled` / `expo.modules.updates.ENABLED` false, so it can never fetch published
JavaScript), plain HTTP to the emulators on Android, and demo Firebase config files
(`scripts/firebase-demo-config.sh`). Nothing in `app.config.js` or `package.json` changes, so the
fingerprint doesn't either.

## Running them on your computer

You need Java 21 and the Firebase CLI (as for the rules tests), Maestro (`~/.maestro/bin/maestro`,
2.11), Xcode for iOS, and the Android SDK with an emulator for Android.

1. **The emulators** (Auth, Firestore, Storage and our functions; the functions need their packages
   once: `cd functions && npm ci`), in a terminal of their own:

   ```bash
   bash .maestro/scripts/emulators.sh
   ```

   The scenario tests use the same ports. To run both at once, move these:
   `E2E_AUTH_PORT=19099 E2E_FIRESTORE_PORT=18080 E2E_FUNCTIONS_PORT=15001 E2E_STORAGE_PORT=19199 bash .maestro/scripts/emulators.sh`,
   and build with `EXPO_PUBLIC_E2E_AUTH_PORT=19099 EXPO_PUBLIC_E2E_FIRESTORE_PORT=18080 EXPO_PUBLIC_E2E_FUNCTIONS_PORT=15001`.

2. **The app.** A local build for testing, never a release (unsigned on iOS, the debug key on
   Android, never uploaded):

   ```bash
   bash .maestro/scripts/build-ios.sh        # → .maestro/build/Revisely.app (a few minutes)
   bash .maestro/scripts/build-android.sh    # → .maestro/build/revisely-e2e.apk
   ```

   It writes a demo `GoogleService-Info.plist` at the repository root, and stops rather than
   overwrite a real one: move yours aside first. After a JavaScript change, put the new bundle into
   the built app instead of building again (about a minute):

   ```bash
   bash .maestro/scripts/embed-js.sh ios .maestro/build/Revisely.app
   bash .maestro/scripts/embed-js.sh android .maestro/build/revisely-e2e.apk
   ```

3. **A device** of its own, so other simulators keep their state:

   ```bash
   xcrun simctl create "Revisely E2E" "iPhone 17 Pro"     # prints its UDID
   xcrun simctl boot <udid> && xcrun simctl install <udid> .maestro/build/Revisely.app
   ```

   Android: an AVD (any `google_apis` image), then `adb install -r .maestro/build/revisely-e2e.apk`.

4. **The flows:**

   ```bash
   E2E_DEVICE=<udid> bash .maestro/run.sh ios                                   # all of them
   E2E_DEVICE=<udid> bash .maestro/run.sh ios .maestro/flows/03-revise-ahead.yaml
   E2E_DEVICE=emulator-5554 bash .maestro/run.sh android
   ```

   `run.sh` first launches the app once (its first launch on a new device is slow, and iOS asks
   once per simulator before opening a `revisely://` link), then runs one flow at a time in its
   own zone and prints a table. Results, Maestro's logs and
   screenshots go to `.maestro/build/results/<platform>/<flow>/`. With other emulator ports, add
   `E2E_AUTH_URL=http://127.0.0.1:19099 E2E_FIRESTORE_URL=http://127.0.0.1:18080`.

## The clock

The app's `Date` runs at an offset from the device's own clock (`src/lib/e2e/clock.ts`), set by a link:

| Link | |
| --- | --- |
| `revisely://e2e/clock?at=2026-11-04T03:00` | that wall time in the phone's zone |
| `revisely://e2e/clock?at=2026-11-04T09:00Z` | that instant |
| `revisely://e2e/clock?at=now` | the real clock again |
| `revisely://e2e/network?offline=1` (`0`) | the E2E network off: the emulators unreachable (iOS) |
| `revisely://e2e/update-ready` | as if an update had just downloaded: "A new update is ready" opens by itself, as on a tester's phone (`src/lib/e2e/updates.ts`; flow 17) |
| `revisely://e2e/surah-sets?on=1&open=main` | Your surahs on (Revisely Dev's, SEAL-1 to SEAL-7), and that page opened (`main`, `sets` or `seals`; `src/lib/e2e/surahSets.ts`; flow 33) |
| `revisely://e2e/recordings?set=activity` | the Activity mocks' recordings, written into the signed-in account's folder (`src/lib/e2e/demoRecordings.ts`; iOS takes `e2eRecordings` at launch instead: `subflows/relaunch-recordings.yaml`) |
| `revisely://e2e/language?lang=ar` | the app in Arabic, kept until the install is cleared, right to left from the next launch (`src/lib/e2e/language.ts`; iOS takes `e2eLanguage` at launch instead; `subflows/language.yaml` does both and the relaunch; the Arabic flows only, 29-learn-new-surahs-arabic, 30-learn-arabic, 31's second half and 32-arabic: every other flow is English) |
| `revisely://e2e/voice-search?heard=<words, URL-encoded>` (`?off=1`) | voice search on with no microphone or speech model: a search by voice shows Listening… for 4.5 s, then searches with these words (`src/lib/e2e/voiceSearch.ts`; flow 18) |

- Time runs on from there, as on a phone; timers and animations use real time.
- The offset is kept in a file in the app's Documents: a relaunch keeps the flow's time, and
  `clearState` (a fresh install) clears it. A launch that starts from the link waits for it before
  the first screen.
- A screen already open keeps its day until the app does what it does on a phone: a timer, coming
  back to the front, or a relaunch. Flows move the clock and relaunch
  (`subflows/set-clock-and-relaunch.yaml`), then check the status line.
- iOS asks "Open in Revisely?" the first time a simulator opens one of these links, sometimes a
  moment later; `subflows/open-link-prompt.yaml` waits for it and confirms.
- On iOS a fresh install takes its clock at launch instead: `subflows/launch.yaml` passes
  `arguments: {e2eClock: …}`, which reach the app as `-e2eClock …` in its defaults, and
  `subflows/clock.yaml` sends no link once the status line shows the time.
- **A late link on iOS** (Dec 31 2026). `simctl openurl` gives up when SpringBoard hasn't answered in 10 s, a limit
  fixed inside iOS, and Maestro ends the flow on that error even with `optional: true`. On a runner whose simulator
  stops for a while the link is only late: 4 of 861 flows met it in two weeks (one turned the nightly red), SpringBoard
  answered after 11 to 42 s, and the app had taken the link each time. So `run.sh` puts `scripts/ios-bin/xcrun` first on
  Maestro's PATH: everything goes to the real `xcrun`, and on that one error it waits up to a minute for the app's own
  log to say `[e2e] link <url>` (`src/lib/e2e/install.ts`). It does: the flow goes on, and the run prints how late the
  link was, with a notice. It doesn't: the error, as before. The link is never sent twice.
  Tests: `scripts/e2e/__tests__/links.test.js`.

## Time zones

A flow names its zone in a header line, `# e2e-zone: Asia/Kathmandu`; the rest run in
`America/Chicago`. `run.sh` sets it before the flow.
- **iOS:** the app is launched with `TZ` in its environment. Maestro launches apps with
  `xcrun simctl launch`, which passes on `SIMCTL_CHILD_*` variables from its own environment, so
  `run.sh` runs Maestro with `SIMCTL_CHILD_TZ`. Hermes' `Date` and `Intl` both follow it (checked:
  the status line shows the zone, and a time in Kathmandu turns the day at its midnight). The
  Simulator's own clock and status bar stay in the computer's zone.
- **Android:** the emulator's own zone, `adb shell cmd alarm set-timezone <zone>`, before the flow
  launches the app.

## Offline

- **Android:** real airplane mode (Maestro's `setAirplaneMode`).
- **iOS:** the Simulator shares the computer's network and has no airplane mode, so the E2E build's
  switch makes the emulators unreachable from the app (`subflows/network.yaml`); NetInfo's
  reachability check fails with them, and the app sees what a phone without a connection sees.
- **Firestore's back channels go to `127.0.0.1` on iOS** (`rewrite` in `src/lib/e2e/network.ts`);
  everything else goes to `localhost`. Until Nov 4 2026, `06-offline` was skipped on iOS in CI
  because the app stayed "Offline" for minutes after coming back online. The cause was in the
  connection to the emulator:
  1. On the slow CI Simulator, iOS sent a stream's back-channel GET on the handshake's kept-alive
     connection just as the emulator closed it.
  2. CFNetwork retried the GET on a new connection.
  3. The emulator had already written the first messages into the dead connection, and it doesn't
     send them again (reproduced against a local emulator).
  4. The stream lost the user document's messages and never came online.

  This happens only over plain HTTP/1.1 to the emulator. The real Firestore is HTTP/2, where a
  retried request is safe. With different hosts the two never share a connection. Debug a stream
  with a run by hand with `debug`: the app's log then has Firestore's log and every back-channel
  chunk.
- `06-offline` checks the server itself (`scripts/server-session.js`): Maestro reads the session
  from the Firestore emulator's REST API with its admin token, "Bearer owner", which only the
  emulators accept.

## Writing one

1. Find the rules in `BEHAVIOUR.md` and name them in the flow's first lines.
2. Start from `subflows/new-account.yaml` (a fresh install, the clock, sign-up, onboarding), with
   `CLOCK` and `BOUNDARY` (`midnight` or `fajr`). Set a zone with `# e2e-zone:` if it matters.
3. Select by `id:` (a `testID`). Add a `testID` to the app where one is missing.
4. Work out what the user should see by hand from the plan, as the scenarios do, not with the app's
   code.
5. A tap that opens something (a sheet, a modal, a screen) goes through `subflows/tap-to-open.yaml`
   (`ID`, and `OPENS` as an id regex). On a loaded runner a tap can reach the app and be cancelled
   before it's a press. This taps again only while `ID` is still there and nothing of `OPENS` has
   come, at most twice. Each tap again saves a `lost-tap-<n>-<ID>` screenshot, which the weekly flake
   report counts. Never use it for a switch, Next, or a button that stays on screen once it has worked.

Things that bit:
- Text with no-break spaces or hyphens (`p. 582`, `10 pages`, `Al‑Fatihah` on Home; the narrow
  space before "PM") needs `.` in the pattern: `Starts at Al.Fatihah, p..1[^0-9]*`. Patterns match
  the whole text.
- An element made accessible as a group is read as one label: the end card is
  `", Revision complete, 10 pages revised today"`, and Home's ahead line is spoken
  ("Tomorrow starts at Al-Fajr, page 594"). Select by `id:` and match the label.
- A multiline text field's `testID` doesn't reach iOS's accessibility tree: on iOS a field's
  text is its value, which `text:` matches (`subflows/type.yaml`).
- Percentages in `point:` must be whole numbers (CLAUDE.md). Maestro has no sleep: an optional
  wait for an element that never shows (`e2e-never-shown`) stands in.
- The mushaf runs right to left: the next page comes in from the left. Swipe until a count or the
  end card (`subflows/swipe-pages.yaml`), one page at a time: each swipe waits until the app has
  counted it (`subflows/swipe-page.yaml`). E2E builds draw no page images, so the screen stands
  still before the app has caught up, and a count read straight after a swipe can be the one from
  before it; swiping again on that went past the count to the end card. A swipe can also be lost
  (the Android emulator, offline): a count still unchanged after 10 s means the page didn't turn,
  and it is swiped once more.
- Airplane mode belongs to the emulator: `run.sh` turns it off before every Android attempt, so a
  flow that failed offline doesn't leave the next one without a network.
- Wait for a button to be enabled before tapping it when the app may still be loading (Continue in
  onboarding waits for the new account's pages): a tap on a disabled button does nothing.
- A tap can be lost too: on a slow iOS Simulator, Home's "Start revision" once showed pressed and
  never fired (06-offline, run 41990309194). Open today's session with `subflows/open-session.yaml`,
  which waits for the session's header and taps again while Home's button is still on screen.
- Android waits for the screen to settle after each command. A screen that never settles (a
  recording's timer) needs `waitToSettleTimeoutMs` on the tap, or each tap takes a minute.
- On Android, text typed into a field as it gains focus can be lost; `subflows/type.yaml`
  waits for the field to hold it. Android also writes times as "12:23 pm" and may show dialog
  buttons in capitals: match with `(?i)`.
- The iOS Simulator's keyboard can stall under load and drop what is typed meanwhile (run
  42403217365: "Keyboard queue task timeout detected" in `device.log`, the keyboard connection
  interrupted, 12 s before the first character; the sign-up email went out malformed, and again in
  run 43583371303 as ".com"). So `subflows/signup.yaml` types each field through
  `subflows/type-in-field.yaml`, which checks what the field holds and types it again if keys were
  dropped (the passwords are shown first so their text can be read). Typing again needs the old text gone:
  on iOS a tap puts the caret where it lands, mid-text in a long address, and `eraseText` deletes only what is
  before it, so in #1354's run each retype left the tail ("…@example.com.com.com") and never matched. iOS E2E builds
  select a sign-up field's text on focus (`AuthScreen`'s `selectsOnFocus`), so the erase takes all of it. Never on
  Android: there Maestro's typing fights a field that selects itself (#1357's run: every first email came out
  "…@example.commple.comple.com"). A sign-up the app still
  refuses fails there on its own error (`auth-error`), not later as SYNC-4 (no Welcome). A swipe can stall the same way (27 s for one in run 43583371303): give a
  `scrollUntilVisible` room for that, as onboarding's scroll to Juz 30 has (90 s). A tap can
  stall too: held down for half a second, iOS cancelled it on release and nothing was pressed
  (run 43619892917). Tap again only while the control still shows it wasn't taken, as onboarding's
  Start does (only while it reads Start: once taken it reads "Setting up…" and ignores taps).
- On iOS a field with a `value` can lose letters typed while the app draws what the letter before them found: React Native puts
  the older text back into the field, and the app never hears of them. 23's search held "a" for "ahzab" (runs 53050032052 and
  53058485203) and "azab" (53058644492). The fields of SEARCH-5 (the ten searches, your name, Send feedback, a plan's name) keep their own text and don't. The other fields still
  have a value: after typing a word at once into one whose screen redraws as you type, check the field holds all of it.
- On iOS the keyboard's keys are in the hierarchy before it has slid up, so a key listed doesn't mean it is up. Wait for what the
  app shows once it is coming (a sheet's `…-under-keyboard`), then `waitForAnimationToEnd`.
- A tap meant for something under the iOS keyboard lands on a key. In run 43665041191 the tap on
  the sign-up title that should have put the keyboard away was cancelled. The tap on Create account
  then typed the "t" under it, and Confirm Password read "e2e-passwordt". On an SE the keyboard also
  covers the lower fields. So on iOS, `subflows/keyboard-away.yaml` puts the keyboard away with
  Return and checks it has gone (its keys are in the hierarchy only while it is up) before each tap
  on the sign-up form. `signup.yaml` checks all four fields together right before Create account,
  and taps Create account again only while the form is still there with the button enabled.
- A `visible` condition (`when`, `repeat while`) on something that isn't there waits for it, polling
  the screen, for up to 7 s after the last tap or key; `notVisible` on something that isn't there
  answers at once. So a loop that asks "still visible?" after it has gone pays those 7 s each time:
  `keyboard-away.yaml` did, after every Return, and in run 43721829261 Maestro's iOS driver crashed
  during that poll. Ask `visible` once, then wait with `extendedWaitUntil: notVisible`.
- A script that writes the server as its admin (a seed) runs once the app has sent its own changes
  (`subflows/app-sent.yaml`). The app sends from its outbox, and a change it still held went out
  after the script's writes and over them: on iOS, run 42414536111, a failed Firestore write stream
  kept onboarding's three changes on the phone past `seed-activity.js`; they reached the server
  after the relaunch (onboarding's 10 pages a day over the seed's 20), and the day showed neither
  "Juz 28" nor "From your session".
- One-time dialogs come when the app gets there, not at a fixed step (the recording backup notice,
  `subflows/backup-notice.yaml`). Wait for them a little where they belong, and accept them.
- **Notes:** a flow never taps a note's action ("Saved to today: … · View",
  "Recording saved · Undo · View"). A note lasts 6 s, and the backup notice comes 2 s into the first one.
  On the iOS runner the steps between seeing it and the tap took 5.5 s (run 42548149857, 13 run 2):
  Maestro found View as the note went, and the tap landed on the timer button under it, which opened
  the timer card. 07's View tap never opened Activity on iOS in that run either. A flow takes the way
  a user finds the thing later (Activity → the day). The action is pressed in a component test
  (`QuranReaderScreen.test`, `ActiveRevisionScreen.test`).
- A function's first signed-in call in the emulator is slow on a CI macOS runner: 17–22 s, against
  2–5 s for its later calls (run 42403200017: the app's first `revoSetOptions` 17.5 s, `revoAsk`
  21.9 s). The emulator runs each function in a worker of its own, so each pays it once. A step that
  waits on a function's answer would count it, so a flow first calls the functions it waits on as
  its account, in a way that changes nothing (09-revo: `scripts/server-revo.js`, `MODE=warm`, after
  the account exists). A call without an ID token isn't enough: refused before the token checks and
  Firestore, it starts the worker (1–3 s) and leaves the rest to the app's call. A worker stays up
  until `functions/` changes. A function that can't run without changing the account runs as a
  throwaway account (10-delete-account: `scripts/warm-delete.js`; 18-recite-live: `scripts/warm-premium.js`, before Get
  Premium, whose first call passed the app's 20 s on iOS in run 43687556122).
- A worker that takes longer to start than the emulator allows gets its request dropped, never
  answered: the emulator logs "Failed to load function" and the caller waits for good (iOS, run
  42423019809: the app's `deleteUserAccount`, on a spinner). It allowed 30 s; `scripts/emulators.sh`
  gives it 120 (`FUNCTIONS_DISCOVERY_TIMEOUT`, which also gives our code 120 s to load at the start,
  against 10), so a slow start is a late answer, as deployed.
- The app's internet check waits as long as in a release build (15 s). At 5 s, the Auth emulator's
  slow answers at a launch read as offline for 3 s (run 42423019809): Home's "Offline" note came and
  went between Maestro reading the screen and tapping, and the tap landed on the row below.

A failed attempt keeps Maestro's log and screenshots, a screenshot of the device and the app's logs
in `.maestro/build/results/<platform>/<flow>/`:
- `app.log`: the E2E build's own log (`src/lib/e2e/log.ts`; on Android, its lines of logcat). Kept for every attempt,
  passed ones too, and uploaded on its own as `e2e-<platform>-visual-logs-…` when every flow passed and a screenshot
  still differed: why the screen was different that once. It has every console line the
  JavaScript wrote, including the app logger's, connectivity, the outbox and the root view's layout.
  An iOS release build passes only `console.error` to the unified log. Each press of a `v2/Tap`
  with a testID is there in stages (`[e2e] tap <id> in`, `out`, `press`; `src/lib/e2e/taps.ts`):
  a tap the app ignored says whether JavaScript never had the touch or cancelled the press. Every
  touch that reaches JavaScript on the app's root is there too (`[e2e] touch start|end|cancel`, what
  it landed on (the nearest testID) and how many touches JavaScript holds as down; a Modal's root
  isn't covered). Three times on iOS in
  #328's runs a tap reached the app's window, by `device.log`, and never pressed; the third had no
  "in" at all. Each stack screen's focus and native transition is there (`[e2e] screen <name>
  opening|closing start|end`, `focus`, `blur`), and each `v2/Sheet`'s native modal (`[e2e] sheet <id>
  shown|dismissed|replaced`; `src/lib/e2e/screens.ts`). Twice on iOS (12 and 11, #328's runs) a
  screen just pushed was drawn but missing from the accessibility tree for 16–25 s; these say
  whether its push had ended, or a modal (which hides what is under it from that tree) was still
  up. Since #478 (SHEET-1) a sheet whose modal iOS never reports gone is replaced after 1 s
  (`replaced`): such a modal stayed over the screen, invisible, and took every touch.
  Each line has the real time it was written, so a gap is time the JavaScript didn't run: a gap
  over 2 s while the app is in front is its own line, `[e2e] js stalled 8.5 s, since 03:42:07.812`.
  Native views (scrolling, a sheet's animation) carry on meanwhile, and what the JavaScript missed
  arrives at once afterwards: in #328's run 42746203992 two swipes reached it together after a
  30 s stall, and 04 lost a page's credit (fixed in #505: MushafPager now reads each drag's page
  from the list's offset).
- `Revisely-….ips` (iOS): the app's crash reports, with the attempt that found the app gone, and every one of the run in
  `crashes/` (a warning names them, also when the flow passed on its retry). Read one with `python3 -m json.tool` on its
  second line on; the thread with `triggered` is the one that crashed.
- `device.log` (iOS): the unified log. Its `CFNetwork:Summary` lines give each request's length
  (`transaction_duration_ms`; the emulators' ports name the service). On CI the simulator's push
  service (apsd) is switched off before the flows (`e2e.yml`): it couldn't reach Apple from the
  runners and looped, writing nine lines in ten of this log. The job's step "The simulator's log,
  by process" names the log's writers on every run; with apsd off the top ones are SpringBoard and
  `testmanagerd` (Maestro reading the screen) and the app.
- `logcat.txt` (Android): logcat, which has the same lines under `ReactNativeJS`.
- `run/<time>/<flow>/screen-hierarchy/` and `screenshots/`: what Maestro saw when the step failed,
  and the screen. The screenshot is taken after the hierarchy, so something that arrived in between
  (an answer from a function) is on the screenshot and not in the hierarchy: check the time it
  arrived before calling the screen slow or the hierarchy stale.

CI uploads the folder for a job with any failed attempt.
