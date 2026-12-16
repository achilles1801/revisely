// The beginner path (PATH-1, BEGIN-*; Revisely Dev): setup's third answer, the beginner's own setup screen, Home's
// beginner lines and Your surahs. A surah is named with {{surah}} so it follows the app's language (NAME-1).
export const beginner = {
  /** Setup's first question, the third answer (PATH-1). */
  journey: {
    title: 'None yet, or a few surahs',
    detail: 'Start with the short surahs you pray with',
  },
  /** The beginner's second question (BEGIN-1), and the classic picker it opens (BEGIN-9). */
  surahs: {
    title: 'Which surahs do you know?',
    subtitle: 'Tick the ones you can recite. Most people start with these.',
    ayahs_one: '{{count}} ayah',
    ayahs_other: '{{count}} ayahs',
    /** A surah partly chosen (a juz's part of it): "40 of 286 ayahs". */
    someAyahs_one: '{{n}} of {{count}} ayah',
    someAyahs_other: '{{n}} of {{count}} ayahs',
    /** A row's VoiceOver name: "Al-Fatihah, 7 ayahs". */
    rowLabel: '{{surah}}, {{ayahs}}',
    chosen_one: '{{count}} surah chosen',
    chosen_other: '{{count}} surahs chosen',
    /** What was chosen beyond the eleven (in the classic picker). */
    also: 'Also chosen',
    /** The button with nothing ticked: it goes on all the same. */
    noneYet: 'I don’t know any yet',
    /** Under the list with nothing chosen: "Know another surah? Choose from all 114". */
    moreLead: 'Know another surah?',
    more: 'Choose from all {{n}}',
    /** After "3 surahs chosen ·". */
    another: 'Choose another',
    /** The classic picker's title. */
    allTitle: 'All {{n}} surahs',
  },
  /** A beginner's Home (BEGIN-2, BEGIN-3). */
  home: {
    startTitle: 'Start with {{surah}}',
    startBrief: 'Listen to it ayah by ayah, with its meaning. Mark it once you know it.',
    startCta: 'Learn {{surah}}',
    markLead: 'Know some surahs already?',
    mark: 'Mark them',
    /** After where today goes: "then An-Nas to Al-Kafirun · about 4 min". */
    minutes_one: 'about {{count}} min',
    minutes_other: 'about {{count}} min',
    addLead: 'Learned another surah?',
    add: 'Add it',
  },
  /** Your surahs, from a beginner's Home (BEGIN-5). */
  yours: {
    title: 'Your surahs',
    subtitle: 'Tick the ones you can recite from memory.',
    /** A surah already memorized, read out on its row. */
    known: 'Memorized',
    save_one: 'Save {{count}} surah',
    save_other: 'Save {{count}} surahs',
    saveFailed: 'Couldn’t save',
  },
  /** Learn next on a beginner's Home (BEGIN-6), Learn and Learned (BEGIN-7, BEGIN-8). */
  learn: {
    next: 'Learn next',
    /** Under the surah's name on Home: "Learn next · 3 ayahs". */
    nextMeta: 'Learn next · {{ayahs}}',
    cta: 'Learn',
    nextLabel: 'Learn next: {{surah}}, {{ayahs}}',
    /** How far along the path: "7 of 38 learned". */
    learned_one: '{{count}} of {{total}} learned',
    learned_other: '{{count}} of {{total}} learned',
    ayahOf: 'Ayah {{n}} of {{total}}',
    listen: 'Listen',
    repeat: 'Repeat',
    recall: 'Without looking',
    listenHint: 'Hear it three times, slowly.',
    repeatHint: 'Say it after the reciter: a pause follows each time.',
    recallHint: 'Recite it from memory, then check.',
    show: 'Show the ayah',
    play: 'Play',
    pause: 'Pause',
    previous: 'Previous ayah',
    nextAyah: 'Next ayah',
    /** Under the player: "Al-Husary · Mu'allim, slowly, three times each". */
    voice: '{{voice}}, slowly, three times each',
    /** Under the ayah while its meaning loads, and offline before its surah is on the phone (BEGIN-7). */
    meaningLoading: 'Loading its meaning…',
    meaningOffline: 'Its meaning shows once you’re online.',
    recite: 'I can recite it',
    loadFailed: 'Couldn’t load the ayahs.',
    learnedTitle: '{{surah}} is memorized',
    learnedBody_one: 'It’s part of your revision now. You know {{count}} surah.',
    learnedBody_other: 'It’s part of your revision now. You know {{count}} surahs.',
    nextOnPath: 'Next on your path',
    allDone: 'That’s every surah on the path. Keep revising them.',
    /** The path done and Home switched to today's (BEGIN-10): {{setting}} is setting.title. */
    allDoneHome: 'That’s every surah on the path. Home now shows just your revision. To change that, turn on “{{setting}}” in Settings → Revision.',
    done: 'Done',
    saveFailed: 'Couldn’t save',
  },
  /**
   * Settings → Revision, for accounts that started on the beginner path only (BEGIN-11). Its name is title alone (Majd,
   * Nov 29 2026: "i think learn new surahs is closest to what it actually does"): the other strings take it as
   * {{setting}}. "Beginner" is never shown.
   */
  setting: {
    title: 'Learn new surahs',
    line: 'Home suggests the next short surah to learn, with each ayah’s meaning.',
    /** Under it once every surah on the path is memorized (BEGIN-10). */
    lineDone: 'You’ve learned every surah on the path. Turned on, Home also shows how long today takes, and the meaning of today’s ayah when it’s on this phone.',
    /** Under it while off, with as much memorized outside the path as it holds (BEGIN-10). */
    lineEnough: 'You already know as much as all the short surahs together. Turned on, Home suggests the next one to learn, with each ayah’s meaning.',
    offTitle: 'Turn off “{{setting}}”?',
    offBody: 'Home will show just your revision. Your surahs, plan and history stay as they are. You can turn it back on here, in Settings → Revision.',
    off: 'Turn off',
    saveFailed: 'Couldn’t change it',
  },
  /** Today's ayah on a beginner's Home, with its meaning (BEGIN-4). */
  ayah: {
    /** "Saheeh International, issued by Noor International Center · v1.1.2 · QuranEnc.com" (TRANS-2). */
    credit: '{{credit}} · {{source}}',
  },
} as const;
