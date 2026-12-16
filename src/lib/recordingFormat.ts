import { t } from '../i18n';
import { formatNumeral } from '../i18n';
import { describePassage } from './passages';
import type { PageMark } from './recordings';
// Display helpers for recordings (kept free of native imports for tests).

/** A page on screen less than this in one go was turned past, not read: no chip, and not in the name (REC-4). */
export const GLANCE_MS = 5_000;

/** A page a recording was on, and where its chip plays from. */
export interface RecordingPage {
  page: number;
  /** Milliseconds into the recording: the start of its longest time on screen in one go. */
  atMs: number;
}

/**
 * The pages a recording was on (REC-4), one each however often it went back to them, in page order. Each plays from its
 * longest time on screen in one go (the earlier of two as long), where it was read rather than looked back at. A page
 * never on screen GLANCE_MS in one go was turned past and is left out, unless that would leave none.
 */
export function recordingPages(marks: readonly PageMark[], durationMs: number): RecordingPage[] {
  const inTime = [...marks].sort((a, b) => a.atMs - b.atMs);
  const longest = new Map<number, { atMs: number; ms: number }>();
  inTime.forEach((m, i) => {
    const end = i + 1 < inTime.length ? inTime[i + 1].atMs : Math.max(durationMs, m.atMs);
    const ms = end - m.atMs;
    const had = longest.get(m.page);
    if (!had || ms > had.ms) longest.set(m.page, { atMs: m.atMs, ms });
  });
  const all = [...longest].map(([page, { atMs, ms }]) => ({ page, atMs, ms }));
  const read = all.filter((p) => p.ms >= GLANCE_MS);
  return (read.length > 0 ? read : all).sort((a, b) => a.page - b.page).map(({ page, atMs }) => ({ page, atMs }));
}

/**
 * The place a recording covers, in one line (REC-4): its pages (recordingPages), named as the app names pages, page first
 * ("Yusuf, 3rd to 12th page"). '' when it has no pages.
 */
export function recordingPlace(pages: readonly RecordingPage[]): string {
  return describePassage(pages.map((p) => p.page));
}

/** 0:07, 1:23, 1:02:05 */
export function formatRecordingTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** 0.4 MB, 12 MB, 1.2 GB */
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return t('common.megabytes', { n: formatNumeral(Math.max(0.1, bytes / (1024 * 1024)).toFixed(1)) });
  if (bytes < 1024 * 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return t('common.megabytes', { n: mb < 10 ? formatNumeral(mb.toFixed(1)) : Math.round(mb) });
  }
  return t('common.gigabytes', { n: formatNumeral((bytes / (1024 * 1024 * 1024)).toFixed(1)) });
}
