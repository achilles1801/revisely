/**
 * Capture only (capture/ads-b, never merged): the made-up accounts behind the batch-2 app ads, letter B. Nobody real.
 *
 * Run by .maestro/scripts/capture-seeder.sh when a flow asks with a kind (ads-seed.js), against the emulators only, with
 * the seed's "now" set to the flow's clock (CAPTURE_NOW, capture-clock.js). From seed-screenshots.js: its days, its zone
 * and the documents it writes.
 *
 *   ADS_KIND=ramadan  "Maryam". Ya-Sin to An-Nas memorized (pages 440-604: 165 pages). 10 pages a day in page order, the
 *                     plan starting today: today starts at Ya-Sin, and Edit schedule reads "Every page comes round every
 *                     17 days" (12 a day: 14 days). A thin, uneven history.
 *   ADS_KIND=today    "Yusuf". All 604 pages, 20 pages a day; today starts at Yusuf (pages 235-254). Revised every day
 *                     for 23 days.
 *   ADS_KIND=months   "Hamza". Juz 1-3, 18 and 28-30, a juz a day (a 7-day cycle); today is Juz 30. Every day revised
 *                     except Juz 18's, skipped thirteen weeks running: Juz 18 was last revised 94 days ago.
 */

const admin = require('firebase-admin');

const EMAIL = process.env.SCREENSHOT_EMAIL;
const TZ = process.env.SCREENSHOT_TZ || 'America/Chicago';
const KIND = process.env.ADS_KIND;
if (!EMAIL || !KIND) {
  console.error('ERROR: Set SCREENSHOT_EMAIL and ADS_KIND (ramadan, today or months).');
  process.exit(1);
}
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error('ERROR: The emulators only: this never writes to a real project.');
  process.exit(1);
}

admin.initializeApp();
const db = admin.firestore();
const auth = admin.auth();
const Timestamp = admin.firestore.Timestamp;

// ── Days and times in the simulator's zone (as seed-screenshots.js) ─────────
function partsIn(ms) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  return Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
}
const TODAY = (() => {
  const p = partsIn(Date.now());
  return `${p.year}-${p.month}-${p.day}`;
})();
/** The day `n` days before today (YYYY-MM-DD). */
function day(n) {
  const [y, m, d] = TODAY.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
}
/** `hour`:`minute` on `dayId` in TZ, as epoch ms. */
function local(dayId, hour, minute = 0) {
  const [y, m, d] = dayId.split('-').map(Number);
  let guess = Date.UTC(y, m - 1, d, hour, minute);
  for (let i = 0; i < 3; i++) {
    const p = partsIn(guess);
    const seen = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
    guess += Date.UTC(y, m - 1, d, hour, minute) - seen;
  }
  return guess;
}
const ts = (ms) => Timestamp.fromMillis(ms);
function range(a, b) {
  const out = [];
  for (let p = a; p <= b; p++) out.push(p);
  return out;
}
const STARTS = [1, 22, 42, 62, 82, 102, 122, 142, 162, 182, 202, 222, 242, 262, 282, 302, 322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582];
const JUZ = {};
for (let j = 1; j <= 30; j++) JUZ[j] = range(STARTS[j - 1], j === 30 ? 604 : STARTS[j] - 1);

// ── The accounts ────────────────────────────────────────────────────────────
// Each: its name, its memorized pages in order, the schedule's fields, and its history: days ago -> the pages that day held
// and those revised (a day left out had no session).
const KINDS = {
  ramadan() {
    const memorized = range(440, 604);
    const history = new Map();
    // Ten pages a sitting, going round: every third evening in the autumn, then a dozen evenings in seven weeks. Someone
    // who meant to do more.
    [110, 107, 104, 101, 98, 95, 92, 89, 86, 83, 80, 77, 74, 71, 68, 65, 62, 47, 41, 34, 33, 26, 20, 19, 13, 12, 9, 5, 4].forEach((n, i) => {
      const pages = range(0, 9).map((k) => memorized[(i * 10 + k) % memorized.length]);
      history.set(n, { assigned: pages, revised: pages });
    });
    return {
      name: 'Maryam', memorized, history, hour: 21,
      user: { dailyPageCapacity: 10, scheduleMode: 'pages', dailyJuzCount: 1, scheduleShiftPages: 0, anchorDaysAgo: 0 },
    };
  },
  today() {
    const memorized = range(1, 604);
    const PER = 20;
    const ANCHOR = 30;
    // The plan's offset today is (days since the anchor x pages a day - shift) mod 604 (buildDefaultPlanDays): 234, page 235,
    // where Yusuf begins at the top of its page; tomorrow begins at Ibrahim's first page (255).
    const SHIFT = 366;
    const on = (n) => {
      const o = ((((ANCHOR - n) * PER - SHIFT) % 604) + 604) % 604;
      return range(0, PER - 1).map((k) => memorized[(o + k) % 604]);
    };
    const history = new Map();
    for (let n = 70; n >= 1; n--) {
      if ([24, 45, 52, 59].includes(n)) continue;
      const pages = on(n);
      history.set(n, { assigned: pages, revised: pages });
    }
    return {
      name: 'Yusuf', memorized, history, hour: 5,
      user: { dailyPageCapacity: PER, scheduleMode: 'pages', dailyJuzCount: 1, scheduleShiftPages: SHIFT, anchorDaysAgo: ANCHOR },
    };
  },
  months() {
    const CYCLE = [1, 2, 3, 18, 28, 29, 30];
    const memorized = CYCLE.flatMap((j) => JUZ[j]);
    const DAYS = 150;
    // Juz mode cycles the memorized juz by days since the anchor (as seed-screenshots.js): put Juz 30 on today.
    const ANCHOR = CYCLE.length * Math.ceil((DAYS + 1) / CYCLE.length) + CYCLE.indexOf(30);
    const juzOn = (n) => CYCLE[(((ANCHOR - n) % CYCLE.length) + CYCLE.length) % CYCLE.length];
    const history = new Map();
    for (let n = DAYS; n >= 1; n--) {
      const j = juzOn(n);
      if (j === 18 && n < 94) continue; // its day skipped, thirteen weeks running: last revised 94 days ago
      if (n === 117 || n === 131) continue;
      history.set(n, { assigned: JUZ[j], revised: JUZ[j] });
    }
    return {
      name: 'Hamza', memorized, history, hour: 21,
      user: { dailyPageCapacity: 20, scheduleMode: 'juz', dailyJuzCount: 1, scheduleShiftPages: 0, anchorDaysAgo: ANCHOR },
    };
  },
};

