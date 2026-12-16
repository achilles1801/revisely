#!/usr/bin/env node
/**
 * Is Revo a domain expert of Revisely Dev (REVO-50)? Asks the real model, with this checkout's prompt as Revisely Dev
 * sends it (a tester), every question in revo-bank/questions.js: where things are, how to do things, and how each
 * number is worked out. Writes the answers with a first check of each fact and of the card offered; read them and
 * score each right, half or wrong against the question's `answer` (Dec 2 2026: 39 right before REVO-50, 65 after).
 *
 *   cd functions && npm run build && ANTHROPIC_API_KEY=... node scripts/revo-bank.js <label> [--only 1,2] [--out <dir>]
 *
 * Cost: a full run is 67 questions to claude-sonnet-5-5, the system prompt cached after the first: about $0.45
 * (Dec 2 2026: $0.42). The revisely-dev key can be passed in without being printed, as functions:secrets:access
 * ANTHROPIC_COACH_KEY --project revisely-dev's output. It is read from the environment, sent only to
 * api.anthropic.com, never written or printed. When the app changes, change a question's `answer` with the reference
 * (functions/src/revo/devReference.ts).
 */
const fs = require('fs');
const path = require('path');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const LABEL = process.argv[2] || 'run';
const ONLY = arg('--only', null)?.split(',').map(Number);
const lib = path.join(__dirname, '..', 'lib');
const OUT = arg('--out', path.join(require('os').homedir(), 'Documents/revisely-research/revo-expert'));
const { ANTHROPIC_URL, ANTHROPIC_VERSION } = require(path.join(lib, 'coach/call.js'));
const { buildAskRequest } = require(path.join(lib, 'revo/prompt.js'));
const { parseReply } = require(path.join(lib, 'revo/reply.js'));
const { contextPages, validateContext } = require(path.join(lib, 'revo/validate.js'));
const BANK = require('./revo-bank/questions.js');
const key = process.env.ANTHROPIC_API_KEY;
if (!key) { console.error('Set ANTHROPIC_API_KEY'); process.exit(2); }

const DAY = '2026-11-05';
const shift = (n) => { const [y, m, d] = DAY.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
// A made-up tester in Revisely Dev: Juz 28 to 30 memorized, 20 a day, 6 of today's 20 done, a 12-day streak.
const ctx = {
  app: 'dev',
  totals: { memorizedPages: 60, revisedWithin7Days: 60, revisedWithin30Days: 60, daysWithSession30: 27, streakDays: 12, sessions30: 27,
    weakPages: 2, moderatePages: 10, strongPages: 48, weakRevisedLast7Days: 4, pagesPerDay7: 17.9, pagesPerDay30: 18.1, plannedPerDay: 20 },
  today: { plannedPages: 20, revisedPages: 6, carriedPages: 0, doneEarlier: 0, otherPages: 0, minutes: 14, memorizedPages: 0, nextPages: range(548, 561), weakNext: [548, 549], done: false },
  weakPages: [548, 549],
  week: [...range(-6, -1).map((k) => ({ day: shift(k), pages: 20, planned: 20, done: true })), { day: DAY, pages: 6, planned: 20, done: false }],
  streak: { days: 12, atRisk: null },
  passages: { today: 'Juz 28', startsAt: 'Al-Mujadila', next: 'Al-Hashr 17 to At-Tahrim · Juz 28', nextAt: 'Al-Hashr, ayah 17' },
  localTime: '18:40',
};
validateContext(ctx);

async function ask(q) {
  const body = buildAskRequest({ day: DAY, question: q, context: ctx, attached: [], memory: [], history: [], tester: true });
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(ANTHROPIC_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': ANTHROPIC_VERSION }, body: JSON.stringify(body) });
    const json = await res.json();
    if (res.status === 429 || res.status >= 500) { await new Promise((r) => setTimeout(r, 4000 * (attempt + 1))); continue; }
    if (!res.ok) throw new Error(`Anthropic answered ${res.status}: ${json?.error?.type ?? 'error'}`);
    const text = (json.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    return { reply: parseReply(text, new Set(contextPages(ctx)), { firstTurn: true, dev: true }), raw: text, usage: json.usage ?? {} };
  }
  throw new Error('Anthropic kept refusing');
}
const said = (r) => !r ? '' : [r.text, r.textAfter, r.action?.title, r.action?.detail, r.also?.title].filter(Boolean).join('\n').replace(/'/g, '’');

(async () => {
  const out = [];
  let inTok = 0, outTok = 0, cacheR = 0, cacheW = 0;
  for (const [i, b] of BANK.entries()) {
    const n = i + 1;
    if (ONLY && !ONLY.includes(n)) continue;
    const r = await ask(b.q);
    inTok += r.usage.input_tokens ?? 0; outTok += r.usage.output_tokens ?? 0; cacheR += r.usage.cache_read_input_tokens ?? 0; cacheW += r.usage.cache_creation_input_tokens ?? 0;
    const all = said(r.reply);
    const facts = b.facts.map(([label, re]) => ({ label, ok: re.test(all) }));
    const a = r.reply?.action;
    const card = a ? (a.kind === 'openScreen' ? `${a.screen}${a.section ? ':' + a.section : ''}${a.tab ? ':' + a.tab : ''}` : a.kind) : null;
    const actions = [r.reply?.action, r.reply?.also].filter(Boolean).map((x) => (x.kind === 'openScreen' ? x.screen : x.kind));
    out.push({ n, area: b.area, q: b.q, expected: b.answer, screen: b.screen, text: r.reply?.text ?? null, textAfter: r.reply?.textAfter ?? null,
      card, cardTitle: a?.title ?? null, actions, facts, raw: r.reply ? undefined : r.raw.slice(0, 300) });
    console.log(`${n}/${BANK.length} facts ${facts.filter((f) => f.ok).length}/${facts.length} cards ${actions.join('+') || '-'} (want ${b.screen ?? '-'})`);
  }
  // Sonnet 5.5: $2 in, $10 out, $2.50 cache write, $0.10 cache read, per million.
  const cost = (inTok * 2 + outTok * 10 + cacheW * 2.5 + cacheR * 0.1) / 1e6;
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `results-${LABEL}.json`);
  fs.writeFileSync(file, JSON.stringify({ when: new Date().toISOString(), cost, out }, null, 1));
  console.log(`wrote ${file}, about $${cost.toFixed(2)}`);
})().catch((e) => { console.error(String(e.message ?? e)); process.exit(1); });
