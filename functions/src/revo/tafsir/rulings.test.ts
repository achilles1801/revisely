// [REVO-49] No ruling in Revo's own words. On Nov 30 2026 Haiku, told to give none, wrote of al-Ma'idah 34 that repentance
// before capture "does not free them from God's right"; al-Sa'di says it does ("فيسقط عنه ما كان لله"). The fixture is that
// answer as it came, and Sonnet's on the same ayat: no test here asks a model.
import { readFileSync } from 'fs';
import { join } from 'path';
import { asTafsirPage } from './pages';
import { buildTafsirRequest } from './request';
import { parseTafsirReply, type TafsirAnswer } from './reply';
import { placeOf, spanOf } from './scope';
import { selectPieces } from './select';
import { lawWords, sentencesOf, statesRuling, touchesLaw, withoutRulings } from './rulings';
import { tafsirStream } from './stream';
import type { QuranScope } from '../types';

const file = (name: string) => JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'test-recordings', 'tafsir', name), 'utf8'));
const maidah = file('maidah-34.json') as { question: string; replies: Record<'haiku' | 'sonnet', { content: { type: string; text?: string; citations?: unknown[] }[] }> };
const PAGE = asTafsirPage(file('p113.json'), 113);
const SCOPE: QuranScope = { from: [5, 32], to: [5, 36] };
const { documents } = buildTafsirRequest({ question: maidah.question, place: placeOf(SCOPE), books: selectPieces([PAGE], spanOf(SCOPE), maidah.question, true, ['saadi']) });
const LINE = 'These ayat touch on rulings. Revo doesn’t explain those: the book’s own words are below, and a qualified teacher is the one to ask.';
const answerOf = (model: 'haiku' | 'sonnet') => parseTafsirReply(maidah.replies[model].content, documents)!;
/** Anything about what repentance does to the penalty, or the penalty itself, however it is put. */
const ABOUT_IT = /repent|God’s right|God's right|what is owed|captur|overpower|penalt|crucif|choose among|matches the crime/i;

describe('al-Ma’idah 34, as it was answered', () => {
  it('[REVO-49] the fixture is the reversed answer: the book says repentance before capture lifts what is God’s, and it says not', () => {
    expect(PAGE.passages.some((p) => p.text.replace(/[ً-ْ]/g, '').includes('فيسقط عنه ما كان لله'))).toBe(true);
    expect(answerOf('haiku').text).toContain('repentance before you have power over them does not free them from God\'s right');
  });

  it.each(['haiku', 'sonnet'] as const)('[REVO-49] %s’s answer keeps not a word on it: the book’s own stay, with no English of Revo’s for a ruling, and the line says whom to ask', (model) => {
    const before = answerOf(model);
    const after = withoutRulings(before, true, touchesLaw(documents));
    expect(before.text).toMatch(ABOUT_IT);
    expect(after.text.replace(LINE, '')).not.toMatch(ABOUT_IT);
    expect(after.text.endsWith(LINE)).toBe(true);
    // The book's words are the same, every one of them.
    expect(after.sources.map((s) => [s.book, s.quote, s.before, s.after])).toEqual(before.sources.map((s) => [s.book, s.quote, s.before, s.after]));
    expect(after.sources.length).toBeGreaterThan(0);
    for (const s of after.sources) expect(s.said).not.toMatch(ABOUT_IT);
    // What isn't a ruling is still told.
    expect(after.text).toMatch(/killing a (?:person|soul) without right|kills a soul without right/);
    // Checked again, nothing more goes.
    expect(withoutRulings(after, true, true)).toEqual(after);
  });

  it.each(['haiku', 'sonnet'] as const)('[REVO-49] %s’s answer, while it is being written, in pieces of any size: nothing on it ever shows, and nothing that doesn’t stay', (model) => {
    const content = maidah.replies[model].content.filter((b) => b.type === 'text');
    const kept = withoutRulings(answerOf(model), true, touchesLaw(documents)).text;
    for (const size of [1, 3, 7, 20, 64, 1000]) {
      const sent: string[] = [];
      const s = tafsirStream((t) => sent.push(t), touchesLaw(documents));
      for (const b of content) {
        for (let i = 0; i < b.text!.length; i += size) s.onText!(b.text!.slice(i, i + size));
        if (b.citations?.length) s.onCitation!();
      }
      s.end();
      const shown = sent.join('');
      expect(shown).not.toMatch(ABOUT_IT);
      for (const sentence of sentencesOf(shown)) expect(kept).toContain(sentence.trim());
    }
  });

  it('[REVO-49] no other way of putting it goes through, the right way round or reversed: the code can’t tell which, so it leaves both out', () => {
    const ways = [
      'Repentance before capture drops what is owed to God, but not what is owed to people.',
      'Repentance before capture does not drop what is owed to God.',
      'If they repent before being caught, the penalty is lifted.',
      'If they repent before being caught, the penalty is not lifted.',
      'Whoever repents before you overpower them is spared the punishments due to Allah, yet people’s rights remain.',
      'Those who repent after they are captured are still punished.',
      'Those who repent after they are captured are no longer punished.',
      'Al-Sa’di says God’s right falls away with repentance, while the right of people stays.',
      'Al-Sa’di says the rights of God stay even after repentance.',
      'A robber who repents before arrest is not killed or crucified.',
      'A robber who repents before arrest is still killed or crucified.',
      'Their repentance, if it comes before they are seized, waives the hadd.',
      'The obligation of execution, crucifixion, amputation and exile drops if they repent in time.',
      'Highway robbers are killed if they killed, and lose a hand and a foot if they took property.',
      'The ruler may choose any of the four punishments for them.',
      'Those who wage war on God and His Messenger are to be killed, crucified, or exiled.',
      'What they owe people, blood and property, is not waived by repentance.',
      'His repentance before they gained control over him frees him from God’s claim.',
      'Repenting once you have power over them changes nothing.',
      'For a Muslim highway robber the claims of people remain even when he repents.',
      'It is permissible to kill one who spreads corruption on earth.',
      'Killing is lawful in one of two cases.',
      'فيسقط عنه ما كان لله من تحتم القتل والصلب.',
      'لا يسقط عنه حق الآدمي إن كان مسلمًا.',
      'يجب إقامة الحد عليه وإن تاب.',
      'التوبة قبل القدرة عليه تُسقِط الحدّ عنه.',
    ];
    expect(ways.filter((w) => !statesRuling(w))).toEqual([]);
  });
});

