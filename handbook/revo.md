# Revo (the assistant)

Moved from CLAUDE.md word for word on Nov 22 2026. CLAUDE.md keeps the rules every session needs.

## Revo (the assistant)

Revo is the in-app AI assistant (Nov 6 2026; mocks and notes `~/Documents/revisely-today-mocks/revo/`,
privacy draft `~/Documents/revisely-stats/coach-privacy-draft.md` § R). It supersedes the Ask coach in the
app; `askCoach`/`setCoachOptIn` stay as they were until Insights links to Revo. Rules: BEHAVIOUR.md REVO-*.
- **Who:** previewTester accounts only (`revoAvailable`), off until the opt-in. Revo's switch is its own,
  `coachSettings.revoOn` (the callables call it `optIn`); the Ask coach's `optIn` doesn't turn Revo on (it
  did until Nov 7 2026, which skipped Revo's opt-in and sent a Day in review before it). For the changeover
  the server still serves an account with `revoOn` unset and the coach's `optIn` on (apps from before #310
  read that), and only `revoOn: false` turns it off (`functions/src/revo/settings.ts`); drop that fallback
  once every tester has the new app. A tap before the switch is read waits for it (up to 2 s). E2E builds
  run the real `revo*` functions in the functions emulator (only the model answers from a recording);
  `09-revo` marks its account a tester, sets the model's text, the day's count and Revo off through the
  emulators (`.maestro/scripts/server-revo.js`), and calls the `revo*` functions once as its account
  before anything waits on them (a function's first signed-in call there takes 17–22 s on a CI runner).
- **App:** `components/revo/RevoHost` is mounted once in `MainNavigator`: the button (a 44pt disc,
  bottom-right, 14 above the tab bar and the mini player) on the routes in `REVO_BUTTON_ROUTES` (never the
  reader, a session or an editor; hidden with the keyboard and while the sheet is up), and the sheet
  (`RevoSheetFrame`: about 55%, a drag up or a conversation takes it to full height). The views: `RevoChat`,
  `RevoPages` (History, Memory, the opt-in), `RevoPicker` (+), inside `RevoBoundary` (an error in Revo says so
  in the sheet: on build 32 an uncaught JS error can end as a native crash, REACT-NATIVE-10).
  - **Lists clear the button** with `useRevoFootprint()` (`lib/revo/presence`): its room on the screens it
    shows on, 0 elsewhere, added to the scroll view's bottom padding beside `useTabBarFootprint()` (which no
    longer includes it). Home, Read, Activity (and its Day and All views) and Insights use it.
  - **The keyboard:** the sheet sits on it and gets shorter (`lib/revo/sheetFit`), so the header and the
    conversation stay; there is no KeyboardAvoidingView (it pushed the whole sheet up and off the top).
  - **Colours** follow the theme and the accent: `palette.revo` (`theme/v2`) for the R, its disc, the glows
    and the shadow; everything else is the palette's (`revoColours.test` checks the contrast).
  - **Answers:** `callFunction` returns the callable's `{ result }`; `lib/revo/backend` reads it, checks the
    answer's shape (`askResultOf`) and names a failure (`refusalOf`: offline, the server's reason, the limits).
  Another screen opens Revo with `openRevo({ attach })` (e.g.
  `insightAttachment('weakSpots')` for an Insights section's "Ask Revo"); Settings → Revo AI turns it on and off.
- **What it is told** (`lib/revo/context`): built when a question is sent, from `lib/todaySnapshot`, the same
  snapshot Home's Today post is built from (today, the week, the streak with its grace), so it can't disagree
  with Home (REVO-26). Parts of the Qur'an go worded surah and juz first (`lib/revo/words` over
  `lib/passages`), with the page numbers. The server writes the context out in plain words for the model
  (weekdays, never dates, field names or JSON). Attachments (`lib/revo/attachments`) go only with the question they were
  picked for; a recording is its length and pages, never audio. The greeting and chips are written on the
  phone (`lib/revo/greeting`), no call. Every open is a new conversation on a greeting written then (REVO-34;
  an old chat only from History, today's Day in review from a row under the greeting, never opened on). It
  doesn't repeat itself (REVO-35): `RevoHost` counts the day's opens per state (`@revo_greeting_opens:<uid>`),
  so "Today's N pages are done" comes once, then tomorrow's start, a weak part, the week, the share memorized in
  turn (Majd, Nov 7 2026: the same done line on every open was "irrelevant now"). Charts are named by the model and drawn from the phone's own data
  (`lib/revo/charts`); an action ("Add to my plan": tomorrow's carry, `carryForTomorrow`) waits for a tap.
- **Attachments** (+; REVO-32, REVO-33, Nov 7 2026): a surah, a juz, pages or a day go with their facts, worked out
  on the phone by `lib/revo/facts` from the sources Insights, Activity and the streak read, the way they read them
  (the credits: the Activity items with the phone's sessions over them, else the logs as the streak reads them; the
  plan: `snapshot.streak.scheduled`; strength: Insights' rule; a day: Activity's minutes, the timer, the daily log,
  this phone's recordings). `prepare(sources)` reads them once for many rows (the picker's previews). A day goes
  with its notes, and the picker and the chip say so ("includes 2 notes"); there is no separate Notes option. The
  server checks the facts strictly (`validate.ts`: they must add up, a surah's or juz's pages are its own,
  `quranIndex.ts`; a day's place matches the question's day) and writes them out as sentences (`attachText.ts`).
  A question takes one (`attach`, every app) or up to six (`attachments`, stored as `attachList`); the older kinds
  (day, page, note) are still accepted from older apps.
- **Tone** (REVO-27, Majd's choice, Nov 7 2026): a warm coach; the answer first, about 35 words; one next step
  (today's while today isn't done); surahs and juz, a page number only when asked. Check a prompt change with
  `functions/scripts/revo-tone-samples.js` (real replies, before and after, for the owner) before deploying it.
- **Server** (`functions/src/revo/`): `revoAsk`, `revoDayInReview`, `revoSetOptions`, `revoClear`, with the
  coach's key (`ANTHROPIC_COACH_KEY`), cached system prompt, retries and ledger, on `claude-sonnet-5-5`
  (`REVO_MODEL`; the Ask coach stays on Haiku 5.5; prices per model in `coach/pricing.ts`, Sonnet 5.5's
  caching minimum is 512 tokens). **Thinking is off** (`thinking: {type: "between_tools"}`; Sonnet 5.5 thinks
  by default and its thinking counts against `max_tokens`: at 700, every reply was cut off, Nov 7 2026) with
  `REVO_MAX_TOKENS` 800; the log says `stop: max_tokens` when a reply is cut off anyway. Every `revo` log
  line carries the account's `uid` (Nov 2026, for the metrics dashboard's per-account use and cost; the
  privacy policy's #revo says so); never the question, answer or notes. 20 new questions a revision day (`revoUsage/{uid}`; an earlier day than counted is refused), a first
  question without an attachment kept for the day (free), the last 10 messages sent with a follow-up, up to
  30 memory items (`users/{uid}/revoMemory`), conversations in `users/{uid}/revoChats/{id}/messages`. The
  owner reads them and may only rate a reply, mark an action, mark a chat "plan added" and delete a memory
  item (firestore.rules, tests in `tests/firestore-rules/revo.test.ts`). Off deletes conversations, memory and
  kept answers; account deletion and Reset my data delete them too.
- **The monthly cap** (shared with the Ask coach, one ledger) is `config/coach.monthlyCapUsd`: **$150** since
  Nov 7 2026 (the plan's $200 a month of API credit, used only by Revisely, less a buffer); $10 when unset,
  at most $1,000, read again within a minute: `cd functions && GOOGLE_APPLICATION_CREDENTIALS=~/secrets/revisely-admin.json node scripts/set-coach-cap.js 200`
  (`--show` prints it and the month's spend). No code change or deploy.
- **Day in review:** from 19:00 local on a day with something done, the app asks once (`revoDayInReview`,
  idempotent per day, `review-{day}`); it never counts toward the 20 and is skipped when capped. The
  button's dot shows until it is opened (AsyncStorage, per account).
- **Deploy order:** `firestore.rules` and the functions (`revoAsk,revoDayInReview,revoSetOptions,revoClear`,
  and `askCoach,deleteUserAccount,resetMyData`, which changed with it) must be live before the app reaches
  `develop` (it publishes to preview at once).
- **Dictation:** the mic opens the field with the keyboard up (the keyboard's own dictation). A mic that
  dictates by itself needs a speech module: a native build.
- **E2E:** `.maestro/flows/09-revo.yaml` takes a screenshot of each mocked screen (`r1`…`r10`), the sheet
  with the keyboard up (`r5k-keyboard`, asserting the header stays), then the main ones again in dark
  (`…-dark`); `~/Documents/revisely-today-mocks/revo/scripts/boards.py <screens folder>` puts them beside the
  mocks (light or dark) in `revo/verify/`. On iOS a control's accessibility label stands for its text (a chip
  is "Ask: …"): match by id, and an id is a regex (no bare `?`).
- **Scenarios:** `harness/revoServer.js` serves the callables from the functions' own code against the
  emulators (only the model is a stand-in), so `[REVO-23]` runs the app's real requests.
- **The guide** (`functions/src/revo/guide.ts`, REVO-30): how Revisely works, for Revo, in the cached part of its
  prompt: each rule in user words, where every screen and setting is, the steps for common tasks, what is for testers,
  and what the app can't do with the closest way.
  - **Every change a user can see updates the guide in the same PR** (Majd, Nov 16 2026: "whatever app changes we make,
    revo should get that update too"): a rule, a screen, a route, a label, a setting, an Undo, a mode. Features in the
    store app (and its testers') go in `GUIDE_SECTIONS`; features only Revisely Dev has go in `DEV_GUIDE_SECTIONS`.
    When a Dev feature reaches the store app, move its lines to the main guide.
  - **The Dev guide** is a system block of its own (`DEV_GUIDE_SYSTEM`), sent after the main prompt only when the
    context says `app: 'dev'` (Revisely Dev, `isDevVariant()`). Store requests never carry it, so they, their prompt
    cache and the recorded replies stay byte-identical; a change to the Dev guide needs no re-record. A day in review
    doesn't carry it.
  - **`guide.test.ts` fails** when:
    - BEHAVIOUR.md has a rule no section covers and `GUIDE_INTERNAL` doesn't list;
    - a `GUIDE_INTERNAL` reason doesn't start with one of `GUIDE_INTERNAL_KINDS` (`timing:`, `server:`, `layout:`,
      `owner tool:`, `signed out:`, `superseded:`, `prompt:`), or mentions Dev. Nothing a user sees may sit there;
    - a Dev-only rule isn't in the Dev guide, or is in the main one. A rule is Dev-only when it sits under a
      BEHAVIOUR.md heading marked "(Revisely Dev)", or carries "(Revisely Dev)" right after its id
      (`- **ACT-28.** (Revisely Dev) …`). The Dev guide covers only such rules: when a feature reaches the store app,
      drop the mark and move its lines to the main guide;
    - the guide names a route or a “label” the app no longer has (curly quotes mean the app's exact text; plain quotes
      are examples);
    - the guide or the Dev block (the Dev guide, the Revisely Dev reference and their instructions) is over its token
      budget (`BUDGETS`, held in characters). Each has room for many features, so a feature's PR doesn't touch it: trim
      first, and raise a budget only in a PR of its own with what it costs a question (Dec 7 2026).
  - **The Revisely Dev reference** (`functions/src/revo/devReference.ts`, REVO-50; Majd, Dec 2 2026: "revo should be a
    complete domain expert of revisely") rides in the Dev block after the Dev guide: every Dev screen, how to reach it, and
    how each number on it is worked out. A Dev change to Home, Activity, memorizing or time updates it in the same PR:
    `devReference.test.ts` fails on a Dev rule or a screen it doesn't account for, and on a covered rule that changed until
    the lines are read again (`UPDATE_REVO_REFERENCE_REVIEWED=1 npx jest src/revo/devReference` from `functions/`). The
    review is a file per rule, `functions/src/revo/reviewed/<RULE-ID>.txt` holding the hash of the rule's text, so two PRs
    that touch different rules never clash on it (Dec 6 2026; the one shared map clashed 15 times in two days). Its places
    for a card (Activity's pages, the memorizing goal) and the second card are in REVO_DEV_REPLY_SCHEMA; a changed reply schema
    needs `node scripts/check-revo-schemas.js` or the emulator refuses it. `functions/scripts/revo-bank.js` asks the real model
    67 Dev questions (about $0.45 a run) to score it.
  - `functions/scripts/revo-guide-samples.js` asks the real model ~40 how-to questions (Revisely Dev's marked `dev`)
    and checks each answer's facts (`--dry` checks the requests; live needs the coach key).
  - A changed main guide is a changed system prompt: deploy `revoAsk,revoDayInReview` and re-record
    (`scripts/record-anthropic.js`, needs the coach key). On develop, `dev-backend.yml` deploys them to revisely-dev
    on merge; production's are deployed by hand with a release.
- **Recitation** (Revisely Dev, RINS-1; Majd, Nov 16 2026; plan `recite-insights-revo.md` in the orchestrator's notes):
  for an account that recites with Mark mistakes (`reciteLiveForAccount`), each question carries `context.recitation`.
  `lib/revo/recitation` builds it from `lib/reciteInsights` over Recite memory's takes: the last 4 weeks' takes and score,
  mistakes by kind, Not clear and tajweed apart, words still marked and cleared, passages that keep slipping, similar
  ayahs gone on with, and the latest take. A take attached (`reciteTake`, `takeAttachment`) adds its marks: the expected
  word, and the heard word only for a real word or a harakat/letter slip, never a `sound`. Text only, no audio or ids.
  The server (`functions/src/revo/recitation.ts`) checks it adds up and writes it out. Its rules (only marks that exist;
  Not clear is never wrong; words and similar ayahs before harakat; restarts aren't mistakes; surahs, never pages) are a
  second system block sent only with a recitation, so every other request, its cache and the recorded replies are
  unchanged. Before this could reach production, the privacy policy's Revo part and the store answers need the Recite
  results (Majd's call).
  Activity → Insights shows the same for the user (RINS-2, `components/activity/RecitationInsights`, `useRecitation`):
  a Recitation section after Weak spots, over Insights' range, with the score and its weeks, Keeps slipping (a row opens
  the reader at its ayahs, highlighted), Similar ayahs and one quiet line; Weak spots say how many words Recite still
  marks on a page. Smart Tracking off: nothing about strength (rows say when the passage was last recited).
- **Opening a screen** (`openScreen`, REVO-31): Revo's card can open Jump to…, Edit schedule, the memorized pages,
  Activity, the daily log, Settings at a section, prayer times, the Qibla or the reader at a surah or juz
  (`REVO_SCREENS`, the same list in `functions/src/revo/types.ts` and `src/lib/revo/types.ts`; `src/lib/revo/screens`
  maps each to its route). A new screen goes in both lists, `screenTarget` and the guide's `SCREEN_HINTS`.
- **Answers from the tafsir** (Revisely Dev; Majd, Nov 26 2026: "all answers MUST stem from those tafseer books"; plan,
  boards and measurements in `~/Documents/revisely-revo-mocks/tafsir/NOTE.md`). Revo answers questions about the Qur'an
  only from Tafsir al-Tabari, Ibn Kathir, al-Qurtubi and al-Sa'di, and shows each book's words.
  - **The texts:** QUL's (Tarteel's Quranic Universal Library), from spa5k/tafsir_api's per-surah JSON.
    `functions/scripts/tafsir/build-tafsir.js --raw <dir> --out <dir>` writes one file per Madani 1405 page (the passages
    that touch it, from the four and Ibn Kathir's abridged English; harakat kept, the editors' `[[...]]` notes removed;
    pieces of about a sentence as offsets), 604 files, 109 MB; uploaded to dev Storage `tafsir/v1/` (`gcloud storage cp
    -r <out>/v1 gs://revisely-dev.firebasestorage.app/tafsir/`). Production's Storage gets them with the release.
  - **Retrieval** (`functions/src/revo/tafsir/select.ts`): the ayat asked about are the index (page → passages); al-Sa'di's
    passages whole, then up to 6 pieces from each of the other three, focused by keyword search (BM25) over Ibn Kathir's
    English. Measured with count_tokens on seven pages: 8,500–11,000 tokens a question, against 27,000–29,000 for a
    whole page (Arabic is ~1.3 characters a token; the model gets it without harakat, ~20% fewer).
  - **Whole sentences** (`whole.ts`, Nov 30 2026): the copy's pieces are cut at full stops, colons and line ends, so one
    could stop at "Ibn Abbas said:" and be followed by another place's words. Each is moved to the ends of its sentences,
    and `[…]` stands wherever words of the book are left out. `scripts/tafsir/pieces-report.js` counts it over the local copy
    (604 pages a book): none stops at or starts after a colon beside other words, and every gap is marked. "here" and
    "happening" in a question no longer choose the ayat (they kept a third of the page from being sent). Nov 30 2026: nor do
    any words of the app's own questions (`isOwnQuestion`, `select.ts`; "these", "ayat", "ayah", "mean" and "teach" did the same),
    nor the same asked by hand (a question of `GENERAL` words alone). `scripts/tafsir/starter-coverage.js` measures every starter over the
    604 pages, no API: run it after changing a starter, `GENERAL`, `STOP` or the selection.
  - **The request** (`request.ts`): its own small system prompt, the books as documents with Anthropic's Citations on
    (each quote comes back as exact words and their place, guaranteed real; quoted words cost no output tokens), no
    structured output (Citations can't be combined with it), the rules and al-Sa'di cached. `reply.ts` maps each
    citation back to the book's own text, harakat and all (one that crosses pieces: their words joined, or the part that
    holds the most of it, at most `QUOTE_MAX`, with "…" where the book's words go on); an answer with no source is shown only when short (the
    books don't say). A question asked elsewhere in Revo first goes to Haiku 5.5 (`locate.ts`) for its ayat. The answer
    is Sonnet 5.5's (`TAFSIR_MODEL`; Majd, Nov 30 2026: "sonnet is fine"), thinking off (`between_tools`). Forty whole pages,
    ten a book, the same request to both models, read against the passages by one reader (a Claude session, no scholar, the
    answers unlabelled): **wrong on 8 with Haiku 5.5, on none with Sonnet** (0 of 40 still allows up to about 7%); leaves out much
    20 and 2; talks about itself 14 and 3; states a ruling 6 and 4 (REVO-49 is for that). $0.0153 an answer against $0.0009:
    the $150 a month covers about 9,800 answers if nothing else of Revo's draws on it. Haiku answered from Nov 26 (Majd:
    "haiku", from 60 typed questions marked by a model, where the two came out equal); its answers stay in their conversations
    as they were. `~/Documents/revisely-revo-mocks/tafsir/redo-check-nov30.md` has every table.
  - **Answers written ahead are not served** (`READY_ANSWERS` in `tafsir/ahead.ts`, off since Nov 30 2026; Majd: "ur pick is
    fine", to dropping them): Revo answers live everywhere, and the mushaf's first starter counts as a question. The 604
    all-four answers stay in dev Storage (`tafsir/answers/v1/`), the per-book ones only on Majd's Mac. Why, with numbers:
    `~/Documents/revisely-revo-mocks/tafsir/redo-check-nov30.md`.
  - **Streaming** (Nov 26 2026, Revisely Dev; measured from a laptop: the first words after 0.6 s, the whole answer
    after 3.1 s): Revo’s chat in Dev asks `revoAsk` for its answer as it is written (`callFunctionStreaming` in
    `services/firestoreService`: the callable protocol with `Accept: text/event-stream`, read with `expo/fetch`,
    whose body arrives as it comes; React Native's own fetch reads it whole). The server streams only answers from
    the tafsir: `callCoach` with `onStream` asks Anthropic for `stream: true` and reads the events
    (`coach/stream.ts`) into the same reply, and `tafsir/stream.ts` passes the text to the callable's `sendChunk`
    (`{ text }`), holding anything past `UNCITED_MAX_WORDS` until the first citation. Every other answer, and the
    store app, comes whole. A stream is retried only before any text went on. The emulator plays a recorded reply
    back as the API streams it (`sseOf`), and the scenario harness hands `expo/fetch`'s body over as it arrives
    (`harness/functions.ts`, `streams`). `coach/stream.test.ts` reads a real stream (`revo-tafsir.stream.txt`, made by
    `scripts/tafsir/record-stream.js`).
  - **The answer** (`handleRevoAsk` → `answerFromTafsir`, REVO-44): in Revisely Dev, a question with `quran` (the app's
    ayat: the mushaf's page or a held ayah), in a chat that has one, or that the Haiku step places, is answered from the
    tafsir and counts in the 20 a day; the reply keeps `sources` (each the book's words, the passage around them, Revo's
    sentence) and the chat its `quran`.
    **What is asked next** in a chat that has one (and no `quran` from the app) goes to the finding step with the conversation
    (`LOCATE_NEXT_SYSTEM`: the ayat, the last three turns, the question): the same ayat, another passage (the chat's `quran`
    moves there), or not the Qur'an (ordinary Revo). Unsure, unreadable or failed is the same ayat. A tap on another book's
    offer skips the step. `scripts/tafsir/locate-next-eval.js` asks the real model 90 labelled questions (under a cent): run it after changing
    the prompt. Until Nov 30 2026 `asChat` didn't read `quran` back, so none of this worked from Home and the tests' store,
    which kept the object it was given, didn't notice; both now go through `revo/stored.ts`. The app draws them under the answer
    (`components/revo/TafsirSources`: "From the tafsir", a tap shows the passage). The emulator answers the two new
    requests from `revo-locate.json` and `revo-tafsir.json` (real replies, `scripts/tafsir/record-replies.js`; `revo-locate-next.json` for the step above; record
    them again when the request's model, thinking or system prompt changes; `revo-tafsir.json` is Ibn Kathir alone, the
    books everyone starts with); `replies.<kind>` on an account sets one kind's reply, and `replies['revo-tafsir:<book>']`
    the reply to a request whose first document is that book's.
  - **No rulings, in code** (REVO-49, Nov 30 2026; `tafsir/rulings.ts`). The prompt says to give none and the models do:
    6 of 40 Haiku answers and 4 of 40 Sonnet answers stated one, and Haiku's on al-Ma'idah 34 (al-Sa'di) was the reverse of
    the book. `statesRuling` finds a sentence that states one (English and Arabic word lists; `touchesLaw`, two different words of
    the law in the Arabic sent, makes the rest of an answer that states one stricter). `withoutRulings` takes the whole paragraph,
    then what doesn't stand without it (`standing`, `standsAlone`), and everything when the first paragraph goes; it keeps the
    quotes, empties `said` where Revo's English states one, and adds the line. `tafsirStream` sends whole paragraphs, so the
    first words come once the first paragraph is written. Until Nov 30 2026 only the sentence went, and two of twenty answers
    read as shown said something else for it (REVO-49).
    Measured on Sonnet's 60 answers, every sentence read and labelled by one reader (`test-recordings/tafsir/guard-sentences.json`,
    which the unit test holds it to): 13 sentences state a ruling, in 9 answers; none gets through; the other 51 answers are
    untouched (before, 7 of them lost something); 69 sentences go, the 13 among them (59 before); 3 answers are the line alone. A change of the words
    is read before it is made: every sentence it would let through, of the 60 and of the 2,405 older answers
    (`~/Documents/revisely-revo-mocks/tafsir/guard-test`: `build.js`, `check.js`; no API).
    **What it can't catch:** a ruling told in none of its words ("his repentance settles what was between him and his Lord"), or
    told as a story; one in another language (Revo answers in the question's); a mistake that isn't a ruling, which is most of
    them; a ruling in the book's own words under the answer, shown on purpose; Revo's ordinary answers, which aren't from the
    tafsir; answers kept from before. It knows words, not law: it can't tell a right ruling from a reversed one, so it leaves both out.
    **Who has read these answers:** one reader (a Claude session), no one who knows tafsir or fiqh. Before this leaves Revisely
    Dev, someone who does should read a sample of answers against the books, on ayat of law above all.
  - **Switching it off** (REVO-48, Nov 30 2026): `config/app.revoTafsirOff: true` (from `functions/`, with that project's
    credentials: `node scripts/set-app-config.js --revo-tafsir off`, and `on` to clear it; `--show` says which). Unset is on. The
    functions read it with `revo` (`revoConfig`, at most once a minute) at the top of `answerFromTafsir`, before anything a book
    says could be shown, so it stops every version of the app; the phone reads it with `revo` (`lib/revo/release`,
    `useRevoTafsirOn`) and only hides what asks. A question typed in Revo still takes the step that finds its ayat (one
    small Haiku call): that is how it gets the sentence and not Revo's own guess. All of Revo off is `--revo off` (REVO-37).
    It has been built, not used: nobody has set it.
  - **The books chosen** (REVO-47; Majd, Nov 27 2026: "pick which tafsir they want with ibn kathir as the default for
    everyone", then "any of the tafsir options or all of them", and the backup "if it exists"). coachSettings
    `tafsirBooks` (written by `revoSetOptions`, any of the four, at least one; `chosenBooks` in `tafsir/books.ts` reads it,
    Ibn Kathir alone when absent) picks what `selectPieces` takes: only those books, Ibn Kathir's English with Ibn Kathir,
    and more pieces a book when fewer are chosen (`piecesPerBook`: 12 alone, 9 for two). The system prompt is the same
    whatever the choice (cached once; the documents name the books). Ibn Kathir alone on page 379's gift question: 3,477
    input tokens against 7,838 for all four (the recorded replies). It saves almost nothing (an answer is about a tenth of
    a cent); the point is the choice. When the chosen books' answer cites nothing (they don't say), `backupOf` asks each
    other book alone, side by side (metered as `tafsir-backup`, not counted), and the first in `BACKUP_ORDER` (Ibn Kathir,
    al-Sa'di, al-Tabari, al-Qurtubi) whose answer cites it is kept on the reply as `backup` (server only; `publicMessage`
    and the app's `watchMessages` drop it) with `offer: <book>`. The app shows the offer line and one starter; a tap sends
    `tafsirBook`, and the server saves the kept answer as the next turn without a model call or a count (one taken late,
    with no `backup`, is answered live from that book and counted). While answers written ahead
    were served (until Nov 30 2026), the first starter's was shown only when every book it quoted was chosen: all four's (`tafsir/answers/v1/p<page>.json`), then each chosen book's own
    (`tafsir/answers/v1/<book>/p<page>.json`, written by `scripts/tafsir/answers-batch.js --book <book>`). Settings → Revo AI → Tafsir is `components/settings/TafsirBooksSheet` (saves one after another).
  - **In the mushaf** (REVO-45; Majd, Nov 26 2026, reversing REVO-25's "no revo in the mushaf tab at all" for Dev):
    `RevoHost` sets `useRevoInMushaf()` (Dev, Revo on, `mushafOn` not false). The reader then puts a 30pt R
    (44pt to tap) in `ReaderFrame`'s `quietEnd`, the quiet footer's empty end slot beside the page number, in the room
    kept under the page; hidden while a take runs. It opens Revo with `openRevo({ quran })` (`lib/revo/open`:
    `pageScope`, `ayahScope`); the chat starts on the page's or ayah's chip and starters and sends `quran`. The held
    ayah's menu gets "Ask Revo" through `useVerseActions({ onAskRevo })`, which only the reader passes (never a
    session). Settings → Revo AI → "In the mushaf" saves `mushafOn` through `revoSetOptions`; the section's footer is
    the one quiet line naming the four tafsirs (Majd: "more subtle").
  - **The greeting** (REVO-46): in Revisely Dev, opened from Home while today isn't done, `RevoChat` adds one sentence
    offering the next page's tafsir (`context.today.nextPages[0]`) and puts "What does the tafsir say?" first among the
    starters; that starter sends the page's `quran`. A one-line summary of each page from the tafsir, written ahead in a
    batch, would let the greeting say the meaning itself; it waits on Majd's yes for the spend (~$7 with the chips).
  - **The spend Majd OK'd** (Nov 26 2026, $13; ledger `~/Documents/revisely-revo-mocks/tafsir/spend.md`), each script with
    a `--max-usd` guard: `scripts/tafsir/lines-batch.js` (an English line on every piece of al-Tabari, Ibn Kathir and
    al-Qurtubi, Haiku 5.5 Batch, ~$2.40; `collect` writes `lines` into the page files, re-upload them; `select.ts` then
    ranks those pieces by their lines), `scripts/tafsir/answers-batch.js` ("What's happening here?" for all 604 pages,
    Sonnet 5.5 Batch, ~$6; in Storage `tafsir/answers/v1/`, not served since Nov 30 2026) and `scripts/tafsir/eval.js` (60 questions on Sonnet and Haiku, judged; ~$2).
