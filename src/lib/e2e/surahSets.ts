// E2E builds only: Your surahs (SEAL-1 to SEAL-7), which is Revisely Dev's until it ships. Off in every other flow.
//
//   revisely://e2e/surah-sets?on=1

let on = false;

export function handleSurahSetsLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/surah-sets\?on=([01])/.exec(url);
  if (!m) return false;
  on = m[1] === '1';
  // eslint-disable-next-line no-console
  console.log(`[e2e] surah-sets ${on ? 'on' : 'off'}`);
  return true;
}

export function e2eSurahSetsOn(): boolean {
  return on;
}
