/**
 * An answer from the tafsir, passed to the phone while the model writes it (REVO-44, Revisely Dev). A long answer that
 * quotes none of the books is never shown (reply.ts), so the stream keeps to that too: up to UNCITED_MAX_WORDS words go
 * at once, and anything past them waits for the answer's first quote. The answer the phone keeps is the finished one.
 *
 * It goes a sentence at a time, and one that states a ruling never goes (REVO-49, rulings.ts): judged as strictly as the
 * finished answer may be, so what shows while it is written is never more than what stays.
 */
import type { StreamEvents } from '../../coach/stream';
import { UNCITED_MAX_WORDS } from './reply';
import { sentencesOf, statesRuling } from './rulings';

const wordCount = (s: string) => (s.trim().match(/\S+/g) ?? []).length;

/** `end` sends the last sentence, once the reply is whole. */
export function tafsirStream(send: (text: string) => void, law = false): StreamEvents & { end(): void } {
  let shown = '';
  /** Whole sentences that may go. */
  let held = '';
  /** The sentence being written. */
  let open = '';
  let quoted = false;
  const flush = () => {
    if (!held || !(quoted || wordCount(shown + held) <= UNCITED_MAX_WORDS)) return;
    send(held);
    shown += held;
    held = '';
  };
  const take = (sentences: string[]) => {
    held += sentences.filter((s) => !statesRuling(s, law)).join('');
    flush();
  };
  return {
    onText(text) {
      open += text;
      const all = sentencesOf(open);
      // The last is whole only once the next has begun: "al-Ma'idah 5." may go on as "5.3".
      open = all.pop() ?? '';
      if (all.length) take(all);
    },
    onCitation() {
      quoted = true;
      flush();
    },
    end() {
      const last = sentencesOf(open);
      open = '';
      take(last);
    },
  };
}
