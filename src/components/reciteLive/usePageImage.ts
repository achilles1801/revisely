import { useEffect, useState } from 'react';
import { cachePage, getCachedPageUri } from '../../lib/pageCache';

/**
 * A page's image on the phone: its file at once when it is there (the card opens from the page, so it is), else once it is
 * downloaded. `missing`: it couldn't be had.
 */
export function usePageImage(page: number): { uri: string | null; missing: boolean } {
  const [got, setGot] = useState<{ page: number; uri: string | null; missing: boolean }>(() => ({ page, uri: getCachedPageUri(page), missing: false }));
  const now = got.page === page ? got : { page, uri: getCachedPageUri(page), missing: false };
  const waiting = now.uri == null && !now.missing;
  useEffect(() => {
    if (!waiting) return undefined;
    let live = true;
    void cachePage(page).then((uri) => {
      if (live) setGot({ page, uri, missing: uri == null });
    });
    return () => {
      live = false;
    };
  }, [page, waiting]);
  return now;
}
