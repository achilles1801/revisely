// Arabic never clips (Majd, Nov 22 2026, on a mistake's card: "the two lines have the expected vs recited have their
// arabic cut off so for example u cant even see if theres a dumma or fatha on the top"). A Text draws only inside its own
// box, on iOS and Android, so its line must hold Amiri's ink (scripts/measure-amiri-ink.swift): with harakat up to 1.481×
// the font size above the baseline and 0.950× below (every word of the Qur'an), without them 1.001× and 0.651× (the
// surah names). arabicV2's old 1.6× line left 0.97× above on iOS (a fatha reaches 1.04×) and 0.56× below on Android.
import fs from 'fs';
import path from 'path';
import React from 'react';
import ts from 'typescript';
import { Dimensions } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  AMIRI_INK,
  AMIRI_LINE,
  AMIRI_NAME_INK,
  ARABIC_FULL_LINE,
  ARABIC_NAME_LINE,
  amiriRoom,
  arabicForV2,
  arabicFullV2,
  arabicV2,
  hasHarakat,
} from '../../theme/v2';
import { getAllSurahs } from '../../lib/quranData';
import { arabicLines, clippedArabic, harakatClip } from '../../../jest/arabicLines';
import { MarkBlock } from '../../components/reciteLive/MarkCard';
import { Phrase } from '../../components/reciteLive/MarkParts';
import { WordChip } from '../../components/reciteLive/WordChip';
import { ReciteCheckNotice } from '../../components/reciteCheck/ReciteCheckNotice';
import { SimilarPhrasesSheet } from '../../components/reciteLive/SimilarPhrasesSheet';
import { TakeSummarySheet } from '../../components/reciteLive/TakeSummarySheet';
import { BAR_ROOM, BAR_WORDS_LINE, BAR_WORDS_MAX_SCALE, barWords } from '../../components/reciteLive/BarWords';
import { CAPSULE_HEIGHT } from '../../components/reader/PlayerCapsule';
import type { Mark } from '../../lib/reciteLive/contract';

