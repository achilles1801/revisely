// The sun's few words (ACT-57): what each is taken to be as wide as is never less than it is drawn at, or it would be put over something.
import { textWidth } from '../../../jest/textWidth';
import { LABEL_MOST, LABEL_SIZE, labelWidth } from '../sunLabels';

it('a label is never wider than it is taken to be, at any text size', () => {
  const words = [
    'Today',
    'Late',
    'Not yet',
    '1 day ago',
    '24 days ago',
    '365 days ago',
    ...Array.from({ length: 30 }, (_, i) => `Juz ${i + 1}`),
    ...Array.from({ length: 30 }, (_, i) => String(i + 1)),
  ];
  for (const scale of [1, 1.12, LABEL_MOST])
    for (const text of words) {
      // 13 pt's widths, at this size; medium is a little wider than regular.
      expect(textWidth(text, 'meta@13', (LABEL_SIZE * scale) / 13) * 1.05).toBeLessThanOrEqual(labelWidth(text, LABEL_SIZE * scale));
    }
});
