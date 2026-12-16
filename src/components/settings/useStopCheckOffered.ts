// Settings › Testing's "Check again at Stop" (ONDEV-6, Revisely Dev): offered only once the phone's engine says it has the
// small check (rc_info `can.small`). Without it the field changes nothing, so a switch there would only mislead.

import { useEffect, useState } from 'react';
import { engineHasSmallCheck } from '../../lib/onDevice/engine';

/** Whether to show the row; false until the engine has answered, and always when `ask` is false. */
export function useStopCheckOffered(ask: boolean, has: () => Promise<boolean> = engineHasSmallCheck): boolean {
  const [offered, setOffered] = useState(false);
  useEffect(() => {
    if (!ask) {
      setOffered(false);
      return undefined;
    }
    let live = true;
    has()
      .then((yes) => {
        if (live) setOffered(yes);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [ask, has]);
  return offered;
}
