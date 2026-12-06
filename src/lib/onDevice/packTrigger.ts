// The one line the reader calls when it opens: Recite's pack starts downloading then (ONDEV-3), and the engine opens
// from a pack already here, so the first take doesn't wait for it (ONDEV-4). Only Revisely Dev loads them, so the store
// app and the reader's tests never touch the file system, the callable or the engine for it.

import { isDevVariant } from '../variant';

export function readerOpened(): void {
  if (!isDevVariant()) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require('./packRun') as typeof import('./packRun')).requestPackDownload();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require('./engine') as typeof import('./engine')).warmForReader();
}
