#!/bin/sh
# Revisely Dev's backend (dev-backend.yml): develop's head, when dev doesn't have it yet.
#   dev-backend.sh check    prints needed=true or needed=false, deploys nothing
#   dev-backend.sh deploy   looks again, and deploys (deployed=<commit> in GITHUB_OUTPUT)
#   dev-backend.sh record <commit>   keeps that commit as dev's, unless a newer one is kept already
#
# What is deployed is always the checked-out commit, and the workflow checks out develop's head, not the commit its push
# was for. So a push GitHub started no run for goes out with the next one, whatever that one changed (Nov 30 2026: one
# merge commit started none, and nothing noticed), and a run that starts late never takes dev back to its own older
# commit (9bfdeb8a's started ten minutes late the same night).
#
# The commit on dev is the git ref refs/deploys/dev-backend. A ref, not GitHub's API: the API's allowance for Actions ran
# out for an hour on Nov 30 2026, and every workflow that asked it something failed; git isn't counted there. Left alone: dev has a newer commit than this one, or nothing of the backend changed since the one it has.
# FORCE=true (by hand) deploys in the second case too, never in the first. Runs hold the concurrency group dev-backend,
# so looking and deploying are one step.
#
# Reads FORCE and, to deploy, PROJECT.
set -eu

MODE=${1:?check, deploy or record}
PRODUCTION=revision-buddy-3a398
REF=refs/deploys/dev-backend
COMMIT=$(git rev-parse HEAD)

# Functions a branch not yet in develop owns on dev (deployed by hand from it), which develop's older copies must not
# overwrite. Empty it in the change that brings them to develop.
HOLD=''

# What dev's backend is made of. The workflow and this script too: a change to either deploys once.
PATHS='functions firestore.rules firestore.indexes.json storage.rules firebase.json .github/workflows/dev-backend.yml .github/scripts/dev-backend.sh'

say() { echo "$*" >&2; }

# The commit on dev (nothing: none kept yet). Fails when GitHub can't say.
deployed() {
  for wait in 5 20 0; do
    if line=$(git ls-remote origin "$REF"); then
      printf '%s' "$line" | cut -f 1
      return 0
    fi
    [ "$wait" = 0 ] || sleep "${RETRY_SECONDS:-$wait}"
  done
  return 1
}

# Why there is nothing to deploy over commit $1 (prints nothing: deploy).
why_not() {
  there=$1
  [ -n "$there" ] || { say "No deploy is kept yet."; return 0; }
  if ! git cat-file -e "$there^{commit}" 2>/dev/null && ! git fetch -q origin "$there" 2>/dev/null; then
    say "The commit on dev, $there, isn't in this repository any more."
    return 0
  fi
  if [ "$there" != "$COMMIT" ] && git merge-base --is-ancestor "$COMMIT" "$there"; then
    echo "dev has $there, newer than $COMMIT."
    return 0
  fi
  [ "${FORCE:-}" = true ] && return 0
  # shellcheck disable=SC2086
  if git diff --quiet "$there" "$COMMIT" -- $PATHS; then echo "dev has $there: nothing of its backend changed up to $COMMIT."; fi
}

if [ "$MODE" = check ]; then
  # GitHub can't say: the deploy looks again, and stops if it still can't.
  if ! there=$(deployed); then echo "needed=true"; exit 0; fi
  reason=$(why_not "$there")
  if [ -n "$reason" ]; then
    say "::notice title=Dev backend::$reason"
    echo "needed=false"
  else
    say "dev has ${there:-nothing kept}; develop is at $COMMIT."
    echo "needed=true"
  fi
  exit 0
fi

if [ "$MODE" = record ]; then
  commit=${2:?the commit that was deployed}
  there=$(deployed) || { say "::error title=Dev backend::GitHub couldn't say which commit is kept for dev."; exit 1; }
  if [ -n "$there" ] && { git cat-file -e "$there^{commit}" 2>/dev/null || git fetch -q origin "$there" 2>/dev/null; } &&
    [ "$there" != "$commit" ] && git merge-base --is-ancestor "$commit" "$there"; then
    echo "A newer commit is kept already: $there."
    exit 0
  fi
  git push -q --force-with-lease="$REF:$there" origin "$commit:$REF"
  echo "Kept: $commit."
  exit 0
fi

[ "$MODE" = deploy ] || { say "check, deploy or record, not '$MODE'."; exit 1; }
if [ -z "${PROJECT:-}" ] || [ "$PROJECT" = "$PRODUCTION" ]; then
  say "::error::PROJECT must name the dev project, never production (it is '${PROJECT:-unset}')."
  exit 1
fi
if ! there=$(deployed); then
  say "::error title=Dev backend::GitHub couldn't say which commit is on dev, so nothing was deployed. Run it again."
  exit 1
fi
reason=$(why_not "$there")
if [ -n "$reason" ]; then
  echo "::notice title=Dev backend::$reason Nothing to deploy."
  exit 0
fi

# The firebase-tools the scenario suite pins (tests/scenarios/package.json).
#
# Nothing on the dev project is ever deleted from here: the functions in this source are deployed by name, and
# without --force (which deleted every function and index the source lacked). Until Nov 16 2026 each deploy
# deleted Revisely Console's functions and indexes, which live on a branch (#583) and were deployed by hand, so
# the console went down with every develop merge that touched functions. A function or index taken out of the
# source now stays on dev until it is deleted by hand (`firebase functions:delete <name> --project revisely-dev`).
VERSION=$(node -p "require('./tests/scenarios/package.json').devDependencies['firebase-tools'] || require('./tests/scenarios/package.json').dependencies['firebase-tools']")
npm --prefix functions run build
FUNCTIONS=$(cd functions && HOLD="$HOLD" node -e "
  const hold = new Set((process.env.HOLD || '').split(/\s+/).filter(Boolean));
  const m = require('./lib/index.js');
  const names = Object.keys(m).filter((k) => m[k] && m[k].__endpoint && !hold.has(k));
  process.stdout.write(names.map((k) => 'functions:' + k).join(','));
")
if [ -z "$FUNCTIONS" ]; then
  say "::error::No functions found in functions/lib."
  exit 1
fi
echo "Deploying $(echo "$FUNCTIONS" | sed 's/functions://g'); held back: ${HOLD:-none}"
npx -y "firebase-tools@$VERSION" deploy --only "firestore,storage,$FUNCTIONS" --project "$PROJECT" --non-interactive
echo "::notice title=Dev backend::Deployed $COMMIT to $PROJECT (held back: ${HOLD:-none})."

# Kept once it is out, never before (the workflow's record job: only that one may write). Not kept: the next run deploys
# once more, which changes nothing.
[ -z "${GITHUB_OUTPUT:-}" ] || echo "deployed=$COMMIT" >> "$GITHUB_OUTPUT"
