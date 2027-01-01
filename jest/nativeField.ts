// A text field as the phone holds it, for tests of a search field (BEHAVIOUR.md SEARCH-5; src/hooks/useSearchText.ts). Jest
// has no native field: React Native's stand-in keeps no text. This keeps what was typed and what the app wrote, with the
// field's own count of its changes, and refuses a write made for an older count, as iOS does. jest.setup.ts puts its
// `setFieldText` in place of src/lib/fieldText's.

/** An element as getByTestId gives it. */
interface Element {
  props: Record<string, unknown>;
  parent: { instance: unknown } | null;
}

interface NativeField {
  text: string;
  changes: number;
  /** Every text the app wrote into it. */
  writes: string[];
}

/** Kept on the field itself: a scenario loads the app in a module registry of its own. */
const KEY = Symbol.for('revisely.nativeField');

function nativeField(field: object): NativeField {
  const held = field as { [KEY]?: NativeField };
  return (held[KEY] ??= { text: '', changes: 0, writes: [] });
}

export function setFieldText(field: object, changes: number, text: string): void {
  const native = nativeField(field);
  if (native.changes !== changes) return;
  native.text = text;
  native.writes.push(text);
}

/** What getByTestId found, as the field on the phone. */
function of(element: Element): NativeField {
  const { value, defaultValue, testID } = element.props;
  if (value !== undefined || defaultValue !== undefined) {
    throw new Error(`${String(testID)} has a value: an iPhone loses letters typed while the results draw. Use useSearchText (SEARCH-5).`);
  }
  return nativeField(element.parent!.instance as object);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the testing library's own, whichever registry it is from
type FireEvent = (element: any, event: string, ...data: unknown[]) => unknown;

/** The field's text changes, by a key or by the keyboard's own correction, and it says so as the phone does. */
export function typeIn(fireEvent: FireEvent, element: Element, text: string): void {
  const native = of(element);
  native.text = text;
  native.changes += 1;
  fireEvent(element, 'change', { nativeEvent: { text, eventCount: native.changes } });
  fireEvent(element, 'changeText', text);
}

/** What the field shows. */
export const shownIn = (element: Element): string => of(element).text;

/** What the app wrote into the field, in order. */
export const writtenIn = (element: Element): readonly string[] => of(element).writes;
