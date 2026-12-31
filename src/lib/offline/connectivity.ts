// Whether the phone has a connection (NetInfo), and getting Firestore back on
// it quickly. Firestore's JavaScript SDK hears nothing about the network in
// React Native: after a failure it waits up to a minute before trying again,
// so when the connection comes back (or the app comes to the front) the
// listeners are restarted at once.

import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { disableNetwork, enableNetwork } from 'firebase/firestore';
import { db } from '../firebase';
import { logger } from '../logger';

/**
 * How long the internet may go without an answer before the phone counts as offline: NetInfo's check here, and
 * Firestore's server (context/AppContext). With no copy of the account on the phone, also how long to wait before
 * saying a connection is needed.
 */
export const SERVER_WAIT_MS = 6_000;

let restarting: Promise<void> | null = null;

/** Restarts Firestore's connection now (pending writes and listeners carry on). */
export function restartFirestore(): Promise<void> {
  if (!restarting) {
    restarting = (async () => {
      try {
        logger.log('[net] restarting Firestore’s connection');
        await disableNetwork(db);
        await enableNetwork(db);
      } catch (err) {
        logger.warn('Could not restart the Firestore connection', err);
      } finally {
        restarting = null;
      }
    })();
  }
  return restarting;
}

/**
 * Calls `onChange(offline)` as the phone goes offline and comes back, and `onBack()` when the connection returns or the
 * app comes to the front.
 *
 * What NetInfo says is two things (SYNC-7):
 * - **No connection** (`isConnected`): the system's own word. Offline at once.
 * - **Connected, but no internet** (`isInternetReachable`): on iOS, one small request NetInfo sends every minute, given
 *   15 s. One that is dropped or late says nothing about the next (a weak spot, Wi-Fi handing over to mobile data, the
 *   app put away while it was on its way), and until Dec 31 2026 it alone put "Offline" on Home for 5 s with the server
 *   answering all along. On Android it is false for a moment each time the phone joins a network. So the question is
 *   asked again at once, and the phone is offline once SERVER_WAIT_MS pass with no answer.
 */
export function watchConnectivity(onChange: (offline: boolean) => void, onBack: () => void): () => void {
  let offline: boolean | null = null;
  // Connected, but the last internet check failed; asking again (null) doesn't change that, only an answer does.
  let failing = false;
  // NetInfo said something was wrong, shown or not: when it clears, what waits is sent.
  let down = false;
  let wait: ReturnType<typeof setTimeout> | null = null;

  const stopWaiting = () => {
    if (wait) clearTimeout(wait);
    wait = null;
  };
  const askAgain = () => {
    stopWaiting();
    // Away from the front the timers stop and the network sleeps: what a check says then is asked again on the way back.
    if (AppState.currentState === 'background') return;
    wait = setTimeout(() => {
      wait = null;
      logger.log(`[net] offline: no answer from the internet for ${SERVER_WAIT_MS / 1000} s`);
      offline = true;
      onChange(true);
    }, SERVER_WAIT_MS);
    NetInfo.refresh().catch(() => undefined);
  };

  const unsubNet = NetInfo.addEventListener((s) => {
    const noConnection = s.isConnected === false;
    const wasFailing = failing;
    if (noConnection || s.isInternetReachable === true) failing = false;
    else if (s.isInternetReachable === false) failing = true;
    // Offline already (a connection back without internet yet): it stays so until the internet answers.
    const next = noConnection || (failing && offline === true);
    const cameBack = down && !noConnection && !failing;
    down = noConnection || failing;
    if (next !== offline || failing !== wasFailing) {
      const word = next ? 'offline' : failing ? 'no answer from the internet, asking again' : 'online';
      logger.log(`[net] NetInfo: ${word} (${s.type}, reachable ${String(s.isInternetReachable)})`);
    }
    offline = next;
    onChange(next);
    if (next || !failing) stopWaiting();
    else if (!wasFailing) askAgain();
    if (cameBack) onBack();
  });
  const appState = AppState.addEventListener('change', (s) => {
    if (s === 'background') stopWaiting();
    if (s !== 'active') return;
    logger.log('[net] back in front');
    if (failing && !offline && !wait) askAgain();
    onBack();
  });
  return () => {
    stopWaiting();
    unsubNet();
    appState.remove();
  };
}
