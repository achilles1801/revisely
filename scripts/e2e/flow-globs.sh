#!/usr/bin/env bash
# The `flows` input of an E2E run by hand (e2e.yml), as the globs .maestro/run.sh expands under .maestro/flows. Each
# word is a flow's name, with or without .yaml (34-memorization-collect), or a glob ('06-*'). A word that matches no
# flow fails at once, naming it and the flows it looks like, before any runner starts. On Dec 7 2026 two runs by hand
# were given '34-memorization-collect' without .yaml: Maestro found no such file, and each run spent 18 minutes on a
# macOS runner to fail.
#
#   scripts/e2e/flow-globs.sh '<flows>'   prints the globs, space-separated, in the order given;
#                                          says on stderr what each word runs
#   FLOWS_DIR: where the flows are (.maestro/flows)
set -euo pipefail
DIR=${FLOWS_DIR:-.maestro/flows}
# Split on spaces only: never expanded against the folder this runs in.
read -ra words <<<"${1:-}"
out=()
for word in "${words[@]}"; do
  if compgen -G "$DIR/$word" >/dev/null; then glob=$word
  elif compgen -G "$DIR/$word.yaml" >/dev/null; then glob=$word.yaml
  else
    like=$(compgen -G "$DIR/${word%.yaml}*" | head -5 | xargs -n1 basename 2>/dev/null | tr '\n' ' ' || true)
    echo "::error::flows: '$word' is no flow in $DIR.${like:+ Like it: ${like% }.} Give a flow's name, with or without .yaml (34-memorization-collect), or a glob ('06-*')." >&2
    exit 1
  fi
  echo "flows: '$word' runs $(compgen -G "$DIR/$glob" | xargs -n1 basename | tr '\n' ' ')" >&2
  out+=("$glob")
done
echo "${out[*]:-}"
