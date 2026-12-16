import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import Constants from 'expo-constants';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'l', Medium: 'm', Heavy: 'h' },
  NotificationFeedbackType: { Success: 's', Warning: 'w' },
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../../modules/install-source', () => ({ __esModule: true, default: null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// DesignGate reads the signed-in user.
let mockAppUser: { accent?: string; previewTester?: boolean } | null = null;
jest.mock('../../context/AppContext', () => ({ useApp: () => ({ user: mockAppUser }) }));

import { DesignProvider, useDesign } from '../DesignContext';
import { makeHaptics, useHaptics } from '../haptics';
import { ThemeProvider, isExistingInstall, resolveThemeMode, useTheme } from '../../context/ThemeContext';
import { PressableScale } from '../../components/PressableScale';
import { TodayPost, formatPercent, memorizedText } from '../../components/home/feed/TodayPost';
import { NBHY, NBSP } from '../../lib/todayLines';
import { plainText } from '../../lib/passages';

/** Today's text as written: names held with no-break hyphens. */
const held = (s: string) =>
  s
    .replace(/(\w)-(\w)/g, `$1${NBHY}$2`)
    .split(' → ')
    .join(`${NBSP}→ `);
import { revisionItem } from '../../lib/activityItems';
import { ActionSheet } from '../../components/v2/ActionSheet';
import { AccentPicker } from '../../components/settings/AccentPicker';
import { DesignGate as DesignGateForAccent } from '../DesignGate';
import { dayAgo } from '../../lib/dayAgo';
import { getReadPalette } from '../../theme/readPalette';
import {
  ACCENTS,
  AccentName,
  DEFAULT_ACCENT,
  HERO_FIRST_TEXT_OFFSET,
  HERO_SHAPE,
  mixColors,
  paletteDark,
  paletteLight,
  paletteV2,
  ramadanV2,
  sunV2,
  v2ThemeColors,
} from '../../theme/v2';
import { DOT } from '../../components/v2/JuzDots';
import type { RevisionLog, UserPage } from '../../types';

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

function Probe() {
  const d = useDesign();
  return (
    <>
      <Text testID="state">{d.accent}</Text>
      <Text onPress={() => d.setAccent('crimson')}>crimson</Text>
    </>
  );
}

describe('DesignContext', () => {
  it('is the new design, whatever a device stored before the switch was removed', async () => {
    await AsyncStorage.setItem('@revisely_design', 'classic');
    render(
      <DesignProvider>
        <Probe />
      </DesignProvider>,
    );
    await act(async () => {});
    expect(screen.getByTestId('state').props.children).toBe('indigo');
  });

  it('keeps the accent on the device; the old Haptics switch’s value is cleared', async () => {
    await AsyncStorage.setItem('@revisely_haptics', 'off');
    render(
      <DesignProvider>
        <Probe />
      </DesignProvider>,
    );
    await act(async () => {});
    fireEvent.press(screen.getByText('crimson'));
    expect(screen.getByTestId('state').props.children).toBe('crimson');
    expect(await AsyncStorage.getItem('@revisely_accent')).toBe('crimson');
    expect(await AsyncStorage.getItem('@revisely_haptics')).toBeNull();
    screen.unmount();
    render(
      <DesignProvider>
        <Probe />
      </DesignProvider>,
    );
    await act(async () => {});
    expect(screen.getByTestId('state').props.children).toBe('crimson');
  });

  it('without a provider: the new design, Indigo', () => {
    render(<Probe />);
    expect(screen.getByTestId('state').props.children).toBe('indigo');
  });
});

