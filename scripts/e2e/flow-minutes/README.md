# Minutes each E2E flow takes

One file per flow, `<flow>.json` (the flow's file name in `.maestro/flows/` without `.yaml`): `{"ios": 5, "android": 4}`, the
minutes it takes at its slowest on each platform. A new flow adds its own file (an estimate until it has run), so two PRs
that add flows never edit the same file. Until Dec 7 2026 this was one map, `scripts/e2e/flow-minutes.json`, which every new
flow edited at its end: since Dec 4 it conflicted in 5 of the 13 rebases that had a conflict.

The figures: the longest passing attempt in the `attempts.json` files of E2E runs from Nov 8 to 9 2026 (151 jobs;
`gh run download <run> -p "e2e-*-attempts-*"`), and in the log of #217's run 42619006611, rounded up to half a minute; later
flows, their own estimates. `scripts/e2e/__tests__/shards.test.js` plans `e2e.yml`'s full jobs with them.
