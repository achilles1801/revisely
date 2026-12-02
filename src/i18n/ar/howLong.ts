// Arabic for src/i18n/en/howLong.ts. Words and forms: src/i18n/ar-glossary.md. A reader still has to look at these: they are listed
// in ~/Documents/revisely-handoffs/arabic-words-for-majd.md.
import type { ArStrings } from './types';

export const howLong: NonNullable<ArStrings['howLong']> = {
  hours: '{{hours}} س',
  hoursMinutes: '{{hours}} س {{minutes}}',
  minutes_zero: 'لا دقائق',
  minutes_one: 'دقيقة واحدة',
  minutes_two: 'دقيقتان',
  minutes_few: '{{count}} دقائق',
  minutes_many: '{{count}} دقيقة',
  minutes_other: '{{count}} دقيقة',
  hour_zero: 'لا ساعات',
  hour_one: 'ساعة واحدة',
  hour_two: 'ساعتان',
  hour_few: '{{count}} ساعات',
  hour_many: '{{count}} ساعة',
  hour_other: '{{count}} ساعة',
  both: '{{hours}} و{{minutes}}',
  notCounted: 'وقتك لا يُحسب. شغّل «احسب وقتي» في الإعدادات، ثم المراجعة، أو استخدم المؤقّت.',
  shortMinutes: '{{minutes}} د',
  shortBoth: '{{hours}} س {{minutes}} د',
};
