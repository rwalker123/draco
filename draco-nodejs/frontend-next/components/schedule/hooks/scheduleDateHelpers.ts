import type { MutableRefObject } from 'react';
import {
  eachMonthOfInterval,
  endOfMonth,
  endOfWeek,
  endOfYear,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from 'date-fns';
import { Game, FilterType } from '@/types/schedule';
import { endOfDayInTimezone, startOfDayInTimezone } from '../../../utils/dateUtils';

export const sortGamesAscending = (a: Game, b: Game): number => {
  const diff = new Date(a.gameDate).getTime() - new Date(b.gameDate).getTime();
  if (diff !== 0) {
    return diff;
  }
  return a.id.localeCompare(b.id);
};

export const getMonthKeyFromDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};

export const getMonthRangeForKey = (monthKey: string): { start: Date; end: Date } => {
  const [yearStr, monthStr] = monthKey.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  const start = new Date(year, monthIndex, 1);
  const end = endOfMonth(start);
  return { start, end };
};

export const getMonthKeysForRange = (rangeStart: Date, rangeEnd: Date): string[] => {
  const months = eachMonthOfInterval({
    start: startOfMonth(rangeStart),
    end: startOfMonth(rangeEnd),
  });
  return months.map((monthDate) => getMonthKeyFromDate(monthDate));
};

export const collectGamesForRange = (
  gamesCacheRef: MutableRefObject<Map<string, Game[]>>,
  rangeStart: Date,
  rangeEnd: Date,
): Game[] => {
  const monthKeys = getMonthKeysForRange(rangeStart, rangeEnd);
  const startTime = rangeStart.getTime();
  const endTime = rangeEnd.getTime();

  const aggregated = new Map<string, Game>();
  monthKeys.forEach((monthKey) => {
    const monthGames = gamesCacheRef.current.get(monthKey);
    if (!monthGames) {
      return;
    }

    monthGames.forEach((game) => {
      const gameTime = new Date(game.gameDate).getTime();
      if (gameTime >= startTime && gameTime <= endTime) {
        aggregated.set(game.id, game);
      }
    });
  });

  return Array.from(aggregated.values()).sort(sortGamesAscending);
};

export const computeDateRange = (
  filterType: FilterType,
  filterDate: Date,
  timeZone?: string,
): { startDate: Date; endDate: Date } => {
  let start: Date;
  let end: Date;

  const localStartOfDay = (): Date => {
    const value = new Date(filterDate);
    value.setHours(0, 0, 0, 0);
    return value;
  };
  const localEndOfDay = (): Date => {
    const value = new Date(filterDate);
    value.setHours(23, 59, 59, 999);
    return value;
  };

  switch (filterType) {
    case 'day':
      if (timeZone) {
        start = startOfDayInTimezone(filterDate, timeZone);
        end = endOfDayInTimezone(filterDate, timeZone);
        // startOfDayInTimezone/endOfDayInTimezone yield Invalid Date for an
        // unsupported IANA timeZone; fall back to local day bounds so a bad
        // account timezone can't propagate NaN dates into the range logic.
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
          start = localStartOfDay();
          end = localEndOfDay();
        }
      } else {
        start = localStartOfDay();
        end = localEndOfDay();
      }
      break;
    case 'week':
      start = startOfWeek(filterDate);
      end = endOfWeek(filterDate);
      break;
    case 'month':
      start = startOfMonth(filterDate);
      end = endOfMonth(filterDate);
      break;
    case 'year':
      start = startOfYear(filterDate);
      end = endOfYear(filterDate);
      break;
    default:
      start = startOfMonth(filterDate);
      end = endOfMonth(filterDate);
  }

  return { startDate: start, endDate: end };
};

export const computeCalendarDateRange = (
  filterType: FilterType,
  filterDate: Date,
  timeZone?: string,
): { startDate: Date; endDate: Date } => {
  const period = computeDateRange(filterType, filterDate, timeZone);
  if (filterType !== 'month') {
    return period;
  }
  return { startDate: startOfWeek(period.startDate), endDate: endOfWeek(period.endDate) };
};
