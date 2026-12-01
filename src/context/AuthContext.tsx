import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import {
  FirebaseUser,
  registerUser,
  loginUser,
  logoutUser,
  resetPassword,
  subscribeToAuthChanges,
  signInWithGoogleCredential,
  signInWithAppleCredential,
} from '../lib/firebase';
import { getAuth } from 'firebase/auth';
import * as firestoreService from '../services/firestoreService';
import { signOutGoogle } from '../lib/googleAuth';
import { identifyUser } from '../lib/sentry';
import { reportSignInDropped } from '../lib/signInDropped';
import { logger } from '../lib/logger';
import { deleteAllRecordings, forgetCloudDeletes } from '../lib/recordings';
import { discardStoppedBackup, resumeBackup, stopBackup } from '../lib/recordingBackupController';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { clearAccount } from '../lib/offline/accountCache';
import { forgetActivity } from '../lib/activityKept';
import { forgetAtSignOut, forgetEverything } from '../lib/offline/forgetAccount';
import { forgetTime } from '../lib/time/forget';
import { clearOutbox } from '../lib/offline/outbox';
import { settleWithin } from '../lib/timeLimit';
import { t } from '../i18n';

/**
 * How long Firebase Auth may take to check its saved sign-in before the app
 * opens with the account it saved. Offline it answers at once, but on a weak
 * connection it waits for the server (up to 30 s) before it says anything.
 */
export const AUTH_GRACE_MS = 1_500;

/**
 * Delete account always ends (BEHAVIOUR.md ACCOUNT-3): the server's call is limited
 * in firestoreService.deleteAccount, and each step on the phone by these. Stopping the
 * backup waits up to 10 s itself (recordingBackupController.stopBackup).
 */
const STOP_BACKUP_LIMIT_MS = 12_000;
/** Deleting the phone's copy, and signing out, once the server has deleted the account. */
const CLEANUP_STEP_LIMIT_MS = 5_000;

/**
 * The uid of the sign-in Firebase Auth saved on this phone (its own
 * AsyncStorage entry), or null. Only to show that account's copy while Auth
 * checks it: nothing is sent for it until Auth confirms the sign-in.
 */
export async function savedSignInUid(): Promise<string | null> {
  const apiKey = Constants.expoConfig?.extra?.firebase?.apiKey;
  if (!apiKey) return null;
  try {
    const raw = await AsyncStorage.getItem(`firebase:authUser:${apiKey}:[DEFAULT]`);
    const uid = raw ? (JSON.parse(raw) as { uid?: unknown }).uid : null;
    return typeof uid === 'string' && uid.length > 0 ? uid : null;
  } catch {
    return null;
  }
}

/**
 * The sign-in saved on this phone as the app started (AUTH-2). Read as this module loads, before
 * Firebase Auth has asked Google about it: Auth deletes the entry when Google says it is no longer
 * good, and only then answers "nobody".
 */
const savedAtLaunch: Promise<string | null> = savedSignInUid();

