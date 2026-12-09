// E2E builds only: takes shown by their mistakes as Revisely Dev has them (RECITE-40, lib/reciteCheck/settings'
// takesByMistakes), until they ship. Flows that check the store app's percentage leave it off.
//
//   revisely://e2e/mistakes-first?on=1

let on = false;

export function handleMistakesFirstLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/mistakes-first\?on=([01])/.exec(url);
  if (!m) return false;
  on = m[1] === '1';
  // eslint-disable-next-line no-console
  console.log(`[e2e] mistakes-first ${on ? 'on' : 'off'}`);
  return true;
}

export function e2eMistakesFirstOn(): boolean {
  return on;
}

// The take's summary on one page (RECITE-44), the same way: revisely://e2e/summary-page?on=1
let page = false;

export function handleSummaryPageLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/summary-page\?on=([01])/.exec(url);
  if (!m) return false;
  page = m[1] === '1';
  // eslint-disable-next-line no-console
  console.log(`[e2e] summary-page ${page ? 'on' : 'off'}`);
  return true;
}

export function e2eSummaryPageOn(): boolean {
  return page;
}
