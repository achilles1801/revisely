// Every word of the Qur'an: its text and where it sits on the mushaf pages.
//
// src/data/quranWords.dat (JSON) was built by scripts/build-quran-words.py
// (feature/mistake-detection) from quran.com's word text and the glyph bounds of
// the page images (the same source as ayahBounds.json). Its word boxes (x0, x1) are
// fitted to the page images the app shows by scripts/check-word-boxes.py, to a
// tenth of a unit: the glyph data's sat 2 to 12 units off the words' ink, and a
// hidden page's covers cut the end of a word recited (Majd, Nov 21 2026). Run it
// again after rebuilding the file, and scripts/check-quran-words.py first: it puts in the three words quran.com's text
// spells another way than the page, and compares every word with a second text (WORD-1). It is an asset rather than part of the JavaScript bundle,
// so an update that doesn't change it doesn't download its 3 MB again; it is read
// once, the first time recitation checking needs it.
//
// Words are numbered 0..77428 in mushaf order. Pages run in the same order, so a
// page's words are one contiguous range.

import { looseWord, normalizeWord } from './arabic';
import { setHiddenInk, type HiddenInkData } from './hiddenInk';
import { getSurahDisplay } from '../quranData';
import type { Rect } from '../ayahBounds';

export interface QuranWordsData {
  v: number;
  /** Words in each verse, in mushaf order (6236). */
  counts: number[];
  /** Each verse's words in Uthmani script, separated by spaces. */
  uthmani: string[];
  /** Each verse's words in standard spelling, no diacritics. */
  imlaei: string[];
  /** page, line, x0, x1 of every word (1024-wide page space; x to a tenth, fitted to the images). */
  boxes: number[];
  /** Per page: line, y0, y1, ... */
  lines: Record<string, number[]>;
}

export interface WordRef {
  sura: number;
  ayah: number;
  /** 1-based position in its verse. */
  position: number;
  page: number;
}

/** Words of a verse may contain a no-break space (يا أيها is one word on the page). */
const WORD_SPACE = ' ';

export class QuranWords {
  readonly count: number;
  private readonly sura: Uint8Array;
  private readonly ayah: Uint16Array;
  private readonly position: Uint16Array;
  private readonly page: Uint16Array;
  private readonly line: Uint8Array;
  private readonly x0: Float32Array;
  private readonly x1: Float32Array;
  /** First word of each verse, by verse number in mushaf order (0-based). */
  private readonly verseStart: Int32Array;
  /** verseIndexOf[sura] = index of its first verse. */
  private readonly suraVerse: Int32Array;
  /** First word of each page; pageStart[605] = count. */
  private readonly pageStart: Int32Array;
  private readonly lineBands: Map<number, Map<number, [number, number]>>;
  private readonly uthmaniWords: string[];
  /** Standard spelling, normalised (the main way a word is recognised). */
  private readonly keyList: string[];
  /** The Uthmani spelling, normalised, where it differs (الصلوة / الصلاة). */
  private readonly altKeyList: (string | null)[];
  /** The parts of a word written with a space (يا أيها), normalised. */
  private readonly partList: (string[] | null)[];
  /** Without hamzas (looseWord), to accept يأوده for يئوده. */
  private readonly looseList: string[];

