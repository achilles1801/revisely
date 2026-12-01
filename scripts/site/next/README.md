# scripts/site/next: what the site will say next

`docs/` is revisely.app as it is. A develop → main merge puts it live, whatever the merge is for. So a change that isn't to be
live yet goes here instead: a file here stands in for the same one in `docs/`, on dev.revisely.app only (wrangler.dev.jsonc builds
`scripts/site/.dev-site` with `scripts/site/dev-site.js` before it deploys; wrangler.jsonc serves `docs/`).

- Change a page: `node scripts/site/dev-site.js start support/index.html`, then edit it here.
- `docs/` changed under a file here (the test says so): bring that change in, then `dev-site.js rebase <file>`.
- Majd says it goes live: `dev-site.js flip <file…>`, which moves it into `docs/`, in a PR that says so. What is waiting, and for
  what, is on `~/Documents/revisely-release/checklist.md`.
- A change meant for the live site goes in `docs/`, then `dev-site.js live`.

`base.json`: the `docs/` file each one was made from. `live.json`: `docs/` as it is meant to be.
