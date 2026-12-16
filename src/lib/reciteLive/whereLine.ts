// The line a take's summary shows when the take was checked on the server instead of the phone (BEHAVIOUR.md ONDEV-5):
// Revisely Dev, where takes run on the phone unless it can't (ONDEV-4). Majd, Dec 6 2026: "next thing i know it says
// server and there's no way to rly know".

import { t } from '../../i18n';
import type { NotOpen, RunsOn, WhereWhy } from './where';

const NOT_OPEN: Record<NotOpen, () => string> = {
  'no-engine': () => t('reciteLive.summary.server.noEngine'),
  downloading: () => t('reciteLive.summary.server.downloading'),
  'waiting-for-wifi': () => t('reciteLive.summary.server.waitingForWifi'),
  offline: () => t('reciteLive.summary.server.offline'),
  'no-space': () => t('reciteLive.summary.server.noSpace'),
  'not-downloaded': () => t('reciteLive.summary.server.notDownloaded'),
  removed: () => t('reciteLive.summary.server.removed'),
  unavailable: () => t('reciteLive.summary.server.unavailable'),
  opening: () => t('reciteLive.summary.server.opening'),
  'not-opened': () => t('reciteLive.summary.server.notOpened'),
};

/**
 * Why a take ran on the server, in a sentence; null when it ran on the phone, or nothing routed it (the store app, where
 * every take is on the server and nothing says so). A kept take has its `why` only (none before Dec 2026), so its
 * `no-pack` says the model wasn't ready.
 */
export function serverTakeLine(a: { on: RunsOn; why?: WhereWhy; detail?: string } | null | undefined): string | null {
  if (!a || a.on !== 'server') return null;
  switch (a.why) {
    case 'no-pack':
      return (NOT_OPEN[a.detail as NotOpen] ?? (() => t('reciteLive.summary.server.notReady')))();
    case 'self-check':
      return t('reciteLive.summary.server.selfCheck');
    case 'lacks':
      return t('reciteLive.summary.server.lacks');
    case 'slow':
    case 'demoted':
      return t('reciteLive.summary.server.slow');
    case 'no-speed':
      return t('reciteLive.summary.server.speedUnknown');
    case 'refused':
      return t('reciteLive.summary.server.refused');
    case 'pin':
      return t('reciteLive.summary.server.pin');
    case 'config':
      return t('reciteLive.summary.server.config');
    default:
      return t('reciteLive.summary.server.other');
  }
}