  constructor(data: QuranWordsData) {
    const total = data.counts.reduce((a, b) => a + b, 0);
    this.count = total;
    this.sura = new Uint8Array(total);
    this.ayah = new Uint16Array(total);
    this.position = new Uint16Array(total);
    this.page = new Uint16Array(total);
    this.line = new Uint8Array(total);
    this.x0 = new Float32Array(total);
    this.x1 = new Float32Array(total);
    this.verseStart = new Int32Array(data.counts.length + 1);
    this.suraVerse = new Int32Array(116);
    this.pageStart = new Int32Array(606).fill(-1);
    this.uthmaniWords = new Array(total);
    this.keyList = new Array(total);
    this.altKeyList = new Array(total);
    this.partList = new Array(total);
    this.looseList = new Array(total);

    let w = 0;
    let sura = 1;
    let ayah = 0;
    for (let v = 0; v < data.counts.length; v++) {
      // Verse numbering restarts with each surah; counts run through the mushaf.
      ayah += 1;
      if (v > 0 && ayah > (getSurahDisplay(sura)?.ayahCount ?? 0)) {
        sura += 1;
        ayah = 1;
      }
      if (ayah === 1) this.suraVerse[sura] = v;
      this.verseStart[v] = w;
      const u = data.uthmani[v].split(' ');
      const s = data.imlaei[v].split(' ');
      for (let p = 0; p < data.counts[v]; p++, w++) {
        this.sura[w] = sura;
        this.ayah[w] = ayah;
        this.position[w] = p + 1;
        const b = w * 4;
        this.page[w] = data.boxes[b];
        this.line[w] = data.boxes[b + 1];
        this.x0[w] = data.boxes[b + 2];
        this.x1[w] = data.boxes[b + 3];
        this.uthmaniWords[w] = (u[p] ?? '').replace(/ /g, ' ');
        const parts = (s[p] ?? '').split(WORD_SPACE).map(normalizeWord).filter(Boolean);
        const key = parts.join('');
        this.keyList[w] = key;
        this.partList[w] = parts.length > 1 ? parts : null;
        this.looseList[w] = looseWord((s[p] ?? '').replace(/\u00A0/g, ''));
        const alt = normalizeWord((u[p] ?? '').replace(/ /g, ''));
        this.altKeyList[w] = alt && alt !== key ? alt : null;
      }
    }
    this.verseStart[data.counts.length] = w;
    this.suraVerse[115] = data.counts.length;

    for (let i = total - 1; i >= 0; i--) this.pageStart[this.page[i]] = i;
    this.pageStart[605] = total;
    for (let p = 604; p >= 1; p--) if (this.pageStart[p] < 0) this.pageStart[p] = this.pageStart[p + 1];

    this.lineBands = new Map();
    for (const [pageKey, flat] of Object.entries(data.lines)) {
      const m = new Map<number, [number, number]>();
      for (let i = 0; i + 2 < flat.length; i += 3) m.set(flat[i], [flat[i + 1], flat[i + 2]]);
      this.lineBands.set(Number(pageKey), m);
    }
  }

  ref(i: number): WordRef {
    return { sura: this.sura[i], ayah: this.ayah[i], position: this.position[i], page: this.page[i] };
  }

  pageOf(i: number): number {
    return this.page[i];
  }

  /** Ways the word may be heard, normalised: standard spelling first. */
  keys(i: number): string[] {
    const alt = this.altKeyList[i];
    return alt ? [this.keyList[i], alt] : [this.keyList[i]];
  }

  /** The word without hamzas (see looseWord). */
  looseKey(i: number): string {
    return this.looseList[i];
  }

  /** A word written with a space, as its normalised parts (يا, ايها); else null. */
  parts(i: number): string[] | null {
    return this.partList[i];
  }

  /** The word as printed (Uthmani). */
  uthmani(i: number): string {
    return this.uthmaniWords[i];
  }

  /** The words of a page: [first, end). */
  pageRange(page: number): [number, number] {
    const p = Math.min(604, Math.max(1, page));
    return [this.pageStart[p], this.pageStart[p + 1]];
  }

  /** The words of a verse: [first, end). */
  /** The ayah's place in the mushaf, from 0. */
  verseIndex(sura: number, ayah: number): number {
    return this.suraVerse[sura] + ayah - 1;
  }

  verseRange(sura: number, ayah: number): [number, number] {
    const v = this.suraVerse[sura] + ayah - 1;
    return [this.verseStart[v], this.verseStart[v + 1]];
  }

  /** Index of the first word of a verse. */
  verseFirstWord(sura: number, ayah: number): number {
    return this.verseRange(sura, ayah)[0];
  }

  /** Whether two words are in the same verse. */
  sameVerse(a: number, b: number): boolean {
    return this.sura[a] === this.sura[b] && this.ayah[a] === this.ayah[b];
  }