describe('haptics', () => {
  it('taps don’t buzz', () => {
    render(
      <DesignProvider initial={{}}>
        <PressableScale onPress={() => undefined} testID="btn">
          <Text>Go</Text>
        </PressableScale>
      </DesignProvider>,
    );
    fireEvent.press(screen.getByTestId('btn'));
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it('meaningful moments always buzz: there is no setting for them', () => {
    const { result } = renderHook(() => useHaptics());
    result.current.success();
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('s');
    makeHaptics(false).success();
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
  });
});

describe('the theme (Light / Dark)', () => {
  it('a fresh install starts in light; System once the binary follows it', () => {
    expect(resolveThemeMode(null, null, false, false)).toBe('light');
    expect(resolveThemeMode(null, null, true, false)).toBe('system');
  });

  it('a phone that ran the app before and never chose stays dark, as classic showed it', () => {
    expect(resolveThemeMode(null, null, false, true)).toBe('dark');
    expect(isExistingInstall(['firebase:authUser:key:[DEFAULT]'])).toBe(true);
    expect(isExistingInstall(['@revisely_haptics', 'x'])).toBe(true);
    expect(isExistingInstall(['@revisley_reader_guide_dismissed'])).toBe(true);
    expect(isExistingInstall([])).toBe(false);
  });

  it('keeps what someone chose: here, or else in the classic design (its System was dark)', () => {
    expect(resolveThemeMode('dark', 'light', false, true)).toBe('dark');
    expect(resolveThemeMode('light', null, false, true)).toBe('light');
    expect(resolveThemeMode(null, 'dark', false, false)).toBe('dark');
    expect(resolveThemeMode(null, 'light', true, true)).toBe('light');
    expect(resolveThemeMode(null, 'system', false, true)).toBe('dark');
  });

  it('a stored System this binary can’t follow falls back to the classic choice, else as above', () => {
    expect(resolveThemeMode('system', 'dark', false, true)).toBe('dark');
    expect(resolveThemeMode('system', null, false, false)).toBe('light');
    expect(resolveThemeMode('system', 'dark', true, true)).toBe('system');
  });

  it('decides once: a fresh install stays light on its next launch, though it now has keys', async () => {
    const Probe = () => <Text testID="mode">{useTheme().themeMode}</Text>;
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    await act(async () => {});
    expect(screen.getByTestId('mode').props.children).toBe('light');
    expect(await AsyncStorage.getItem('@revisely_theme_v2')).toBe('light');
    await AsyncStorage.setItem('@revisely_haptics', 'on');
    screen.unmount();
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    await act(async () => {});
    expect(screen.getByTestId('mode').props.children).toBe('light');
  });

  it('an existing install that never chose opens dark, and keeps it', async () => {
    await AsyncStorage.setItem('firebase:authUser:key:[DEFAULT]', '{}');
    const Probe = () => <Text testID="mode">{useTheme().themeMode}</Text>;
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    await act(async () => {});
    expect(screen.getByTestId('mode').props.children).toBe('dark');
    expect(await AsyncStorage.getItem('@revisely_theme_v2')).toBe('dark');
  });
});

describe('v2 palette (white and black grounds, no accent tint)', () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  it('is the agreed palette', () => {
    expect([
      paletteLight.bg,
      paletteLight.text,
      paletteLight.secondary,
      paletteLight.separator,
      paletteLight.red,
    ]).toEqual(['#FFFFFF', '#1A1A1A', '#616977', '#E5E7EB', '#DC2626']);
    expect([paletteDark.bg, paletteDark.text, paletteDark.secondary, paletteDark.separator, paletteDark.red]).toEqual([
      '#000000',
      '#FFFFFF',
      '#8A8A93',
      '#1F1F1F',
      '#F87171',
    ]);
    // The primary button is the ink: black in light, white in dark.
    expect(paletteLight.primary).toBe(paletteLight.text);
    expect(paletteDark.primary).toBe('#FFFFFF');
  });

  const combos = ACCENTS.flatMap((a) => [
    [`${a}, light`, a, false],
    [`${a}, dark`, a, true],
  ]) as [string, AccentName, boolean][];

  it.each(combos)(
    '%s: every text colour reads at 4.5:1 or more on the ground, fills and sheets',
    (_name, accent, isDark) => {
      const p = paletteV2(isDark, accent);
      for (const ground of [p.bg, p.fill, p.sheet]) {
        for (const ink of [p.text, p.secondary, p.red, p.good, p.doneText, p.accentText, p.link]) {
          expect(contrast(ink, ground)).toBeGreaterThanOrEqual(4.5);
        }
      }
      // The Activity page's panel (ACT-45): its text, the accent's numbers in it and a filled day's number; its rings, its filled
      // days and its marks stand out from it (3:1), in both modes (the fills under the number are their own pair, below).
      for (const ink of [p.text, p.secondary, p.accentText, p.doneText])
        expect(contrast(ink, p.panel)).toBeGreaterThanOrEqual(4.5);
      for (const mark of [p.done, p.doneText, p.primary]) expect(contrast(mark, p.panel)).toBeGreaterThanOrEqual(3);
      expect(contrast(p.panel, p.bg)).toBeGreaterThan(1.05);
      // The accent's tint marks a picked or running thing (a time, a drop slot,
      // the timer chip); its labels are ink or grey.
      for (const ink of [p.text, p.secondary, p.subtleText]) {
        expect(contrast(ink, p.accentSubtle)).toBeGreaterThanOrEqual(4.5);
      }
      // Labels and glyphs on the accent's fills.
      expect(contrast(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.onDone, p.done)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.onAccentText, p.accentText)).toBeGreaterThanOrEqual(4.5);
      // The fills themselves stand out from the ground (non-text, 3:1).
      expect(contrast(p.primary, p.bg)).toBeGreaterThanOrEqual(3);
      expect(contrast(p.done, p.bg)).toBeGreaterThanOrEqual(3);
      // The memorized ring around Today's mark, at both ends of its gradient,
      // and every juz dot stepping along it.
      for (const stop of p.ring) expect(contrast(stop, p.bg)).toBeGreaterThanOrEqual(3);
      for (let i = 0; i < 30; i++)
        expect(contrast(mixColors(p.ring[0], p.ring[1], i / 29), p.bg)).toBeGreaterThanOrEqual(3);
      // A day's number on each shade of Activity's calendar.
      p.heat.forEach((shade, i) => expect(contrast(p.heatInk[i], shade)).toBeGreaterThanOrEqual(4.5));
      // Screens not moved yet get the same colours under the classic names.
      const c = v2ThemeColors(isDark, accent);
      for (const ink of [
        c.textPrimary,
        c.textSecondary,
        c.textMuted,
        c.warning,
        c.warningText,
        c.error,
        c.success,
        c.accent,
      ]) {
        expect(contrast(ink, c.bg)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(c.onAccent, c.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.textInverse, c.accent)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(combos)(
    '%s: a moderate page’s lighter red (Weak spots, ACT-39): apart from weak’s red by lightness, seen on the card',
    (_name, accent, isDark) => {
      const p = paletteV2(isDark, accent);
      const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      // A red: its other two channels alike (no orange, no pink), and the same one for every accent.
      const [r, g, b] = channels(p.moderate);
      expect(r).toBeGreaterThan(Math.max(g, b) + 40);
      expect(Math.abs(g - b)).toBeLessThanOrEqual(10);
      expect(p.moderate).toBe(paletteV2(isDark, 'jade').moderate);
      // The two parts of one bar, told apart by lightness (so without colour too); the line over the chart says both counts.
      expect(contrast(p.red, p.moderate)).toBeGreaterThanOrEqual(2.4);
      // Seen on the chart's card and on the page: more than a mark's wash (1.3), as it has no word on it. Weak stays the strong one.
      for (const ground of [p.fill, p.bg]) {
        expect(contrast(p.moderate, ground)).toBeGreaterThanOrEqual(1.8);
        expect(contrast(p.red, ground)).toBeGreaterThan(contrast(p.moderate, ground));
      }
      // Not Recite's amber (a wrong haraka or letter).
      expect(p.moderate).not.toBe(p.warn);
    },
  );

  it.each(combos)(
    '%s: the live recitation check’s colours (marks, the score, following, Check)',
    (_name, accent, isDark) => {
      const p = paletteV2(isDark, accent);
      // Slips in amber, like mistakes in red and good in green: text on every ground and on its own quiet fill.
      for (const ground of [p.bg, p.fill, p.sheet]) expect(contrast(p.warn, ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.onRedSubtle, p.redSubtle)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.onRedSubtle, p.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.warn, p.warnSubtle)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.good, p.goodSubtle)).toBeGreaterThanOrEqual(4.5);
      // Red and amber tell apart by hue (a mistake from a slip; the card names the kind too).
      const hue = (hex: string) => {
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
        const max = Math.max(r, g, b);
        const d = max - Math.min(r, g, b);
        const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
        return (h * 60 + 360) % 360;
      };
      expect(Math.abs(hue(p.warn) - hue(p.red))).toBeGreaterThanOrEqual(20);
      // Following: the page's ink on the line band and the word box (the page's one highlight, below).
      const page = getReadPalette(isDark);
      const inks = [p.text, page.textPrimary, page.pageTint ?? '#000000'];
      for (const ground of [p.highlightSoft, p.highlight, p.highlightFirm])
        for (const ink of inks) expect(contrast(ink, ground)).toBeGreaterThanOrEqual(4.5);
      // Mistakes are highlights behind the word, three colours (Majd, Nov 15 2026): the page's ink and the bar's text read
      // at 4.5:1 on each, and on each firmer shade (a mark whose card is open), which stands out from its own.
      const groups = [
        [p.markWord, p.markWordFirm],
        [p.markSlip, p.markSlipFirm],
        [p.markTajweed, p.markTajweedFirm],
        // A word corrected straight away (RECITE-33): held to the same rules, though it is never a mistake.
        [p.markCorrected, p.markCorrectedFirm],
      ] as const;
      for (const [fill, firm] of groups) {
        for (const ink of inks) {
          expect(contrast(ink, fill)).toBeGreaterThanOrEqual(4.5);
          expect(contrast(ink, firm)).toBeGreaterThanOrEqual(4.5);
        }
        expect(contrast(firm, fill)).toBeGreaterThan(1.15);
        // Seen on the page (a tint, not text): a little apart from the ground, more than the grey word box.
        expect(contrast(fill, page.pageBg)).toBeGreaterThan(1.3);
      }
      // The three tell apart by hue, and words from slips by lightness too (red and amber are close for colour blindness).
      const [word, slip, tajweed] = [p.markWord, p.markSlip, p.markTajweed];
      const apart = (a: string, b: string) => Math.min(Math.abs(hue(a) - hue(b)), 360 - Math.abs(hue(a) - hue(b)));
      expect(apart(word, slip)).toBeGreaterThanOrEqual(25);
      expect(apart(word, tajweed)).toBeGreaterThanOrEqual(60);
      expect(apart(slip, tajweed)).toBeGreaterThanOrEqual(60);
      expect(contrast(word, slip)).toBeGreaterThanOrEqual(1.25);
      // Corrected is never read as a mistake: its hue is well apart from red, amber and violet.
      for (const mistake of [word, slip, tajweed]) expect(apart(p.markCorrected, mistake)).toBeGreaterThanOrEqual(60);
      // Pastel (Majd, Nov 21 2026: "I also like their color shades its like more pastel which is what we should aim for"):
      // soft, never strong (CIE L*a*b* chroma at most 36), light on a light page and muted on a dark one.
      const labOf = (hex: string) => {
        const [r, g, b] = [1, 3, 5].map((i) => {
          const v = parseInt(hex.slice(i, i + 2), 16) / 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        const xyz = [
          (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047,
          0.2126 * r + 0.7152 * g + 0.0722 * b,
          (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883,
        ].map((t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116));
        return [116 * xyz[1] - 16, 500 * (xyz[0] - xyz[1]), 200 * (xyz[1] - xyz[2])];
      };
      for (const fill of [word, slip, tajweed, p.markCorrected]) {
        const [l, a, b] = labOf(fill);
        expect(Math.hypot(a, b)).toBeLessThanOrEqual(36);
        if (isDark) expect(l).toBeLessThanOrEqual(45);
        else expect(l).toBeGreaterThanOrEqual(78);
      }
      // The following green (Majd, Nov 22 2026): as text (the word being said in the bar) on every ground, and as ink on the
      // page (the newest word shown on a hidden page, drawn in it over its own ink).
      for (const ground of [p.bg, p.fill, p.sheet, p.bubble, page.pageBg])
        expect(contrast(p.followInk, ground)).toBeGreaterThanOrEqual(4.5);
      // The box stands out from the band (non-text, a little): the word being recited on a shown page, inside the ayah's band.
      expect(contrast(p.highlight, p.highlightSoft)).toBeGreaterThan(1.15);
      expect(contrast(p.highlightFirm, p.highlight)).toBeGreaterThan(1.2);
      // None of it follows the accent (Majd, Nov 14 2026): a mistake is red, a slip amber and the following green with every
      // accent, so Crimson's follow never looks like a mistake.
      const jade = paletteV2(isDark, 'jade');
      const fixed = [
        'red',
        'warn',
        'highlight',
        'highlightSoft',
        'highlightFirm',
        'followInk',
        'markWord',
        'markWordFirm',
        'markSlip',
        'markSlipFirm',
        'markTajweed',
        'markTajweedFirm',
        'markCorrected',
        'markCorrectedFirm',
      ] as const;
      for (const k of fixed) expect(p[k]).toBe(jade[k]);
      // The following green tells apart from red and amber by hue, and from the tajweed violet: from the status colours and
      // from each mistake's wash, so the word followed never reads as a mistake.
      expect(apart(p.followInk, p.red)).toBeGreaterThanOrEqual(90);
      expect(apart(p.followInk, p.warn)).toBeGreaterThanOrEqual(90);
      expect(apart(p.followInk, p.markWord)).toBeGreaterThanOrEqual(90);
      expect(apart(p.followInk, p.markSlip)).toBeGreaterThanOrEqual(90);
      expect(apart(p.followInk, p.markTajweed)).toBeGreaterThanOrEqual(60);
      // Check, drawn special: each end as text on the sheet, and the glyph on each end.
      for (const end of p.premium) {
        expect(contrast(end, p.sheet)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.onPremium, end)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it.each(combos)(
    '%s: the page’s one highlight is a grey apart from every other colour on the page',
    (_name, accent, isDark) => {
      // Majd, Nov 21 2026: "we should have one global highlite color that doesnt conflict with other colors, maybe gray?"
      // An ayah held, playing or found, and Recite's word box, are `highlight`; Recite's line band its lighter shade.
      const p = paletteV2(isDark, accent);
      const page = getReadPalette(isDark);
      const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      // CIE L*a*b* (D65), and the distance between two colours in it (ΔE 1976: about 2.3 is just noticeable; 20 or more
      // reads as another colour, not a shade of the same one).
      const lab = (hex: string) => {
        const [r, g, b] = rgb(hex).map((c) => {
          const v = c / 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        const xyz = [
          (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047,
          0.2126 * r + 0.7152 * g + 0.0722 * b,
          (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883,
        ].map((t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116));
        return [116 * xyz[1] - 16, 500 * (xyz[0] - xyz[1]), 200 * (xyz[1] - xyz[2])];
      };
      const deltaE = (a: string, b: string) => {
        const [x, y] = [lab(a), lab(b)];
        return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
      };
      // Over a word's ink (`over`, the page's tint or black), a veil of `rgba(...)`: the colour the word then shows in.
      const veiled = (veil: string, over: string) => {
        const [r, g, b, a] = (veil.match(/[\d.]+/g) ?? []).map(Number);
        const ink = rgb(over);
        return (
          '#' +
          [r, g, b]
            .map((c, i) =>
              Math.round(c * a + ink[i] * (1 - a))
                .toString(16)
                .padStart(2, '0'),
            )
            .join('')
        );
      };
      const greys = [p.highlight, p.highlightSoft, p.highlightFirm];
      for (const grey of greys) {
        // Neutral: no hue to mistake for a mark or an accent.
        expect(Math.hypot(lab(grey)[1], lab(grey)[2])).toBeLessThan(4);
        // Never equal to, nor near, a mistake's highlight (red, amber, violet, each with its firmer shade), the peek veil's
        // grey ink, or the Ramadan theme's colours.
        const others = [
          p.markWord,
          p.markWordFirm,
          p.markSlip,
          p.markSlipFirm,
          p.markTajweed,
          p.markTajweedFirm,
          p.markCorrected,
          p.markCorrectedFirm,
          // A peeked word's grey ink: the box on the word being recited is a fill behind the page's own ink, never ink, so
          // it can't be taken for one (and no grey can be both firmer than the band and 20 apart from it in light).
          ...(grey === p.highlightFirm ? [] : [veiled(page.peekVeil, page.pageTint ?? '#000000')]),
          ...(() => {
            const r = ramadanV2(isDark, accent);
            return [r.gold, r.glass, r.flame, r.mote, ...r.bulbs];
          })(),
        ];
        for (const other of others) {
          expect(grey.toUpperCase()).not.toBe(other.toUpperCase());
          expect(deltaE(grey, other)).toBeGreaterThanOrEqual(20);
        }
      }
      // A corrected word's green (RECITE-33) is apart from the peek veil's grey ink and the Ramadan theme's colours too.
      const ramadan = ramadanV2(isDark, accent);
      for (const green of [p.markCorrected, p.markCorrectedFirm])
        for (const other of [
          veiled(page.peekVeil, page.pageTint ?? '#000000'),
          ramadan.gold,
          ramadan.glass,
          ramadan.flame,
          ramadan.mote,
          ...ramadan.bulbs,
        ])
          expect(deltaE(green, other)).toBeGreaterThanOrEqual(20);
      // Seen on the page behind the ink: apart from the paper, and the ink reads on it (checked above with the band).
      expect(contrast(p.highlight, page.pageBg)).toBeGreaterThan(1.3);
      expect(contrast(p.highlightSoft, page.pageBg)).toBeGreaterThan(1.1);
      // The same with every accent, so Crimson's highlight is never a red.
      const jade = paletteV2(isDark, 'jade');
      expect([p.highlight, p.highlightSoft, p.highlightFirm]).toEqual([
        jade.highlight,
        jade.highlightSoft,
        jade.highlightFirm,
      ]);
    },
  );

  it('Jade is the design as agreed: ink buttons, grey links; a jade glow in light only', () => {
    expect([paletteLight.primary, paletteLight.link, paletteLight.done]).toEqual(['#1A1A1A', '#616977', '#0E6B5A']);
    expect(paletteLight.hero?.[0].color).toBe('#3FA084');
    expect([paletteDark.primary, paletteDark.link, paletteDark.done, paletteDark.hero]).toEqual([
      '#FFFFFF',
      '#8A8A93',
      '#4DBA9F',
      null,
    ]);
    // Classic names, as before the accents.
    expect(v2ThemeColors(false).accent).toBe('#1A1A1A');
    expect(v2ThemeColors(true).accent).toBe('#FFFFFF');
  });

  it('Crimson and Indigo start from the colours sampled off the reference apps', () => {
    const crimson = paletteV2(true, 'crimson');
    expect([crimson.primary, crimson.done, crimson.link, crimson.accentSubtle]).toEqual([
      '#DC1433',
      '#DC1433',
      '#F03C56',
      '#2E0E15',
    ]);
    expect([...new Set(crimson.hero?.map((s) => s.color))]).toEqual(['#3E0812', '#33080E', '#2E0E15']);
    expect(paletteV2(false, 'crimson').link).toBe('#DC1433');
    const indigo = paletteV2(true, 'indigo');
    expect([indigo.primary, indigo.done, indigo.link]).toEqual(['#624BD5', '#624BD5', '#9789DA']);
    expect(indigo.hero?.[0].color).toBe('#2E0EC6');
    expect(paletteV2(false, 'indigo').heat.slice(1, 4)).toEqual(['#9789DA', '#624BD5', '#2E0EC6']);
  });
});

describe('the sun’s colours, Pace’s clock’s now (ACT-63)', () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  it.each(ACCENTS.flatMap((a) => [true, false].map((dark) => [a, dark] as const)))(
    '%s, dark %s: its words read, the round in hand and the bead are seen, and a ray goes one way from the rim to its tip',
    (accent, dark) => {
      const p = paletteV2(dark, accent);
      const sun = sunV2(dark, accent);
      expect(contrast(p.text, sun.core)).toBeGreaterThanOrEqual(7);
      expect(contrast(sun.words, sun.core)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(sun.hot, sun.core)).toBeGreaterThanOrEqual(3);
      expect(contrast(sun.hot, sun.rim)).toBeGreaterThanOrEqual(3);
      expect(contrast(sun.bead, p.bg)).toBeGreaterThanOrEqual(3);
      expect(contrast(sun.fresh, p.bg)).toBeGreaterThanOrEqual(3);
      const steps = [sun.in, sun.mid, sun.hot, sun.tip].map((c) => contrast(c, p.bg));
      expect(steps).toEqual([...steps].sort((x, y) => x - y));
      // From half way out it reads on the ground; light's inner colour is seen too (a short ray is that colour alone).
      expect(steps[2]).toBeGreaterThanOrEqual(4.5);
      expect(steps[1]).toBeGreaterThanOrEqual(2.9);
      if (!dark) expect(steps[0]).toBeGreaterThanOrEqual(1.7);
    },
  );

  it('an accent it doesn’t know takes the default’s', () => {
    expect(sunV2(true, 'x' as AccentName)).toEqual(sunV2(true, DEFAULT_ACCENT));
  });
});

describe('Home’s glow in light', () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  /** The accent at `alpha` over the ground, as the screen composites it. */
  const over = (color: string, alpha: number, ground: string) =>
    '#' +
    [0, 1, 2]
      .map((i) => Math.round(channel(color, i) * alpha + channel(ground, i) * (1 - alpha)))
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('');
  const alphaAt = (stops: readonly { offset: number; opacity: number }[], offset: number) => {
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1];
      const b = stops[i];
      if (offset <= b.offset)
        return a.opacity + ((offset - a.offset) / (b.offset - a.offset)) * (b.opacity - a.opacity);
    }
    return 0;
  };

  it.each(ACCENTS)(
    '%s: clearly there behind the top bar; grey text and links readable wherever it reaches',
    (accent) => {
      const p = paletteV2(false, accent);
      expect(p.hero).not.toBeNull();
      const stops = p.hero!;
      // Visible: at least a fifth of the accent at the top.
      expect(stops[0].opacity).toBeGreaterThanOrEqual(0.2);
      // The top bar's ink stays readable over it.
      expect(contrast(p.text, over(stops[0].color, stops[0].opacity, p.bg))).toBeGreaterThanOrEqual(4.5);
      // From Home's first grey line down, every grey text and link over it.
      for (let t = HERO_FIRST_TEXT_OFFSET; t <= 1; t += 0.02) {
        const ground = over(stops[0].color, alphaAt(stops, t), p.bg);
        expect(contrast(p.secondary, ground)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.link, ground)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it.each(ACCENTS)('%s: reaches past the header and fades out with no edge (the box users saw)', (accent) => {
    const stops = paletteV2(false, accent).hero!;
    // Still there just under the header (~110pt of 340), not gone above it.
    expect(alphaAt(stops, 110 / HERO_SHAPE.light.height)).toBeGreaterThanOrEqual(0.06);
    // Never brighter further down, and nothing at the end.
    for (let i = 1; i < stops.length; i++) expect(stops[i].opacity).toBeLessThanOrEqual(stops[i - 1].opacity);
    expect(stops[stops.length - 1].opacity).toBe(0);
    // It ends flat: the last tenth changes by under 0.2% of the accent.
    expect(alphaAt(stops, 0.9)).toBeLessThan(0.002);
    // Steps between stops small enough not to band.
    for (let i = 1; i < stops.length; i++) expect(stops[i - 1].opacity - stops[i].opacity).toBeLessThan(0.08);
  });

  it.each([
    ['indigo', true],
    ['crimson', true],
  ] as const)('%s in dark: eases out too (no straight drop to nothing)', (accent, isDark) => {
    const stops = paletteV2(isDark, accent).hero!;
    expect(stops.length).toBeGreaterThanOrEqual(5);
    expect(stops[stops.length - 1].opacity).toBe(0);
    expect(stops[stops.length - 2].opacity).toBeLessThan(0.08);
  });

  it('dark is as it was', () => {
    expect(paletteV2(true, 'indigo').hero?.[0]).toEqual({ offset: 0, color: '#2E0EC6', opacity: 0.45 });
    expect(paletteV2(true, 'crimson').hero?.[0]).toEqual({ offset: 0, color: '#3E0812', opacity: 1 });
    expect(paletteV2(true, 'jade').hero).toBeNull();
  });
});

describe('the accent (Settings → Appearance)', () => {
  function AccentProbe() {
    const { accent, setAccent } = useDesign();
    const { palette, theme } = useTheme();
    return (
      <>
        <Text testID="accent">{`${accent}|${palette.primary}|${theme.accent}`}</Text>
        <Text onPress={() => setAccent('crimson')}>crimson</Text>
      </>
    );
  }

  it('switches the whole palette live and is kept on the device', async () => {
    await AsyncStorage.setItem('@revisely_theme_v2', 'light');
    render(
      <DesignProvider initial={{}}>
        <ThemeProvider>
          <AccentProbe />
        </ThemeProvider>
      </DesignProvider>,
    );
    await act(async () => {});
    // Indigo until something else is chosen.
    expect(screen.getByTestId('accent').props.children).toBe('indigo|#624BD5|#624BD5');
    fireEvent.press(screen.getByText('crimson'));
    expect(screen.getByTestId('accent').props.children).toBe('crimson|#DC1433|#DC1433');
    expect(await AsyncStorage.getItem('@revisely_accent')).toBe('crimson');
  });

  it("follows the account: its choice once loaded, Indigo when it hasn't chosen", async () => {
    await AsyncStorage.setItem('@revisely_theme_v2', 'light');
    mockAppUser = { accent: 'crimson' };
    const ui = () => (
      <DesignProvider initial={{ accent: 'jade' }}>
        <ThemeProvider>
          <DesignGateForAccent />
          <AccentProbe />
        </ThemeProvider>
      </DesignProvider>
    );
    const { rerender } = render(ui());
    await act(async () => {});
    expect(screen.getByTestId('accent').props.children).toMatch(/^crimson\|/);
    mockAppUser = {};
    rerender(ui());
    await act(async () => {});
    expect(screen.getByTestId('accent').props.children).toMatch(/^indigo\|/);
  });

  it('the picker offers Indigo, Crimson and Jade with swatches, and reports a new choice', async () => {
    await AsyncStorage.setItem('@revisely_theme_v2', 'light');
    const onChange = jest.fn();
    render(wrap(<AccentPicker value="indigo" onChange={onChange} />));
    await act(async () => {});
    expect(screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual(['Indigo', 'Crimson', 'Jade']);
    fireEvent.press(screen.getByTestId('accent-indigo'));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('accent-jade'));
    expect(onChange).toHaveBeenCalledWith('jade');
  });
});

describe('ThemeContext in the new design', () => {
  function Mode() {
    const { themeMode, isDark, theme } = useTheme();
    return <Text testID="mode">{`${themeMode}|${isDark}|${theme.bg}`}</Text>;
  }
  const renderTheme = async () => {
    render(
      <DesignProvider initial={{}}>
        <ThemeProvider>
          <Mode />
        </ThemeProvider>
      </DesignProvider>,
    );
    await act(async () => {});
    return screen.getByTestId('mode').props.children as string;
  };

  it('this binary pins light mode, so "System" falls back to the classic choice, on the v2 palette', async () => {
    await AsyncStorage.setItem('@revision_buddy_theme', 'dark');
    expect(await renderTheme()).toBe(`dark|true|${paletteDark.bg}`);
    await AsyncStorage.setItem('@revisely_theme_v2', 'light');
    screen.unmount();
    expect(await renderTheme()).toBe(`light|false|${paletteLight.bg}`);
  });

  it('once the binary follows the system, System is the default', async () => {
    const config = Constants.expoConfig as { userInterfaceStyle?: string };
    config.userInterfaceStyle = 'automatic';
    try {
      expect((await renderTheme()).startsWith('system|')).toBe(true);
    } finally {
      delete config.userInterfaceStyle;
    }
  });
});

const wrap = (ui: React.ReactElement) => (
  <DesignProvider initial={{}}>
    <ThemeProvider>{ui}</ThemeProvider>
  </DesignProvider>
);

describe('Home in the new design (a feed)', () => {
  beforeEach(() => AsyncStorage.setItem('@revisely_theme_v2', 'light'));
  const post = (over: Partial<React.ComponentProps<typeof TodayPost>> = {}) => {
    const props: React.ComponentProps<typeof TodayPost> = {
      name: 'Karim',
      initial: 'K',
      status: 'partial',
      pages: [520, 521, 522],
      done: new Set([520, 521]),
      streak: 7,
      memorized: { body: '27.5% of the Quran memorized', fraction: 166 / 604, juz: Array(30).fill(0.27) },
      onPrimary: jest.fn(),
      onMemorization: jest.fn(),
      onJump: jest.fn(),
      catchUp: null,
      onCarryOver: jest.fn(),
      carrying: false,
      ...over,
    };
    render(wrap(<TodayPost {...props} />));
    return props;
  };

  it('today is one post: the pages, the action, and how much is memorized (no juz replies)', async () => {
    const props = post();
    await act(async () => {});
    expect(screen.getByText('Karim')).toBeTruthy();
    expect(screen.getByText('Today · 7-day streak')).toBeTruthy();
    // In progress: where to carry on, then how far today has got.
    expect(screen.getByTestId('today-title')).toHaveTextContent(held(`Continue at Juz${NBSP}27`), {
      exact: false,
    });
    expect(screen.getByTestId('today-progress')).toHaveTextContent('2 of 3');
    expect(screen.queryByTestId('thread-line')).toBeNull();
    expect(screen.queryByText('Juz 26')).toBeNull();
    fireEvent.press(screen.getByTestId('today-cta'));
    expect(props.onPrimary).toHaveBeenCalled();
    expect(screen.queryByTestId('today-carry-over')).toBeNull();
    expect(screen.getByText(/^27\.5% of the Quran memorized/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('today-memorized'));
    expect(props.onMemorization).toHaveBeenCalled();
    // No ⋯ on today: its two actions are behind today's pages.
    expect(screen.queryByTestId('today-post-menu')).toBeNull();
  });

  it('missed pages are one line above today’s action, and "Add to today" adds them', async () => {
    const props = post({
      catchUp: {
        title: 'Missed yesterday · Revise At-Talaq to Al-Mulk',
        label: 'Missed yesterday · Revise At-Talaq to Al-Mulk',
      },
    });
    await act(async () => {});
    expect(screen.getByTestId('today-catch-up')).toHaveTextContent('Missed yesterday · Revise At-Talaq to Al-Mulk');
    fireEvent.press(screen.getByTestId('today-carry-over'));
    expect(props.onCarryOver).toHaveBeenCalled();
    expect(screen.getByText('Add to today')).toBeTruthy();
  });

  it('how much is memorized is always shown (no setting), with its dots; it wraps rather than cutting off', async () => {
    post({ memorized: memorizedText([]) });
    await act(async () => {});
    const line = screen.getByText(/^0% of the Quran memorized/);
    expect(line.props.numberOfLines).toBeUndefined();
    expect(screen.getByTestId('today-memorized').props.accessibilityLabel).toBe(
      '0% of the Quran memorized. Edit memorized pages',
    );
    expect(screen.getByTestId('today-dots')).toBeTruthy();
  });

  it('[MEM-9] Revisely Dev: no memorized line and no juz dots on the post (memorized pages are in Settings and Activity)', async () => {
    post({ memorized: memorizedText([]), memorizedLine: false });
    await act(async () => {});
    expect(screen.queryByTestId('today-memorized')).toBeNull();
    expect(screen.queryByTestId('today-dots')).toBeNull();
    expect(screen.queryByText(/of the Quran memorized/)).toBeNull();
  });

  it('juz dots: thirty, each lit by its juz’s share (half a juz, half a dot); no words, read by VoiceOver', async () => {
    const juz = Array(30).fill(0);
    juz[29] = 1;
    juz[1] = 0.5;
    post({ memorized: { body: '5.0% of the Quran memorized', fraction: 30 / 604, juz } });
    await act(async () => {});
    const row = screen.getByTestId('today-dots');
    expect(row.props.accessibilityRole).toBe('progressbar');
    expect(row.props.accessibilityLabel).toBe('5.0% of the Quran memorized');
    expect(row.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 5 });
    for (let i = 1; i <= 30; i++) expect(screen.getByTestId(`today-dots-${i}`)).toBeTruthy();
    const width = (id: string) =>
      Object.assign({}, ...[screen.getByTestId(id).props.style].flat(3).filter(Boolean)).width;
    expect(width('today-dots-30-lit')).toBe(DOT);
    expect(width('today-dots-2-lit')).toBe(DOT / 2);
    expect(screen.queryByTestId('today-dots-1-lit')).toBeNull();
    // The dots themselves carry no words.
    expect(within(row).queryByText(/%/)).toBeNull();
  });

  it('the dots are the only style: no ring around the mark, no hairline', async () => {
    post();
    await act(async () => {});
    expect(screen.getByTestId('today-dots')).toBeTruthy();
    expect(screen.queryByTestId('today-ring')).toBeNull();
    expect(screen.queryByTestId('today-hairline')).toBeNull();
  });

  it('mixColors steps between two colours', () => {
    expect(mixColors('#000000', '#FFFFFF', 0)).toBe('#000000');
    expect(mixColors('#000000', '#FFFFFF', 1)).toBe('#FFFFFF');
    expect(mixColors('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(mixColors('#2E0EC6', '#9789DA', 2)).toBe('#9789DA');
  });

  it('the percentage: of the 604 pages, one decimal; 0% and 100% at the ends', () => {
    expect(formatPercent(166 / 604)).toBe('27.5%');
    expect(formatPercent(108 / 604)).toBe('17.9%');
    // Under 1%: "under 1%" (Majd, Nov 27 2026: no decimals below 1).
    expect(formatPercent(1 / 604)).toBe('under 1%');
    expect(formatPercent(6 / 604)).toBe('under 1%');
    expect(formatPercent(7 / 604)).toBe('1.2%');
    expect(formatPercent(603 / 604)).toBe('99.8%');
    expect(formatPercent(0)).toBe('0%');
    expect(formatPercent(1)).toBe('100%');
    expect(memorizedText([]).fraction).toBe(0);
  });

  it('the primary button is solid in the accent (Indigo by default); the catch-up button is an outline pill', async () => {
    const props = post({
      catchUp: { title: 'Missed yesterday · Revise At-Talaq to At-Tahrim', label: 'Missed yesterday' },
    });
    await act(async () => {});
    const flat = (id: string) => Object.assign({}, ...[screen.getByTestId(id).props.style].flat(3).filter(Boolean));
    expect(flat('today-cta').backgroundColor).toBe(paletteV2(false, DEFAULT_ACCENT).primary);
    expect(flat('today-carry-over').borderWidth).toBe(1);
    fireEvent.press(screen.getByText('Add to today'));
    expect(props.onCarryOver).toHaveBeenCalled();
  });

  it('[HOME-3] “Change” after where today starts opens Jump to directly: no menu, no Edit schedule here', async () => {
    const props = post();
    await act(async () => {});
    // In the title, after the words, in the accent; held to the last word (two no-break spaces).
    const change = screen.getByTestId('today-change');
    expect(change).toHaveTextContent('Change');
    expect(screen.getByTestId('today-title')).toHaveTextContent(`Continue at Juz${NBSP}27${NBSP}${NBSP}Change`, {
      exact: false,
    });
    fireEvent.press(screen.getByTestId('today-summary'));
    expect(props.onJump).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('today-menu')).toBeNull();
    for (const gone of ['Jump to…', 'Edit schedule', 'Start today at another juz, surah or page']) {
      expect(screen.queryByText(gone)).toBeNull();
    }
  });

  it('not started: "Starts at <surah>  Change" over how much and to where; the line grows with the text', async () => {
    post({ status: 'not_started', pages: Array.from({ length: 20 }, (_, i) => 542 + i), done: new Set() });
    await act(async () => {});
    const title = screen.getByTestId('today-title');
    expect(title).toHaveTextContent(held(`Starts at Al-Mujadila${NBSP}`), { exact: false });
    expect(screen.getByTestId('today-detail')).toHaveTextContent(held(`20${NBSP}pages · to At-Tahrim · Juz${NBSP}28`));
    // Two lines at most, even at the largest text sizes (it shrinks before a third).
    for (const id of ['today-title', 'today-detail']) {
      const t = screen.getByTestId(id);
      expect(t.props.numberOfLines).toBe(2);
      expect(t.props.adjustsFontSizeToFit).toBe(true);
      expect(t.props.maxFontSizeMultiplier).toBe(1.6);
    }
    // The name and streak grow no further than the top bar.
    expect(screen.getByText('Karim').props.maxFontSizeMultiplier).toBe(1.4);
    expect(screen.getByText('Today · 7-day streak').props.maxFontSizeMultiplier).toBe(1.4);
  });

  it('carried in from yesterday, and two ranges: said once in line 2', async () => {
    post({ status: 'not_started', pages: Array.from({ length: 20 }, (_, i) => 538 + i), done: new Set(), carried: 4 });
    await act(async () => {});
    expect(screen.getByTestId('today-detail')).toHaveTextContent(`20${NBSP}pages · 4 from yesterday first`);
  });

  it('[HOME-3] done: a dot, "Done · N pages" with no “Change”, then the surahs and juz; a tap still opens Jump to', async () => {
    const pages = Array.from({ length: 20 }, (_, i) => 522 + i);
    const props = post({ status: 'completed', pages, done: new Set(pages) });
    await act(async () => {});
    expect(screen.getByTestId('today-done-dot', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('today-title')).toHaveTextContent(`Done · 20${NBSP}pages`);
    expect(screen.getByTestId('today-detail')).toHaveTextContent(held(`Adh-Dhariyat → Al-Hadid · Juz${NBSP}27`));
    expect(screen.getByTestId('today-cta')).toHaveTextContent('Review session');
    expect(screen.queryByTestId('today-change')).toBeNull();
    fireEvent.press(screen.getByTestId('today-summary'));
    expect(props.onJump).toHaveBeenCalledTimes(1);
  });

  it('VoiceOver: today’s pages are one button that says what it opens; the Memorized line says it edits', async () => {
    post();
    await act(async () => {});
    const summary = screen.getByTestId('today-summary');
    expect(summary.props.accessibilityRole).toBe('button');
    expect(summary.props.accessibilityLabel).toBe('Continue at Juz 27. 2 of 3 pages done');
    expect(summary.props.accessibilityHint).toBe('Opens Jump to, to start today somewhere else');
    expect(screen.getByTestId('today-memorized').props.accessibilityLabel).toBe(
      '27.5% of the Quran memorized. Edit memorized pages',
    );
  });

  it('nothing to revise yet: today’s line isn’t a button and has no “Change”', async () => {
    const props = post({ pages: [], done: new Set(), status: 'not_started' });
    await act(async () => {});
    const summary = screen.getByTestId('today-summary');
    expect(summary.props.accessibilityRole).toBeUndefined();
    expect(screen.queryByTestId('today-change')).toBeNull();
    fireEvent.press(summary);
    expect(props.onJump).not.toHaveBeenCalled();
  });

  it('sessions read as what was done, then its surahs (never page numbers)', () => {
    const log: RevisionLog = {
      id: 'a',
      date: '2026-10-24',
      assignedPages: [503, 504, 505, 506],
      pagesRevised: [503, 504, 505],
      pagesSkipped: [506],
      weaknessUpdates: [],
      durationMinutes: 24,
    };
    expect(revisionItem(log)).toMatchObject({
      title: 'Revised 3 of 4 pages',
      done: false,
      day: '2026-10-24',
    });
    expect(plainText(revisionItem(log).detail)).toBe('End of Al-Ahqaf · 24 min');
    expect(revisionItem({ ...log, pagesRevised: [503, 504, 505, 506], pagesSkipped: [] })).toMatchObject({
      title: 'Revised 4 pages',
      done: true,
    });
    expect(dayAgo('2026-10-26', '2026-10-26')).toBe('Today');
    expect(dayAgo('2026-10-25', '2026-10-26')).toBe('Yesterday');
    expect(dayAgo('2026-10-12', '2026-10-26')).toBe('2w');
    expect(dayAgo('2026-08-01', '2026-10-26')).toBe('Aug 1');
    expect(dayAgo('2025-08-01', '2026-10-26')).toBe('Aug 1, 2025');
  });

  it('memorized is one short line: the share of the Quran', () => {
    const pages = Array.from({ length: 20 }, (_, i) => ({ pageNumber: 582 + i, status: 'memorized' }) as UserPage);
    expect(memorizedText(pages).body).toBe('3.3% of the Quran memorized');
  });
});

describe('ActionSheet (the ⋯ menu)', () => {
  beforeEach(() => AsyncStorage.setItem('@revisely_theme_v2', 'light'));
  it('runs the chosen action after the sheet is dismissed, and Cancel closes it', async () => {
    const onPress = jest.fn();
    const onClose = jest.fn();
    const ui = (visible: boolean) =>
      wrap(
        <ActionSheet
          visible={visible}
          onClose={onClose}
          title="Session"
          actions={[{ key: 'delete', label: 'Delete session', icon: 'trash-outline', destructive: true, onPress }]}
        />,
      );
    render(ui(true));
    await act(async () => {});
    expect(screen.getByText('Session')).toBeTruthy();
    expect(screen.getByText('Delete session').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ color: paletteLight.red })]),
    );
    fireEvent.press(screen.getByTestId('sheet-cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByText('Delete session'));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onPress).not.toHaveBeenCalled();
    // The parent closes it; once the modal is gone (iOS: onDismiss) the action runs.
    screen.rerender(ui(false));
    const { Modal } = jest.requireActual('react-native');
    act(() => screen.UNSAFE_getByType(Modal).props.onDismiss());
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
