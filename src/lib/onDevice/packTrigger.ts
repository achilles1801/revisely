// The one line the reader calls when it opens: Recite's pack starts downloading then (ONDEV-3), and the engine opens
// from a pack already here, so the first take doesn't wait for it (ONDEV-4). Revisely Dev, and the store app once on-device
// Recite is released (release/onDeviceRecite); otherwise the file system, the callable and the engine are never touched.

import { onDeviceReciteOn } from '../release/onDeviceRecite';

export function readerOpened(): void {
  if (!onDeviceReciteOn()) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require('./packRun') as typeof import('./packRun')).requestPackDownload();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require('./engine') as typeof import('./engine')).warmForReader();
}
