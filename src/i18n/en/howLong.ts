// How long things take (BEHAVIOUR.md ACT-49, Revisely Dev; lib/howLong/words).
export const howLong = {
  /** The figures: "2" "min" over "to revise a page". From an hour: "1 h 20". */
  min: 'min',
  hours: '{{hours}} h',
  hoursMinutes: '{{hours}} h {{minutes}}',
  toRevise: 'to revise a page',
  toRead: 'to read a page',
  toMemorize: 'to memorize a page',
  /** "to memorize half a page", the goal's amount. */
  toMemorizeGoal: 'to memorize {{amount}}',
  /** For VoiceOver: "About 2 minutes to revise a page". */
  spoken: 'About {{time}} {{what}}',
  /** A time in a sentence: "40 minutes", "1 hour", "1 hour 20 minutes". */
  minutes_one: '{{count}} minute',
  minutes_other: '{{count}} minutes',
  hour_one: '{{count}} hour',
  hour_other: '{{count}} hours',
  both: '{{hours}} {{minutes}}',
  /** Under the rings. */
  reviseDay: 'About {{time}} on a day you revise.',
  readDay: 'About {{time}} on a day you read.',
  memorizeDay: 'About {{time}} on a day you memorize.',
  /** In their middle: "85" over "of 91 days". */
  ofDays_one: 'of {{count}} day',
  ofDays_other: 'of {{count}} days',
  /** Where there is no room for that: "85" over "days". */
  daysShort_one: 'day',
  daysShort_other: 'days',
  /** One of them, touched: "34 minutes revising" under its date. */
  reviseOn: '{{time}} revising',
  readOn: '{{time}} reading',
  memorizeOn: '{{time}} memorizing',
  byHand: 'Logged by hand, with no minutes',
  nothingOn: 'Nothing that day',
  /** Before there is enough to say how long a page takes. */
  soonRevise_one: 'How long a page takes you shows after {{count}} day of revising. {{done}} so far.',
  soonRevise_other: 'How long a page takes you shows after {{count}} days of revising. {{done}} so far.',
  noMinutes: 'Nothing here has minutes yet. Pages logged by hand have none.',
  none: 'How long things take you shows here once you have revised.',
  /** Where a time would be and nothing is counted (ACT-53): Settings, Revision's switch by its name. */
  notCounted: 'Your time isn’t counted. Turn on Count my time in Settings, Revision, or use the timer.',
  /** The time tab (ACT-59): the cuts, and what is lit: "About 40 minutes to revise", "20 pages, timed on 3 days". */
  cutDay: 'Day',
  cutJuz: 'Juz',
  cutSurah: 'Surah',
  partRevise: '{{time}} to revise',
  partRead: '{{time}} to read',
  partMemorize: '{{time}} to memorize',
  aboutTime: 'About {{time}}',
  partOf: '{{pages}}, {{days}}',
  partPages_one: '{{n}} page',
  partPages_other: '{{n}} pages',
  partDays_one: 'timed on {{count}} day',
  partDays_other: 'timed on {{count}} days',
  /** Part of it memorized, or part of it read: "7 of its 20 pages, timed on 3 days". */
  partOfSome_one: '{{n}} of its {{count}} page, {{days}}',
  partOfSome_other: '{{n}} of its {{count}} pages, {{days}}',
  /** Under a page of it, the days alone. */
  partDaysOnly_one: 'Timed on {{count}} day',
  partDaysOnly_other: 'Timed on {{count}} days',
  /** At rest, under the time of a usual day: what it is of, and what everything they set takes, to raise or lower it by. */
  restSet_one: 'for your {{count}} page a day',
  restSet_other: 'for your {{count}} pages a day',
  restRound_one: 'All {{pages}} pages: about {{time}}, in {{count}} day',
  restRound_other: 'All {{pages}} pages: about {{time}}, over {{count}} days',
  restRevise: 'on a day you revise',
  restRead: 'on a day you read',
  restMemorize: 'on a day you memorize',
  restGoal: 'for {{amount}}, your goal',
  restGoalMinutes: 'is your goal',
  editSchedule: 'Edit schedule',
  changeGoal: 'Change goal',
  setGoal: 'Set a goal',
  /** VoiceOver: the turned drawing as one adjustable. */
  turnLabel: 'How long it takes you, {{cut}}. {{days}}',
  /** And what the days in its middle are of. */
  daysRevised_one: 'Revised on {{n}} of the last {{count}} day',
  daysRevised_other: 'Revised on {{n}} of the last {{count}} days',
  daysRead_one: 'Read on {{n}} of the last {{count}} day',
  daysRead_other: 'Read on {{n}} of the last {{count}} days',
  daysMemorized_one: 'Memorized on {{n}} of the last {{count}} day',
  daysMemorized_other: 'Memorized on {{n}} of the last {{count}} days',
  turnValue: '{{said}}, {{n}} of {{of}}',
  /** Under the hour. */
  today_one: 'Today’s {{count}} page takes about {{time}}.',
  today_other: 'Today’s {{count}} pages take about {{time}}.',
  todayLeft: '{{all}} About {{time}} left.',
  todayDone_one: '{{all}} It’s done.',
  todayDone_other: '{{all}} They’re done.',
  todayNothing: 'Nothing to revise today.',
  todayGoal: 'Today’s goal takes about {{time}}.',
  aSitting: 'You usually read for about {{time}}.',
  aPage: 'A page takes about {{time}}.',
  /** In the hour's middle, under the time: "40 min" over "today". */
  midToday: 'today',
  midGoal: 'your goal',
  midSitting: 'at a time',
  midPage: 'a page',
  /** On Home (HOME-13): beside the juz, and beside the memorizing goal. */
  left: 'about {{time}} left',
  about: 'about {{time}}',
  shortMinutes: '{{minutes}} min',
  /** On the turned drawing, where there is room; else in minutes. */
  shortBoth: '{{hours}} h {{minutes}} min',
  /** Under the goal being chosen: "Half a page takes you about 25 minutes."; for one in minutes, what it usually comes to. */
  goalTakes_one: '{{amount}} takes you about {{time}}.',
  goalTakes_other: '{{amount}} take you about {{time}}.',
  timeGives: 'Usually about {{amount}}.',
  timeLines_one: 'Usually about {{count}} line.',
  timeLines_other: 'Usually about {{count}} lines.',
  quarterPage: 'a quarter of a page',
  halfPage: 'half a page',
  threeQuarters: 'three quarters of a page',
  pages_one: '{{n}} page',
  pages_other: '{{n}} pages',
  /** The clock's words: "1 hour" at its top. */
  clockHours_one: '{{count}} hour',
  clockHours_other: '{{count}} hours',
  /** VoiceOver: the rings as one adjustable, a day at a time; the list's button. */
  ringsLabel: 'Your days, {{days}}',
  hourLabel: 'A clock: {{time}}',
  figuresLabel: 'How long things take you',
  ringsHint: 'Swipe up or down for each day',
  weeks: 'Every week',
  weekHint: 'Opens how long today takes',
} as const;