const mockPalette = require('../../theme/v2').paletteV2(false, 'indigo');
jest.mock('../../context/ThemeContext', () => ({
  useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));

const ROOT = path.resolve(__dirname, '../../..');
const words = require('../../lib/recite/__fixtures__/quranWords').quranWords();
const A23 = words.verseFirstWord(27, 23);
const METRICS = { frame: { x: 0, y: 0, width: 375, height: 667 }, insets: { top: 20, left: 0, right: 0, bottom: 0 } };

/** The font's unitsPerEm and its hhea ascender and descender, read from the TTF itself. */
function fontLine(file: string) {
  const b = fs.readFileSync(file);
  const tables: Record<string, number> = {};
  for (let i = 0; i < b.readUInt16BE(4); i++)
    tables[b.toString('latin1', 12 + i * 16, 16 + i * 16)] = b.readUInt32BE(20 + i * 16);
  return {
    upm: b.readUInt16BE(tables.head + 18),
    ascent: b.readInt16BE(tables.hhea + 4),
    descent: b.readInt16BE(tables.hhea + 6),
  };
}

const SIZES = [12, 14, 16, 18, 19, 20, 21, 24, 28, 32, 40];
/** React Native scales the font and its line together, up to the Text's maxFontSizeMultiplier. */
const SCALES = [1, 1.2, 1.3, 1.4, 1.6, 2, 3.1];

describe('Amiri’s line', () => {
  it('is the font’s own: the ascent and descent the helper builds on are the TTF’s', () => {
    const f = fontLine(path.join(ROOT, 'assets/fonts/Amiri-Regular.ttf'));
    expect(f.ascent / f.upm).toBe(AMIRI_LINE.ascent);
    expect(-f.descent / f.upm).toBe(AMIRI_LINE.descent);
  });

  it('arabicFullV2 holds every haraka above and below, at every size and text scale', () => {
    expect(ARABIC_FULL_LINE).toBeCloseTo(2.512, 3);
    for (const size of SIZES) {
      for (const scale of SCALES) {
        const s = arabicFullV2(size);
        const room = amiriRoom((s.fontSize as number) * scale, (s.lineHeight as number) * scale);
        expect(room.above).toBeGreaterThanOrEqual(AMIRI_INK.above * size * scale);
        expect(room.below).toBeGreaterThanOrEqual(AMIRI_INK.below * size * scale);
        expect(harakatClip(s)).toBeNull();
      }
    }
  });

  it('arabicV2 holds every unvoweled letter and hamza, at every size and text scale; not harakat', () => {
    expect(ARABIC_NAME_LINE).toBeCloseTo(1.832, 3);
    for (const size of SIZES) {
      for (const scale of SCALES) {
        const s = arabicV2(size);
        expect(
          harakatClip({ ...s, fontSize: size * scale, lineHeight: (s.lineHeight as number) * scale }, AMIRI_NAME_INK),
        ).toBeNull();
      }
    }
    // Stacked marks need more (arabicFullV2), and so does the font's own line, with no lineHeight.
    expect(harakatClip(arabicV2(21))).not.toBeNull();
    expect(harakatClip({ fontFamily: 'Amiri-Regular', fontSize: 18 })).not.toBeNull();
  });

  it('its old 1.6× line cut both: why the card lost its fatha and damma', () => {
    const old = { fontFamily: 'Amiri-Regular', fontSize: 21, lineHeight: Math.round(21 * 1.6) };
    // A fatha over a short letter reaches 1.036× the size above the baseline; it left 0.966× on iOS.
    expect(amiriRoom(21, old.lineHeight).above).toBeLessThan(1.036 * 21);
    expect(harakatClip(old, AMIRI_NAME_INK)).not.toBeNull();
  });

  it('arabicForV2 takes the full line for text with harakat, the name line for text without', () => {
    expect(arabicForV2('سَيَقُولُ', 18)).toEqual(arabicFullV2(18));
    expect(arabicForV2('البقرة', 18)).toEqual(arabicV2(18));
    expect(arabicForV2(undefined, 18)).toEqual(arabicV2(18));
    // The surah names come both ways: unvoweled for labels, voweled for the reader's and the pickers'.
    for (const s of getAllSurahs()) expect(hasHarakat(s.nameArabic)).toBe(false);
  });
});

describe('the app’s Arabic', () => {
  /** Every source file of the app outside the theme and its tests. */
  const walk = (dir: string): string[] =>
    fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) return e.name === '__tests__' || e.name === '__fixtures__' ? [] : walk(rel);
      return /\.tsx?$/.test(e.name) ? [rel] : [];
    });
  const SOURCES = walk('src').filter((f) => !f.startsWith('src/theme/'));
  /**
   * Amiri set by hand, each with the reason it doesn't clip: a surah's unvoweled name on the font's own line, which
   * misses its lowest tail by 0.017× the size (0.2 pt), with no room to spare in its header.
   */
  const BY_HAND: Record<string, string> = {
    'src/screens/read/QuranReaderScreen.tsx': 'the header’s surah name on the font’s own line',
    'src/screens/revision/ActiveRevisionScreen.tsx': 'the crumb’s surah name on the font’s own line',
  };
  const lines = (f: string) =>
    fs
      .readFileSync(path.join(ROOT, f), 'utf8')
      .split('\n')
      .map((line, i) => ({ f, i: i + 1, line }))
      .filter(({ line }) => !/^\s*(\/\/|\*)/.test(line));

  it('takes Amiri only from the theme’s helpers (arabicV2, arabicFullV2, arabicForV2), never by hand', () => {
    expect(SOURCES.length).toBeGreaterThan(300);
    const found = SOURCES.filter((f) => !BY_HAND[f]).flatMap((f) =>
      lines(f)
        .filter(({ line }) => /fontsV2\.arabic|fonts\.arabic|['"]Amiri/.test(line))
        .map(({ i, line }) => `${f}:${i}: ${line.trim()}`),
    );
    expect(found).toEqual([]);
  });

  it('asks for them as it draws, never while a module loads', () => {
    // What they give can depend on the phone's text size, which is asked for, and can change, once the app runs (lib/textScale):
    // a constant or a StyleSheet.create of a module's own would keep what it was before.
    const NAMES = new Set(['arabicV2', 'arabicFullV2', 'arabicForV2', 'barWords', 'amiriIn']);
    let calls = 0;
    const loading = SOURCES.flatMap((f) => {
      const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
      if (![...NAMES].some((n) => text.includes(n))) return [];
      const file = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const found: string[] = [];
      const walk = (node: ts.Node, inFunction: boolean) => {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && NAMES.has(node.expression.text)) {
          calls += 1;
          if (!inFunction)
            found.push(`${f}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${node.getText()}`);
        }
        ts.forEachChild(node, (child) => walk(child, inFunction || ts.isFunctionLike(node)));
      };
      walk(file, false);
      return found;
    });
    expect(loading).toEqual([]);
    expect(calls).toBeGreaterThan(50);
  });

  it('tells them where its letters stop growing (maxFontSizeMultiplier), so a line grows with its letters on Android too', () => {
    // React Native caps a text's size and not its line (lib/textScale): a helper that isn't told the Text's own cap would give
    // it the line of letters it never draws. A Text that doesn't scale (What's new's tour: T, WordsIn) says 1.
    const close = (t: string, open: number, a: string, b: string) => {
      let depth = 0;
      for (let i = open; i < t.length; i++) {
        if (t[i] === a) depth += 1;
        else if (t[i] === b && --depth === 0) return i;
      }
      return -1;
    };
    /** The style made apart from its Text, with the cap that Text has. */
    const APART: Record<string, string> = {
      'src/components/verse/VerseSheet.tsx|arabicFullV2(15, CHROME_TEXT_SCALE)': 'styles.surahArabic',
      'src/components/verse/VerseSheet.tsx|arabicFullV2(28, 2)': 'styles.arabic',
      'src/components/revo/TafsirSources.tsx|arabicForV2(source.quote, 17)': 'Passage: no cap',
      'src/components/reciteLive/MarkSides.tsx|arabicFullV2(size, 1)': 'amiriIn: a Text that does not scale',
      'src/components/reciteLive/BarWords.tsx|arabicFullV2(size, BAR_WORDS_MAX_SCALE)': 'barWords',
      'src/components/home/feed/AyahArabic.tsx|arabicFullV2(size)': 'the room above, as the Text under it: no cap',
    };
    let seen = 0;
    const found = SOURCES.flatMap((f) => {
      const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
      return [...text.matchAll(/\barabic(?:Full|For)?V2\(/g)].flatMap((m) => {
        const end = close(text, m.index + m[0].length - 1, '(', ')');
        const call = text.slice(m.index, end + 1);
        // The opening tag it is in: the last one begun before it, if that one hasn't ended yet.
        const tag = [...text.slice(0, m.index).matchAll(/<([A-Z]\w*)\b/g)].pop();
        let at = tag ? tag.index + tag[0].length : text.length;
        for (let depth = 0; at < text.length; at++) {
          if ('{(['.includes(text[at])) depth += 1;
          else if ('})]'.includes(text[at])) depth -= 1;
          else if (text[at] === '>' && depth === 0 && text[at - 1] !== '=') break;
        }
        seen += 1;
        if (!tag || at < end || at >= text.length) return APART[`${f}|${call}`] ? [] : [`${f}: ${call}: in no Text`];
        const props = text.slice(tag.index, at);
        const cap = props.indexOf('maxFontSizeMultiplier={');
        const own = cap < 0 ? null : props.slice(cap + 23, close(props, cap + 22, '{', '}'));
        const told = tag[1] === 'T' || tag[1] === 'WordsIn' ? '1' : own;
        // What it is told is its last argument, after the size (and the text, arabicForV2).
        const ok = told
          ? call.endsWith(`, ${told})`)
          : call.split(', ').length === (call.startsWith('arabicForV2') ? 2 : 1);
        return ok ? [] : [`${f}: ${call} in <${tag[1]}> with maxFontSizeMultiplier ${told ?? 'none'}`];
      });
    });
    expect(found).toEqual([]);
    expect(seen).toBeGreaterThan(50);
  });

  it('never sets a shorter line over one of them', () => {
    // A lineHeight after the helper's own (in the same style array or object) undoes it. The avatar's label (v2/Mark,
    // Arabic-Indic digits, shrunk to fit its disc) is the one exception: digits stay inside the font's own line.
    const found = SOURCES.filter((f) => f !== 'src/components/v2/Mark.tsx').flatMap((f) => {
      const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
      return [
        ...text.matchAll(
          /arabic(?:Full|For)?V2\([^)]*\)[^\]\n]*lineHeight|\.\.\.arabic(?:Full|For)?V2\([^)]*\),\s*lineHeight/g,
        ),
      ].map((m) => `${f}: ${m[0]}`);
    });
    expect(found).toEqual([]);
  });
});

