#!/usr/bin/env bash
# CI's scenario shard (.github/workflows/scenarios.yml): shard <shard> of <count>, the suite <repeat> times, each run
# from empty emulators, two files at a time. Run inside harness/perWorker.sh, so each of Jest's two workers has its own
# emulators (harness/workerSet.js).
#   tests/scenarios/harness/ciShard.sh <shard> <count> <repeat>
set -u
SHARD=${1:?shard} COUNT=${2:?count} REPEAT=${3:-1}
cd "$(dirname "$0")/.."
echo "Emulators: worker 1 on ${REVISELY_EMU_SET_1:-the one set}, worker 2 on ${REVISELY_EMU_SET_2:-the same}"
for run in $(seq 1 "$REPEAT"); do
  echo "Run $run of $REPEAT"
  if [ "$run" -gt 1 ]; then node harness/clearEmulators.js || exit 1; fi
  npx jest --config jest.config.js --ci --maxWorkers=2 --forceExit --shard="$SHARD/$COUNT" || exit 1
done
