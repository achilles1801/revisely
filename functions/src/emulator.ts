/**
 * Our functions inside the Firebase emulator, for the scenario tests and E2E (TESTING.md). Only in
 * the emulator with a demo- project, never deployed: `inTestEmulator()` is false everywhere else,
 * and then nothing here changes anything.
 *
 * Everything of ours runs as deployed: the callable protocol, auth, App Check (the emulator decodes
 * tokens instead of verifying them), the handlers, the daily limits, the monthly cap's ledger and
 * every Firestore write. Two edges are stand-ins:
 *
 * - **Anthropic.** The Messages API call answers with a reply recorded from the real API
 *   (functions/test-recordings/anthropic, made by functions/scripts/record-anthropic.js), status,
 *   body, usage and cache fields as Anthropic sent them. The request our code built is checked
 *   (URL, headers, body) and logged to `emulator/anthropic/requests`, with any difference from the
 *   request the recording was made with (`drift`), per calling account:
 *   `emulator/anthropic/accounts/<uid>/requests`. That account's `emulator/anthropic/accounts/<uid>`
 *   `mode` picks a failure instead: `rejected` (a recorded 401), `overloaded` (a 529 every attempt)
 *   or `network` (the connection fails every attempt); its `reply` (`{ text, stopReason? }`) puts
 *   that text in the recorded reply, for a test of how our code reads a given answer (a reply cut
  *   off at max_tokens, a chart on a page the model wasn't given), or its `content` (text blocks with citations) an
  *   answer from the tafsir; `replies.<kind>` (`revo-ask`, `revo-tafsir`, …) does the same for one kind of request
  *   only, and `replies['revo-tafsir:<book>']` for an answer from the tafsir whose first document is that book's; its `refuseSchemaWith` (a string) answers a request whose reply schema contains it with the API's 400 for a
  *   schema whose compiled grammar is too large (as Revisely Dev's with the draft was, Nov 26 2026). Per account, so tests running side
  *   by side on one emulator don't change each other's answers. A reply schema is answered as the real API
  *   answered it (test-recordings/anthropic/compiled-schemas.json, made by scripts/check-revo-schemas.js): a schema
  *   it refused gets its 400, and one never checked is a malformed request.
 * - **The clock.** Scenarios and E2E flows run at a test time; a phone's clock and the server's
 *   agree, so a request may carry `X-Revisely-Test-Now` (ms) and the handler's clock follows it.
 */
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import type { Firestore } from 'firebase-admin/firestore';
import { ANTHROPIC_URL, ANTHROPIC_VERSION, BlocksRequest, MessagesRequest } from './coach/call';
import { BOOK_TITLES } from './revo/tafsir/books';
import { LOCATE_NEXT_SYSTEM, NEXT_QUESTION } from './revo/tafsir/locate';
import { TAFSIR_SYSTEM_MARK } from './revo/tafsir/request';

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export function inTestEmulator(env: NodeJS.ProcessEnv = process.env): boolean {
  const project = env.GCLOUD_PROJECT ?? env.GCP_PROJECT ?? '';
  return env.FUNCTIONS_EMULATOR === 'true' && project.startsWith('demo-');
}

export const TEST_NOW_HEADER = 'x-revisely-test-now';

