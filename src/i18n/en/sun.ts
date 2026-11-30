// The sun: Coverage's own page in Revisely Dev (BEHAVIOUR.md ACT-47; lib/sunWords).
export const sun = {
  /** Over half is late. */
  daysSince_one: '{{count}} day since you revised',
  daysSince_other: '{{count}} days since you revised',
  /** The same, but something was revised today: how much of it is late instead. */
  pagesLate_one: '{{late}} of {{count}} page is late',
  pagesLate_other: '{{late}} of {{count}} pages are late',
  neverRevised: 'Not revised yet',
  /** A few surahs are late. */
  surahLate: '{{surah}} is late',
  surahsLate_one: '{{count}} surah is late',
  surahsLate_other: '{{count}} surahs are late',
  /** Each with its own days: "Yusuf 37 days, Al-Anbiya 32 days and 2 more." Never broken inside one. */
  surahDays_one: '{{surah}} {{count}} day',
  surahDays_other: '{{surah}} {{count}} days',
  surahNever: '{{surah}} not revised yet',
  listSeparator: ', ',
  andMore_one: '{{list}} and {{count}} more.',
  andMore_other: '{{list}} and {{count}} more.',
  listEnd: '{{list}}.',
  /** When late parts come round. */
  allBy: 'They all come round by {{date}}.',
  allByTomorrow: 'They all come round by tomorrow.',
  allToday: 'They all come round today.',
  oneBy: 'It comes round by {{date}}.',
  oneByTomorrow: 'It comes round by tomorrow.',
  /** Pages the plan doesn't hold. */
  outside_one: '{{count}} page isn’t in your plan.',
  outside_other: '{{count}} pages aren’t in your plan.',
  noneInPlan: 'They aren’t in your plan.',
  restBy: 'The rest come round by {{date}}.',
  restByTomorrow: 'The rest come round by tomorrow.',
  restToday: 'The rest come round today.',
  everythingBy: 'Your plan brings everything round by {{date}}.',
  everythingByTomorrow: 'Your plan brings everything round by tomorrow.',
  everythingToday: 'Your plan brings everything round today.',
  /** The first time round. */
  soFar_one: '{{done}} of {{count}} page so far',
  soFar_other: '{{done}} of {{count}} pages so far',
  firstEnds: 'Your first time round ends on {{date}}.',
  firstEndsTomorrow: 'Your first time round ends tomorrow.',
  firstEndsToday: 'Your first time round ends today.',
  /** Nothing is late. */
  onTime: 'Nothing is late',
  longest_one: '{{surah}} has waited longest, {{days}}.',
  longest_other: '{{surah}} has waited longest, {{days}}.',
  days_one: '{{count}} day',
  days_other: '{{count}} days',
  partNever: '{{surah}} isn’t all revised yet.',
  allRevisedToday: 'You revised all of it today.',
  /** When a surah comes round. */
  comesOn: 'It comes round on {{date}}.',
  comesTomorrow: 'It comes round tomorrow.',
  comesToday: 'It comes round today.',
  notInPlan: 'It isn’t in your plan.',
  /** Nothing memorized. */
  empty: 'Nothing memorized yet',
  emptyLine: 'What you memorize shows here, a ray a page.',
  /** A surah under a finger. */
  revisedToday: 'Revised today.',
  revisedYesterday: 'Revised yesterday.',
  revisedAgo_one: 'Revised {{count}} day ago.',
  revisedAgo_other: 'Revised {{count}} days ago.',
  notRevised: 'Not revised yet.',
  notMemorized: 'Not memorized.',
  /** The middle: "3.5" over "times round"; under one round "28%" over "of the first round". The short ones where it is small. */
  timesRound_one: 'time round',
  timesRound_other: 'times round',
  rounds_one: 'round',
  rounds_other: 'rounds',
  ofFirst: 'of the first round',
  ofFirstShort: 'of round 1',
  /** The middle under a finger. */
  roundsTitle_one: '{{rounds}} time round',
  roundsTitle_other: '{{rounds}} times round',
  firstTitle: '{{share}} of the first round',
  roundsSince: 'All you’ve memorized, since {{date}}.',
  /** The one action. */
  reviseFirst_one: 'Revise it first tomorrow',
  reviseFirst_other: 'Revise these first tomorrow',
  startToday: 'Start with today’s pages',
  /** VoiceOver: the drawing as one adjustable, a surah at a time; then the list's button. */
  label: 'Your Qur’an',
  labelRounds: 'Your Qur’an, {{rounds}}',
  valueLate: '{{surah}}, {{days}}, late',
  valueNeverLate: '{{surah}}, not revised yet, late',
  value: '{{surah}}, {{what}}',
  hint: 'Swipe up or down for each surah',
  list: 'Every surah and its date',
} as const;
