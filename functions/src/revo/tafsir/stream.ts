/**
 * An answer from the tafsir, passed to the phone while the model writes it (REVO-44, Revisely Dev). A long answer that
 * quotes none of the books is never shown (reply.ts), so the stream keeps to that too: up to UNCITED_MAX_WORDS words go
 * at once, and anything past them waits for the answer's first quote. The answer the phone keeps is the finished one.
 *
 * It goes a paragraph at a time, and one that states a ruling never goes, nor what doesn't stand without it (REVO-49,
 * rulings.ts): judged as strictly as the finished answer may be, so what shows while it is written is never more than what
 * stays.
 */
import type { StreamEvents } from '../../coach/stream';
import { UNCITED_MAX_WORDS } from './reply';
import { blocksOf, standing, statesRuling } from './rulings';

const wordCount = (s: string) => (s.trim().match(/\S+/g) ?? []).length;

/** `end` sends the last sentence, once the reply is whole. */
export function tafsirStream(send: (text: string) => void, law = false): StreamEvents & { end(): void } {
  let shown = '';
  /** Whole paragraphs that may go. */
  let held = '';
  /** The paragraph being written. */
  let open = '';
  const keep = standing((x) => statesRuling(x, law));
  let quoted = false;
  const flush = () => {
    if (!held || !(quoted || wordCount(shown + held) <= UNCITED_MAX_WORDS)) return;
    send(held);
    shown += held;
    held = '';
  };
  const take = (blocks: string[]) => {
    held += blocks.map(keep).join('');
    flush();
  };
  return {
    onText(text) {
      open += text;
      const all = blocksOf(open);
      // The last is whole only once the next has begun.
      open = all.pop() ?? '';
      if (all.length) take(all);
    },
    onCitation() {
      quoted = true;
      flush();
    },
    end() {
      const last = blocksOf(open);
      open = '';
      take(last);
    },
  };
}
