// Puts a text into a native text field by hand: the command React Native's own TextInput sends for a changed `value`, and
// for `clear()` (Libraries/Components/TextInput/TextInput.js). It has no public method for any text but the empty one.
import { codegenNativeCommands, type TextInput } from 'react-native';

interface FieldCommands {
  setTextAndSelection: (field: TextInput, changes: number, text: string, start: number, end: number) => void;
}

const commands = codegenNativeCommands<FieldCommands>({ supportedCommands: ['setTextAndSelection'] });

/** The command's "leave the cursor to the field": it stays where it was from the text's end. */
const KEEP = -1;

/**
 * `changes` is the field's own count of the changes made in it, as its last change event gave it (0 for a new field). A
 * field that has changed since then ignores the write, and tells of that change next: the person's typing wins.
 */
export function setFieldText(field: TextInput, changes: number, text: string): void {
  commands.setTextAndSelection(field, changes, text, KEEP, KEEP);
}
