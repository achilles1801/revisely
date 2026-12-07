// Pace (BEHAVIOUR.md ACT-63, Revisely Dev; lib/pace/words). A line break is where the sentence breaks; a coloured word is a value.
export const pace = {
  revising: 'Revising',
  reading: 'Reading',
  memorizing: 'Memorizing',
  /** The question and its answer. One day that was exactly it "took"; a division is "about". */
  revise: {
    about: 'Revising {{thing}}\ntakes about {{time}}',
    takes: 'Revising {{thing}}\ntakes {{time}}',
    took: 'Revising {{thing}}\ntook {{time}}',
    tookAbout: 'Revising {{thing}}\ntook about {{time}}',
    none: 'How long revising {{thing}}\ntakes isn’t known',
  },
  read: {
    about: 'Reading {{thing}}\ntakes about {{time}}',
    takes: 'Reading {{thing}}\ntakes {{time}}',
    took: 'Reading {{thing}}\ntook {{time}}',
    tookAbout: 'Reading {{thing}}\ntook about {{time}}',
    none: 'How long reading {{thing}}\ntakes isn’t known',
  },
  memorize: {
    about: 'Memorizing {{thing}}\ntakes about {{time}}',
    takes: 'Memorizing {{thing}}\ntakes {{time}}',
    took: 'Memorizing {{thing}}\ntook {{time}}',
    tookAbout: 'Memorizing {{thing}}\ntook about {{time}}',
    none: 'How long memorizing {{thing}}\ntakes isn’t known',
  },
  aPage: 'a page',
  /** "Answer first" (ACT-68): the question, its answer, where it comes from, and the sheet that changes the question. */
  answer: {
    about: 'about {{time}}',
    exact: '{{time}}',
    unknown: 'Not known yet',
    change: 'Change what you ask',
    sheetTitle: 'How long it takes',
    search: 'A surah or a juz',
    none: 'Nothing timed by that name',
    /** A surah or juz with under half of it timed: its time is the rest at the pace of these. */
    fromSome_one: 'From {{n}} of its {{count}} page timed',
    fromSome_other: 'From {{n}} of its {{count}} pages timed',
    fromYours_one: 'From {{n}} of your {{count}} page timed',
    fromYours_other: 'From {{n}} of your {{count}} pages timed',
  },
  allPages_one: 'your {{n}} page',
  allPages_other: 'all {{n}} pages',
  /** Where it comes from. */
  onDays: 'on {{days}} in {{period}}',
  onDay: 'on {{days}} in {{period}}',
  inPeriod: 'in {{period}}',
  days_one: '{{n}} day',
  days_other: '{{n}} days',
  in: { months: 'the last 3 months', week: 'this week', lastWeek: 'last week' },
  period: { months: 'The last 3 months', week: 'This week', lastWeek: 'Last week' },
  monthOf: '{{month}} {{year}}',
  onlySome_one: 'Only {{n}} of its {{count}} page was timed',
  onlySome_other: 'Only {{n}} of its {{count}} pages were timed',
  someOf_one: '{{n}} of its {{count}} page',
  someOf_other: '{{n}} of its {{count}} pages',
  /** All of it: what it asks of a day, at theirs or another amount. */
  atRate: 'at {{rate}}',
  rate_one: '{{n}} page a day',
  rate_other: '{{n}} pages a day',
  yourRate_one: 'Your {{n}} page a day',
  yourRate_other: 'Your {{n}} pages a day',
  aDayFor_one: '{{time}} a day, for {{n}} day',
  aDayFor_other: '{{time}} a day, for {{n}} days',
  wouldBe_one: 'would be {{time}} a day, for {{n}} day',
  wouldBe_other: 'would be {{time}} a day, for {{n}} days',
  rateDetail: '{{time}} a day, {{days}}',
  /** Under the number in the clock, and round it. */
  minutes_one: 'minute',
  minutes_other: 'minutes',
  hoursShort: 'h',
  minutesShort: 'min',
  faceMinutes: '{{n}} min',
  faceHours: '{{n}} h',
  /** What can be asked. */
  chipPage: 'A page',
  chipSurah: 'A surah',
  chipJuz: 'A juz',
  chipAll_one: 'Your {{n}} page',
  chipAll_other: 'All {{n}} pages',
  /** The sheets. */
  periodTitle: 'How long it takes in',
  nothing: 'nothing',
  rateTitle: 'If you revised',
  rateNote: 'Your schedule stays as it is.',
  monthRevise: '{{time}} revising in {{month}}',
  monthRead: '{{time}} reading in {{month}}',
  monthMemorize: '{{time}} memorizing in {{month}}',
  monthReviseThing: '{{time}} revising {{thing}} in {{month}}',
  monthReadThing: '{{time}} reading {{thing}} in {{month}}',
  monthMemorizeThing: '{{time}} memorizing {{thing}} in {{month}}',
  earlierMonth: 'The month before',
  laterMonth: 'The month after',
  dayLabel: '{{day}}, {{time}}',
  /** Nothing of any kind. */
  empty: 'Nothing timed yet',
  emptyLine: 'Revise with the timer, or turn on Count my time in Settings, Revision.',
  /** VoiceOver. */
  thingHint: 'Changes what it is about',
  daysHint: 'Shows those days',
  periodHint: 'Changes the period',
  rateHint: 'Shows another amount a day',
  clockLabel: 'A clock: {{time}}',
  stripLabel: 'Every juz',
  stripLabelSurah: 'Every surah',
  stripHint: 'Swipe up or down for each one',
  kindsLabel: 'Revising, reading or memorizing',
  touch: {
    hint: 'Touch your Qur’an to ask',
    back: 'Tap the middle for all you have',
    surah: 'Surah',
    juz: 'Juz',
    about: 'about',
    fromSome_one: 'from {{timed}} of {{have}} page timed',
    fromSome_other: 'from {{timed}} of {{have}} pages timed',
  },
  h: ' h',
  m: ' min',
  /** "One number" (ACT-65): one pill, one number, each way with its time, one line of where it comes from. */
  one: {
    /** Over the number: a division, or one day's own. */
    about: 'about',
    took: 'took',
    tookAbout: 'took about',
    /** A way with no time for what is asked. */
    notTimed: 'not timed',
    /**
     * Under the number of a juz or surah: what the time is for, when it isn't plainly all of it (Majd, Dec 7 2026: "i dont rly get the '8 of
     * its 21 pages' line"). All of it, spread from some pages; their pages of it, when only some are theirs.
     */
    forAll_one: 'for its {{n}} page',
    forAll_other: 'for all {{n}} pages',
    forYours_one: 'for your {{n}} page of it',
    forYours_other: 'for your {{n}} pages of it',
    /** Quieter, under that: the pages the time was spread from. */
    basedOn_one: 'based on the {{n}} page you’ve timed',
    basedOn_other: 'based on the {{n}} you’ve timed',
    noneTimed_one: 'Its {{n}} page wasn’t timed',
    noneTimed_other: 'None of its {{n}} pages were timed',
    /** All of it: what their amount a day takes. */
    yourDay_one: 'Your {{n}} page a day takes {{time}}',
    yourDay_other: 'Your {{n}} pages a day take {{time}}',
    /** VoiceOver. */
    wayLabel: '{{kind}}, {{time}}',
    pickLabel: 'About {{thing}}',
  },
} as const;
