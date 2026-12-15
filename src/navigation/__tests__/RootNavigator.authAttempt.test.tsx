// A sign-in or sign-up that fails keeps what the user typed (BEHAVIOUR.md ACCOUNT-2), on sign-in B's screens (AUTH-3, AUTH-4:
// the welcome, then the email page). The real AuthProvider, RootNavigator and sign-in B together; only Firebase and the native
// sign-in sheets are stood in. Sign-in B's own screens: screens/auth/b/__tests__/SignInB.test. Before the fix, an attempt set the
// launch-time `isLoading`, RootNavigator swapped the sign-in screen for its
// spinner, and a failure mounted it again from scratch: back on "Sign in", every
// field empty, only the error left.
import React from 'react';
import { Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name }: { name: string }) => <Text>{name}</Text> };
});
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-apple-authentication', () => {
  const { Pressable } = require('react-native');
  return {
    isAvailableAsync: jest.fn(async () => true),
    AppleAuthenticationButton: (props: object) => <Pressable {...props} />,
    AppleAuthenticationButtonType: { SIGN_IN: 0, CONTINUE: 1, SIGN_UP: 2 },
    AppleAuthenticationButtonStyle: { WHITE: 0, WHITE_OUTLINE: 1, BLACK: 2 },
  };
});
jest.mock('../../lib/googleAuth', () => ({
  signInWithGoogle: jest.fn(async () => ({ idToken: 'google-id-token' })),
  signOutGoogle: jest.fn(async () => undefined),
  isGoogleAuthAvailable: true,
  statusCodes: { SIGN_IN_CANCELLED: 'cancelled' },
  isErrorWithCode: () => false,
}));
jest.mock('../../lib/appleAuth', () => ({
  signInWithApple: jest.fn(async () => ({ identityToken: 'apple-token', rawNonce: 'nonce', fullName: null })),
}));

// Firebase Auth: answers at launch with "signed out"; each call waits for the test.
const mockAuthChanges: { cb?: (u: unknown) => void } = {};
jest.mock('../../lib/firebase', () => ({
  subscribeToAuthChanges: (cb: any) => {
    mockAuthChanges.cb = cb;
    cb(null);
    return () => {};
  },
  registerUser: jest.fn(),
  loginUser: jest.fn(),
  resetPassword: jest.fn(),
  logoutUser: jest.fn(async () => undefined),
  signInWithGoogleCredential: jest.fn(),
  signInWithAppleCredential: jest.fn(),
}));
jest.mock('firebase/auth', () => ({ getAuth: () => ({ currentUser: null }) }));
jest.mock('expo-constants', () => ({ expoConfig: { extra: { firebase: { apiKey: 'KEY' } } } }));
jest.mock('../../services/firestoreService', () => ({
  getUser: jest.fn(),
  createUser: jest.fn(),
  asAccountCreator: (signIn: () => Promise<unknown>) => signIn(),
}));
jest.mock('../../lib/sentry', () => ({ identifyUser: jest.fn() }));
jest.mock('../../lib/recordings', () => ({ deleteAllRecordings: jest.fn(), forgetCloudDeletes: jest.fn() }));
jest.mock('../../lib/recordingBackupController', () => ({
  discardStoppedBackup: jest.fn(),
  resumeBackup: jest.fn(),
  stopBackup: jest.fn(async () => undefined),
}));

// Past the sign-in screen: the account's own screens are not under test here.
const mockApp = { loading: false, onboardingComplete: false, connectionNeeded: false };
jest.mock('../../context/AppContext', () => ({ useApp: () => mockApp }));
jest.mock('../MainNavigator', () => {
  const { Text } = require('react-native');
  return { MainNavigator: () => <Text>main</Text> };
});
jest.mock('../OnboardingNavigator', () => {
  const { Text } = require('react-native');
  return { OnboardingNavigator: () => <Text>onboarding</Text> };
});

