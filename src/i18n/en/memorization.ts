// components/memorization and components/MemorizationBrowser: picking memorized pages by surah, juz or hizb.
export const memorization = {
  useThesePages: 'Use these pages',
  /** components/MemorizationBrowser: memorized pages by surah, juz or hizb. */
  browser: {
    pagesInJuz_one: '{{count}} page in juz',
    pagesInJuz_other: '{{count}} pages in juz',
    pagesInHizb_one: '{{count}} page in hizb',
    pagesInHizb_other: '{{count}} pages in hizb',
    hizbN: 'Hizb {{n}}',
    modes: { surahs: 'Surahs', juz: 'Juz', hizb: 'Hizb' },
    doneMarking: 'Done marking',
    markPages: 'Mark memorized pages',
    /** A checkbox: "Al-Baqarah memorized". */
    checkLabel: '{{label}} memorized',
    memorized: 'memorized',
    percentMemorized: '{{percent}}% memorized',
    partly: 'partly memorized',
    notMemorized: 'not memorized',
    tapToMark: 'Tap a page to mark it memorized, or not',
    filled: 'Memorized pages are filled',
    page: 'Page {{page}}',
    pageOpened: 'Page {{page}}, in the entry you opened',
    pageState: 'Page {{page}}, {{state}}',
    pageOpenedState: 'Page {{page}}, in the entry you opened, {{state}}',
  },
  /** screens/main/MemorizedPagesScreen, components/memorization/MemorizedEditor (Revisely Dev, MEM-9): Settings' style. */
  editor: {
    title: 'Memorized pages',
    /** Beside the count: "17.2% of the Quran". */
    ofQuran: '{{percent}} of the Quran',
    showBy: 'Show by',
    /** A row's value when every page of it is memorized. */
    all: 'All',
    /** A surah partly memorized, marking by the ayah (MEM-13): "141 of 286 ayahs". */
    someAyahs_one: '{{n}} of {{count}} ayah',
    someAyahs_other: '{{n}} of {{count}} ayahs',
    opensHint: 'Opens its pages',
    footerJuz: 'Tap a circle to mark a whole juz. Open a juz for its surahs and pages.',
    footerHizb: 'Tap a circle to mark a whole hizb. Open a hizb for its surahs and pages.',
    footerSurahs: 'Tap a circle to mark a whole surah. Open a surah for its pages.',
    wholeJuz: 'Whole juz',
    wholeHizb: 'Whole hizb',
    wholeSurah: 'Whole surah',
    marksAll_one: 'Marks its {{count}} page',
    marksAll_other: 'Marks all {{count}} pages',
    /** A page cell, for VoiceOver: "Qaf, 1st page, memorized". */
    pageCell: '{{name}}, {{state}}',
    saveChanges_one: 'Save {{count}} change',
    saveChanges_other: 'Save {{count}} changes',
    /** Once saved, the screen staying open (MEM-9). */
    saved: 'Memorized pages saved',
  },
  /** screens/main/MemorizationScreen: the memorized pages, and editing them. */
  screen: {
    title: 'Memorization',
    edit: 'Edit memorized pages',
    whenTitle: 'When did you memorize these?',
    marked_one: '{{count}} page marked memorized.',
    marked_other: '{{count}} pages marked memorized.',
    before: "Before (don't log)",
    /** "305 of 604 pages". */
    pagesOf: '{{n}} of 604 pages',
    /** "10.5 of 30 juz · 23 of 114 surahs". */
    juzAndSurahs: '{{juz}} of 30 juz · {{surahs}} of 114 surahs',
    noChanges: 'No changes',
    saveCount: 'Save ({{n}})',
    confirmTitle_one: 'Save {{count}} change?',
    confirmTitle_other: 'Save {{count}} changes?',
    confirmBody: "Your revision schedule follows what's memorized.",
    discard: 'Discard changes',
    reviewTitle: 'Schedule needs review',
    reviewBody: "Your custom schedule doesn't adjust itself. Pages you un-memorized were taken out; new ones aren't scheduled until you add them.",
    review: 'Review schedule',
    later: 'Later',
  },
} as const;
