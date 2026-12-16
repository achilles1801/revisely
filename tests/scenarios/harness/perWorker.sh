#!/usr/bin/env bash
# Each Jest worker its own emulators. Run inside scripts/emulators.sh exec (the first set): this starts a second set on
# other ports and runs <command…> inside both, each set's addresses in REVISELY_EMU_SET_1 and REVISELY_EMU_SET_2
# ("firestore|auth|storage|functions"). harness/workerSet.js gives Jest's worker 1 the first set and worker 2 the second,
# so CI's two files at a time never share an emulator.
#
#   scripts/emulators.sh exec auth,firestore,functions,storage demo-revisely 'tests/scenarios/harness/perWorker.sh <command…>'
#
# Why (Dec 7 2026): the Firestore emulator (cloud-firestore-emulator 1.22.0, the latest) deadlocks when a listener is
# added while a BulkWriter's batch writes are in flight. The listener holds the emulator's ListenStreamManager while it
# waits for those writes, and they need the ListenStreamManager to finish. Then every write to that emulator stops until
# the listening client goes away. Our functions delete with BulkWriter (account deletion; recursiveDelete in the tester
# reset and Load test scenario), and any open phone adds listeners. An account deletion stopped for 55 s beside another
# file's phone (runs 47783865131, 47782933177; #1339's thread dumps). Reproduced alone: a bulk delete of 20,000
# documents takes 0.8 s, and with a second client adding listeners it stalls past 30 s. Sequential batch commits don't.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
[ "$#" -gt 0 ] || { sed -n '2,8p' "$0" >&2; exit 64; }
: "${FIRESTORE_EMULATOR_HOST:?run inside scripts/emulators.sh exec auth,firestore,functions,storage}"
: "${REVISELY_FUNCTIONS_EMULATOR:?run inside scripts/emulators.sh exec with functions}"

export REVISELY_EMU_SET_1="$FIRESTORE_EMULATOR_HOST|$FIREBASE_AUTH_EMULATOR_HOST|$FIREBASE_STORAGE_EMULATOR_HOST|$REVISELY_FUNCTIONS_EMULATOR"
# The second set's emulators start knowing nothing of the first's (its hub, its hosts).
for name in $(compgen -e | grep -E 'EMULATOR' || true); do unset "$name"; done

COMMAND=$(printf '%q ' "$@")
SET_2='export REVISELY_EMU_SET_2="$FIRESTORE_EMULATOR_HOST|$FIREBASE_AUTH_EMULATOR_HOST|$FIREBASE_STORAGE_EMULATOR_HOST|$REVISELY_FUNCTIONS_EMULATOR"'
REVISELY_EMU_PORT_BASE=${REVISELY_EMU_SECOND_PORT_BASE:-21000} REVISELY_EMU_BUILT=1 \
  exec "$ROOT/scripts/emulators.sh" exec auth,firestore,functions,storage demo-revisely "$SET_2; $COMMAND"
