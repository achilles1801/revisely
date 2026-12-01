// Settings → Revo AI → Tafsir (REVO-47, Revisely Dev): the sheet's taps against the account's copy, which comes a step behind.
// Seen in CI (Dec 1 2026, run 46542551472): two taps kept, then the copy from after the first came, the sheet went back to it,
// and a tap on the one book left dropped it.
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { TafsirBooksSheet } from '../../../src/components/settings/TafsirBooksSheet';
import type { TafsirBook } from '../../../src/lib/revo/types';

jest.mock('../../../src/context/ThemeContext', () => ({
  useTheme: () => ({ isDark: false, palette: new Proxy({}, { get: () => '#000000' }), theme: new Proxy({}, { get: () => '#000000' }) }),
}));
jest.mock('../../../src/components/v2/Sheet', () => ({ Sheet: ({ children }: { children: React.ReactNode }) => children }));

const IDS = ['all', 'ibnKathir', 'saadi', 'tabari', 'qurtubi'];
const shown = () => IDS.slice(1).filter((id) => screen.getByTestId(`tafsir-book-${id}`).props.accessibilityState.checked);

/** The sheet, its saves ended when the test says, and the account's copy given when the test says. */
function open(start: TafsirBook[]) {
  const saved: string[][] = [];
  const ends: { ok: () => void; fail: () => void }[] = [];
  const onChange = (books: TafsirBook[]) => {
    saved.push(books);
    return new Promise<void>((ok, no) => ends.push({ ok: () => ok(), fail: () => no(new Error('refused')) }));
  };
  const el = (books: TafsirBook[]) => <TafsirBooksSheet visible books={books} onClose={() => undefined} onChange={onChange} />;
  const view = render(el(start));
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
  return {
    saved,
    tap: async (id: string) => {
      fireEvent.press(screen.getByTestId(`tafsir-book-${id}`));
      await settle();
    },
    end: async (i: number, how: 'ok' | 'fail' = 'ok') => {
      ends[i][how]();
      await settle();
    },
    copy: async (books: TafsirBook[]) => {
      view.rerender(el(books));
      await settle();
    },
  };
}

it('[REVO-47] the copy from after the first of two taps, come late, doesn’t undo the second; and the last book can’t be dropped', async () => {
  const s = open(['ibnKathir']);
  await s.tap('saadi');
  await s.end(0);
  await s.tap('ibnKathir');
  await s.end(1);
  expect(shown()).toEqual(['saadi']);
  // Both are kept; the account's copies come now, a step behind.
  await s.copy(['ibnKathir', 'saadi']);
  expect(shown()).toEqual(['saadi']);
  await s.tap('saadi');
  expect(s.saved).toEqual([['ibnKathir', 'saadi'], ['saadi']]);
  await s.copy(['saadi']);
  expect(shown()).toEqual(['saadi']);
});

it('[REVO-47] a choice come from another phone shows, also after taps here whose copies have come', async () => {
  const s = open(['ibnKathir']);
  await s.copy(['tabari']);
  expect(shown()).toEqual(['tabari']);
  await s.tap('saadi');
  await s.end(0);
  // A copy of neither what was chosen here nor before: it is newer, whoever made it.
  await s.copy(['qurtubi']);
  expect(shown()).toEqual(['qurtubi']);
  await s.tap('saadi');
  await s.end(1);
  await s.copy(['saadi', 'qurtubi']);
  expect(shown()).toEqual(['saadi', 'qurtubi']);
  // Its copy has come: the same as an earlier choice is another phone's now.
  await s.copy(['qurtubi']);
  expect(shown()).toEqual(['qurtubi']);
});

it('[REVO-47] chosen, dropped and chosen again before any copy has come: the copies, however many come, end on it', async () => {
  const s = open(['ibnKathir']);
  for (const [i, id] of ['saadi', 'saadi', 'saadi'].entries()) {
    await s.tap(id);
    await s.end(i);
  }
  expect(s.saved).toEqual([['ibnKathir', 'saadi'], ['ibnKathir'], ['ibnKathir', 'saadi']]);
  for (const copy of [['ibnKathir', 'saadi'], ['ibnKathir'], ['ibnKathir', 'saadi']] as TafsirBook[][]) await s.copy(copy);
  expect(shown()).toEqual(['ibnKathir', 'saadi']);
});

it('[REVO-47] a save that fails goes back to the account’s copy, and what comes after it shows', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const s = open(['ibnKathir']);
  await s.tap('saadi');
  await s.end(0, 'fail');
  expect(shown()).toEqual(['ibnKathir']);
  expect(alert).toHaveBeenCalledTimes(1);
  await s.copy(['tabari']);
  expect(shown()).toEqual(['tabari']);
  await s.copy(['ibnKathir']);
  expect(shown()).toEqual(['ibnKathir']);
  alert.mockRestore();
});