  /** The line of its page the word is on (1-15). */
  lineOf(i: number): number {
    return this.line[i];
  }

  /** A line's band on a page (top and bottom of its glyphs, 1024-wide space). */
  lineBand(page: number, line: number): [number, number] | null {
    return this.lineBands.get(page)?.get(line) ?? null;
  }

  /** The word's box on its page (1024-wide space), the full height of its line. */
  rect(i: number): Rect {
    const band = this.lineBands.get(this.page[i])?.get(this.line[i]) ?? [0, 0];
    return { x0: this.x0[i], y0: band[0], x1: this.x1[i], y1: band[1] };
  }

  /** The word under a point on a page, or null (margins, headers, verse markers). */
  wordAt(page: number, x: number, y: number): number | null {
    const [start, end] = this.pageRange(page);
    for (let i = start; i < end; i++) {
      const r = this.rect(i);
      if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return i;
    }
    return null;
  }
}

let loaded: QuranWords | null = null;
let loading: Promise<QuranWords> | null = null;

/** The word data, read from its asset the first time. */
export function loadQuranWords(): Promise<QuranWords> {
  if (loaded) return Promise.resolve(loaded);
  if (!loading) {
    // The hidden page's patches and notches (lib/recite/hiddenInk) with the words, so a page hidden is whole at once; a
    // page without them is still drawn (their boxes alone).
    loading = Promise.all([readAsset(), readHiddenInk().catch(() => null)])
      .then(([data, ink]) => {
        if (ink) setHiddenInk(ink);
        loaded = new QuranWords(data);
        return loaded;
      })
      .catch((err) => {
        loading = null;
        throw err;
      });
  }
  return loading;
}

/** The word data if it has been loaded, else null. */
/** An ayah's first words in the mushaf's script, up to four, once the word data has loaded (null until then). */
export function firstWordsOfAyah(sura: number, ayah: number, data: QuranWords | null = getQuranWords()): string | null {
  if (!data) return null;
  const [start, end] = data.verseRange(sura, ayah);
  const words: string[] = [];
  for (let w = start; w < Math.min(end, start + 4); w++) words.push(data.uthmani(w));
  return words.length > 0 ? words.join(' ') : null;
}

export function getQuranWords(): QuranWords | null {
  return loaded;
}

/** Tests: use this data instead of the asset. */
export function setQuranWordsForTests(data: QuranWordsData | null): void {
  loaded = data ? new QuranWords(data) : null;
  loading = null;
}

async function readAsset(): Promise<QuranWordsData> {
  // Required here so tests and screens that never check recitation don't load it.
  const { Asset } = require('expo-asset') as typeof import('expo-asset');
  const asset = Asset.fromModule(require('../../data/quranWords.dat'));
  if (!asset.localUri) await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  return JSON.parse(await readText(uri)) as QuranWordsData;
}

async function readHiddenInk(): Promise<HiddenInkData> {
  const { Asset } = require('expo-asset') as typeof import('expo-asset');
  const asset = Asset.fromModule(require('../../data/hiddenInk.dat'));
  if (!asset.localUri) await asset.downloadAsync();
  return JSON.parse(await readText(asset.localUri ?? asset.uri)) as HiddenInkData;
}

/**
 * A file's text. The JavaScript a binary was built with keeps its assets inside the app bundle, which
 * expo-file-system's File refuses to read ("Missing permission for uri"); an update's assets are in the app's own
 * folders, which it reads. The legacy API may read the bundle, so it is the fallback (seen in an E2E build, which only
 * ever runs its built-in JavaScript, Nov 14 2026).
 */
export async function readText(uri: string): Promise<string> {
  const { File } = require('expo-file-system') as typeof import('expo-file-system');
  try {
    return await new File(uri).text();
  } catch (err) {
    const legacy = require('expo-file-system/legacy') as typeof import('expo-file-system/legacy');
    try {
      return await legacy.readAsStringAsync(uri);
    } catch {
      throw err;
    }
  }
}