/** The caller's test clock (ms), in the test emulator only; otherwise null (use the real one). */
export function testNow(headers: Record<string, string | string[] | undefined> | undefined): number | null {
  if (!inTestEmulator() || !headers) return null;
  const raw = headers[TEST_NOW_HEADER];
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** What a request is for: the recording that answers it. */
export type RecordingKind = 'revo-ask' | 'revo-review' | 'revo-tafsir' | 'revo-locate' | 'revo-locate-next' | 'coach';

export const REVIEW_INSTRUCTION = 'Write the day in review for this revision day.';

export function kindOf(request: MessagesRequest | BlocksRequest): RecordingKind {
  const system = request.system.map((s) => s.text).join('\n');
  if (system === LOCATE_NEXT_SYSTEM) return 'revo-locate-next';
  if (system.startsWith("You find where in the Qur'an")) return 'revo-locate';
  if (!system.startsWith('You are Revo')) return 'coach';
  if (system.includes(TAFSIR_SYSTEM_MARK)) return 'revo-tafsir';
  const last = request.messages[request.messages.length - 1];
  return last?.role === 'user' && typeof last.content === 'string' && last.content.endsWith(REVIEW_INSTRUCTION) ? 'revo-review' : 'revo-ask';
}

/** The question the step that finds the ayat was asked, or null when the request isn't one. */
export function locatedQuestion(request: MessagesRequest | BlocksRequest): string | null {
  const kind = kindOf(request);
  const content = request.messages[request.messages.length - 1]?.content;
  if (typeof content !== 'string' || (kind !== 'revo-locate' && kind !== 'revo-locate-next')) return null;
  return kind === 'revo-locate' ? content : content.slice(content.lastIndexOf(NEXT_QUESTION) + NEXT_QUESTION.length);
}

/** The book of an answer from the tafsir's first document (its title), or null. */
export function firstBookOf(request: MessagesRequest | BlocksRequest): string | null {
  const content = request.messages[0]?.content;
  const doc = Array.isArray(content) ? (content as { type?: string; title?: string }[]).find((b) => b.type === 'document') : undefined;
  return (Object.keys(BOOK_TITLES) as (keyof typeof BOOK_TITLES)[]).find((b) => BOOK_TITLES[b] === doc?.title) ?? null;
}

/** The request a recording was made with, in short. */
export interface RecordedRequest {
  model: string;
  max_tokens: number;
  thinking: unknown;
  systemSha256: string;
  /** The structured-output schema's hash (Revo's requests); null, or absent from older recordings, when none was sent. */
  outputSchemaSha256?: string | null;
}

export interface Recording {
  recordedAt: string;
  how: string;
  request: RecordedRequest;
  status: number;
  body: unknown;
}

/**
 * A reply schema's hash, as recordings and compiled-schemas.json name it: of the request's whole `output_config` (Revo's
 * carry only `format`; the emulator hashes `{ format }` alone for compiled-schemas.json).
 */
export function schemaSha256(outputConfig: unknown): string {
  return createHash('sha256').update(JSON.stringify(outputConfig)).digest('hex');
}

export function shortRequest(request: MessagesRequest | BlocksRequest): RecordedRequest {
  return {
    model: request.model,
    max_tokens: request.max_tokens,
    thinking: (request as { thinking?: unknown }).thinking ?? null,
    systemSha256: createHash('sha256').update(request.system.map((s) => s.text).join('\n')).digest('hex'),
    outputSchemaSha256: request.output_config ? schemaSha256(request.output_config) : null,
  };
}

/** What the real API did with a reply schema (functions/scripts/check-revo-schemas.js), by its hash. */
export interface CompiledSchema {
  name: string;
  model: string;
  checkedAt: string;
  compiled: boolean;
  /** The API's own words when it refused it. */
  error?: string;
  /** How it was checked, when not by check-revo-schemas.js (a real reply recorded with it). */
  how?: string;
}

export function compiledSchemas(): Record<string, CompiledSchema> {
  return (JSON.parse(readFileSync(join(RECORDINGS, 'compiled-schemas.json'), 'utf8')) as { schemas: Record<string, CompiledSchema> }).schemas;
}

/** Where the request differs from the one the recording was made with. */
export function driftOf(now: RecordedRequest, recorded: RecordedRequest): string[] {
  const out: string[] = [];
  if (now.model !== recorded.model) out.push(`model ${recorded.model} → ${now.model}`);
  if (now.max_tokens !== recorded.max_tokens) out.push(`max_tokens ${recorded.max_tokens} → ${now.max_tokens}`);
  if (JSON.stringify(now.thinking) !== JSON.stringify(recorded.thinking)) {
    out.push(`thinking ${JSON.stringify(recorded.thinking)} → ${JSON.stringify(now.thinking)}`);
  }
  if (now.systemSha256 !== recorded.systemSha256) out.push('system prompt changed');
  if ((now.outputSchemaSha256 ?? null) !== (recorded.outputSchemaSha256 ?? null)) out.push('reply schema changed');
  return out;
}

const RECORDINGS = join(__dirname, '..', 'test-recordings', 'anthropic');

function recording(name: string): Recording {
  return JSON.parse(readFileSync(join(RECORDINGS, `${name}.json`), 'utf8')) as Recording;
}

function respond(r: Pick<Recording, 'status' | 'body'>): Response {
  return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'content-type': 'application/json' } });
}

