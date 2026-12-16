// A text that shrinks to fit is drawn at its size when it fits (TEXT-1): shrinkToFit's tenth of a point, and nothing in the app that
// shrinks without it.
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import { PixelRatio, Platform, StyleSheet } from 'react-native';
import { roomToFit, shrinkToFit } from '../shrinkToFit';

const on = (os: 'ios' | 'android', density: number) => {
  jest.replaceProperty(Platform, 'OS', os);
  jest.spyOn(PixelRatio, 'get').mockReturnValue(density);
};
afterEach(() => jest.restoreAllMocks());
const flat = (s: Parameters<typeof roomToFit>[0]) => StyleSheet.flatten(roomToFit(s)) as Record<string, unknown>;

describe('[TEXT-1] a text that shrinks to fit', () => {
  it('has a tenth of a point under it on an iPhone of three pixels a point, given back by the margin', () => {
    on('ios', 3);
    const s = flat([{ fontSize: 20, lineHeight: 25 }, { color: 'red' }]);
    expect(s).toMatchObject({ fontSize: 20, lineHeight: 25, color: 'red', paddingBottom: 0.1, marginBottom: -0.1 });
  });

  it('over what the style has already', () => {
    on('ios', 3);
    expect(flat({ padding: 4, margin: 2 })).toMatchObject({ paddingBottom: 4.1, marginBottom: 1.9 });
    expect(flat({ padding: 4, paddingVertical: 6, marginVertical: 3 })).toMatchObject({ paddingBottom: 6.1, marginBottom: 2.9 });
    expect(flat({ paddingBottom: 1, paddingVertical: 6, marginBottom: -8 })).toMatchObject({ paddingBottom: 1.1, marginBottom: -8.1 });
  });

  it.each([
    ['ios', 2],
    ['android', 2.625],
    ['android', 3],
  ] as const)('nothing is added on %s at %s pixels a point', (os, density) => {
    on(os, density);
    const style = { fontSize: 20 };
    expect(roomToFit(style)).toBe(style);
    expect(shrinkToFit(style)).toEqual({ adjustsFontSizeToFit: true, style });
  });

  it('is never made another way: nothing else in the app names React Native’s prop', () => {
    const src = join(__dirname, '../../..');
    const named: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
          if (name !== '__tests__' && name !== '__fixtures__') walk(path);
        } else if (/\.tsx?$/.test(name)) {
          const code = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
          if (/adjustsFontSizeToFit/.test(code)) named.push(relative(src, path));
        }
      }
    };
    walk(src);
    expect(named).toEqual(['components/v2/shrinkToFit.ts']);
  });
});
