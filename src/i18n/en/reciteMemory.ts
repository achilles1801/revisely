// components/reciteMemory and lib/reciteMemory: Recite's memory of each word, the takes kept, the progress page.
export const reciteMemory = {
  /** When a take was: "Today, 7:51 PM", "Yesterday, 9:30 PM". */
  todayAt: 'Today, {{time}}',
  yesterdayAt: 'Yesterday, {{time}}',
  /** "Fri 13 Nov, 7:51 PM". */
  dateAt: '{{date}}, {{time}}',
  /** A word's history: "wrong in your 1 take", "wrong in 3 of 6 takes". */
  wrongInOnly: 'wrong in your 1 take',
  wrongIn_one: 'wrong in {{wrong}} of {{count}} take',
  wrongIn_other: 'wrong in {{wrong}} of {{count}} takes',
  right: 'Right',
  wrong: 'Wrong',
  wrongSkipped: 'Wrong · skipped',
  wrongAdded: 'Wrong · added',
  wrongSaid: 'Wrong · said',
  /** A tajweed try: "Wrong · held about 2 counts". */
  wrongNote: 'Wrong · {{note}}',
  tajweed: 'tajweed',
  clearedByYou: 'Cleared by you.',
  clearedTwoDays: 'Cleared: said right on 2 different days.',
  /** What clears a word still to fix: "2 more right takes, on 2 different days, clear it." */
  moreTakes_one: '{{count}} more right take, on another day, clears it.',
  moreTakes_other: '{{count}} more right takes, on {{count}} different days, clear it.',
  moreTakesStrict_one: '{{count}} more right take with Strict on, on another day, clears it.',
  moreTakesStrict_other: '{{count}} more right takes with Strict on, on {{count}} different days, clear it.',
  rightToday: 'Right today. 1 more right take, on another day, clears it.',
  rightOnce: 'Right once. 1 more right take, on another day, clears it.',
  rightTodayStrict: 'Right today. 1 more right take with Strict on, on another day, clears it.',
  rightOnceStrict: 'Right once. 1 more right take with Strict on, on another day, clears it.',
  /** The same on a word's card, beside its two bars (Revisely Dev): a right take on that many days. */
  clears_one: 'Right on {{count}} more day clears it',
  clears_other: 'Right on {{count}} days clears it',
  clearsToday: 'Right today. 1 more day clears it',
  clearsStrict_one: 'Right on {{count}} more day with Strict on clears it',
  clearsStrict_other: 'Right on {{count}} days with Strict on clears it',
  clearsTodayStrict: 'Right today. 1 more day with Strict on clears it',
  /** The progress line: "Up from 95.1% on Mon 2 Nov · 6 takes". */
  earlierToday: 'earlier today',
  yesterday: 'yesterday',
  onDate: 'on {{date}}',
  sameAs: 'The same as {{on}}',
  upFrom: 'Up from {{from}} {{on}}',
  downFrom: 'Down from {{from}} {{on}}',
  /** A passage's progress shown by its mistakes (RECITE-40): "From 4 mistakes on Mon 2 Nov". */
  fromMistakes: 'From {{mistakes}} {{on}}',
  progress_one: '{{lead}} · {{count}} take',
  progress_other: '{{lead}} · {{count}} takes',
  chart: {
    today: 'Today',
    label_one: 'Accuracy over {{count}} take',
    label_other: 'Accuracy over {{count}} takes',
    /** Takes by their mistakes (RECITE-40). */
    labelMistakes_one: 'Mistakes in {{count}} take',
    labelMistakes_other: 'Mistakes in each of {{count}} takes',
  },
  passage: {
    ayahN: 'Ayah\u00a0{{n}}',
    ayahs: 'Ayahs {{from}}–{{to}}',
    title: 'Your progress',
    first: 'Your first take here',
    toFix: 'Still to fix here',
    takes: 'Your takes here',
    /** Under the chart when some takes here ran over other ayat too (RMEM-7, Revisely Dev). */
    sameAyatOnly: 'The score and chart count only your takes of these ayat',
    pageHidden: 'Page hidden',
    /** "Today, 8:12 PM, Ayahs 87 to 90, 99.1%, 1 mistake. Show it on the page". */
    takeLabel: '{{when}}, {{ayat}}, {{score}}, {{mistakes}}. Show it on the page',
    takeLabelMistakes: '{{when}}, {{ayat}}, {{mistakes}}. Show it on the page',
  },
  recited: {
    title: 'Recited',
    all: 'All recitations',
  },
  /** A past mistake on the page, for VoiceOver: "Past mistake: Wrong word, وَأُوهِيَتْ". */
  pastLabel: 'Past mistake: {{title}}, {{word}}',
  pastLabelAfter: 'Past mistake: {{title}}, after {{word}}',
  pastHint: 'Shows your takes of this word',
  shown: {
    pause: 'Pause your take',
    play: 'Play your take',
    label: 'Your take, {{when}}',
    title: 'Your take · {{when}}',
    hidden: 'recited with the page hidden',
    /** The card opens the take's summary (RMEM-8). */
    openLabel: 'Your take, {{when}}: {{line}}. Open its summary',
  },
  rows: {
    /** A take's line: "7:51 PM · 1 mistake · 2 cleared · page hidden". */
    cleared_one: '{{count}} cleared',
    cleared_other: '{{count}} cleared',
    pageHidden: 'page hidden',
    notChecked: 'not checked',
    unfinished: '{{mistakes}}, unfinished',
    /** A take shown by its mistakes (RECITE-40): its line says only that it is unfinished. */
    unfinishedAlone: 'unfinished',
    unclear_one: '{{count}} not clear',
    unclear_other: '{{count}} not clear',
    /** Words corrected straight away (RECITE-33): never counted. */
    corrected_one: '{{count}} corrected',
    corrected_other: '{{count}} corrected',
    hint: 'Shows it on the page, with its marks',
    /** Recited by passage (RMEM-10): a passage's takes in one row, "3 takes · 9:41 PM–10:05 PM · 2, 1, 0 mistakes". */
    span: '{{from}}–{{to}}',
    mistakesList: '{{list}} mistakes',
    showTakes: 'Shows its takes',
    hideTakes: 'Hides its takes',
    listenBack: 'Listen back: {{passage}}',
    /** All activity's take row, for VoiceOver. */
    allLabel: '{{passage}}, {{when}}, {{score}}, {{mistakes}}',
    allLabelMistakes: '{{passage}}, {{when}}, {{mistakes}}',
    allLabelUnchecked: '{{passage}}, {{when}}, not checked',
  },
  /** The summary's "This passage" rows (lib/reciteMemory/history, RMEM-7): when a take was, as a day. */
  history: {
    earlierToday: 'Earlier today',
    yesterday: 'Yesterday',
    daysAgo_one: '{{count}} day ago',
    daysAgo_other: '{{count}} days ago',
    weeksAgo_one: '{{count}} week ago',
    weeksAgo_other: '{{count}} weeks ago',
    monthsAgo_one: '{{count}} month ago',
    monthsAgo_other: '{{count}} months ago',
    /** A row, for VoiceOver: "Yesterday: 97.2%, Ayahs 80 to 98, 2 mistakes. Show it on the page". */
    rowLabel: '{{when}}: {{score}}, {{detail}}. Show it on the page',
  },
  card: {
    yours: 'Your recitation, {{when}}',
    clearNow: 'Clear now',
    takes: 'Your takes',
    seeAllLabel: 'See all your takes here',
    seeAll: 'See all',
  },
} as const;
