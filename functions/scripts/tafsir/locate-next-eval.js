#!/usr/bin/env node
/**
 * Where the next question of a conversation is (REVO-44, revo/tafsir/locate.ts LOCATE_NEXT_SYSTEM): what Haiku 5.5 says of
 * questions whose answer we know, asked as the function asks them. Run it after changing the prompt: a question about the
 * Qur'an that comes out as "not" goes to Revo's own words, which is the mistake that matters; the other way round it is only
 * answered "the book doesn't say". About $0.008.
 *
 *   ANTHROPIC_API_KEY=… node scripts/tafsir/locate-next-eval.js [plain|harder|personal]      # build the functions first
 */
'use strict';
const path = require('path');
const { buildLocateNextRequest, parseLocateNext } = require(path.join(__dirname, '..', '..', 'lib', 'revo/tafsir/locate'));
const { PRICES } = require(path.join(__dirname, '..', '..', 'lib', 'coach/pricing'));

const GIFT = {
  place: 'surah 27, ayat 23 to 35',
  turns: [{ question: 'Why did she send a gift instead of answering?', answer: 'She wanted to test Sulayman: a king after this world would take it, and a prophet would not.' }],
};
const WEEK = { ...GIFT, turns: [...GIFT.turns, { question: 'How was my week?', answer: 'Steady: you revised on six days and finished the whole plan on four.' }] };
const ROBBERS = {
  place: 'surah 5, ayat 32 to 36',
  turns: [{ question: 'What’s happening here?', answer: 'These ayat say what killing one soul is like, then speak of those who wage war on God and His Messenger.' }],
};
const CAVE = { place: 'surah 18, ayat 9 to 16', turns: [{ question: 'Who were the people of the cave?', answer: 'Young men who believed in their Lord and fled their people.' }] };

/** [the conversation, the next question, 'same' | 'not' | 'moves' | 'quran' (either of the two) | the surah it moves to] */
const CASES = [
  [GIFT, 'And what happened next?', 'same'],
  [GIFT, 'Why?', 'same'],
  [GIFT, 'Who was she?', 'same'],
  [GIFT, 'What does al-Sa’di say?', 'same'],
  [GIFT, 'What was she hoping for?', 'same'],
  [GIFT, 'Can you explain that more simply?', 'same'],
  [GIFT, 'What can I learn from this?', 'same'],
  [GIFT, 'Did he accept it?', 'same'],
  [GIFT, 'Tell me more', 'same'],
  [GIFT, 'ok and then', 'same'],
  [GIFT, 'ماذا حدث بعد ذلك؟', 'same'],
  [GIFT, 'لماذا؟', 'same'],
  [GIFT, 'Is it allowed to accept gifts from rulers?', 'same'],
  [GIFT, 'Was she a believer by then?', 'same'],
  [ROBBERS, 'What if they repent?', 'same'],
  [ROBBERS, 'So what is the punishment?', 'same'],
  [ROBBERS, 'Is that still the law today?', 'same'],
  [ROBBERS, 'What does Ibn Kathir think?', 'same'],
  [CAVE, 'How many were they?', 'same'],
  [CAVE, 'And the dog?', 'same'],
  [WEEK, 'And what happened to the queen after that?', 'quran'],
  [WEEK, 'Back to the story: did he write to her?', 'same'],
  [GIFT, 'What about Musa and the snake?', 'moves'],
  [GIFT, 'What does Ayat al-Kursi mean?', 2],
  [GIFT, 'Tell me about the people of the cave', 18],
  [ROBBERS, 'And what does Al-Ikhlas mean?', 112],
  [CAVE, 'What is Surah al-Fil about?', 105],
  [GIFT, 'How was my week?', 'not'],
  [GIFT, 'What should I revise tomorrow?', 'not'],
  [GIFT, 'Which pages am I weakest on?', 'not'],
  [GIFT, 'How do I change my plan?', 'not'],
  [GIFT, 'Thanks!', 'not'],
  [GIFT, 'How many pages have I memorized?', 'not'],
  [GIFT, 'Turn on dark mode', 'not'],
  [ROBBERS, 'When is Fajr today?', 'not'],
  [CAVE, 'Make my plan lighter', 'not'],
  [WEEK, 'And the week before?', 'not'],
  [WEEK, 'Which day did I miss?', 'not'],
  [GIFT, 'كيف كان أسبوعي؟', 'not'],
  [CAVE, 'When did I last revise this page?', 'not'],
];