describe('Recite’s Arabic', () => {
  // Recite's screens: the mark card, the take summary, Similar phrases, the bar, Test me, the notice, Recite's memory
  // (the past card, Still to fix, Your progress) and Insights' Recitation.
  const FILES = [
    ...['src/components/reciteLive', 'src/components/reciteMemory', 'src/components/reciteCheck'].flatMap((dir) =>
      fs
        .readdirSync(path.join(ROOT, dir))
        .filter((f) => /\.tsx?$/.test(f))
        .map((f) => `${dir}/${f}`),
    ),
    'src/components/activity/RecitationInsights.tsx',
  ];

  it('styles every Arabic line with arabicFullV2, never arabicV2 or Amiri by hand', () => {
    expect(FILES.length).toBeGreaterThan(20);
    const found = FILES.flatMap((f) =>
      fs
        .readFileSync(path.join(ROOT, f), 'utf8')
        .split('\n')
        .map((line, i) => ({ f, i: i + 1, line }))
        .filter(({ line }) => !/^\s*(\/\/|\*)/.test(line) && /\barabicV2\(|fontsV2\.arabic|['"]Amiri/.test(line))
        .map(({ f, i, line }) => `${f}:${i}: ${line.trim()}`),
    );
    expect(found).toEqual([]);
  });

  it('the mark card: Expected and Recited, a slip, a tajweed note’s word', () => {
    const wrong: Mark = {
      id: 'm1',
      w: A23 + 3,
      ayah: [27, 23],
      kind: 'word',
      sure: 'clear',
      heard: 'وَأُوهِيَتْ',
      heardExact: false,
    };
    const slip: Mark = {
      id: 'm2',
      w: A23 + 3,
      ayah: [27, 23],
      kind: 'harakat',
      sure: 'clear',
      heard: 'وَأُوتِيَتُ',
      heardExact: true,
    };
    const tajweed = {
      id: 'm3',
      w: A23 + 3,
      ayah: [27, 23],
      kind: 'tajweed',
      sure: 'clear',
      rule: 'madd_lazim',
      got: 2,
    } as Mark;
    render(
      <>
        <MarkBlock mark={wrong} words={words} onDismiss={jest.fn()} first />
        <MarkBlock mark={slip} words={words} onDismiss={jest.fn()} first={false} />
        <MarkBlock mark={tajweed} words={words} onDismiss={jest.fn()} first={false} />
      </>,
    );
    const lines = arabicLines(screen.UNSAFE_root as never);
    expect(lines.length).toBeGreaterThanOrEqual(5);
    expect(clippedArabic(screen.UNSAFE_root as never)).toEqual([]);
  });

  it('a phrase and a word chip (the past card, Still to fix, Your progress, Insights)', () => {
    render(
      <>
        <Phrase
          parts={[
            { role: 'context', text: 'إِنِّى' },
            { role: 'expected', text: 'وَجَدتُّ' },
          ]}
          fill={mockPalette.markWord}
        />
        <WordChip text="ظَمَأٌۭ" fill={mockPalette.markWord} />
        <WordChip text="عَظِيمٌۭ" fill={mockPalette.markWord} size={22} maxScale={1.5} />
      </>,
    );
    expect(arabicLines(screen.UNSAFE_root as never)).toHaveLength(3);
    expect(clippedArabic(screen.UNSAFE_root as never)).toEqual([]);
  });

  it('the AI notice', () => {
    render(<ReciteCheckNotice />);
    expect(arabicLines(screen.UNSAFE_root as never)).toHaveLength(1);
    expect(clippedArabic(screen.UNSAFE_root as never)).toEqual([]);
  });

  it('Similar phrases', () => {
    const w = A23 + 3;
    render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <SimilarPhrasesSheet
          visible
          words={words}
          here={w}
          places={[
            {
              sura: 27,
              ayah: 16,
              w: words.verseFirstWord(27, 16) + 5,
              from: words.verseFirstWord(27, 16) + 2,
              to: words.verseFirstWord(27, 16) + 8,
              same: [],
            },
          ]}
          onOpen={jest.fn()}
          onClose={jest.fn()}
        />
      </SafeAreaProvider>,
    );
    expect(arabicLines(screen.UNSAFE_root as never).length).toBeGreaterThanOrEqual(2);
    expect(clippedArabic(screen.UNSAFE_root as never)).toEqual([]);
  });

  it('the take summary: findings, peeked words and the words cleared, at normal and the largest text', () => {
    for (const fontScale of [1, 3.1]) {
      const dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });
      const { unmount } = render(
        <SafeAreaProvider initialMetrics={METRICS}>
          <TakeSummarySheet
            visible
            check
            words={words}
            from={A23}
            to={A23 + 20}
            seconds={102}
            marks={[
              {
                id: 'm1',
                w: A23 + 3,
                ayah: [27, 23],
                kind: 'word',
                sure: 'clear',
                heard: 'وَأُوهِيَتْ',
                heardExact: false,
              },
            ]}
            score={{ text: '96%', level: 'good' }}
            checkOwned
            memory={{ cleared: ['فَتَحَسَّسُوا۟', 'بِبِضَـٰعَةٍۢ'], trend: [0.95, 0.99], line: null }}
            peeked={[{ ayah: [27, 23], words: [A23 + 5, A23 + 6] }]}
            onFinding={jest.fn()}
            onCheck={jest.fn()}
            onAgain={jest.fn()}
            onDone={jest.fn()}
          />
        </SafeAreaProvider>,
      );
      expect(arabicLines(screen.UNSAFE_root as never).length).toBeGreaterThanOrEqual(3);
      expect(clippedArabic(screen.UNSAFE_root as never)).toEqual([]);
      unmount();
      dims.mockRestore();
    }
  });

  it('the bar: its words’ whole line fits the capsule, which clips what overflows it, at any text size', () => {
    expect(harakatClip(barWords())).toBeNull();
    expect(barWords().lineHeight).toBe(BAR_WORDS_LINE);
    expect(BAR_WORDS_MAX_SCALE).toBeGreaterThanOrEqual(1);
    expect(BAR_ROOM).toBeLessThan(CAPSULE_HEIGHT);
    expect(BAR_WORDS_LINE * BAR_WORDS_MAX_SCALE).toBeLessThanOrEqual(BAR_ROOM);
  });
});
