/**
 * Revisely Dev's reference stays true (REVO-50; Majd, Dec 2 2026: "make sure revo is up to date with everything on dev").
 * Like the help topics' review (src/lib/help/__tests__/topics.test.ts):
 * - every Revisely Dev rule about Home, Activity, memorizing, time and the beginner path is in the reference (a [RULE-ID]
 *   after its line), or in REFERENCE_INTERNAL with why (the Dev guide answers it, it is layout, or a later rule replaced it);
 * - every screen in src/navigation/MainNavigator.tsx is one the reference is about (REFERENCE_ROUTES), or one it leaves to
 *   the guides (which name it in their routes), a navigator or the team's own tool;
 * - a rule the reference covers that changes fails here until its lines are read against it again and the review is kept:
 *   UPDATE_REVO_REFERENCE_REVIEWED=1 npx jest src/revo/devReference (from functions/).
 *   The review is a file per rule, reviewed/<RULE-ID>.txt holding the hash of the rule's text it was read against (Dec 6
 *   2026: one shared map of every rule clashed whenever two PRs added nearby rules, and each clash cost a rebase and a CI run).
 */
import { createHash } from 'crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'fs';
import { join } from 'path';
import { DEV_GUIDE_SECTIONS, GUIDE_SECTIONS, NEW_GUIDE_SECTIONS } from './guide';
import { DEV_REFERENCE_WITH_IDS, REFERENCE_INTERNAL, REFERENCE_KINDS, REFERENCE_ROUTES, REFERENCE_SCREENS_INTERNAL } from './devReference';

const ROOT = join(__dirname, '..', '..', '..');
const REVIEWED = join(__dirname, 'reviewed');
/** The rules a user asks "where is it" and "how is it worked out" about. */
const SCOPE = ['HOME', 'ACT', 'MEM', 'BEGIN', 'PATH', 'SESS', 'SET'];

interface Rule {
  id: string;
  dev: boolean;
  text: string;
}

function rules(): Rule[] {
  const lines = readFileSync(join(ROOT, 'BEHAVIOUR.md'), 'utf8').split('\n');
  const out: Rule[] = [];
  let heading = '';
  let cur: Rule | null = null;
  for (const l of lines) {
    if (l.startsWith('#')) {
      heading = l;
      cur = null;
      continue;
    }
    const m = /^- \*\*([A-Z]+-\d+)\.\*\*(.*)$/.exec(l);
    if (m) {
      cur = { id: m[1], dev: heading.includes('(Revisely Dev)') || m[2].trim().startsWith('(Revisely Dev)'), text: l };
      out.push(cur);
    } else if (cur && (l.startsWith('  ') || l === '')) cur.text += `\n${l}`;
    else cur = null;
  }
  for (const r of out) r.text = r.text.trim();
  return out;
}

/** The reference's parts, each with the rule ids written after its lines ("[MEM-14 to MEM-19]" is the six). */
function parts(): { title: string; covers: string[] }[] {
  return DEV_REFERENCE_WITH_IDS.split(/^## /m)
    .filter((p) => p.trim())
    .map((p) => {
      const title = p.split('\n')[0].trim();
      const covers = new Set<string>();
      for (const group of p.match(/\[[A-Z]+-\d+[^\]]*\]/g) ?? []) {
        for (const piece of group.slice(1, -1).split(/,\s*/)) {
          const range = /^([A-Z]+)-(\d+) to [A-Z]+-(\d+)$/.exec(piece.trim());
          if (range) for (let n = Number(range[2]); n <= Number(range[3]); n++) covers.add(`${range[1]}-${n}`);
          else covers.add(piece.trim());
        }
      }
      return { title, covers: [...covers] };
    });
}

const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12);

/** The kept review: rule id → the hash of its text when the reference's lines were last read against it. */
function readReviewed(): Record<string, string> {
  const kept: Record<string, string> = {};
  if (!existsSync(REVIEWED)) return kept;
  for (const f of readdirSync(REVIEWED)) {
    const m = /^([A-Z]+-\d+)\.txt$/.exec(f);
    if (m) kept[m[1]] = readFileSync(join(REVIEWED, f), 'utf8').trim();
  }
  return kept;
}

