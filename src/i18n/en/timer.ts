// The reading timer (context/ReadingTimerContext): its end, and its notification.
export const timer = {
  readingComplete: 'Reading session complete',
  /** The notification when a timed session ends: "20 min logged. Nice work." */
  logged: '{{duration}} logged. Nice work.',
  sessionComplete: 'Session complete',
  saveFailed: "Couldn't save session",
  saved: {
    title: 'Session saved',
    /** "20 min logged. You can add the pages you read in Activity." */
    body: '{{duration}} logged. You can add the pages you read in Activity.',
    addPages: 'Add pages',
    /** A timed reading in Revisely Dev (SESS-14): Add pages opens the Revised sheet with its minutes. */
    bodyRevised: '{{duration}} logged. Add the pages you revised and the time goes with them.',
    /** A timer run in a revision (SESS-11, SESS-14): its time is the revision's. */
    revisionTitle: 'Added to your revision',
    revisionBody: '{{duration}} of revising time, with the pages you marked.',
    view: 'View',
  },
  /** A stopwatch that stopped by itself, nobody having been there (SESS-13). */
  /** A timing too short to keep (SESS-14, Revisely Dev). */
  short: { title: 'Not saved', body: 'Under 15 seconds isn’t kept.' },
  away: {
    /** Under the clock in the timer's card: "Stopped at 14 min: you'd been away". */
    caption: 'Stopped at {{time}}: you’d been away',
    /** The note when they come back: "Timer stopped at 14 min: you'd been away." */
    note: 'Timer stopped at {{time}}: you’d been away.',
    dismiss: 'Dismiss',
  },
  /** The note after a sitting in the reader (REC-1): "Saved to today: Al-Mulk, ayahs 1–26, 41 min · Undo · View". */
  sittingSaved: {
    view: 'View',
    /** Said by VoiceOver as the note appears ({{note}}: "Saved to today: Al-Mulk, ayahs 1–26, 41 min"). */
    announce: '{{note}}. Undo and View are at the bottom of the screen.',
    deleted: 'Sitting deleted',
    deletedWithRecording: 'Sitting and its recording deleted',
    recordingStaysTitle: 'The sitting is deleted',
    recordingStays: 'Part of its recording is backed up already, so it stays. You can delete it from its day in Activity.',
    undoFailed: "Couldn't undo",
    undoRetry: 'Please try again from its day in Activity.',
  },
  card: { close: 'Close timer', closeHint: 'Closes the timer' },
  chip: {
    running: 'Timer running, {{clock}}. Open timer controls',
    paused: 'Timer paused, {{clock}}. Open timer controls',
    open: 'Open timer',
  },
  /** The clock on the page with Testing's One clock (SESS-16): the time counted by itself, a tap to pause. VoiceOver. */
  clock: {
    running: 'Your time, {{clock}}, counting. Double-tap to pause',
    paused: 'Your time, {{clock}}, paused. Double-tap to go on',
  },
  /** A timer's length: "45 min", "1 h", "1 h 30 min". */
  length: { minutes: '{{m}} min', hours: '{{h}} h', hoursMinutes: '{{h}} h {{m}} min' },
  discard: { title: 'Discard this session?', body: "The time won't be logged.", keepGoing: 'Keep going', discard: 'Discard' },
  caption: {
    paused: 'Paused',
    /** Counting down: "remaining of 30 min"; up: "of 30 min". */
    remainingOf: 'remaining of {{length}}',
    of: 'of {{length}}',
    revised: 'Revised: {{what}}',
    opened: 'Opened: {{what}}',
    savedWhenEnded: 'Saved to Activity when you end it',
    runsUntilEnded: 'Runs until you end it',
    range: '{{min}} to {{max}} minutes',
    typeMinutes: 'Type the minutes',
    endsAndSaves: 'Ends by itself and is saved',
  },
  stopwatch: 'Stopwatch',
  timer: 'Timer',
  minutes: 'Minutes',
  /** VoiceOver's hint for the minutes field: "1 to 480". */
  minutesRange: '{{min}} to {{max}}',
  min: 'min',
  set: 'Set',
  setLength: 'Set the length',
  typeLength: '{{length}}. Type the length',
  shorter: 'Shorter',
  longer: 'Longer',
  down: 'Down',
  up: 'Up',
  discardTimer: 'Discard timer',
  pause: 'Pause',
  resume: 'Resume',
  pauseTimer: 'Pause timer',
  resumeTimer: 'Resume timer',
  end: 'End',
  stopAndSave: 'Stop and save timer',
  /** Under the timer's buttons while a recording runs (one clock on screen, Revisely Dev): what End does to it. */
  endsRecording: 'Ending the timer stops your recording too.',
  keepsRecording: 'Ending the timer leaves your recording going.',
  start: 'Start',
  startTimer: 'Start timer',
  openQuran: 'Open the Quran',
} as const;
