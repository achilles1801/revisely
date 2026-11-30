import React, { createContext, useContext } from 'react';
import { I18nManager, Text as NativeText, type TextProps } from 'react-native';
import { START_TEXT } from '../../i18n/direction';

/** Whether this is already inside a Text: a word in its sentence, whose line the sentence places. */
const InText = createContext(false);

function StartText(props: TextProps) {
  const inText = useContext(InText);
  if (inText) return <NativeText {...props} />;
  return (
    <InText.Provider value>
      <NativeText {...props} style={[START_TEXT, props.style]} />
    </InText.Provider>
  );
}

/** Right to left: text that starts at the right (START_TEXT says why it must be told to). Else React Native's own Text. */
export const textFor = (rtl: boolean) => (rtl ? StartText : NativeText);

/**
 * React Native's Text, to import in its place: in Arabic it starts at the right, as its row does, unless its style says
 * otherwise. In English it is React Native's Text itself, so nothing there can move.
 */
export const Text: React.ComponentType<TextProps> = textFor(I18nManager.isRTL);
