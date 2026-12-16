// Which features a "What's new" card may describe to an account: each feature's own gate, so a card
// shows only to accounts that have what it describes, and drops by itself while that is still for
// testers. A live release may not need a feature that is still testers only (whatsNew.test.ts).
// Since the November 2026 release every gate here is open to every account except Revo's, which
// follows its own release switch (config/app.revo, lib/revo/release).

import { devAreaOn } from '../../lib/release/devFeatures';
import { useCallback } from 'react';
import type { User } from '../../types';
import type { WhatsNewNeed } from '../../lib/help/whatsNew';
import { activityBlocksEnabled } from '../../lib/activityBlocks';
import { helpAvailable } from '../../lib/help/availability';
import { sittingsEnabled } from '../../lib/sitting';
import { everyTranslationOffered } from '../../lib/translationsOffered';
import { revoAvailable } from '../../lib/revo/availability';
import { revoTafsirOn, useRevoRelease, useRevoTafsirOn, type RevoRelease } from '../../lib/revo/release';
import { reciteLiveForAccount } from '../../lib/reciteLive/availability';
import { gapsInsightsEnabled } from '../../lib/insightsGaps';
import { activityOneTabEnabled } from '../../lib/release/activityOneTab';
import { homeV3Enabled } from '../../lib/release/homeV3';
import { accountDesignEnabled } from '../../lib/release/accountDesign';
import { ramadanThemeOffered } from '../../lib/ramadanTheme';
import { memorizingEnabled } from '../../lib/release/memorizing';
import { athanEnabled } from '../../lib/athan';

type Who = Pick<User, 'previewTester'> | null | undefined;

/**
 * Features a live release's card describes that the store app had and no longer shows: their cards drop out by themselves, as a
 * testers-only feature's do, but a release may keep them (whatsNew.test.ts) for the builds that still have them (an E2E build
 * before the 1.0.5 flows).
 */
export const RETIRED_NEEDS: readonly WhatsNewNeed[] = ['gaps'];

export function needOpen(need: WhatsNewNeed, user: Who, revo: RevoRelease, tafsirOn = revoTafsirOn()): boolean {
  switch (need) {
    case 'activity':
      return activityBlocksEnabled(user);
    case 'sittings':
      // The reader's sittings (REC-1, REC-2) and the schedule editor's "Not in your plan" (MEM-6); the
      // Day's Add to memorized (MEM-5) comes with the Activity blocks.
      return sittingsEnabled(user) && activityBlocksEnabled(user);
    case 'revo':
      return revoAvailable(user, revo);
    case 'help':
      return helpAvailable(user);
    case 'translations':
      // The verse sheet's picker of every translation (TRANS-5).
      return everyTranslationOffered(user);
    case 'recite':
      // The reader's mic: Recite, Mark mistakes, Test me (RECITE-*), and what takes leave behind (RMEM-*, RINS-2).
      return reciteLiveForAccount(user);
    case 'gaps':
      // Insights' Gaps and Last revised (ACT-28, ACT-30): on the two tabs only. The one Activity tab (ACT-35, the store app from
      // 1.0.5) has no Gaps: what it was for is Coverage's shelf (ACT-60).
      return gapsInsightsEnabled(user) && !activityOneTabEnabled();
    case 'reciteRevo':
      // Revo told what Recite found (RINS-1, RINS-3): both open.
      return reciteLiveForAccount(user) && revoAvailable(user, revo);
    // The tour's (1.0.6). Revo's answers from the tafsir and Revo in the mushaf (REVO-44, REVO-45): Revisely Dev's, with
    // Revo open to the account and the answers not switched off (REVO-48).
    case 'tafsir':
      return devAreaOn('revoQuran') && revoAvailable(user, revo) && tafsirOn;
    case 'revoDev':
      // Revo's schedule drafts and its greeting's tafsir (REVO-43, REVO-46): Revisely Dev's, as the tafsir.
      return devAreaOn('revoQuran') && revoAvailable(user, revo);
    case 'recitePage':
      // The page turning once its last ayah is said (RECITE-30): Revisely Dev's, with Recite.
      return devAreaOn('reciteExtras') && reciteLiveForAccount(user);
    case 'spotTests':
      // A spot test's own entry in Activity (ACT-34, RMEM-5): Revisely Dev's, with Recite.
      return devAreaOn('reciteExtras') && reciteLiveForAccount(user);
    case 'activityTab':
      return activityOneTabEnabled();
    case 'homeToday':
      return homeV3Enabled();
    case 'account':
      return accountDesignEnabled();
    case 'ramadan':
      return ramadanThemeOffered();
    case 'memorizing':
      return memorizingEnabled();
    case 'athan':
      return athanEnabled();
  }
}

/** needOpen under Revo's release as last read (a new function when that or the account changes). */
export function useNeedOpen(user: Who): (need: WhatsNewNeed) => boolean {
  const revo = useRevoRelease();
  const tafsirOn = useRevoTafsirOn();
  const tester = user?.previewTester === true;
  return useCallback((need: WhatsNewNeed) => needOpen(need, user ? { previewTester: tester } : null, revo, tafsirOn), [!!user, tester, revo, tafsirOn]); // eslint-disable-line react-hooks/exhaustive-deps
}
