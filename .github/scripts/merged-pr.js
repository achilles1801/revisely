// Whether this push to develop is the merge of a PR whose own CI passed: dev-at-merge.yml publishes only those to
// Revisely Dev. Writes ok=true (or false) for the workflow's steps.
//
//   REPO=owner/name SHA=… MESSAGE="$(git log -1 --format=%B)" node .github/scripts/merged-pr.js
//
// Until Dec 1 2026 the step asked GitHub once, about 5 s after the merge, which PR a commit belongs to, and took an
// error, and an answer that didn't have the PR yet, as "isn't a PR's merge commit". #1211's merge (run 46527347563)
// ended green with nothing published. So:
//   - the merge commit names its PR ("Merge pull request #N from …"), and that PR is asked directly: the list of a
//     commit's PRs is what lags. The PR must say itself that this commit is its merge into develop;
//   - an answer that isn't there yet, or an error, is asked again, for about a minute and a half;
//   - an error is never a no. Only an answer makes a push "not a PR's merge";
//   - a merge that had a PR and publishes nothing is red. Nothing is lost by it: Preview still publishes the commit
//     to Dev after the tests.

const { execFileSync } = require('child_process');
const fs = require('fs');

const BASE = 'develop';
/** Seconds waited after each try that didn't settle it. */
const WAITS = [3, 5, 10, 15, 25, 30];
/** A push whose message names no PR: a list of PRs without one is believed after these. */
const WAITS_UNNAMED = [5, 10];
/** A passed check is on the PR's head long before the merge: these are for an answer that comes late. */
const WAITS_CHECK = [5, 10, 20];

const AFTER = 'Dev gets it after the tests (Preview)';

/** The PR a merge commit's first line names, or null. */
function namedIn(message) {
  const first = String(message || '').split('\n')[0];
  const m = first.match(/^Merge pull request #(\d{1,7}) from /) || first.match(/ \(#(\d{1,7})\)$/);
  return m ? Number(m[1]) : null;
}

/** This PR says this commit is its merge into develop. */
const isMergeOf = (pr, sha) => !!pr && !!pr.merged_at && pr.base === BASE && pr.merge_commit_sha === sha;

/**
 * The PR `sha` merged.
 * @returns {Promise<{pr: {number: number, head: string}} | {none: true} | {error: string}>} none: GitHub answered, and
 *   there is no such PR. error: it didn't answer.
 */
async function findPr({ sha, named, api, sleep }) {
  const waits = named ? WAITS : WAITS_UNNAMED;
  let last = { error: 'not asked' };
  for (let i = 0; i <= waits.length; i++) {
    try {
      if (named) {
        const pr = await api.pull(named); // null: there is no PR with that number
        if (isMergeOf(pr, sha)) return { pr: { number: pr.number, head: pr.head } };
      }
      const found = (await api.pullsOf(sha)).find((pr) => isMergeOf(pr, sha));
      if (found) return { pr: { number: found.number, head: found.head } };
      last = { none: true };
    } catch (e) {
      last = { error: why(e) };
    }
    if (i < waits.length) await sleep(waits[i]);
  }
  return last;
}

/** Whether the PR's head has a passed `Required`: {passed} once GitHub answers, {error} if it doesn't. */
async function requiredPassed({ head, api, sleep }) {
  let last = { error: 'not asked' };
  for (let i = 0; i <= WAITS_CHECK.length; i++) {
    try {
      const checks = await api.requiredChecks(head);
      if (checks.some((c) => c.name === 'Required' && c.conclusion === 'success')) return { passed: true };
      last = { passed: false };
    } catch (e) {
      last = { error: why(e) };
    }
    if (i < WAITS_CHECK.length) await sleep(WAITS_CHECK[i]);
  }
  return last;
}

/**
 * What the run does.
 * @returns {Promise<{ok: boolean, red: boolean, text: string}>}
 */
async function decide({ sha, message, api, sleep }) {
  const named = namedIn(message);
  const found = await findPr({ sha, named, api, sleep });
  if (found.error) return { ok: false, red: true, text: `GitHub didn't say whether ${sha} is a PR's merge (${found.error}), so nothing was published at the merge. ${AFTER}.` };
  if (found.none) {
    if (named) return { ok: false, red: true, text: `${sha} says it merged #${named}, but GitHub doesn't say so, so nothing was published at the merge. ${AFTER}.` };
    return { ok: false, red: false, text: `${sha} isn't a PR's merge commit. ${AFTER}.` };
  }
  const { number, head } = found.pr;
  const check = await requiredPassed({ head, api, sleep });
  if (check.error) return { ok: false, red: true, text: `GitHub didn't say whether #${number}'s Required check passed (${check.error}), so nothing was published at the merge. ${AFTER}.` };
  if (!check.passed) return { ok: false, red: true, text: `#${number} was merged with no passed Required check on ${head}, so nothing was published at the merge. ${AFTER}.` };
  return { ok: true, red: false, text: `#${number} passed its own CI: publishing to Dev now.` };
}

/** An error as one short line that can go in an annotation. */
function why(e) {
  const text = String((e && (e.stderr || e.message)) || e);
  return text.replace(/[\r\n%]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) || 'no answer';
}

/** GitHub's API through `gh`. Anything but an answer throws. */
function githubApi(repo, run = (args) => execFileSync('gh', args, { encoding: 'utf8', timeout: 30_000, stdio: ['ignore', 'pipe', 'pipe'] })) {
  const json = (args) => JSON.parse(run(['api', ...args]));
  const FIELDS = '{number, merged_at, merge_commit_sha, base: .base.ref, head: .head.sha}';
  return {
    pull(number) {
      try {
        return json([`repos/${repo}/pulls/${number}`, '--jq', FIELDS]);
      } catch (e) {
        if (/HTTP 404/.test(String(e && e.stderr))) return null; // an answer: no PR has that number
        throw e;
      }
    },
    pullsOf: (sha) => json([`repos/${repo}/commits/${sha}/pulls?per_page=100`, '--jq', `[.[] | ${FIELDS}]`]),
    requiredChecks: (sha) => json([`repos/${repo}/commits/${sha}/check-runs?check_name=Required&per_page=100`, '--jq', '[.check_runs[] | {name, conclusion}]']),
  };
}

async function main({ sleep = (s) => new Promise((r) => setTimeout(r, s * 1000)) } = {}) {
  const { REPO, SHA, MESSAGE, GITHUB_OUTPUT } = process.env;
  if (!REPO || !/^[0-9a-f]{40}$/.test(SHA || '')) throw new Error('REPO and SHA (a whole commit id) are needed.');
  const out = await decide({ sha: SHA, message: MESSAGE, api: githubApi(REPO), sleep });
  if (GITHUB_OUTPUT) fs.appendFileSync(GITHUB_OUTPUT, `ok=${out.ok}\n`);
  if (out.ok) console.log(out.text);
  else console.log(`::${out.red ? 'error' : 'notice'} title=Revisely Dev::${out.text}`);
  if (out.red) process.exitCode = 1;
}

module.exports = { namedIn, decide, githubApi, main, WAITS, WAITS_UNNAMED, WAITS_CHECK };

if (require.main === module) {
  main().catch((e) => {
    console.log(`::error title=Revisely Dev::${why(e)}`);
    process.exitCode = 1;
  });
}
