import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * The time of the line that explains, once, in the take's bar (RECITE-31), and of the popup a tap on it opens
 * (BarNotePopup). The line shows for `lineMs`. The popup goes after `openMs` or a second tap; while it is open the line
 * stays, past its own time, and closed after that time it takes the line with it.
 */
export function useBarNote({ lineMs, openMs }: { lineMs: number; openMs: number }) {
  // The take it came with: the line goes with that take (a new one never inherits it).
  const [take, setTake] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const until = useRef(0);
  useEffect(() => {
    if (take == null || open) return undefined;
    const id = setTimeout(() => setTake(null), Math.max(0, until.current - Date.now()));
    return () => clearTimeout(id);
  }, [take, open]);
  useEffect(() => {
    if (!open) return undefined;
    const id = setTimeout(() => setOpen(false), openMs);
    return () => clearTimeout(id);
  }, [open, openMs]);
  const show = useCallback(
    (of: string) => {
      until.current = Date.now() + lineMs;
      setOpen(false);
      setTake(of);
    },
    [lineMs],
  );
  const toggle = useCallback(() => setOpen((v) => !v), []);
  const close = useCallback(() => setOpen(false), []);
  return { take, open: open && take != null, show, toggle, close };
}
