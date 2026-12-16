// How long things take (BEHAVIOUR.md ACT-49, Revisely Dev; lib/howLong/words): the times Pace (ACT-63) says, and ACT-53's line.
export const howLong = {
  /** Where there is little room: "1 h", "1 h 20". */
  hours: '{{hours}} h',
  hoursMinutes: '{{hours}} h {{minutes}}',
  /** A time in a sentence: "40 minutes", "1 hour", "1 hour 20 minutes". */
  minutes_one: '{{count}} minute',
  minutes_other: '{{count}} minutes',
  hour_one: '{{count}} hour',
  hour_other: '{{count}} hours',
  both: '{{hours}} {{minutes}}',
  /** Where a time would be and nothing is counted (ACT-53): Settings, Revision's switch by its name. */
  notCounted: 'Your time isn’t counted. Turn on Count my time in Settings, Revision, or use the timer.',
  shortMinutes: '{{minutes}} min',
  /** Where there is room; else in minutes. */
  shortBoth: '{{hours}} h {{minutes}} min',
} as const;
