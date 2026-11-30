// A day's Hijri date for the day card (BEHAVIOUR.md THEME-6), "12 Ramadan" or "1 Shawwal", while the Ramadan theme
// shows; else null. Its own file, light on imports, so the calendar doesn't load the app's context through it.

import { hijriLabel, ramadanDates, useRamadanDatesVersion } from '../../lib/ramadanDates';
import { useRamadanDecor } from './quiet';

export function useRamadanHijri(day: string, today: string): string | null {
  const shows = useRamadanDecor();
  useRamadanDatesVersion();
  // The month is today's: Revisely Dev's test dates are set around it, and around the card's own day every day was the 23rd.
  return shows ? hijriLabel(day, ramadanDates(today)) : null;
}
