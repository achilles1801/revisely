/**
 * For a question asked anywhere in Revo (not from the mushaf): is it about the Qur'an, and which ayat? One small
 * Haiku 5.5 call (212 tokens in, measured; a fraction of a cent) before the answer. Only then does the answer come
 * from the tafsir; every other question goes to Revo as before.
 */
import type { MessagesRequest } from '../../coach/call';
import { COACH_MODEL } from '../../coach/pricing';
import { AYAH_COUNTS } from './ayat';

export const LOCATE_MODEL = COACH_MODEL;
export const LOCATE_MAX_TOKENS = 200;
/** At most this many ayat from a range are answered from. */
export const LOCATE_MAX_AYAT = 15;

export const LOCATE_SYSTEM = [
  "You find where in the Qur'an a question is about. Reply with the JSON object only.",
  "- about_quran is true when the question asks what an ayah or passage means, what happens in it, who someone in it is, or why something in it is so, including a story or a person of the Qur'an (\"why was Musa afraid of the snake?\"). Questions about the person's own revision, memorizing, plan, progress or the app are false, and so are rulings (fiqh).",
  "- ayat: the passage the question is about, as surah, first ayah and last ayah (Hafs numbering), at most 15 ayat; a second range only when the question is about two places. An empty list when you can't tell where it is.",
].join('\n');

/**
 * The same for the next question of a conversation about the Qur'an (REVO-44): its words alone often don't say ("And what
 * happened next?", "What does al-Sa'di say?"), so it is read with where the conversation has been. Its own prompt: a first
 * question's request stays as it was measured.
 */
export const LOCATE_NEXT_SYSTEM = [
  "You find where in the Qur'an the next question of a conversation is about. Reply with the JSON object only.",
  "- You are given the ayat the conversation is about, its last turns, and the next question.",
  "- about_quran is true when the next question goes on with what the conversation was about (\"And what happened next?\", \"Why?\", \"Who was he?\", \"What does al-Sa'di say?\", \"So is that allowed?\"), asks what it teaches or means for them, or asks about another ayah, passage, story or person of the Qur'an, or when you can't tell. It is false only when it is plainly about something else: the person's own revision, memorizing, plan, progress or prayers, the app, or only thanks or a greeting.",
  "- ayat: an empty list when the next question is about the same ayat, or you can't tell which. Only when it is about another place: that passage, as surah, first ayah and last ayah (Hafs numbering), at most 15 ayat.",
].join('\n');

/** Before the question itself, at the end of what the step is given. */
export const NEXT_QUESTION = 'The next question: ';
/** How much of a turn's answer the step reads: enough to see what it was about. */
const NEXT_ANSWER_CHARS = 300;
/** The conversation's last turns the step reads. */
const NEXT_TURNS = 3;

const SCHEMA = {
  type: 'object',
  properties: {
    about_quran: { type: 'boolean' },
    ayat: {
      type: 'array',
      items: {
        type: 'object',
        properties: { surah: { type: 'integer' }, from: { type: 'integer' }, to: { type: 'integer' } },
        required: ['surah', 'from', 'to'],
        additionalProperties: false,
      },
    },
  },
  required: ['about_quran', 'ayat'],
  additionalProperties: false,
};

export function buildLocateRequest(question: string): MessagesRequest {
  return {
    model: LOCATE_MODEL,
    max_tokens: LOCATE_MAX_TOKENS,
    thinking: { type: 'disabled' },
    system: [{ type: 'text', text: LOCATE_SYSTEM }],
    messages: [{ role: 'user', content: question }],
    output_config: { format: { type: 'json_schema', schema: SCHEMA } },
  };
}

/** The next question of a conversation about the ayat `place` (in words), with its last turns, oldest first. */
export function buildLocateNextRequest(question: string, place: string, turns: readonly { question: string; answer: string }[]): MessagesRequest {
  const before = turns.slice(-NEXT_TURNS).map((t) => `They asked: ${t.question}\nThey were told: ${t.answer.slice(0, NEXT_ANSWER_CHARS)}`);
  return {
    ...buildLocateRequest(question),
    system: [{ type: 'text', text: LOCATE_NEXT_SYSTEM }],
    messages: [{ role: 'user', content: [`The conversation is about ${place}.`, ...before, '', `${NEXT_QUESTION}${question}`].join('\n') }],
  };
}

export interface Located {
  surah: number;
  from: number;
  to: number;
}

/** The first range the reply names, checked against the Qur'an; null when the question isn't about the Qur'an. */
export function parseLocate(text: string): Located | null {
  let v: { about_quran?: unknown; ayat?: unknown };
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (v?.about_quran !== true || !Array.isArray(v.ayat)) return null;
  for (const r of v.ayat as { surah?: unknown; from?: unknown; to?: unknown }[]) {
    const surah = Number(r?.surah);
    let from = Number(r?.from);
    let to = Number(r?.to);
    if (!Number.isInteger(surah) || surah < 1 || surah > 114) continue;
    const count = AYAH_COUNTS[surah - 1];
    if (!Number.isInteger(from) || !Number.isInteger(to)) continue;
    if (from > to) [from, to] = [to, from];
    from = Math.max(1, from);
    to = Math.min(count, to, from + LOCATE_MAX_AYAT - 1);
    if (from > count) continue;
    return { surah, from, to };
  }
  return null;
}

/**
 * Where the next question of a conversation is: other ayat, the conversation's own ('same'), or not the Qur'an ('not').
 * A reply that can't be read is 'same': what may be about the Qur'an is never left to Revo's own words.
 */
export function parseLocateNext(text: string): Located | 'same' | 'not' {
  let v: { about_quran?: unknown };
  try {
    v = JSON.parse(text);
  } catch {
    return 'same';
  }
  if (v?.about_quran === false) return 'not';
  return parseLocate(text) ?? 'same';
}
