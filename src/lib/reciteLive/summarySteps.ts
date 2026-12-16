// The steps of a take's summary on one page (RECITE-44, Revisely Dev): its findings, the marks taken off with Not a
// mistake and the words peeked, in the take's order, one on show at a time (pure). Before, Peeked and Removed were rows
// of their own under the finding on show: the compartments Majd's bar asks to fold away ("i shouldn't open it and feel
// like there's 100 different compartments").

import type { Mark } from './contract';

export type SummaryStep =
  | { type: 'finding'; id: string; w: number; mark: Mark }
  | { type: 'removed'; id: string; w: number; mark: Mark }
  | { type: 'peeked'; id: string; w: number; ayah: [number, number]; words: number[] };

/** On one word: a finding first, then a mark taken off, then a peek. */
const RANK: Record<SummaryStep['type'], number> = { finding: 0, removed: 1, peeked: 2 };

/** A peek's step id, by its ayah (the summary lists a peek per ayah). */
export const peekedStepId = (ayah: readonly [number, number]) => `peeked-${ayah[0]}:${ayah[1]}`;

/**
 * The steps in the take's order (word by word). A mark taken off and put back is a finding again under the same id, so
 * the step on show stays on show. A peek with no words is no step.
 */
export function summarySteps(
  findings: readonly Mark[],
  removed: readonly Mark[] = [],
  peeked: readonly { ayah: [number, number]; words: number[] }[] = [],
): SummaryStep[] {
  const steps: SummaryStep[] = [
    ...findings.map((m): SummaryStep => ({ type: 'finding', id: m.id, w: m.w, mark: m })),
    ...removed.filter((m) => !findings.some((f) => f.id === m.id)).map((m): SummaryStep => ({ type: 'removed', id: m.id, w: m.w, mark: m })),
    ...peeked
      .filter((p) => p.words.length > 0)
      .map((p): SummaryStep => ({ type: 'peeked', id: peekedStepId(p.ayah), w: Math.min(...p.words), ayah: p.ayah, words: p.words })),
  ];
  return steps.sort((a, b) => a.w - b.w || RANK[a.type] - RANK[b.type]);
}
