// A new mistake's bloom (RECITE-42): its glow must go with it. On Majd's iPhone (Dec 11 2026) a bloom's boxShadow, on the very
// view whose opacity the bloom fades, stayed on a hidden page as a black pill in an amber ring between 21:74 and 21:75.

import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { MarkBlooms } from '../MarkBloom';
import type { Mark } from '../../../lib/reciteLive/contract';

jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));

const words = require('../../../lib/recite/__fixtures__/quranWords').quranWords();
const all = { includeHiddenElements: true };

describe('[RECITE-42] a bloom fades as one, its glow with it', () => {
  it('the view that fades and grows carries no glow; the wash and its glow are inside it', () => {
    const w = words.verseFirstWord(1, 2);
    const mark: Mark = { id: 'm', w, ayah: [1, 2], kind: 'word', sure: 'clear' };
    render(<MarkBlooms page={words.pageOf(w)} scale={0.4} words={words} marks={[mark]} colourOf={() => '#F5A623'} />);
    const faded = StyleSheet.flatten(screen.getByTestId('mark-bloom-word', all).props.style);
    expect(faded.boxShadow).toBeUndefined();
    expect(faded.backgroundColor).toBeUndefined();
    const wash = StyleSheet.flatten(screen.getByTestId('mark-bloom-word-wash', all).props.style);
    expect(wash.backgroundColor).toBe('#F5A623');
    expect(wash.boxShadow).toEqual([expect.objectContaining({ color: '#F5A623' })]);
    // Inside the view that fades: one opacity for both.
    expect(screen.getByTestId('mark-bloom-word', all).findByProps({ testID: 'mark-bloom-word-wash' })).toBeTruthy();
  });
});
