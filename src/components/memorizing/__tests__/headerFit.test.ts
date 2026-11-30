// The memorizing page's header (MEM-16): beside Back, Mark and ?, the surah's name and the line under it are whole, on an SE and
// a Pro Max, at the usual and the largest text, in both languages. An estimate (jest/staticFit); Arabic at CoreText's own 0.5 em.
import { lineWidth } from '../../../../jest/staticFit';
import { i18n, t } from '../../../i18n';
import { surahName } from '../../../lib/passages';
import { spacing } from '../../../theme/spacing';
import { typography } from '../../../theme/typography';
import { ROUND_BUTTON_SIZE } from '../../reader/RoundButton';
import { headerIsTight, MARK_PADDING } from '../useMemorizingPage';

jest.mock('../../activity/MemorizedPagePicker', () => ({ MemorizedPagePicker: () => null }));
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ user: null, pages: [] }) }));
jest.mock('../../../context/ReadingTimerContext', () => ({ useReadingTimer: () => ({ timer: null }) }));

// The header's texts stop at 1.3, Mark's at 1.4 (PillButton).
const HEADER = 1.3;
const width = (s: string, size: number, weight?: string) => [...s].reduce((n, ch) => n + (/[\u0600-\u06ff]/.test(ch) ? 0.5 * size : lineWidth(ch, size, weight)), 0);

afterEach(() => i18n.changeLanguage('en'));

describe.each([['SE', 375], ['Pro', 402], ['Pro Max', 440]] as const)('[MEM-16] on an %s', (_, screen) => {
  it.each([['en', 1], ['en', 1.15], ['en', 3.12], ['ar', 1], ['ar', 3.12]] as const)('%s at ×%s: the name and the line under it are whole', async (lang, scale) => {
    await i18n.changeLanguage(lang);
    const mark = width(t('activity.memorizing.page.mark'), 15 * Math.min(scale, 1.4), '600') + 2 * MARK_PADDING;
    const room = screen - 2 * spacing.sm - 2 * ROUND_BUTTON_SIZE - mark - 3 * spacing.sm;
    const s = Math.min(scale, HEADER);
    const line = headerIsTight(screen, scale) ? t('read.reader.subtitleShort', { page: 604, juz: 30 }) : t('read.reader.subtitle', { page: 604, juz: 30, hizb: 60 });
    expect({ line, fits: width(line, typography.caption.fontSize! * s) <= room }).toEqual({ line, fits: true });
    for (let sura = 1; sura <= 114; sura++) {
      const name = surahName(sura);
      expect({ name, fits: width(name, typography.titleSmall.fontSize! * s, typography.titleSmall.fontWeight as string) <= room }).toEqual({ name, fits: true });
    }
  });
});
