// An account's stay on this phone: from when it signs in here until it signs out, is deleted, or its data is reset. A read asked for in
// one stay and answered after it is the old one's: what keeps its answer on the phone takes the stay before it asks, and keeps nothing
// if it isn't the same one by then (as Activity's tickets do, lib/activityKept).

const ended = new Map<string, number>();
export const stayOf = (uid: string): number => ended.get(uid) ?? 0;
export const sameStay = (uid: string, stay: number): boolean => stayOf(uid) === stay;
export const endStay = (uid: string): void => void ended.set(uid, stayOf(uid) + 1);