/** Keeps the review: a file per covered rule (an unchanged one is written as it was); a rule no longer covered loses its. */
function writeReviewed(now: Record<string, string>) {
  mkdirSync(REVIEWED, { recursive: true });
  for (const f of readdirSync(REVIEWED)) {
    const m = /^([A-Z]+-\d+)\.txt$/.exec(f);
    if (m && !(m[1] in now)) unlinkSync(join(REVIEWED, f));
  }
  for (const [id, h] of Object.entries(now)) writeFileSync(join(REVIEWED, `${id}.txt`), `${h}\n`);
}

describe('Revisely Dev’s reference (REVO-50)', () => {
  const all = rules();
  const byId = new Map(all.map((r) => [r.id, r]));
  const covered = new Set(parts().flatMap((p) => p.covers));

  it('[REVO-50] every Revisely Dev rule about Home, Activity, memorizing, time and the beginner path is in the reference, or left out with why', () => {
    const missing = all.filter((r) => r.dev && SCOPE.includes(r.id.split('-')[0]) && !covered.has(r.id) && !REFERENCE_INTERNAL[r.id]).map((r) => r.id);
    expect(missing).toEqual([]);
    for (const id of covered) expect(byId.has(id) ? id : `${id} (no such rule in BEHAVIOUR.md)`).toBe(id);
    for (const [id, why] of Object.entries(REFERENCE_INTERNAL)) {
      expect(byId.has(id) ? id : `${id} (no such rule)`).toBe(id);
      expect(covered.has(id) ? `${id} is in the reference and left out` : id).toBe(id);
      expect(REFERENCE_KINDS.some((k) => why.startsWith(k)) ? id : `${id}: “${why}” starts with none of ${REFERENCE_KINDS.join(' ')}`).toBe(id);
    }
  });

  it('[REVO-50] what the reference leaves to the Dev guide, the Dev guide answers', () => {
    const devGuide = new Set(DEV_GUIDE_SECTIONS.flatMap((s) => s.covers));
    const notThere = Object.entries(REFERENCE_INTERNAL)
      .filter(([id, why]) => why.startsWith('dev guide:') && !devGuide.has(id))
      .map(([id]) => id);
    expect(notThere).toEqual([]);
  });

  it('[REVO-50] every screen is one the reference is about, or one it leaves to the guides, a navigator or a tool', () => {
    const screens = [...new Set([...readFileSync(join(ROOT, 'src/navigation/MainNavigator.tsx'), 'utf8').matchAll(/name="([A-Za-z]+)"/g)].map((m) => m[1]))];
    expect(Object.keys(REFERENCE_ROUTES).sort()).toEqual(parts().map((p) => p.title).sort());
    const about = new Set(Object.values(REFERENCE_ROUTES).flat());
    const guides = new Set([...GUIDE_SECTIONS, ...NEW_GUIDE_SECTIONS, ...DEV_GUIDE_SECTIONS].flatMap((s) => s.routes));
    const problems: string[] = [];
    for (const s of screens) {
      const left = REFERENCE_SCREENS_INTERNAL[s];
      if (!about.has(s) && !left) problems.push(`${s}: neither in REFERENCE_ROUTES nor left out with why`);
      if (about.has(s) && left) problems.push(`${s}: in the reference and left out`);
      if (left?.startsWith('guide:') && !guides.has(s)) problems.push(`${s}: left to the guides, but no guide section names it in its routes`);
      if (left && !/^(guide|navigator|tool):/.test(left)) problems.push(`${s}: “${left}” is no known reason`);
    }
    for (const s of [...about, ...Object.keys(REFERENCE_SCREENS_INTERNAL)]) if (!screens.includes(s)) problems.push(`${s}: no such screen`);
    expect(problems).toEqual([]);
  });

  it('[REVO-50] a rule the reference covers that has changed is read against it again (the review is kept)', () => {
    const now: Record<string, string> = {};
    for (const id of [...covered].sort()) if (byId.has(id)) now[id] = hash(byId.get(id)!.text);
    if (process.env.UPDATE_REVO_REFERENCE_REVIEWED === '1') writeReviewed(now);
    const kept = readReviewed();
    const changed = Object.keys(now).filter((id) => kept[id] !== now[id]);
    // Changed: read the reference's lines for these rules against BEHAVIOUR.md, fix them, then keep the review with
    // UPDATE_REVO_REFERENCE_REVIEWED=1 npx jest src/revo/devReference (from functions/).
    expect(changed).toEqual([]);
  });
});
