// E2E builds only: the memorized pickers by the ayah (MEM-13), which is Revisely Dev's until it ships.
// 26-memorized-by-ayah.yaml turns it on to shoot Memorized pages taking one surah off the Quran's last page, light and dark.
//
//   revisely://e2e/surah-picks?on=1

let on = false;

export function handleSurahPicksLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/surah-picks\?on=([01])/.exec(url);
  if (!m) return false;
  on = m[1] === '1';
  // eslint-disable-next-line no-console
  console.log(`[e2e] surah-picks ${on ? 'on' : 'off'}`);
  return true;
}

export function e2eSurahPicksOn(): boolean {
  return on;
}