/**
 * A recorded reply as the API streams it (`stream: true`): the server-sent events that add up to it, in the documented
 * order (coach/stream.ts reads them). A text block's citations come before its text, in pieces of a few words.
 */
export function sseOf(body: Record<string, unknown>): string {
  const { content, usage, stop_reason: stopReason, stop_sequence: stopSequence, ...message } = body as {
    content?: Record<string, unknown>[];
    usage?: Record<string, unknown>;
    stop_reason?: unknown;
    stop_sequence?: unknown;
  };
  const events: Record<string, unknown>[] = [
    { type: 'message_start', message: { ...message, content: [], stop_reason: null, stop_sequence: null, usage: { ...usage, output_tokens: 1 } } },
  ];
  (content ?? []).forEach((block, index) => {
    if (block.type !== 'text') {
      events.push({ type: 'content_block_start', index, content_block: block }, { type: 'content_block_stop', index });
      return;
    }
    const { text, citations, ...rest } = block as { text?: unknown; citations?: unknown[] };
    events.push({ type: 'content_block_start', index, content_block: { ...rest, text: '', ...(citations ? { citations: [] } : {}) } });
    for (const citation of citations ?? []) events.push({ type: 'content_block_delta', index, delta: { type: 'citations_delta', citation } });
    for (const piece of String(text ?? '').match(/[\s\S]{1,24}/g) ?? []) events.push({ type: 'content_block_delta', index, delta: { type: 'text_delta', text: piece } });
    events.push({ type: 'content_block_stop', index });
  });
  events.push({ type: 'message_delta', delta: { stop_reason: stopReason ?? null, stop_sequence: stopSequence ?? null }, usage: { output_tokens: usage?.output_tokens ?? 0 } });
  events.push({ type: 'message_stop' });
  return events.map((e) => `event: ${String(e.type)}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

/**
 * The Messages API as the test emulator answers it: a recorded real reply for the kind of request,
 * after checking that our code sent a well-formed one. Throws (a refused connection) in `network`
 * mode, as fetch does.
 */
export function recordedAnthropic(db: Firestore, uid: string | undefined): FetchLike {
  const account = db.doc(`emulator/anthropic/accounts/${uid ?? 'nobody'}`);
  return async (url, init) => {
    const problems: string[] = [];
    if (url !== ANTHROPIC_URL) problems.push(`url ${url}`);
    const headers = (init.headers ?? {}) as Record<string, string>;
    if (!headers['x-api-key']) problems.push('no x-api-key');
    if (headers['anthropic-version'] !== ANTHROPIC_VERSION) problems.push(`anthropic-version ${headers['anthropic-version']}`);
    if (init.method !== 'POST') problems.push(`method ${init.method}`);
    let request: BlocksRequest | null = null;
    try {
      request = JSON.parse(String(init.body)) as BlocksRequest;
    } catch {
      problems.push('body is not JSON');
    }
    if (request && (!Array.isArray(request.messages) || request.messages.length === 0 || request.messages[0].role !== 'user')) {
      problems.push('messages must start with a user turn');
    }
    // A reply schema the real API was never seen to compile (it has an unpublished limit on the grammar's size). Only the
    // format counts: an output_config with no schema (an effort alone) compiles no grammar.
    const format = request?.output_config?.format;
    const schemaSha = format ? schemaSha256({ format }) : null;
    const schema = schemaSha ? compiledSchemas()[schemaSha] : undefined;
    if (schemaSha && !schema) {
      problems.push(`reply schema ${schemaSha.slice(0, 12)} was never checked against the API: run functions/scripts/check-revo-schemas.js`);
    }
    const settings = await account.get();
    const mode = String(settings.get('mode') ?? 'recorded');
    const refuseSchemaWith = settings.get('refuseSchemaWith');
    const kind = request ? kindOf(request) : null;
    const streamed = (request as { stream?: unknown } | null)?.stream === true;
    // `replies.<kind>` is for that kind of request only (a free question asks two: where it is, then the answer), and
    // `replies['revo-tafsir:<book>']` for an answer from the tafsir whose first document is that book's (REVO-47: the
    // chosen books, then each other book on its own).
    const replies = settings.get('replies') as Record<string, unknown> | undefined;
    let perKind = (kind === 'revo-tafsir' && request ? replies?.[`revo-tafsir:${firstBookOf(request)}`] : undefined) ?? replies?.[kind ?? ''];
    // Where a question is, is said of the questions it names, never of every one: until Nov 30 2026 one reply placed all of
    // a test's questions at An-Naml, "What does al-Sa'di say?" too, and a conversation that forgot its ayat passed.
    if (request && (kind === 'revo-locate' || kind === 'revo-locate-next') && perKind !== undefined) {
      const asked = locatedQuestion(request);
      if (!Array.isArray(perKind)) problems.push(`replies['${kind}'] must be a list of { question, text }`);
      perKind = Array.isArray(perKind) ? (perKind as { question?: unknown }[]).find((r) => r.question === asked) : undefined;
    }
    const given = (perKind ?? (kind === 'revo-locate' || kind === 'revo-locate-next' ? undefined : settings.get('reply'))) as { text?: unknown; content?: unknown; stopReason?: unknown } | undefined;
    const answer = kind ? recording(kind) : null;
    const drift = request && answer ? driftOf(shortRequest(request), answer.request) : [];
    await account.collection('requests').add({
      at: Date.now(),
      mode,
      kind,
      problems,
      drift,
      model: request?.model ?? null,
      max_tokens: request?.max_tokens ?? null,
      thinking: (request as { thinking?: unknown } | null)?.thinking ?? null,
      messages: request?.messages ?? null,
      outputSchemaSha256: request ? (shortRequest(request).outputSchemaSha256 ?? null) : null,
      stream: streamed,
    });
    if (problems.length > 0) {
      // As Anthropic answers a malformed request: a 400, which our code treats as no answer.
      return respond({ status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: problems.join('; ') } } });
    }
    if (schema && !schema.compiled) {
      // As the real API answered this schema (compiled-schemas.json): a 400 before the model ran, so nothing billed.
      return respond({ status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: schema.error ?? 'The compiled grammar is too large.' } } });
    }
    if (typeof refuseSchemaWith === 'string' && request?.output_config && JSON.stringify(request.output_config).includes(refuseSchemaWith)) {
      // As the API refuses a reply schema whose compiled grammar is too large: a 400 before the model ran, so nothing
      // billed. These are the words revisely-dev's log has for the second schema Dev tried with the draft (every field
      // required: six refusals, Nov 26 2026, 08:09 to 08:53Z), and check-revo-schemas.js's answer for it. Of the first
      // schema's four refusals (07:10 to 07:28Z) the log has only the 400.
      const message = 'The compiled grammar is too large, which would cause performance issues. Simplify your tool schemas or reduce the number of strict tools.';
      return respond({ status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message } } });
    }
    if (mode === 'network') throw new TypeError('fetch failed');
    if (mode === 'overloaded') return respond(recording('error-529'));
    if (mode === 'rejected') return respond(recording('error-401'));
    // A request with `stream: true` gets its reply as the API streams it.
    const reply = (r: Pick<Recording, 'status' | 'body'>) =>
      streamed && r.status === 200 ? new Response(sseOf(r.body as Record<string, unknown>), { status: 200, headers: { 'content-type': 'text/event-stream' } }) : respond(r);
    if (given && Array.isArray(given.content) && kind === 'revo-tafsir') {
      // A cited answer from the tafsir the test wrote (text blocks with their citations).
      return reply({ status: 200, body: { ...(answer!.body as Record<string, unknown>), content: given.content, stop_reason: 'end_turn' } });
    }
    if (given && typeof given.text === 'string') {
      // The recorded reply with the test's text in it (usage and the rest as recorded).
      const body: Record<string, unknown> = {
        ...(answer!.body as Record<string, unknown>),
        content: [{ type: 'text', text: given.text }],
        stop_reason: typeof given.stopReason === 'string' ? given.stopReason : 'end_turn',
      };
      return reply({ status: 200, body });
    }
    return reply(answer!);
  };
}