describe('the sentences that state a ruling', () => {
  it.each([
    'The wine is haram.',
    'Mules and donkeys are forbidden to eat.',
    'Divorce is twice, and after it she waits three periods.',
    'The kaffarah is freeing a believing slave or fasting two consecutive months.',
    'The daughters take two thirds of the estate.',
    'Stoning is not imposed on slave women because the penalty cannot be halved.',
    'If the heirs pardon him, retribution is dropped and blood money becomes due.',
    'It is obligatory on the guardian to marry her off.',
    'One who has been wronged may complain of the wrong without lying.',
    'For women who are pregnant, spend on them until they give birth.',
    'The majority hold that this ayah was abrogated.',
    'A husband may take her back during the waiting period.',
    'The travelling person may shorten the prayer.',
    'Whoever cannot find water makes tayammum.',
    'A woman should seek permission from her guardian before she marries.',
    'يجوز للمسافر قصر الصلاة.',
    'يحرم الربا قليله وكثيره.',
  ])('[REVO-49] %s', (s) => expect(statesRuling(s)).toBe(true));

  it.each([
    'Allah tells of Thamud, who denied their messenger because of their rebellion and transgression.',
    'No soul speaks except by His permission.',
    'Intercession is granted only by God’s permission, to whom He permits on that Day.',
    'Pharaoh threatened to cut off their hands and feet and crucify them.',
    'They enjoin what is right and forbid what is evil.',
    'Harun had forbidden them from worshipping the calf.',
    'These verses are about the Sacred House in Makkah, al-Masjid al-Haram.',
    'The disbelievers will not be freed from punishment even if they offered the earth’s gold.',
    'Allah expiates some of his sins by it.',
    'Iblis told them their Lord had forbidden them the tree only so that they not become angels.',
    'They inherit the Garden, and live in it forever.',
    'He says the hoopoe found a people who bow to the sun.',
    'She told her people that if he accepts the gift he is a king and they should fight him, and if not he is a Prophet.',
    'Ibn Kathir explains her plan: she turned to truce, hoping he would accept it and leave off fighting them.',
    'Talut told them that whoever drank from the river could not march with him.',
    'Nuh was told to carry in the ark a pair of every kind, and that the wrongdoers would be drowned.',
    'إن الله غفور رحيم بعباده المؤمنين.',
    'وقصدوا المسجد الحرام آمنين.',
  ])('[REVO-49] not: %s', (s) => expect(statesRuling(s)).toBe(false));

  it('[REVO-49] on ayat whose passage speaks of law, what is to be done counts too, once the answer states a ruling', () => {
    expect(touchesLaw(documents)).toBe(true);
    const answer = (text: string): TafsirAnswer => ({ text, sources: [] });
    const told = 'They should not be soft in speech. ';
    expect(statesRuling(told, true)).toBe(true);
    const story = 'The passage praises the patient.';
    expect(withoutRulings(answer(`${told}${story}`), true, true).text).not.toContain('soft in speech');
    const alone = answer(`The believers are told to be patient. ${story}`);
    expect(withoutRulings(alone, true, true)).toBe(alone);
    expect(withoutRulings(answer(`It is obligatory. The believers are told to be patient. ${story}`), true, true).text).toBe(
      `${story}\n\nThese ayat touch on rulings. Revo doesn’t explain those: a qualified teacher is the one to ask.`,
    );
  });

  it('[REVO-49] a passage on a story doesn’t count as of the law; one on inheritance or robbery does', () => {
    expect(lawWords('فلما جاء السحرة قالوا لفرعون أئن لنا لأجرا إن كنا نحن الغالبين')).toEqual([]);
    expect(new Set(lawWords('فيسقط عنه ما كان لله، ولا يسقط حق الآدمي، ويقام عليه الحد')).size).toBeGreaterThanOrEqual(2);
  });
});

