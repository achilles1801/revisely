// [REVO-44] What is written of a conversation is what is read back. Found Nov 30 2026: `quran` was written and never read, so a
// conversation forgot which ayat it was about, and the handler's tests passed because their store kept the object it was
// given. `Required` makes a new field of either type a compile error here until it has a value, and the test then fails
// until it is read back.
import { asChat, asMessage, chatFields } from './stored';
import type { RevoChat, StoredMessage } from './types';

/** As Firestore gives a document back. */
const stored = (v: unknown) => JSON.parse(JSON.stringify(v)) as Record<string, unknown>;

const CHAT: Required<RevoChat> = {
  id: 'c',
  kind: 'review',
  title: 'The gift',
  day: '2026-11-30',
  createdAt: 1,
  updatedAt: 2,
  turns: 3,
  meta: 'kept',
  quran: { from: [27, 23], to: [27, 35] },
};
const source = { book: 'ibnKathir' as const, from: [27, 29] as [number, number], to: [27, 35] as [number, number], quote: 'q', before: 'b', after: 'a', said: 's', cutStart: true as const, cutEnd: true as const };
const MESSAGE: Required<StoredMessage> = {
  id: 'm',
  uid: 'u',
  role: 'revo',
  text: 't',
  at: 5,
  quran: { from: [27, 23], to: [27, 35] },
  sources: [source],
  offer: 'saadi',
  backup: { book: 'saadi', text: 'x', sources: [source] },
  chips: ['one'],
} as unknown as Required<StoredMessage>;

describe('a conversation as it is kept', () => {
  it('[REVO-44] every field of it is read back as it was written', () => {
    expect(asChat('c', stored(chatFields(CHAT, 'u')))).toEqual(CHAT);
    expect(asMessage('m', stored(MESSAGE))).toEqual(MESSAGE);
  });

  it('[REVO-44] ayat that aren’t ayat are none, and the rest of the conversation is still read', () => {
    for (const quran of [null, 7, 'x', {}, { from: [27, 23] }, { from: [115, 1], to: [115, 2] }, { from: [27, 35], to: [27, 23] }, { from: [2, 1], to: [2, 286] }]) {
      const chat = asChat('c', stored({ ...chatFields(CHAT, 'u'), quran }));
      expect(chat.quran).toBeUndefined();
      expect(chat.title).toBe('The gift');
    }
  });
});
