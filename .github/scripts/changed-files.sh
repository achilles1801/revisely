#!/usr/bin/env bash
# The files a change holds, one path a line, a renamed file by both its names (ci.yml `plan`, e2e.yml `changes`).
#
#   changed-files.sh pr                    a PR (PR, HEAD_SHA, BASE_SHA), or a stack's whole change (STACK_BASE_SHA)
#   changed-files.sh compare <base> <head>
#
# From GitHub's API; when it refuses, from git. Neither: prints nothing and fails, and the caller plans everything.
# On Nov 30 2026 the Actions token's allowance ran out, and for an hour every PR failed in the step that lists its
# files. Fetching isn't counted against it. REPO is owner/name; GH_TOKEN is for the API only.
set -euo pipefail

# A git list never holds less than the API's:
# - the API's is the change from the merge base to the head; with more than one merge base (two branches merged into
#   each other), which one it takes isn't ours to know, so every merge base's change counts;
# - --no-renames gives a rename as a file gone and a file new: both names, however alike the two are;
# - it has no limit (the API lists 3,000 files of a PR, 300 of a comparison).
from_git() {
  local base=$1 head=$2 url=${CHANGED_FILES_URL:-https://github.com/$REPO.git} work bases b
  work=$(mktemp -d)
  # Commits alone, to find where the two part (a second and 1.5 MB).
  git init -q --bare "$work/commits" || return 1
  git -C "$work/commits" fetch -q --filter=tree:0 "$url" "$base" "$head" || return 1
  bases=$(git -C "$work/commits" merge-base --all "$base" "$head") || return 1
  # Then those commits' own trees, with no history and no files: enough to see which paths differ. In a folder of its
  # own: where the commits are, git takes it that their trees are too.
  git init -q --bare "$work/trees" || return 1
  # shellcheck disable=SC2086
  git -C "$work/trees" fetch -q --depth=1 --filter=blob:none "$url" $bases "$head" || return 1
  for b in $bases; do
    git -C "$work/trees" -c core.quotePath=false diff-tree -r --no-renames --name-only "$b" "$head" > "$work/one" || return 1
    cat "$work/one" >> "$work/all"
  done
  sort -u "$work/all"
  rm -rf "$work"
}

case "${1:-}" in
  pr)
    base=${STACK_BASE_SHA:-$BASE_SHA} head=$HEAD_SHA
    if [ -n "${STACK_BASE_SHA:-}" ]; then
      api() { gh api "repos/$REPO/compare/$base...$head" --jq '.files[] | .filename, (.previous_filename // empty)'; }
    else
      api() { gh api --paginate "repos/$REPO/pulls/$PR/files" --jq '.[] | .filename, (.previous_filename // empty)'; }
    fi ;;
  compare)
    base=$2 head=$3
    api() { gh api "repos/$REPO/compare/$base...$head" --jq '.files[] | .filename, (.previous_filename // empty)'; } ;;
  *) sed -n '2,6p' "$0" >&2; exit 64 ;;
esac

# Whole or not at all: an API that refuses on its second page has already printed the first.
list() { [ -z "$1" ] || printf '%s\n' "$1"; }
if files=$(api); then
  list "$files"
elif files=$(from_git "$base" "$head"); then
  echo "::notice title=CI::GitHub's API refused the list of changed files: they were listed from git." >&2
  list "$files"
else
  echo "::warning title=CI::Couldn't list the changed files, from GitHub's API or from git: everything runs." >&2
  exit 1
fi