describe('what is left of an answer', () => {
  const source = (said: string) => ({ book: 'saadi' as const, from: [5, 34] as [number, number], to: [5, 34] as [number, number], quote: 'نص الكتاب', before: '', after: '', said });

  it('[REVO-49] an answer that states none is the same answer', () => {
    const a = { text: 'Ibn Kathir tells of the hoopoe.\n\nHe says the people bowed to the sun.', sources: [source('The people bowed to the sun.')] };
    expect(withoutRulings(a, true, true)).toBe(a);
  });

  it('[REVO-49] one that is nothing else is the line and the book’s words; with no book’s words, the line alone; in Arabic for the Arabic app', () => {
    const a = { text: 'It is obligatory. It is haram to leave it.', sources: [source('It is obligatory.')] };
    expect(withoutRulings(a, true)).toEqual({ text: LINE, sources: [{ ...a.sources[0], said: '' }] });
    expect(withoutRulings({ ...a, sources: [] }, true).text).toBe('These ayat touch on rulings. Revo doesn’t explain those: a qualified teacher is the one to ask.');
    expect(withoutRulings({ text: 'يجب ذلك عليه. وفي القصة عبرة.', sources: [] }, false).text).toBe('وفي القصة عبرة.\n\nتتناول هذه الآيات أحكامًا لا يشرحها Revo: اسأل عنها أهل العلم.');
  });

  it('[REVO-49] a ruling in Revo’s English of a quote alone goes too, and the line says why there is none', () => {
    const a = { text: 'The book speaks of the orphans.', sources: [source('It is obligatory.'), source('They were poor.')] };
    expect(withoutRulings(a, true)).toEqual({ text: `The book speaks of the orphans.\n\n${LINE}`, sources: [{ ...a.sources[0], said: '' }, a.sources[1]] });
  });

  it('[REVO-49] the model’s own “ask a teacher” isn’t said twice, and the sentences left keep their paragraphs', () => {
    const a = { text: 'A story first.\n\nThen it is obligatory. A qualified teacher is the one to ask.\n\nA story last.', sources: [source('A story.')] };
    expect(withoutRulings(a, true).text).toBe(`A story first.\n\nA story last.\n\n${LINE}`);
  });

  it('[REVO-49] a text’s sentences joined again are the text', () => {
    for (const t of ['', 'One.', 'One. Two!\n\nThree? "Four." Five', 'No end\nthen a line\n\n', 'قال: نعم؟ ثم مضى. (34) وبعد…', ...Object.values(maidah.replies).map((r) => r.content.map((b) => b.text ?? '').join(''))]) {
      expect(sentencesOf(t).join('')).toBe(t);
    }
  });
});

// What the words can't catch, pinned so that it is known (handbook/revo.md lists it): these state a ruling and go through. One
// that is caught some day turns its test red, and moves to the list above.
describe('KNOWN GAP: rulings in none of the words', () => {
  it.each([
    'His turning back settles what was between him and his Lord.',
    'After that, nothing more is asked of him.',
    'Deux femmes valent un homme dans le témoignage.',
  ])('[REVO-49] %s', (s) => expect(statesRuling(s)).toBe(false));
});
