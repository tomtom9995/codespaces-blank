import { t } from '../i18n';
import { TICKS_PER_SECOND } from './clock';
import { nextFloat } from './rng';
import type { SimState } from './state';

/** One in-game hour lasts 20 s at 1× speed. */
export const TICKS_PER_HOUR = 20 * TICKS_PER_SECOND;
export const SEASON_DAYS = 14;
export const MIN_OPEN = 7;
export const MAX_CLOSE = 26; // 02:00 next morning

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_INFO: Record<Season, { name: string; icon: string; traffic: number; outdoorShare: number }> = {
  spring: { name: t('Frühling'), icon: '🌷', traffic: 1.0, outdoorShare: 0.45 },
  summer: { name: t('Sommer'), icon: '☀️', traffic: 1.05, outdoorShare: 0.7 },
  autumn: { name: t('Herbst'), icon: '🍂', traffic: 0.97, outdoorShare: 0.3 },
  winter: { name: t('Winter'), icon: '❄️', traffic: 0.92, outdoorShare: 0 },
};

export type Weather = 'sun' | 'clouds' | 'rain' | 'snow';
export const WEATHER_INFO: Record<Weather, { name: string; icon: string; traffic: number }> = {
  sun: { name: t('Sonnig'), icon: '☀️', traffic: 1.05 },
  clouds: { name: t('Bewölkt'), icon: '⛅', traffic: 1.0 },
  rain: { name: t('Regen'), icon: '🌧️', traffic: 0.85 },
  snow: { name: t('Schnee'), icon: '🌨️', traffic: 0.8 },
};

/** Chances per season: [sun, clouds, rain, snow] and temperature range. */
const WEATHER_ODDS: Record<Season, { odds: [number, number, number, number]; temp: [number, number] }> = {
  spring: { odds: [0.4, 0.35, 0.25, 0], temp: [9, 19] },
  summer: { odds: [0.6, 0.25, 0.15, 0], temp: [20, 31] },
  autumn: { odds: [0.25, 0.4, 0.35, 0], temp: [6, 16] },
  winter: { odds: [0.15, 0.4, 0.2, 0.25], temp: [-4, 6] },
};

export const WEEKDAYS: readonly string[] = [t('Mo'), t('Di'), t('Mi'), t('Do'), t('Fr'), t('Sa'), t('So')];
export const WEEKDAY_TRAFFIC = [0.8, 0.85, 0.9, 1.0, 1.25, 1.35, 1.1];

/**
 * Relative demand by hour of day (averages 1.0 over 11–23 Uhr):
 * breakfast trickle, lunch peak, quiet afternoon, dinner peak, late night.
 */
const DEMAND: Record<number, number> = {
  7: 0.35, 8: 0.45, 9: 0.45, 10: 0.55,
  11: 0.8, 12: 1.5, 13: 1.4, 14: 0.7, 15: 0.5, 16: 0.55,
  17: 0.8, 18: 1.3, 19: 1.5, 20: 1.35, 21: 1.0, 22: 0.6,
  23: 0.45, 24: 0.3, 25: 0.2,
};

export function demandAt(hour: number): number {
  return DEMAND[Math.floor(hour)] ?? 0.2;
}

export function dayLengthTicks(state: SimState): number {
  return (state.hours.close - state.hours.open) * TICKS_PER_HOUR;
}

/** Fractional in-game hour (may exceed 24 after midnight). */
export function hourOfDay(state: SimState): number {
  return state.hours.open + state.dayTick / TICKS_PER_HOUR;
}

/** Last admission one hour before closing. */
export function lastAdmissionTick(state: SimState): number {
  return dayLengthTicks(state) - TICKS_PER_HOUR;
}

export function weekdayIndex(state: SimState): number {
  return (state.calendar.startWeekday + state.day - 1) % 7;
}

export function weekdayName(state: SimState): string {
  return WEEKDAYS[weekdayIndex(state)] ?? 'Mo';
}

export function isWeekend(state: SimState): boolean {
  const w = weekdayIndex(state);
  return w === 4 || w === 5;
}

export function season(state: SimState): Season {
  const idx = (SEASONS.indexOf(state.calendar.startSeason) + Math.floor((state.day - 1) / SEASON_DAYS)) % 4;
  return SEASONS[idx] ?? 'spring';
}

export function weekOfSeason(state: SimState): number {
  return Math.floor(((state.day - 1) % SEASON_DAYS) / 7) + 1;
}

/** Days until the season changes (1 = today is the last day). */
export function daysLeftInSeason(state: SimState): number {
  return SEASON_DAYS - ((state.day - 1) % SEASON_DAYS);
}

/** Rolls today's weather (call at the start of each day). */
export function rollWeather(state: SimState): void {
  const s = season(state);
  const { odds, temp } = WEATHER_ODDS[s];
  let r = nextFloat(state.rng);
  const kinds: Weather[] = ['sun', 'clouds', 'rain', 'snow'];
  let w: Weather = 'clouds';
  for (let i = 0; i < 4; i++) {
    r -= odds[i] ?? 0;
    if (r < 0) {
      w = kinds[i] ?? 'clouds';
      break;
    }
  }
  const t = temp[0] + nextFloat(state.rng) * (temp[1] - temp[0]) + (w === 'sun' ? 3 : w === 'rain' ? -2 : 0);
  state.calendar.weather = w;
  state.calendar.temperature = Math.round(t);
}

/** Combined traffic factor from time of day, weekday, season and weather. */
export function calendarTraffic(state: SimState): number {
  return (
    demandAt(hourOfDay(state)) *
    (WEEKDAY_TRAFFIC[weekdayIndex(state)] ?? 1) *
    SEASON_INFO[season(state)].traffic *
    WEATHER_INFO[state.calendar.weather].traffic
  );
}

/** Whether it's warm and dry enough to sit outside today. */
export function outdoorWeather(state: SimState): boolean {
  const s = season(state);
  const w = state.calendar.weather;
  if (s === 'winter' || w === 'rain' || w === 'snow') return false;
  return state.calendar.temperature >= 10;
}

/** Wage factor: wages are agreed for a 12-hour day. */
export function hoursFactor(state: SimState): number {
  return (state.hours.close - state.hours.open) / 12;
}

export function formatHour(h: number): string {
  const hh = Math.floor(h) % 24;
  const mm = Math.floor((h % 1) * 4) * 15;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
