// screens/read and components/search: the reader's header, the Read tab's surah list, search.
export const read = {
  reader: {
    /** Revo at the page's foot (Revisely Dev, REVO-45), for VoiceOver. */
    askRevo: 'Ask Revo about this page',
    /** Under the surah's name: "Page 12 · Juz 1 · Hizb 2". */
    subtitle: 'Page {{page}} · Juz {{juz}} · Hizb {{hizb}}',
    /** The memorizing page's, where Mark leaves no room for the hizb. */
    subtitleShort: 'Page {{page}} · Juz {{juz}}',
    tapHint: 'Tap the page for the controls',
  },
  search: {
    /** "Yunus, ayah 16": a no-break space keeps "ayah 16" together. */
    verseTitle: '{{surah}}, ayah {{ayah}}',
    pageShort: 'p. {{n}}',
    /** A result card's title (its space is an ordinary one, as it always was). */
    cardTitle: '{{surah}}, ayah {{ayah}}',
    surahMeta: 'Surah {{n}} · p. {{page}}',
    juz: 'Juz {{n}}',
    denied: 'Microphone access is off. Turn it on in Settings to search by voice.',
    listenFailed: 'Couldn’t listen. Try again.',
    loadFailed: 'Couldn’t load the Quran’s text. Try again later.',
    copied: 'Copied',
    title: 'Search',
    placeholder: 'Surah, 2:255, page 62, or words',
    label: 'Search the Quran',
    clear: 'Clear search',
    stopListening: 'Stop listening',
    voice: 'Search by voice',
    searching: 'Searching…',
    gettingReady: 'Getting ready…',
    listening: 'Listening… recite any words of an ayah',
    closest: 'Closest matches',
    firstShown_one: '{{count}} result, the first {{shown}} shown',
    firstShown_other: '{{count}} results, the first {{shown}} shown',
    results_one: '{{count}} result',
    results_other: '{{count}} results',
    nothing: 'Nothing found for “{{query}}”.',
    recent: 'Recent',
    clearRecent: 'Clear',
    again: 'Search again: {{query}}',
    voiceIntro: 'Recite a few words and Revisely finds the ayah.',
    /** A result's card. */
    openLabel: '{{title}}, page {{page}}. Open in the reader',
    translationFailed: 'Couldn’t load the translation.',
    share: 'Share {{title}}',
    copy: 'Copy {{title}}',
    open: 'Open in the reader',
  },
  index: {
    justNow: 'just now',
    secondsAgo_one: '{{count}} second ago',
    secondsAgo_other: '{{count}} seconds ago',
    minutesAgo_one: '{{count}} minute ago',
    minutesAgo_other: '{{count}} minutes ago',
    hoursAgo_one: '{{count}} hour ago',
    hoursAgo_other: '{{count}} hours ago',
    yesterday: 'yesterday',
    daysAgo_one: '{{count}} day ago',
    daysAgo_other: '{{count}} days ago',
    title: 'Surahs',
    recent: 'Recent pages',
    /** A juz's heading in the list: "Juz' 30". */
    juzSection: "Juz' {{n}}",
    makki: 'Makki',
    madani: 'Madani',
    recentLabel: '{{name}}, {{ayahs}}, page {{page}}, read {{when}}',
    recentLabelNoAyahs: '{{name}}, page {{page}}, read {{when}}',
    /** A surah's row: "Makki · 7 verses · page 1". */
    surahMeta_one: '{{place}} · {{count}} verse · page\u00A0{{page}}',
    surahMeta_other: '{{place}} · {{count}} verses · page\u00A0{{page}}',
    surahMetaNoVerses: '{{place}} · page\u00A0{{page}}',
  },
} as const;