import { RootNavigator } from '../RootNavigator';
import { AuthProvider } from '../../context/AuthContext';
import { DesignProvider } from '../../design/DesignContext';
import { ThemeProvider } from '../../context/ThemeContext';
import * as firebase from '../../lib/firebase';
import * as firestoreService from '../../services/firestoreService';
import * as googleAuth from '../../lib/googleAuth';


const fb = firebase as jest.Mocked<typeof firebase>;
const store = firestoreService as jest.Mocked<typeof firestoreService>;

/** A promise the test settles. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
const authError = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });

async function show() {
  await AsyncStorage.setItem('@revisely_theme_v2', 'light');
  render(
    <DesignProvider initial={{}}>
      <ThemeProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </ThemeProvider>
    </DesignProvider>,
  );
  await act(async () => {});
  expect(screen.getByTestId('signin-welcome')).toBeTruthy();
}

const valueOf = (id: string) => screen.getByTestId(id).props.value;
const title = () => screen.getByTestId('email-title').props.children;
const errorText = (id = 'email-error') => [screen.getByTestId(`${id}-text`).props.children].flat().filter((c) => c != null).join('');
const submitState = () => screen.getByTestId('email-submit').props.accessibilityState;

/** Never the launch's spinner in the screen's place, and the page shown is the same one throughout. */
function stillOn(page: 'signin-welcome' | 'email-page') {
  expect(screen.queryByTestId('root-loading')).toBeNull();
  expect(screen.getByTestId(page)).toBeTruthy();
}

/** The email page, creating (it opens so). */
async function fillSignUp() {
  await act(async () => fireEvent.press(screen.getByTestId('signin-email')));
  expect(title()).toBe('Create your account');
  fireEvent.changeText(screen.getByTestId('field-name'), 'Maryam');
  fireEvent.changeText(screen.getByTestId('field-email'), 'maryam@example.com');
  fireEvent.changeText(screen.getByTestId('field-password'), 'secret-pass');
}

/** The email page, signing in. */
async function fillSignIn() {
  await act(async () => fireEvent.press(screen.getByTestId('signin-email')));
  await act(async () => fireEvent.press(screen.getByTestId('email-switch')));
  fireEvent.changeText(screen.getByTestId('field-email'), 'maryam@example.com');
  fireEvent.changeText(screen.getByTestId('field-password'), 'wrong-pass');
}

const realOS = Platform.OS;
afterEach(() => {
  Platform.OS = realOS;
});

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockApp.loading = false;
  mockApp.onboardingComplete = false;
});

