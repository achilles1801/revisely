// The phone's own language and 12- or 24-hour clock can change while the app is alive, but only while it is away from
// the front (in Settings). The formatters kept for them (format.ts, LANG-7) are made again each time the app comes back.
import { AppState } from 'react-native';
import { deviceSettingsMayHaveChanged } from './format';

let watching = false;

/** Start once, at launch (App.tsx). */
export function watchDeviceSettings(): void {
  if (watching) return;
  watching = true;
  AppState.addEventListener('change', (state) => {
    if (state === 'active') deviceSettingsMayHaveChanged();
  });
}
