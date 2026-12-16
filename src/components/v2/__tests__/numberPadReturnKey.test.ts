// A number pad has no return key (SHEET-2). Given one (`returnKeyType`), React Native puts a bar of its own above the keyboard with a
// Done in it, and iOS 26 draws that bar see-through: the floating Done sat over the page, and the journal showed between the Timer sheet
// and the keys (Majd, Dec 7 2026: "clicking notes opens up some weird ui bug"). A sheet's own Done saves; every number pad in the app
// goes without one.
import fs from 'fs';
import path from 'path';

const SRC = path.resolve(__dirname, '../../..');
const NUMBER_PADS = /keyboardType=["{'`]*(number-pad|decimal-pad|phone-pad|numeric|ascii-capable-number-pad)/;

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' ? [] : sources(full);
    return /\.tsx?$/.test(e.name) ? [full] : [];
  });
}

/** Each `<TextInput …>` element's props, as written. */
function textInputs(code: string): string[] {
  const out: string[] = [];
  for (let at = code.indexOf('<TextInput'); at >= 0; at = code.indexOf('<TextInput', at + 1)) {
    // To the tag's end: the first `>` outside braces.
    let depth = 0;
    let end = at;
    for (; end < code.length; end++) {
      const c = code[end];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
    }
    out.push(code.slice(at, end));
  }
  return out;
}

describe('[SHEET-2] a number pad has no return key', () => {
  it('no number pad in the app asks for one (React Native’s see-through Done bar)', () => {
    const offenders = sources(SRC).flatMap((file) =>
      textInputs(fs.readFileSync(file, 'utf8'))
        .filter((props) => NUMBER_PADS.test(props) && /\breturnKeyType=/.test(props))
        .map(() => path.relative(SRC, file)),
    );
    expect(offenders).toEqual([]);
  });

  it('finds one when there is', () => {
    const props = textInputs('<View><TextInput value={a} keyboardType="number-pad" returnKeyType="done" onChangeText={(t) => set(t)} /></View>');
    expect(props).toHaveLength(1);
    expect(NUMBER_PADS.test(props[0]) && /\breturnKeyType=/.test(props[0])).toBe(true);
  });
});
