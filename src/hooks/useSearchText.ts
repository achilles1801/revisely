// A search field's text (BEHAVIOUR.md SEARCH-5). The field keeps its own text: it tells the app what was typed, and the app
// never writes that back.
//
// On an iPhone a field with a `value` loses letters. Each letter draws the results, and React Native then writes the text
// it knew back into the field. Letters iOS has waiting go in during that write, unreported, and the write replaces them:
// "ahzab" typed quickly stayed "a" (the E2E runs of Dec 31 2026; github.com/react/react-native/issues/58904).
//
// So give the field `{...search.field}` and no `value` or `defaultValue`, and set its text only through `setText`.
import { useCallback, useMemo, useRef, useState } from 'react';
import type { TextInput, TextInputChangeEvent } from 'react-native';
import { setFieldText } from '../lib/fieldText';

export interface SearchText {
  /** What the field holds. */
  text: string;
  /** Sets the field's text on purpose: cleared, emptied for a sheet opened again, heard, or a search picked again. */
  setText: (text: string) => void;
  focus: () => void;
  /** The TextInput's props. */
  field: {
    ref: (field: TextInput | null | undefined) => void;
    onChange: (event: TextInputChangeEvent) => void;
    onChangeText: (text: string) => void;
  };
}

export function useSearchText(): SearchText {
  const [text, setState] = useState('');
  const held = useRef('');
  const input = useRef<TextInput | null>(null);
  /** The field last given its text. React Native takes its ref away and gives it back after every letter: not a new field. */
  const known = useRef<TextInput | null>(null);
  const changes = useRef(0);

  const setText = useCallback((next: string) => {
    if (next === held.current) return;
    held.current = next;
    setState(next);
    if (input.current) setFieldText(input.current, changes.current, next);
  }, []);

  const ref = useCallback((field: TextInput | null | undefined) => {
    input.current = field ?? null;
    if (!field || field === known.current) return;
    known.current = field;
    changes.current = 0;
    // A new field for a search already there (a sheet closed and opened again with its search kept).
    if (held.current) setFieldText(field, 0, held.current);
  }, []);

  const onChange = useCallback((event: TextInputChangeEvent) => {
    // Before onChangeText, as TextInput calls them.
    changes.current = event.nativeEvent.eventCount;
  }, []);

  const onChangeText = useCallback((typed: string) => {
    held.current = typed;
    setState(typed);
  }, []);

  const focus = useCallback(() => input.current?.focus(), []);

  const field = useMemo(() => ({ ref, onChange, onChangeText }), [ref, onChange, onChangeText]);
  return useMemo(() => ({ text, setText, focus, field }), [text, setText, focus, field]);
}
