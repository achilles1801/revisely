// Al-Husary's word times from the app's own file (lib/reciteLive/wordTimes), read once when Recite is on.

import { readText } from '../recite/quranWords';
import { loadWordTimes } from './wordTimes';

async function read(): Promise<string> {
  const { Asset } = require('expo-asset') as typeof import('expo-asset');
  const asset = Asset.fromModule(require('../../data/wordTimesHusary.dat'));
  if (!asset.localUri) await asset.downloadAsync();
  return readText(asset.localUri ?? asset.uri);
}

export function loadHusaryTimes(): void {
  void loadWordTimes(read);
}