interface AuthContextType {
  firebaseUser: FirebaseUser | null;
  isAuthenticated: boolean;
  /**
   * The launch check (Auth reading its saved sign-in), and a sign-out or an
   * account deletion in progress: RootNavigator shows its spinner meanwhile.
   */
  isLoading: boolean;
  /**
   * A sign-in or sign-up in progress (email, Google or Apple). It never sets
   * `isLoading`: the sign-in screen stays and shows it on its button, so a
   * failed attempt keeps what the user typed (BEHAVIOUR.md ACCOUNT-2). Firebase's
   * auth change takes the user on once it works.
   */
  isSigningIn: boolean;
  /**
   * While Firebase Auth is still checking its saved sign-in (a weak
   * connection), the uid it saved: the app shows that account's copy meanwhile.
   */
  provisionalUid: string | null;
  /**
   * A sign-in saved on this phone that Firebase Auth dropped at launch (AUTH-2): the sign-in screen
   * says so until the next sign-in. Never after a sign-out or an account deletion from the app.
   */
  signInDropped: boolean;
  error: string | null;
  /** Firebase's code for `error` (auth/wrong-password…), or null: what sign-in B colours red and offers (AUTH-4). */
  errorCode: string | null;
  // Auth actions
  signUp: (email: string, password: string, name?: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: (idToken: string) => Promise<void>;
  signInWithApple: (
    identityToken: string,
    rawNonce: string,
    fullName?: { givenName?: string | null; familyName?: string | null },
  ) => Promise<void>;
  signOutUser: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [provisionalUid, setProvisionalUid] = useState<string | null>(null);
  const [signInDropped, setSignInDropped] = useState(false);
  // A sign-out or a deletion from the app: Firebase's "nobody" after it is the app's own doing.
  const leaving = useRef(false);
  const [error, setErrorText] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  /** An attempt's error in words, and Firebase's code for a screen that says more about it (sign-in B, AUTH-4). */
  const setError = (message: string | null, code?: string | null) => {
    setErrorText(message);
    setErrorCode(message == null ? null : (code ?? null));
  };

  useEffect(() => {
    let answered = false;
    let live = true;
    const unsubscribe = subscribeToAuthChanges((user) => {
      const first = !answered;
      answered = true;
      if (user) {
        leaving.current = false;
        setSignInDropped(false);
      } else if (first && !leaving.current) {
        // AUTH-2: a sign-in was saved as the app started, and Auth's first answer is "nobody".
        void savedAtLaunch.then((saved) => {
          if (!saved || !live || leaving.current) return;
          setSignInDropped(true);
          void reportSignInDropped();
        });
      }
      setFirebaseUser(user);
      setProvisionalUid(null);
      identifyUser(user?.uid ?? null);
      setIsLoading(false);
    });
    const grace = setTimeout(() => {
      if (answered) return;
      savedSignInUid().then((uid) => {
        if (!answered && uid) setProvisionalUid(uid);
      });
    }, AUTH_GRACE_MS);
    return () => {
      live = false;
      clearTimeout(grace);
      unsubscribe();
    };
  }, []);

  // Each way in creates the account's user document and pages if it has none, with what only it
  // knows (the name typed here, or the one Apple sends on the first sign-in only). While it runs it
  // is their one creator: the account's listeners wait for it (firestoreService.asAccountCreator).
  // Both used to create them on a new account (SYNC-4).
  const signUp = (email: string, password: string, name?: string) =>
    firestoreService.asAccountCreator(async () => {
      setIsSigningIn(true);
      setError(null);
      try {
        const user = await registerUser(email, password, name);

        // Initialize user in Firestore with all 604 pages
        try {
          const existingUser = await firestoreService.getUser(user.uid);
          if (!existingUser) {
            await firestoreService.createUser({
              uid: user.uid,
              email: user.email,
              displayName: name || user.displayName,
            });
            logger.log('New user initialized in Firestore with 604 pages');
          }
        } catch (firestoreErr) {
          logger.error('Failed to initialize Firestore user:', firestoreErr);
          // Don't throw - auth succeeded, Firestore init can be retried
        }
      } catch (err: any) {
        setError(getErrorMessage(err.code), err?.code);
        throw err;
      } finally {
        setIsSigningIn(false);
      }
    });

  const signIn = (email: string, password: string) =>
    firestoreService.asAccountCreator(async () => {
      setIsSigningIn(true);
      setError(null);
      try {
        const user = await loginUser(email, password);

        // Ensure user exists in Firestore (for users who signed up before Firestore integration)
        try {
          const existingUser = await firestoreService.getUser(user.uid);
          if (!existingUser) {
            await firestoreService.createUser({
              uid: user.uid,
              email: user.email,
              displayName: user.displayName,
            });
            logger.log('Existing auth user initialized in Firestore');
          }
        } catch (firestoreErr) {
          logger.error('Failed to check/create Firestore user:', firestoreErr);
        }
      } catch (err: any) {
        setError(getErrorMessage(err.code), err?.code);
        throw err;
      } finally {
        setIsSigningIn(false);
      }
    });

  const signInWithGoogle = (idToken: string) =>
    firestoreService.asAccountCreator(async () => {
      setIsSigningIn(true);
      setError(null);
      try {
        const user = await signInWithGoogleCredential(idToken);

        // Initialize user in Firestore if needed
        try {
          const existingUser = await firestoreService.getUser(user.uid);
          if (!existingUser) {
            await firestoreService.createUser({
              uid: user.uid,
              email: user.email,
              displayName: user.displayName,
              photoURL: user.photoURL,
            });
            logger.log('Google user initialized in Firestore');
          }
        } catch (firestoreErr) {
          logger.error('Failed to initialize Google user in Firestore:', firestoreErr);
        }
      } catch (err: any) {
        setError(getErrorMessage(err.code), err?.code);
        throw err;
      } finally {
        setIsSigningIn(false);
      }
    });

  const signInWithApple = (
    identityToken: string,
    rawNonce: string,
    fullName?: { givenName?: string | null; familyName?: string | null },
  ) =>
    firestoreService.asAccountCreator(async () => {
      setIsSigningIn(true);
      setError(null);
      try {
        const user = await signInWithAppleCredential(identityToken, rawNonce);

        // Apple only sends fullName on the FIRST sign-in. Use it to seed displayName.
        const displayName =
          user.displayName || [fullName?.givenName, fullName?.familyName].filter(Boolean).join(' ') || null;

        try {
          const existingUser = await firestoreService.getUser(user.uid);
          if (!existingUser) {
            await firestoreService.createUser({
              uid: user.uid,
              email: user.email,
              displayName,
              photoURL: user.photoURL,
            });
          }
        } catch (firestoreErr) {
          logger.error('Failed to initialize Apple user in Firestore:', firestoreErr);
        }
      } catch (err: any) {
        setError(getErrorMessage(err.code), err?.code);
        throw err;
      } finally {
        setIsSigningIn(false);
      }
    });

  // Every wait in here is limited, so the spinner always ends (ACCOUNT-3).
  const deleteAccount = async () => {
    leaving.current = true;
    setIsLoading(true);
    setError(null);
    const uid = getAuth().currentUser?.uid;
    try {
      // No upload may land after the server deletes the backup.
      if ((await settleWithin(stopBackup(), STOP_BACKUP_LIMIT_MS)) === 'timed-out') {
        logger.warn('Stopping the backup took too long; deleting anyway');
      }
      try {
        await firestoreService.deleteAccount();
      } catch (err: any) {
        resumeBackup();
        setError(getErrorMessage(err.code) || err?.message || 'Failed to delete account.', err?.code);
        throw err;
      }
      // The account is gone from the server. Nothing below can undo that, or keep
      // the user waiting.
      discardStoppedBackup();
      // Its copy, its unsent changes and the time counted today here go too.
      if (uid) {
        const copy = await settleWithin(
          Promise.all([
            clearAccount(uid),
            clearOutbox(uid),
            forgetActivity(uid),
            forgetTime(uid),
            forgetEverything(uid),
          ]),
          CLEANUP_STEP_LIMIT_MS,
        );
        if (copy !== 'done') logger.warn(`Could not delete the account copy (${copy})`);
      }
      // The server deleted the account's backup; this removes the recordings on
      // this phone, and the backup deletions still queued here.
      if (uid) {
        deleteAllRecordings(uid)
          .then(() => forgetCloudDeletes(uid))
          .catch((err) => logger.warn('Could not delete recordings', err));
      }
      // Firebase Auth signs out by itself once it notices; this makes it now.
      // If it can't in time, the phone shows the account signed out anyway.
      const signedOut = await settleWithin(logoutUser(), CLEANUP_STEP_LIMIT_MS);
      // Anything a screen still up wrote meanwhile.
      if (uid) await settleWithin(forgetEverything(uid), CLEANUP_STEP_LIMIT_MS);
      if (signedOut !== 'done') {
        setFirebaseUser(null);
        setProvisionalUid(null);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const signOutUser = async () => {
    leaving.current = true;
    setIsLoading(true);
    setError(null);
    // Recordings deleted on this phone are deleted from the backup first (a
    // queue left here would only run when this account signs in here again).
    await stopBackup({ flushDeletes: true });
    const uid = getAuth().currentUser?.uid;
    try {
      await logoutUser();
      // The copy of the account on this phone goes, and Activity's; changes not yet sent stay
      // (they go when this account signs in here again). Activity's never holds the signing out up.
      if (uid) await Promise.all([clearAccount(uid), settleWithin(forgetActivity(uid), CLEANUP_STEP_LIMIT_MS)]);
      // Clear the native Google session too so the next sign-in shows the
      // account chooser instead of silently picking the previous account.
      await signOutGoogle();
      discardStoppedBackup();
      // And what the account gives back by itself when it signs in here again. Last: no screen is up to write it back.
      if (uid) await settleWithin(forgetAtSignOut(uid), CLEANUP_STEP_LIMIT_MS);
    } catch (err: any) {
      resumeBackup();
      setError(getErrorMessage(err.code), err?.code);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const sendPasswordReset = async (email: string) => {
    setError(null);
    try {
      await resetPassword(email);
    } catch (err: any) {
      setError(getErrorMessage(err.code), err?.code);
      throw err;
    }
  };

  const clearError = () => {
    setError(null);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        isAuthenticated: !!firebaseUser,
        isLoading,
        isSigningIn,
        provisionalUid,
        signInDropped,
        error,
        errorCode,
        signUp,
        signIn,
        signInWithGoogle,
        signInWithApple,
        signOutUser,
        deleteAccount,
        sendPasswordReset,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

function getErrorMessage(code: string): string {
  switch (code) {
    case 'auth/email-already-in-use':
      return t('auth.errors.emailInUse');
    case 'auth/invalid-email':
      return t('auth.errors.invalidEmail');
    case 'auth/operation-not-allowed':
      return t('auth.errors.notAllowed');
    case 'auth/weak-password':
      return t('auth.errors.weakPassword');
    case 'auth/user-disabled':
      return t('auth.errors.disabled');
    case 'auth/user-not-found':
      return t('auth.errors.noAccount');
    case 'auth/wrong-password':
      return t('auth.errors.wrongPassword');
    case 'auth/invalid-credential':
      return t('auth.errors.invalidCredential');
    case 'auth/too-many-requests':
      return t('auth.errors.tooManyRequests');
    case 'auth/network-request-failed':
      return t('auth.errors.network');
    default:
      return t('auth.errors.other');
  }
}
