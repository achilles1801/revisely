/**
 * How a conversation and its messages are written to Firestore and read back: the one place both the functions' store
 * (admin.ts) and the one the handler's tests use go through. Until Nov 30 2026 reading back left out the ayat a
 * conversation is about, and the tests' store kept the object it was given, so nothing noticed (REVO-44).
 */
import type { QuranScope, RevoChat, StoredMessage } from './types';
import { validateQuranScope } from './tafsir/scope';

/** The conversation's document: all of it but the id; meta only when it has one (the owner may have set it). */
export function chatFields(chat: RevoChat, uid: string): Record<string, unknown> {
  const { id: _id, meta, ...rest } = chat;
  return { ...rest, uid, ...(meta !== undefined ? { meta } : {}) };
}

/** The ayat as stored, checked as the app's are; none when they aren't ayat. */
function scopeOf(v: unknown): QuranScope | undefined {
  if (v === undefined || v === null) return undefined;
  try {
    return validateQuranScope(v);
  } catch {
    return undefined;
  }
}

export function asChat(id: string, d: Record<string, unknown>): RevoChat {
  const chat: RevoChat = {
    id,
    kind: d.kind === 'review' ? 'review' : 'chat',
    title: typeof d.title === 'string' ? d.title : '',
    day: typeof d.day === 'string' ? d.day : '',
    createdAt: typeof d.createdAt === 'number' ? d.createdAt : 0,
    updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : 0,
    turns: typeof d.turns === 'number' ? d.turns : 0,
  };
  if (typeof d.meta === 'string') chat.meta = d.meta;
  const quran = scopeOf(d.quran);
  if (quran) chat.quran = quran;
  return chat;
}

export function asMessage(id: string, d: Record<string, unknown>): StoredMessage {
  return { ...(d as unknown as StoredMessage), id };
}
