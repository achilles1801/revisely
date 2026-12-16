// components/reciteLive: the reader's mic while reciting (Recite, Mark mistakes, Test me), its bar, the mark card,
// the take's summary.
export const reciteLive = {
  intro: {
    image: 'A page of An-Naml with its mistakes highlighted',
    title: 'Mark my mistakes',
    body: 'Revisely highlights your mistakes: a wrong, missed or extra word in red, and a wrong haraka or letter in amber. Tap one to see what you said.',
    get: 'Get Premium',
    support: 'Can’t afford it? Apply for support',
    // The riwaya it checks (Recite due diligence, row 6): Hafs ʿan ʿĀṣim, the only one the model knows.
    note: 'For recitation in Hafs ʿan ʿĀṣim. Part of Premium; following along stays free. It’s AI and can make mistakes.',
  },
  /** A mark on the page, for VoiceOver: "Wrong word, وَأُوهِيَتْ". An extra word past the end is on the word before it ("after"). */
  markLabel: '{{title}}, {{word}}',
  markLabelAfter: '{{title}}, after {{word}}',
  markHint: 'Shows what you said',
  card: {
    notMistake: 'Not a mistake',
    expected: 'Expected',
    hear: 'Hear it',
    /** In another voice than the account's: the reciter's short name (RECITE-36). */
    hearVoice: 'Hear it · {{voice}}',
    yours: 'Your recitation',
    similar: 'Similar phrases',
    /** The two boxes under the page's line (RECITE-37): what was heard, and what the page has. */
    heard: 'Heard',
    shouldBe: 'Should be',
    /** In "Heard"'s place, when what was heard is spelled by its sounds. */
    bySound: 'By its sound',
    beforeThis: 'Before this word',
    afterThis: 'After this word',
    somethingElse: 'Something else said',
    leftOut: 'Left out',
    /** A wrong word whose checker didn't say what was heard (RECITE-37): said plainly, never a made-up word. */
    anotherWord: 'A different word',
    notCaught: 'Which word wasn’t caught',
    notKnown: 'Not known which',
    /** A sign that wasn't heard: "No shadda", "No fatha". */
    noSign: 'No {{sign}}',
    nothing: 'Nothing',
    /** A madd: "About 2 counts". */
    aboutCounts: 'About {{counts}}',
    /** A box as VoiceOver reads it: "Heard: Kasra, ت". */
    side: '{{label}}: {{what}}',
  },
  /**
   * Grading the checker (RECITE-39, Revisely Dev; Settings → Testing): after a take, each mark Right (a real mistake) or Wrong
   * (said right), and a word it missed, for the model's truth set.
   */
  /**
   * After Stop, until the take's answer (RECITE-11, Revisely Dev): the summary's sheet shows this first, then becomes the
   * summary. Skip closes it; the summary waits in the bar and in the day's Recited.
   */
  checking: {
    title: 'Checking your recitation…',
    sub: 'Your summary opens here in a few seconds.',
    skip: 'Skip',
    skipLabel: 'Skip. See the summary later',
    later: 'It waits in the bar, and in today’s Recited.',
    skipped: 'Skipped. Your summary will be in the bar.',
  },
  truth: {
    right: 'Right',
    wrong: 'Wrong',
    /** VoiceOver: "Right: Wrong haraka was a real mistake". */
    rightLabel: 'Right: {{title}} was a real mistake',
    wrongLabel: 'Wrong: {{title}} was said right',
    /** Under the summary's findings: how many have an answer, and how to note a missed one. */
    graded: 'Graded {{done}} of {{count}}',
    missedHint: 'Missed one? Tap its word on the page.',
    /** "2 missed noted". */
    missedCount_one: '{{count}} missed noted',
    missedCount_other: '{{count}} missed noted',
    /** The card on a word with no mark: what kind of mistake the checker missed there. */
    missedTitle: 'Missed a mistake here?',
    missedSub: 'Pick what it was. Tap it again to take it back.',
    kind: {
      word: 'Wrong word',
      harakat: 'Wrong haraka',
      letter: 'Wrong letter',
      skipped: 'Skipped',
      tajweed: 'Tajweed',
    },
    /** Said when a missed one is noted, or taken back. */
    missedNoted: '{{kind}} noted as missed',
    missedCleared: 'Missed mistake taken back',
  },
  bar: {
    hide: 'Hide the page',
    show: 'Show the page',
    nextWord: 'Show the next word',
    wholeAyah: 'Show the whole ayah',
    /** A word in the bar as VoiceOver reads it: "وَأُوهِيَتْ, wrong word,". */
    wordWithMark: '{{word}}, {{mark}},',
    wrong: 'wrong word',
    wrongHaraka: 'wrong haraka',
    wrongLetter: 'wrong letter',
    tajweed: 'tajweed note',
    /** A word said wrong and corrected straight away (RECITE-33). */
    corrected: 'corrected',
    paused: 'Paused',
    /** After Stop, a follow-along take's result in the bar (a tap opens the summary). */
    resultDone: 'Done',
    resultLabel: '{{result}}. Show your recitation',
    /** Not a mistake's Undo, in the bar's words' place (RECITE-25). */
    undoLabel: '{{text}}. Undo',
    /** Said once to screen reader users when a take ends (the microphone already off). */
    resultSpoken: 'Take done. {{result}}',
    /** The take's summary came after Skip (RECITE-11): the bar's result, a tap away. */
    summaryReady: 'Summary ready',
    summaryReadySpoken: 'Your summary is ready. It’s in the bar.',
    slow: 'Slow connection: checking is behind',
    /** What the bar draws of it; VoiceOver reads the whole sentence (RECITE-34). */
    slowShort: 'Slow connection',
    /** Beside Undo, for layer.marked, which VoiceOver reads (RECITE-34). */
    removed: 'Removed',
    /** Said once, the first time a take shows an amber mark (RECITE-31), with an amber dot before it. */
    amberNote: 'Amber: a wrong haraka or letter, or not clear. Tap a mark to see.',
    /** The same with Not clear as a line under the word (RECITE-41's `under` look, Revisely Dev). */
    amberNoteUnder: 'Amber: a wrong haraka or letter. A line under a word: not clear, never counted.',
    /** The same when what showed first was a Not clear line (RECITE-31): it leads with it, never with "a wrong haraka". */
    amberNoteUnderFirst: 'Not clear: a line under a word, never counted. Amber: a wrong haraka or letter.',
    /** amberNote, when what showed first was Not clear. */
    amberNoteUnclearFirst: 'Amber: not clear, never counted, or a wrong haraka or letter. Tap a mark to see.',
    /** The same with Not clear shown only after the take (RECITE-41's `after` look): amber is a slip alone. */
    amberNoteSlip: 'Amber: a wrong haraka or letter. Tap a mark to see.',
    /** The same, when amber is only "Not clear" (markColours' tier colours: Revisely Dev's "Red for every mistake"). */
    amberNoteUnclear: 'Amber: not heard clearly, never counted. Tap a mark to see.',
    /**
     * A mistake marked on a page not on screen (RECITE-43, Revisely Dev): the page turned at its last ayah before the
     * mark came. A tap opens it.
     */
    offPage_one: '{{n}} mistake on page {{page}}',
    offPage_other: '{{n}} mistakes on page {{page}}',
    /**
     * A mark that names where the reciter went (RECITE-45, Revisely Dev): said at once; a tap opens it. The place first:
     * the bar may have room for little else (RECITE-49).
     */
    into: '{{there}}, a similar ayah',
    /** The same when other ayat read the same as far as was heard (the checker's `also`): any of them could be it. */
    intoOthers_one: '{{there}} or {{n}} other like it',
    intoOthers_other: '{{there}} or {{n}} others like it',
    /** The same for an ayah ended as another ends. */
    intoEnding: 'Ended as {{there}} ends',
    /** The take lost the reciter's place and has been looking for it a few seconds (RECITE-46, Revisely Dev). */
    findingPlace: 'Finding your place…',
    /** The same once it has looked 10 s: a page turned by hand is looked on at once (RECITE-1). */
    findingPlaceTurn: 'Finding your place: turn to your page',
    findingPlaceTurnSpoken: 'Finding your place. Turn to the page you’re reciting, and it looks for you there.',
    /** VoiceOver, after offPage: what a tap does. */
    offPageHint: 'Shows the mistake',
    /** The answer about Premium didn’t come: this take has no marks (RECITE-38, Revisely Dev). */
    unmarkedNote: 'No marks: couldn’t check Premium',
    scoreLabel: 'Score {{score}}. Show your mistakes',
    /** The same with Takes by their mistakes on (RECITE-47): "2 mistakes. Show your mistakes". */
    mistakesShow: '{{mistakes}}. Show your mistakes',
    resume: 'Resume',
    pause: 'Pause',
    checking: 'Checking',
    stop: 'Stop',
  },
  mic: {
    record: 'Record',
    recite: 'Recite',
    check: 'Recite and mark mistakes',
    hint: 'Hold to choose Record or Recite',
    choose: 'Choose Record or Recite',
  },
  menu: {
    record: 'Record',
    recordSub: 'Just record your recitation',
    recite: 'Recite',
    reciteSub: 'The page follows you',
    markMistakes: 'Mark mistakes',
    markMistakesLocked: 'Mark mistakes, part of Premium, locked',
    testMe: 'Test me',
    testLocked: 'Test me, part of Premium, locked',
    testReadyLabel: 'Test me, one verse at random to carry on from',
    testNotReadyLabel: 'Test me, mark what you’ve memorized first',
    testReady: 'One verse at random, then carry on',
    testNotReady: 'Mark what you’ve memorized first',
  },
  notice: {
    title: 'Before you recite',
    agree: 'I understand',
  },
  similar: {
    /** "Luqman, ayah 6". */
    place: '{{surah}}, ayah {{ayah}}',
    placeNote: '{{surah}}, ayah {{ayah}}, {{note}}',
    /** The row's title: a no-break space keeps "ayah 6" together. */
    placeTitle: '{{surah}}, ayah\u00a0{{ayah}}',
    thisAyah: 'this ayah',
    title: 'Similar phrases',
    intro: 'Ayahs that read almost the same',
  },
  /** The pill over the reader while a take runs and its controls are away. */
  activity: 'Reciting, {{time}}. Show the controls',
  activityRecording: 'Reciting, {{time}}, recording. Show the controls',
  /** Said once a take has found where the reciter started. */
  startedAt: 'Started at {{place}}',
  /** The take's strip on the summary as one page (RECITE-44): what VoiceOver says of it. */
  strip: {
    label_zero: 'The take as a line: no mistakes',
    label_one: 'The take as a line: 1 finding. Its dot shows it',
    label_other: 'The take as a line: {{count}} findings. A dot shows its finding',
    /** "2 of 5": the finding on show among the take's. */
    step: '{{n}} of {{count}}',
    previous: 'Previous finding',
    next: 'Next finding',
    /** A mark taken off with Not a mistake, as a dot on the strip. */
    removed: 'Marked not a mistake: {{title}}',
  },
  summary: {
    /** Where a finding is, when the take stayed in one surah: "ayah 23". */
    ayahN: 'ayah {{n}}',
    removed_one: '{{count}} marked not a mistake',
    removed_other: '{{count}} marked not a mistake',
    /** The findings line: "1 wrong word, 1 wrong haraka, 1 wrong letter, 2 not clear, 1 tajweed note (Beta)". */
    wrong_one: '{{count}} wrong word',
    wrong_other: '{{count}} wrong words',
    skipped_one: '{{count}} skipped',
    skipped_other: '{{count}} skipped',
    extra_one: '{{count}} extra',
    extra_other: '{{count}} extra',
    hesitated_one: '{{count}} hesitation',
    hesitated_other: '{{count}} hesitations',
    harakat_one: '{{count}} wrong haraka',
    harakat_other: '{{count}} wrong harakat',
    letters_one: '{{count}} wrong letter',
    letters_other: '{{count}} wrong letters',
    /** Tajweed notes are labelled Beta wherever they show (Majd, Nov 22 2026). */
    tajweed_one: '{{count}} tajweed note (Beta)',
    tajweed_other: '{{count}} tajweed notes (Beta)',
    /** Words said wrong and corrected straight away, after the mistakes and before Not clear (RECITE-33). */
    corrected_one: '{{count}} corrected',
    corrected_other: '{{count}} corrected',
    unclear_one: '{{count}} not clear',
    unclear_other: '{{count}} not clear',
    unfinished: 'The end of this take wasn’t checked. What it found before then is kept.',
    /**
     * Revisely Dev: a take checked on the server instead of the phone says so, and why (ONDEV-5; Majd, Dec 6 2026:
     * "there's no way to rly know"). By what kept it off the phone (lib/reciteLive/where's WhereWhy and NotOpen).
     */
    server: {
      downloading: 'Checked on the server: the model is still downloading to this phone.',
      waitingForWifi: 'Checked on the server: the model downloads to this phone on Wi-Fi.',
      offline: 'Checked on the server: the model hasn’t downloaded to this phone yet (no connection).',
      noSpace: 'Checked on the server: this phone has no room for the model.',
      notDownloaded: 'Checked on the server: the model hasn’t downloaded to this phone yet.',
      removed: 'Checked on the server: the model was removed from this phone.',
      unavailable: 'Checked on the server: the model couldn’t download to this phone.',
      opening: 'Checked on the server: the model on this phone was still opening.',
      notOpened: 'Checked on the server: the model didn’t open on this phone.',
      noEngine: 'Checked on the server: this build has no model on the phone.',
      notReady: 'Checked on the server: the model wasn’t ready on this phone.',
      selfCheck: 'Checked on the server: the model failed its check on this phone.',
      lacks: 'Checked on the server: the model on this phone can’t check this kind of take yet.',
      slow: 'Checked on the server: this phone was too slow for the model.',
      speedUnknown: 'Checked on the server: this phone’s speed for the model wasn’t checked yet.',
      refused: 'Checked on the server: the model on this phone couldn’t start this take.',
      pin: 'Checked on the server: your account is set to use it.',
      config: 'Checked on the server: Revisely Dev was set to use it.',
      other: 'Checked on the server.',
    },
    deleteTitle: 'Delete this take?',
    deleteBody: 'Its marks and its recording are deleted. This can’t be undone.',
    title: 'Your recitation',
    deleteTake: 'Delete this take',
    again: 'Recite again',
    recitedLabel: 'In today’s Recited, in Activity',
    recited: 'In today’s Recited',
    /** A past take's summary (RMEM-8): its own day in Activity, when that isn't today. */
    recitedDayLabel: 'The day of this take, in Activity',
    recitedDay: 'Its day in Activity',
    score: 'Score {{score}}, {{mistakes}}',
    intoLabel: '{{line}}. Show it in the reader',
    findingLabel: '{{title}}, {{place}}. Show it on the page',
    /** A finding's title: "Wrong word · ayah 23". */
    findingTitle: '{{title}} · {{place}}',
    peekedLabel: 'Peeked, {{place}}: {{arabic}}. Show it on the page',
    peekedTitle: 'Peeked · {{place}}',
    removedShow: '{{line}}. Show them',
    removedHide: '{{line}}. Hide them',
    putBackLabel: 'Put back: {{title}}, {{place}}',
    putBack: 'Put back',
    cleared_one: '{{count}} cleared from the page',
    cleared_other: '{{count}} cleared from the page',
    clearedSub: 'Right on 2 different days',
    /** The passage's earlier takes, newest first (RMEM-7): "This passage: your last 3 takes". */
    history_one: 'This passage: your last take',
    history_other: 'This passage: your last {{count}} takes',
    progressLabel: 'Your progress here. {{line}}',
    progress: 'Your progress here',
    seeLabel: 'See your mistakes, part of Premium',
    see: 'See your mistakes',
    seeSub: 'Mark mistakes shows each one as you recite',
    /** The summary's last row (REVO-25): Revo, with this take attached. */
    askRevo: 'Ask Revo about this take',
  },
  test: {
    title: 'Test me',
    /** Test me's sheet: what the test will be ("1 page · Everything you’ve memorized"). */
    summary: '{{length}} · {{where}}',
    start: 'Start',
    /** The sheet's quiet link to Settings → Mushaf and Recite → Spot tests. */
    settings: 'Test settings',
    howFar: 'How far',
    halfPage: '½ page',
    everything: 'Everything you’ve memorized',
    again: 'Test me again',
    /** Said when a reciter is told they can stop. Shown beside the Arabic word. */
    hasbuk: 'Hasbuk',
    hasbukWord: 'حسبك',
    hasbukSpoken: 'Hasbuk. You reached the end of the test.',
    finished: 'Finished',
    stoppedEarly: 'Stopped early',
    line: 'Test · {{length}} · {{how}}',
  },
  /** What the recite bar says when a take ends without its answer. */
  failure: {
    signIn: 'Sign in again to recite',
    testersOnly: 'For testers only',
    limit: 'That’s a lot for one hour',
    tooLong: '15 minutes reached',
    idle: 'Stopped: nothing heard',
    cantStart: 'Couldn’t start',
    server: 'The checker stopped',
    needsPremium: 'Marking mistakes needs Premium',
    paused: 'Checking is paused for now',
    busy: 'Busy right now, try again in a minute',
    appCheck: 'Couldn’t start: try again later',
    offline: 'Couldn’t reach the checker',
  },
  layer: {
    micOffTitle: 'Microphone access is off',
    micOffBody: 'Allow Revisely to use the microphone in Settings to recite.',
    micFailed: 'Couldn’t start the microphone. Try again.',
    /** Said to screen reader users only, after Stop, when a take's start was never found. */
    startNotFound: 'Couldn’t follow that take. Try starting at the top of the page.',
    tooShort: 'Recite at least one ayah for it to count.',
    premiumFailed: 'Couldn’t turn on Premium',
    devPremiumTitle: 'Premium in Revisely Dev',
    devPremiumBody: 'Free while testing: nothing is charged. Turn it off in Settings → Testing.',
    turnOn: 'Turn on',
    support: 'Apply for support',
    starting: 'Starting…',
    checking: 'Checking…',
    done: 'Done',
    listening: 'Listening…',
    marked: 'Marked not a mistake',
    markedSpoken: 'Marked not a mistake. Undo is at the bottom of the screen.',
    cleared: 'Cleared from the page',
    putBack: '{{title}} put back',
    deleted: 'Take deleted',
  },
  /** lib/reciteLive: how a mark is worded on its card and in the summary. */
  describe: {
    unclearNote: 'Say it more clearly. Not counted in the score.',
    notClear: 'Not clear',
    /** A word said wrong and corrected straight away (RECITE-33; Majd, Nov 27 2026). */
    corrected: 'Corrected',
    correctedNote: 'You corrected it. Not counted in the score.',
    outOfOrder: 'Out of order',
    wrongWord: 'Wrong word',
    skippedWord: 'Skipped word',
    extraAfterEnd: 'Extra word after the end',
    extraWord: 'Extra word',
    /** An extra word, shown on the word the reciter was reaching for (Majd, Nov 25 2026). */
    hesitated: 'Hesitated here',
    hesitatedLine: 'Something else was said before this word.',
    /** A wrong haraka or letter is a mistake like a wrong word (Majd, Nov 22 2026). */
    wrongShadda: 'Wrong shadda',
    wrongHaraka: 'Wrong haraka',
    wrongLetter: 'Wrong letter',
    tajweed: 'Tajweed',
    /** A tajweed note's title: "Madd munfasil (Beta)". */
    beta: '{{title}} (Beta)',
    /** "An-Naml, ayah 23": a no-break space keeps "ayah 23" together. */
    place: '{{surah}}, ayah {{ayah}}',
    placeLikely: '{{place}} · likely',
    /** Where a slip went: "Luqman 31:6". */
    there: '{{surah}} {{sura}}:{{ayah}}',
    /** A similar ayah by its first words, its reference a quiet detail after them. */
    thereWords: '«{{words}}» in {{surah}} ({{sura}}:{{ayah}})',
    ayahN: 'ayah {{n}}',
    endedAs: 'You ended {{place}} as {{as}} ends',
    continued: 'You continued with {{there}}, a similar ayah',
    continuedOthers_one: 'You continued with {{there}}, a similar ayah (and {{count}} other)',
    continuedOthers_other: 'You continued with {{there}}, a similar ayah (and {{count}} others)',
    spokenThere: '{{surah}}, ayah {{ayah}}',
    spokenAyahN: 'ayah {{n}}',
    spokenContinuedOthers_one: 'You continued with {{there}}, a similar ayah, and {{count}} other',
    spokenContinuedOthers_other: 'You continued with {{there}}, a similar ayah, and {{count}} others',
    asHeard: 'As heard',
    recited: 'Recited',
    /** Harakat by name in a slip's line. */
    fathatan: 'fathatan',
    dammatan: 'dammatan',
    kasratan: 'kasratan',
    fatha: 'fatha',
    damma: 'damma',
    kasra: 'kasra',
    shadda: 'shadda',
    sukun: 'sukun',
    daggerAlif: 'a dagger alif',
    /** Two or more names: "shadda and damma", "fatha, shadda and sukun". */
    listAnd: '{{list}} and {{last}}',
    listSeparator: ', ',
    notHeard: '{{side}} not heard',
    added: '{{side}} added',
    heardFor: '{{heard}} heard for {{expected}}',
    counts_one: '{{count}} count',
    counts_other: '{{count}} counts',
    /** After "about": the same in English, another case in Arabic («نحو حركتين»). */
    countsAbout_one: '{{count}} count',
    countsAbout_other: '{{count}} counts',
    heldAbout: 'Held about {{counts}}',
    notLengthSet: 'Not the length set',
    yourSetting: 'Your setting: {{counts}}',
    heldShort: 'Held short',
    holdSix: 'Hold it for 6 counts',
    maddNotHeard: 'The madd wasn’t heard',
    qalqalahNotHeard: 'The qalqalah wasn’t heard',
    ghunnahNotHeld: 'The ghunnah wasn’t held',
    noonClear: 'The noon was said clearly',
    turnsMeem: 'It turns into a meem here',
    noteWithSub: '{{main}} · {{sub}}',
    leftOut: 'Left out',
    anotherWord: 'Said as a different word',
    /** "Recited ⁨وَأُوهِيَتْ⁩". */
    recitedNote: '{{label}} {{word}}',
  },
  /** "3 words peeked". */
  peeked_one: '{{count}} word peeked',
  peeked_other: '{{count}} words peeked',
  /** The score's note: "No mistakes", "1 mistake", "3 mistakes". */
  noMistakes: 'No mistakes',
  mistakes_one: '{{count}} mistake',
  mistakes_other: '{{count}} mistakes',
  /** A long take's mistakes per page, beside its count: "3 mistakes · 1.5 a page". */
  perPage: '{{n}} a page',
  mistakesPerPage: '{{mistakes}} · {{perPage}}',
  /** Test me's headline. */
} as const;
