// components/home and its feed: Home's Today post, Jump to, the Al-Kahf post and session rows.
export const home = {
  today: {
    memorized: '{{percent}} of the Quran memorized',
    streak: 'Today · {{days}}-day streak',
    /** The streak's sheet (HOME-18, Revisely Dev): the streak, then this month's days revised in one line. */
    streakSheet: {
      days_one: '{{n}}-day streak',
      days_other: '{{n}}-day streak',
      month_one: '{{n}} of {{of}} day revised this month',
      month_other: '{{n}} of {{of}} days revised this month',
      /** VoiceOver: the streak opens its sheet. */
      open: 'Your streak and this month',
    },
    /** After where today starts (HOME-3): opens Jump to. */
    change: 'Change',
    /** Home's picture (ACCOUNT-7): opens Account. */
    openAccount: 'Your account',
    adding: 'Adding…',
    addToToday: 'Add to today',
    /** VoiceOver: the catch-up line, then the button. */
    addToTodayLabel: '{{line}}. Add to today',
    editMemorizedLabel: '{{line}}. Edit memorized pages',
    changeHint: 'Opens Jump to, to start today somewhere else',
    /** Home's ring (HOME-10, Revisely Dev): under today's page count, inside the ring. */
    ringToday_one: 'page today',
    ringToday_other: 'pages today',
    /** Under the pages revised so far: "of 20 pages". */
    ringOf_one: 'of {{count}} page',
    ringOf_other: 'of {{count}} pages',
    /** Inside the ring on a rest day, and with nothing memorized yet. */
    ringRest: 'Rest',
    /** The ring is the button (HOME-15): "Today ›" in it, and what VoiceOver hears of it. */
    ringOpens: 'Today',
    ringLabel: 'Today: {{what}}',
    ringHint: 'Opens today',
    sheetTitle: 'Today',
    ringStart: 'Start here',
    /** Under the ring once today is done. */
    ringDone: 'Done for today',
  },
  /** Memorizing on Home's ring (HOME-11, Revisely Dev), with a goal. */
  memorizing: {
    memorize: 'Memorize',
    pickUp: 'Pick up',
    timeline: 'Timeline',
    /** Under Memorize with Your surahs and none chosen (SEAL-9, Revisely Dev). */
    chooseSurah: 'Choose a surah',
    leftOff: 'Where you left off',
    rest: 'Rest day for memorizing',
    /** "Half a page today", nothing marked yet. */
    goal: '{{amount}} today',
    /** The same in Home's memorizing card (HOME-16), where nothing else says it is the goal. */
    goalToday: 'Today’s goal: {{amount}}',
    /** The memorizing card's name with no surah chosen (HOME-16). */
    cardTitle: 'Memorizing',
    /** A session today, nothing marked (MEM-19). */
    worked: 'Worked on today, nothing marked yet',
    done: '{{amount}} today, done',
    over: '{{amount}} today, goal {{goal}}',
    part: '{{percent}} of today’s goal',
    ayahsOf_one: '{{done}} of {{n}} ayah today',
    ayahsOf_other: '{{done}} of {{n}} ayahs today',
    /** With a goal of minutes, what was marked, before the minutes ("1 ayah memorized · 0 of 20 minutes today"). */
    marked: '{{amount}} memorized',
    minutesOf_one: '{{done}} of {{n}} minute today',
    minutesOf_other: '{{done}} of {{n}} minutes today',
    /** On a break (MEM-18), and the button that ends it. */
    onBreak: 'On a break',
    imBack: 'I’m back',
    /** The streak after today's words: "Half a page today · 8 days in a row". With a no-break space: a line breaks before the dot. */
    withStreak: '{{said}} ·\u00a0{{streak}}',
    inARow_one: '{{n}} day',
    inARow_other: '{{n}} days in a row',
    streakWaits_one: '{{n}} day, waiting for today',
    streakWaits_other: '{{n}} days, waiting for today',
    streakKept_one: '{{n}} day kept',
    streakKept_other: '{{n}} days kept',
    spoken: 'Memorizing: {{place}}. {{status}}',
    /** × beside "Set a memorizing goal" (HOME-12), for VoiceOver, and what it says once tapped. */
    dismiss: 'Take “Set a memorizing goal” off Home',
    dismissed: 'Still in Activity, under Memorization',
    /** Muslim 783 (HOME-14): Majd's words, as they gave them. Not to be edited, reworded or translated again. */
    hadith: 'The acts most pleasing to Allah are those which are done continuously, even if they are small.',
    hadithRef: 'Sahih Muslim 783',
  },
  jump: {
    title: 'Jump to',
    body: 'Today starts here and the days after follow on. Your plan stays the same.',
    /** With a no-break space, so the number stays with "Juz". */
    juz: 'Juz\u00a0{{n}}',
    juzRange: 'Juz\u00a0{{from}}–{{to}}',
    /** After a juz that's only partly in the schedule: " · 8 of 20 pages". */
    part: ' · {{have}} of {{size}} pages',
    todayStartsHere: 'today starts here',
    /** A row's VoiceOver name: "Juz 12. Al-Baqarah 142 to …", then ". Today starts here" if it is. */
    rowLabel: '{{label}}. {{meta}}',
    rowLabelToday: '{{label}}. {{meta}}. Today starts here',
    pageToday: '{{where}} · today starts here',
    start: 'Start today at {{target}}',
    choose: 'Choose where to start',
  },
  kahf: {
    friday: 'Friday',
    options: 'Al-Kahf options',
    open: 'Open',
    openLabel: 'Open Surah Al-Kahf',
    read: 'Read',
    readLabel: 'Read Surah Al-Kahf',
    markRead: 'Mark as read',
    markReadLabel: 'Mark Surah Al-Kahf as read',
    /** Read inside the Islamic Friday (Thursday's maghrib to Friday's), Thursday evening included. */
    doneFriday: 'Done for this Friday.',
    itsFriday: "It's Friday. Read Surah Al-Kahf.",
    /** Thursday evening: the Islamic Friday begins at Thursday's maghrib. */
    fridayBegan: 'Friday began at maghrib. Read Surah Al-Kahf.',
    /** Its pages: "pages 293–304". */
    range: 'pages {{from}}–{{to}}',
    saved: 'Saved as a reading session, {{range}}.',
    whole: 'The whole surah, {{range}}.',
    notToday: 'Not today',
    howLong: 'How long did it take?',
    savedOf: 'Saved as a reading session of Al-Kahf ({{range}}).',
    minutes: '{{m}} minutes',
    usual: 'Usual',
  },
  session: {
    deleteTitle: 'Delete this session?',
    deleteBody: 'This cannot be undone.',
    menuTitle: 'Session',
    edit: 'Edit session',
    delete: 'Delete session',
  },
  /** Today's ayah at the foot of Home (HOME-7). */
  ayah: {
    /** Where it is, under the Arabic: "Al-Qamar 54:17". */
    place: '{{surah}} {{sura}}:{{ayah}}',
    label: 'Today’s ayah, {{place}}',
    hint: 'Opens its page in the mushaf, with the ayah highlighted',
  },
  /** screens/main/DashboardScreen: Home itself. */
  screen: {
    loadFailed: "Couldn't load your data",
    saveFailed: "Couldn't save",
    carryFailed: "Couldn't update today's session",
    jumpRefused: "Couldn't start there",
    jumpRefusedBody: "That part isn't in your schedule.",
    /** After Jump to: "Today now starts at Al-Mulk". */
    todayStartsAt: 'Today now starts at {{where}}',
    nextStartsAt: 'Your next revision starts at {{where}}',
    jumpFailed: "Couldn't update your schedule",
    undoFailed: "Couldn't undo",
    /** The Activity tab's name for VoiceOver (TAB-2). */
    activityTab: 'Activity',
    settings: 'Open settings',
    recent: 'Recent sessions',
    noSessions: 'No sessions yet. Start your first revision above.',
  },
} as const;
