// Recite on the phone (ONDEV-2..5; Majd, Dec 15 2026: "on device recite for 1.0.5 is the way"): the engine in this build
// opens from Recite's pack, and a take runs on it, with the checker's server as the fallback (lib/reciteLive/where). The
// native module ships in the store app from 1.0.5 (modules/recite-engine, a signed store engine only); this switch is
// what lets the store app's JavaScript use it. Off, only Revisely Dev does, as before. On, everyone: the pack downloads
// when the reader opens, and takes go where config/app's `recite.where` and the account's pin say (the phone, with nothing
// set), so turning everyone back to the server needs no app release.
//
// It ships on with the module (the release-native PR), together with MODEL_LICENSE_RELEASED: once the model is on the
// phone, every copy of the app distributes it. releaseGates.test.ts holds both ways. Both read IN_105, as 1.0.5's switches
// do: an E2E build stays the store app before 1.0.5.

import { isDevVariant } from '../variant';
import { IN_105 } from './in105';

export const ON_DEVICE_RECITE_RELEASED = IN_105;

let forTests: boolean | undefined;

export const onDeviceReciteReleased = (): boolean => forTests ?? ON_DEVICE_RECITE_RELEASED;

/** For tests: run as if the switch were on (or off); undefined: as the switch says. */
export function setOnDeviceReciteReleasedForTests(on: boolean | undefined): void {
  forTests = on;
}

/** Whether this app may load the engine and its pack: everyone once released, Revisely Dev until then. */
export const onDeviceReciteOn = (): boolean => onDeviceReciteReleased() || isDevVariant();
