// His picks, the surah he is memorizing and the seals he has seen sealed (SEAL-1, SEAL-3, SEAL-6), as the account keeps them
// (firestore.rules memorizingPicks, activeSurah, sealsSeen).

/** Surah numbers, each once, in order; anything else read as nothing. The rules take at most all 114. */
export function readPicks(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const out = new Set<number>();
  for (const v of value) if (Number.isInteger(v) && v >= 1 && v <= 114) out.add(v);
  return [...out].sort((a, b) => a - b);
}

/** The one surah he is memorizing (SEAL-3): a surah's number, else none. */
export function readActive(value: unknown): number | null {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 114 ? (value as number) : null;
}

/** Juz numbers whose sealing has been shown (SEAL-6), each once, in order. */
export function readSealsSeen(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const out = new Set<number>();
  for (const v of value) if (Number.isInteger(v) && v >= 1 && v <= 30) out.add(v);
  return [...out].sort((a, b) => a - b);
}

/** A pick added or taken away: the list as it is written whole. */
export function togglePick(picks: readonly number[], surah: number): number[] {
  return picks.includes(surah) ? picks.filter((s) => s !== surah) : readPicks([...picks, surah]);
}