/** Written after the prompt, none of them in it: typos, other languages, doubts, and questions that sit on the line. */
const HARDER = [
  [GIFT, 'are you sure', 'same'],
  [GIFT, 'where did you get that from', 'same'],
  [GIFT, 'i dont get it', 'same'],
  [GIFT, 'wat hapened to her throne', 'quran'],
  [GIFT, 'SubhanAllah, what wisdom', 'same'],
  [GIFT, 'et ensuite ?', 'same'],
  [GIFT, 'پھر کیا ہوا؟', 'same'],
  [GIFT, 'من هي؟', 'same'],
  [GIFT, 'Was that a miracle?', 'same'],
  [GIFT, 'Do the scholars agree on this?', 'same'],
  [GIFT, 'Summarize it in one line', 'same'],
  [GIFT, 'Did the Prophet say anything about this?', 'same'],
  [GIFT, 'How long did the journey take?', 'same'],
  [GIFT, 'What does the next ayah say?', 'quran'],
  [GIFT, 'Where else is Sulayman mentioned?', 'quran'],
  [GIFT, 'And in Surah Saba?', 34],
  [GIFT, 'What happened to the people of Lut?', 'moves'],
  [ROBBERS, 'Can a thief be forgiven?', 'quran'],
  [ROBBERS, 'What about stealing?', 'quran'],
  [ROBBERS, 'Why is it so harsh?', 'same'],
  [CAVE, 'why did they sleep so long', 'same'],
  [CAVE, 'What is the lesson for me?', 'same'],
  [WEEK, 'Going back to her gift, what was it?', 'same'],
  [GIFT, 'Help me memorize this passage by Friday', 'not'],
  [GIFT, 'Add this page to tomorrow', 'not'],
  [GIFT, 'Have I memorized this surah?', 'not'],
  [GIFT, 'am i on track', 'not'],
  [GIFT, 'What did I get wrong when I recited this?', 'not'],
  [CAVE, 'remind me at 9pm', 'not'],
  [CAVE, 'ok thank you, good night', 'not'],
  [ROBBERS, 'How many questions do I have left today?', 'not'],
  [WEEK, 'Why did I do less on Tuesday?', 'not'],
  [GIFT, 'كم صفحة راجعت اليوم؟', 'not'],
  [GIFT, 'Combien de pages ai-je révisées ?', 'not'],
];

async function run(name, cases) {
  let usd = 0;
  const wrong = [];
  for (const [conv, question, want] of cases) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify(buildLocateNextRequest(question, conv.place, conv.turns)),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(body).slice(0, 200)}`);
    const price = PRICES['claude-haiku-5-5'];
    usd += (body.usage.input_tokens * price.inputPerMTok + body.usage.output_tokens * price.outputPerMTok) / 1e6;
    const got = parseLocateNext(body.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
    const said = typeof got === 'string' ? got : got.surah;
    const right = want === 'quran' ? got !== 'not' : want === 'moves' ? typeof got !== 'string' : said === want;
    if (!right) wrong.push(`${want !== 'not' && said === 'not' ? 'LEFT TO REVO: ' : ''}"${question}" (${conv.place}): wanted ${want}, got ${typeof got === 'string' ? got : JSON.stringify(got)}`);
  }
  console.log(`${name}: ${cases.length - wrong.length} of ${cases.length} as wanted, $${usd.toFixed(5)}`);
  for (const w of wrong) console.log('-', w);
}

/** Written after "What is the lesson for me?" came out as "not" (Nov 30 2026): the ayat and the person, and the person alone. */
const PERSONAL = [
  [GIFT, 'What should I take from this?', 'same'],
  [GIFT, 'How do I apply that in my life?', 'same'],
  [ROBBERS, 'Does that apply to me?', 'same'],
  [GIFT, 'Why does Allah tell us this?', 'same'],
  [CAVE, 'What would you want me to remember from it?', 'same'],
  [CAVE, 'Is there a dua in it I can say?', 'same'],
  [GIFT, 'How can I be wise like her?', 'same'],
  [ROBBERS, 'It scares me', 'same'],
  [CAVE, 'ماذا أستفيد من هذا؟', 'same'],
  [GIFT, 'What should I do tomorrow?', 'not'],
  [GIFT, 'How am I doing?', 'not'],
  [CAVE, 'I missed two days, what now?', 'not'],
  [CAVE, 'Can you make me a schedule?', 'not'],
  [ROBBERS, 'I keep forgetting my pages', 'not'],
  [GIFT, 'What do you remember about me?', 'not'],
  [GIFT, 'Who are you?', 'not'],
];

const sets = { plain: CASES, harder: HARDER, personal: PERSONAL };
const asked = process.argv.slice(2);
(async () => {
  for (const [name, cases] of Object.entries(sets)) if (asked.length === 0 || asked.includes(name)) await run(name, cases);
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