describe.each(['ios', 'android'] as const)('[ACCOUNT-2] on %s', (os) => {
  beforeEach(() => {
    Platform.OS = os;
  });

  it('a sign-up that fails ("already registered") keeps the mode, the name, the email and the password', async () => {
    await show();
    await fillSignUp();
    const attempt = deferred<never>();
    fb.registerUser.mockReturnValue(attempt.promise);

    await act(async () => {
      fireEvent.press(screen.getByTestId('email-submit'));
    });
    // In progress: on the button, with the page still there.
    stillOn('email-page');
    expect(submitState()).toMatchObject({ busy: true });
    expect(fb.registerUser).toHaveBeenCalledWith('maryam@example.com', 'secret-pass', 'Maryam');

    await act(async () => {
      attempt.reject(authError('auth/email-already-in-use'));
    });
    stillOn('email-page');
    expect(title()).toBe('Create your account');
    expect(valueOf('field-name')).toBe('Maryam');
    expect(valueOf('field-email')).toBe('maryam@example.com');
    expect(valueOf('field-password')).toBe('secret-pass');
    expect(screen.getByTestId('email-error')).toBeTruthy();
    expect(submitState()).toMatchObject({ busy: false });
  });

  it('a sign-in that fails (wrong password) keeps the email and the password', async () => {
    await show();
    await fillSignIn();
    const attempt = deferred<never>();
    fb.loginUser.mockReturnValue(attempt.promise);

    await act(async () => {
      fireEvent.press(screen.getByTestId('email-submit'));
    });
    stillOn('email-page');
    expect(submitState()).toMatchObject({ busy: true });

    await act(async () => {
      attempt.reject(authError('auth/invalid-credential'));
    });
    stillOn('email-page');
    expect(title()).toBe('Sign in with email');
    expect(valueOf('field-email')).toBe('maryam@example.com');
    expect(valueOf('field-password')).toBe('wrong-pass');
    expect(screen.getByTestId('email-error')).toBeTruthy();
  });

  it('Google refused by Firebase: the welcome stays, with the friendly error (not the raw one)', async () => {
    await show();
    const attempt = deferred<never>();
    fb.signInWithGoogleCredential.mockReturnValue(attempt.promise);

    await act(async () => {
      fireEvent.press(screen.getByTestId('signin-google'));
    });
    stillOn('signin-welcome');
    expect(screen.getByTestId('signin-google').props.accessibilityState).toMatchObject({ busy: true });

    await act(async () => {
      attempt.reject(authError('auth/user-disabled'));
    });
    stillOn('signin-welcome');
    expect(errorText('signin-error')).toBe('This account has been disabled');
  });

  it("Google's own sheet failing shows its message, and the welcome stays", async () => {
    await show();
    (googleAuth.signInWithGoogle as jest.Mock).mockRejectedValueOnce(new Error('Google Play services are not available'));

    await act(async () => {
      fireEvent.press(screen.getByTestId('signin-google'));
    });
    stillOn('signin-welcome');
    expect(errorText('signin-error')).toBe('Google Play services are not available');
    expect(fb.signInWithGoogleCredential).not.toHaveBeenCalled();
  });

  it('a sign-up that works: the page until Firebase signs the account in, then the account (onboarding), as before', async () => {
    await show();
    await fillSignUp();
    const user = { uid: 'u1', email: 'maryam@example.com', displayName: 'Maryam', photoURL: null };
    const registered = deferred<typeof user>();
    fb.registerUser.mockReturnValue(registered.promise as never);
    const lookup = deferred<null>();
    store.getUser.mockReturnValue(lookup.promise as never);
    store.createUser.mockResolvedValue({} as never);

    await act(async () => {
      fireEvent.press(screen.getByTestId('email-submit'));
    });
    stillOn('email-page');
    expect(submitState()).toMatchObject({ busy: true });

    // Firebase signs the new account in: the app takes over (AppContext's own
    // loading covers the account until it has loaded; here it has).
    await act(async () => {
      registered.resolve(user);
      mockAuthChanges.cb!(user);
    });
    expect(screen.queryByTestId('email-page')).toBeNull();
    expect(screen.getByText('onboarding')).toBeTruthy();

    // Sign-up still creates the account's documents.
    await act(async () => {
      lookup.resolve(null);
    });
    expect(store.createUser).toHaveBeenCalledWith({ uid: 'u1', email: 'maryam@example.com', displayName: 'Maryam' });
    expect(screen.getByText('onboarding')).toBeTruthy();
  });
});

describe('[ACCOUNT-2] on ios, Apple', () => {
  beforeEach(() => {
    Platform.OS = 'ios';
  });

  it('Apple refused by Firebase: the welcome stays, with the friendly error', async () => {
    await show();
    const attempt = deferred<never>();
    fb.signInWithAppleCredential.mockReturnValue(attempt.promise);

    await act(async () => {
      fireEvent.press(screen.getByTestId('signin-apple'));
    });
    stillOn('signin-welcome');

    await act(async () => {
      attempt.reject(authError('auth/network-request-failed'));
    });
    stillOn('signin-welcome');
    expect(errorText('signin-error')).toBe('Network error. Please check your connection');
  });
});
