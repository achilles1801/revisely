// Sign-in B's buttons keep Apple's and Google's published rules (BEHAVIOUR.md AUTH-3; Nov 29 2026, signin-button-rules.md
// in the sessions' shared notes). The real welcome; Apple's and Google's sheets and Firebase stand in.
import React from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react-native';
import SignInWelcomeScreen from '../../../src/screens/auth/b/SignInWelcomeScreen';
import { BUTTON_HEIGHT, CAP_BUTTON } from '../../../src/screens/auth/b/providers';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../../../src/components/GoogleGIcon', () => {
  const { View: V } = require('react-native');
  return { GoogleGIcon: ({ size }: { size: number }) => <V testID="google-g" style={{ width: size, height: size }} /> };
});
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('../../../src/context/ThemeContext', () => {
  const { paletteLight, v2ThemeColors } = require('../../../src/theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(false), isDark: false, palette: paletteLight }) };
});
jest.mock('../../../src/context/AuthContext', () => ({
  useAuth: () => ({ signInWithGoogle: jest.fn(), signInWithApple: jest.fn(), clearError: jest.fn(), isSigningIn: false, error: null, signInDropped: false }),
}));
jest.mock('expo-apple-authentication', () => {
  const { View: V } = require('react-native');
  return {
    isAvailableAsync: jest.fn(async () => true),
    AppleAuthenticationButton: (props: object) => <V {...props} />,
    AppleAuthenticationButtonType: { CONTINUE: 1 },
    AppleAuthenticationButtonStyle: { WHITE: 0, BLACK: 2 },
  };
});
// Each sheet stays open until the test is done with it.
jest.mock('../../../src/lib/googleAuth', () => ({
  signInWithGoogle: () => new Promise(() => undefined),
  isGoogleAuthAvailable: true,
  statusCodes: {},
  isErrorWithCode: () => false,
}));
jest.mock('../../../src/lib/appleAuth', () => ({ signInWithApple: () => new Promise(() => undefined) }));

let dims: jest.SpyInstance;
const onPhone = async (width: number, fontScale: number) => {
  dims?.mockRestore();
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 667, scale: 2, fontScale });
  render(<SignInWelcomeScreen />);
  await act(async () => {});
};
afterEach(() => {
  cleanup();
  dims?.mockRestore();
});

const flat = (id: string): Record<string, any> => StyleSheet.flatten(screen.getByTestId(id).props.style as never) ?? {};
/** How faded a node is: the lowest opacity on it or anything it sits in. */
const opacity = (id: string) => {
  let at = screen.getByTestId(id) as ReturnType<typeof screen.getByTestId> | null;
  let least = 1;
  while (at) {
    const o = StyleSheet.flatten(at.props.style as never) as { opacity?: number } | undefined;
    if (typeof o?.opacity === 'number') least = Math.min(least, o.opacity);
    at = at.parent;
  }
  return least;
};

/** What Apple's native button leaves of its frame, above and below its shape: 2.5 pt in all, measured on the SE's pictures. */
const APPLE_INSET = 2.5;

it('[AUTH-3] Apple’s button is drawn at least as tall as Google’s and email’s, with the same round ends', async () => {
  await onPhone(375, 1);
  expect(flat('signin-apple').height - APPLE_INSET).toBeGreaterThanOrEqual(BUTTON_HEIGHT);
  for (const id of ['signin-google', 'signin-email']) {
    expect(flat(id).minHeight).toBe(BUTTON_HEIGHT);
    expect(flat(id).borderRadius).toBe(screen.getByTestId('signin-apple').props.cornerRadius);
  }
});

it('[AUTH-3] Google’s "G" is at least 20 points, 12 before its words', async () => {
  await onPhone(375, 1);
  expect(flat('google-g').width).toBeGreaterThanOrEqual(20);
  const row = within(screen.getByTestId('signin-google')).UNSAFE_getAllByType(View).map((v) => StyleSheet.flatten(v.props.style as never) as Record<string, any>);
  expect(row.find((s) => s?.flexDirection === 'row')?.gap).toBe(12);
});

it('[AUTH-3] while Google’s sheet is up its button keeps the "G" in its colours, and says it is busy', async () => {
  await onPhone(375, 1);
  await act(async () => void fireEvent.press(screen.getByTestId('signin-google')));
  expect(opacity('google-g')).toBe(1);
  expect(screen.getByTestId('signin-google-busy')).toBeTruthy();
  expect(screen.getByTestId('signin-google-label')).toHaveTextContent('Continue with Google');
  expect(screen.getByTestId('signin-google').props.accessibilityState).toMatchObject({ busy: true });
  // The words don't move over for the spinner: it is drawn at the button's end.
  expect(flat('signin-google-busy').position).toBe('absolute');
});

it('[AUTH-3] while Apple’s sheet is up Google’s "G" isn’t faded, only its words and email’s button', async () => {
  await onPhone(375, 1);
  await act(async () => void fireEvent.press(screen.getByTestId('signin-apple')));
  expect(opacity('google-g')).toBe(1);
  expect(opacity('signin-google-label')).toBeLessThan(1);
  expect(opacity('signin-email')).toBeLessThan(1);
  expect(screen.queryByTestId('signin-google-busy')).toBeNull();
});

it('[AUTH-3] on a 320-point phone at the largest text, Google’s Arabic label keeps to one line, so the pills stay one height', async () => {
  await onPhone(320, 3.571);
  const pill = flat('signin-google');
  const label = flat('signin-google-label');
  expect(screen.getByTestId('signin-google-label').props.maxFontSizeMultiplier).toBe(CAP_BUTTON);
  // «المتابعة باستخدام Google», 17 pt semibold at 1.2 times: 220.4 pt (CoreText, the system font, Nov 29 2026).
  const words = 220.4 * ((label.fontSize * CAP_BUTTON) / 20.4);
  // The foot's gutters, the pill's hairline and padding, the G and its gap.
  const room = 320 - 2 * 16 - 2 * pill.borderWidth - 2 * pill.paddingHorizontal - flat('google-g').width - 12;
  expect(words).toBeLessThanOrEqual(room);
  // One line at that size, in the pill's own padding.
  expect(label.lineHeight * CAP_BUTTON + 2 * pill.paddingVertical + 2 * pill.borderWidth).toBeLessThanOrEqual(BUTTON_HEIGHT);
  // The spinner goes after the words there, never over their end.
  await act(async () => void fireEvent.press(screen.getByTestId('signin-google')));
  expect(flat('signin-google-busy').position).not.toBe('absolute');
});
