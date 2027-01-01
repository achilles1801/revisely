// A search field keeps its own text (SEARCH-5), with React Native's own TextInput: what the app gives the native field as
// someone types, and when it writes into it. An iPhone loses the letters typed while the app's copy of the text is put back
// (github.com/react/react-native/issues/58904), so as they type the app must give it nothing.
import React from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { useSearchText, type SearchText } from '../useSearchText';

// The real field and the real command, down to what reaches the phone.
jest.mock('react-native/Libraries/Components/TextInput/TextInput', () =>
  jest.requireActual('react-native/Libraries/Components/TextInput/TextInput'),
);
jest.mock('../../lib/fieldText', () => jest.requireActual('../../lib/fieldText'));
const mockSent = jest.fn();
jest.mock('react-native/Libraries/ReactNative/RendererProxy', () => ({
  ...jest.requireActual('react-native/jest/mocks/RendererProxy'),
  dispatchCommand: (_field: unknown, command: string, args: unknown[]) => mockSent(command, args),
}));

// The schedule's list picker has the sheet library's field, over Gesture Handler's, over React Native's.
jest.mock('@gorhom/bottom-sheet/lib/commonjs/hooks', () => {
  const internal = {
    animatedKeyboardState: { get: () => ({}), set: () => undefined },
    textInputNodesRef: { current: new Set() },
  };
  return { useBottomSheetInternal: () => internal };
});
const SheetTextInput: typeof TextInput = jest.requireActual(
  '@gorhom/bottom-sheet/lib/commonjs/components/bottomSheetTextInput/BottomSheetTextInput',
).default;

let search: SearchText;
function Screen({ open = true, Field = TextInput }: { open?: boolean; Field?: typeof TextInput }) {
  search = useSearchText();
  return (
    <View>
      {open ? <Field {...search.field} testID="field" /> : null}
      <Text testID="results">{search.text}</Text>
    </View>
  );
}

const field = () => screen.getByTestId('field');
const results = () => screen.getByTestId('results').props.children;
let changes = 0;
/** The field's text is now this, as its change event says. */
function typed(text: string) {
  changes += 1;
  fireEvent(field(), 'change', { nativeEvent: { text, eventCount: changes, target: 1 } });
}

beforeEach(() => {
  changes = 0;
  mockSent.mockClear();
});

describe('a search field (SEARCH-5)', () => {
  it('as someone types, the results follow and the app gives the field no text', () => {
    render(<Screen />);
    for (const text of ['a', 'ah', 'ahz', 'ahza', 'ahzab']) {
      typed(text);
      expect(results()).toBe(text);
      expect(field().props.text).toBeUndefined();
    }
    expect(mockSent).not.toHaveBeenCalled();
  });

  it('Arabic, and a word the keyboard corrects: the results follow the field, which is left alone', () => {
    render(<Screen />);
    for (const text of ['ا', 'ال', 'الف', 'الفاتحه', 'الفاتحة', 'الفاتحة ']) typed(text);
    expect(results()).toBe('الفاتحة ');
    typed('Yunis');
    typed('Yunus ');
    expect(results()).toBe('Yunus ');
    expect(field().props.text).toBeUndefined();
    expect(mockSent).not.toHaveBeenCalled();
  });

  it('cleared, and given a text on purpose: written once, for the change the field last told of', () => {
    render(<Screen />);
    typed('a');
    typed('ah');
    act(() => search.setText(''));
    expect(results()).toBe('');
    expect(mockSent.mock.calls).toEqual([['setTextAndSelection', [2, '', -1, -1]]]);
    act(() => search.setText('قل هو الله أحد'));
    expect(results()).toBe('قل هو الله أحد');
    expect(mockSent).toHaveBeenLastCalledWith('setTextAndSelection', [2, 'قل هو الله أحد', -1, -1]);
    // Typing goes on from there, and the same text again writes nothing.
    typed('قل هو الله أحد ا');
    act(() => search.setText('قل هو الله أحد ا'));
    expect(mockSent).toHaveBeenCalledTimes(2);
  });

  it('a field closed and opened again shows the search kept, and an emptied one nothing', () => {
    const view = render(<Screen />);
    typed('mulk');
    view.rerender(<Screen open={false} />);
    view.rerender(<Screen />);
    // A new field: none of its changes counted yet.
    expect(mockSent.mock.calls).toEqual([['setTextAndSelection', [0, 'mulk', -1, -1]]]);
    mockSent.mockClear();
    view.rerender(<Screen open={false} />);
    act(() => search.setText(''));
    view.rerender(<Screen />);
    expect(results()).toBe('');
    expect(mockSent).not.toHaveBeenCalled();
  });

  it("the sheet library's field too: typed, cleared, closed and opened again", () => {
    const view = render(<Screen Field={SheetTextInput} />);
    for (const text of ['m', 'mu', 'mulk']) typed(text);
    expect(results()).toBe('mulk');
    expect(field().props.text).toBeUndefined();
    expect(mockSent).not.toHaveBeenCalled();
    view.rerender(<Screen Field={SheetTextInput} open={false} />);
    view.rerender(<Screen Field={SheetTextInput} />);
    expect(mockSent.mock.calls).toEqual([['setTextAndSelection', [0, 'mulk', -1, -1]]]);
    act(() => search.setText(''));
    expect(mockSent).toHaveBeenLastCalledWith('setTextAndSelection', [0, '', -1, -1]);
  });

  // Android's own TextInput isn't loaded here (React Native picks one as it loads), so this is what the field is given.
  it('on Android the field has a plain value, always its text, and nothing is written into it by hand', () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'android');
    const { result } = renderHook(() => useSearchText());
    const made = {} as TextInput;
    for (const text of ['م', 'مل', 'mulk']) {
      act(() => result.current.field.onChangeText(text));
      expect(result.current.field.value).toBe(text);
    }
    // Closed and opened again with its search, cleared, and given the text it starts with before it is there.
    act(() => result.current.field.ref(null));
    act(() => result.current.field.ref(made));
    expect(result.current.field.value).toBe('mulk');
    act(() => result.current.setText(''));
    expect(result.current.field.value).toBe('');
    act(() => result.current.field.ref(null));
    act(() => result.current.setText('Majd'));
    act(() => result.current.field.ref({} as TextInput));
    expect(result.current.field.value).toBe('Majd');
    expect(mockSent).not.toHaveBeenCalled();
    platform.restore();
  });

  it('on an iPhone it is given none', () => {
    const { result } = renderHook(() => useSearchText());
    act(() => result.current.setText('Majd'));
    expect(result.current.field).not.toHaveProperty('value');
  });
});