async function main() {
  if (!KINDS[KIND]) throw new Error(`No such kind: ${KIND}`);
  const kind = KINDS[KIND]();
  const uid = (await auth.getUserByEmail(EMAIL)).uid;
  const userRef = db.doc(`users/${uid}`);
  for (const s of ['sessions', 'revisions', 'memorizations', 'reads', 'readingSessions', 'journal', 'revoChats', 'revoMemory']) {
    await db.recursiveDelete(userRef.collection(s));
  }

  const memorizedSet = new Set(kind.memorized);
  const writes = [];
  const lastRevised = new Map();
  const revisedCount = new Map();
  let sessions = 0;
  let pagesRevisedAll = 0;
  const days = [...kind.history.keys()].sort((a, b) => b - a); // oldest first
  for (const n of days) {
    const { assigned, revised } = kind.history.get(n);
    const id = day(n);
    const start = local(id, kind.hour, 10 + ((n * 7) % 40));
    const minutes = Math.round(revised.length * (1.5 + ((n * 7) % 6) / 10));
    const end = start + minutes * 60000;
    for (const p of revised) {
      lastRevised.set(p, end);
      revisedCount.set(p, (revisedCount.get(p) || 0) + 1);
    }
    writes.push([`users/${uid}/revisions/${id}`, {
      id, uid, day: id, occurredAt: start, countsFor: id, source: 'session',
      pages: revised, skipped: [], assigned, minutes, recordings: [],
    }]);
    writes.push([`users/${uid}/sessions/${id}`, {
      id, date: id, state: 'completed', createdAt: ts(start), updatedAt: ts(end), completedAt: ts(end),
      durationMinutes: minutes, assignedPages: assigned, totalAssignedPages: assigned.length,
      pagesRevised: revised, pagesSkipped: [], weaknessUpdates: [],
      completionPercentage: Math.round((revised.length / assigned.length) * 100),
    }]);
    sessions++;
    pagesRevisedAll += revised.length;
  }
  let streak = 0;
  for (let n = 1; kind.history.has(n); n++) streak++;
  const lastDay = days.length ? day(days[days.length - 1]) : null;

  for (let p = 1; p <= 604; p++) {
    const isMem = memorizedSet.has(p);
    const last = lastRevised.get(p);
    writes.push([`users/${uid}/pages/${p}`, {
      pageNumber: p,
      status: isMem ? 'memorized' : 'not_memorized',
      dateMemorized: isMem ? ts(local(day(420 + (p % 300)), 12, 0)) : null,
      lastRevisedAt: last ? ts(last) : null,
      weaknessRating: 4,
      totalRevisionCount: (revisedCount.get(p) || 0) + (isMem ? 6 + (p % 7) : 0),
      skipCount: 0,
      updatedAt: ts(Date.now()),
    }]);
  }

  // Firestore takes 500 writes a batch.
  for (let i = 0; i < writes.length; i += 400) {
    const batch = db.batch();
    for (const [path, data] of writes.slice(i, i + 400)) batch.set(db.doc(path), data);
    await batch.commit();
  }

  const u = kind.user;
  await userRef.set({
    uid,
    displayName: kind.name,
    accent: 'indigo',
    recordingBackup: false,
    email: EMAIL,
    photoURL: null,
    createdAt: ts(local(day(700), 12, 0)),
    updatedAt: ts(Date.now()),
    lastActiveAt: ts(Date.now()),
    dailyPageCapacity: u.dailyPageCapacity,
    scheduleMode: u.scheduleMode,
    dailyJuzCount: u.dailyJuzCount,
    smartTrackingEnabled: false,
    hasSeenSmartTrackingPreview: true,
    theme: 'system',
    notifications: { enabled: true, reminderTime: '08:00' },
    currentKhatamPage: 1,
    customPlan: null,
    carryOver: null,
    scheduleShiftPages: u.scheduleShiftPages,
    streak,
    lastRevisionDate: lastDay,
    totalMemorizedPages: kind.memorized.length,
    totalLearningPages: 0,
    totalSessionsCompleted: sessions,
    totalPagesRevisedAllTime: pagesRevisedAll,
    onboardingComplete: true,
    whatsNewSeen: 'all', // never the What's new walkthrough (src/lib/help/whatsNew.ts SEEN_ALL)
    memorizedSurahs: [],
    fajrBoundaryEnabled: false,
    // The simulator's place (simctl location, Chicago): the prayer times name it.
    locationCoords: { latitude: 41.8781, longitude: -87.6298 },
    scheduleAnchorDate: new Date(local(day(u.anchorDaysAgo), 12, 0)).toISOString(),
  }, { merge: true });

  console.log(`✓ ${KIND}: ${kind.name}, ${kind.memorized.length} pages memorized, ${sessions} revision days (streak ${streak}), today ${TODAY} in ${TZ}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
