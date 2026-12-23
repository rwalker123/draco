import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Game } from '@/types/schedule';
import { computeCalendarDateRange } from '../scheduleDateHelpers';
import { useScheduleData } from '../useScheduleData';
import { useScheduleFilters } from '../useScheduleFilters';

interface LoadGamesArgs {
  startDate: Date;
  endDate: Date;
  signal?: AbortSignal;
}

const { apiClient, adapter } = vi.hoisted(() => ({
  apiClient: { key: 'test-client' },
  adapter: {
    hasOfficials: false,
    locationLabel: 'Field',
    loadTeams: vi.fn(),
    loadLocations: vi.fn(),
    loadGames: vi.fn(),
    deleteGame: vi.fn(),
    GameDialog: () => null,
    ScoreEntryDialog: () => null,
  },
}));

vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ loading: false }) }));
vi.mock('../../../../hooks/useApiClient', () => ({ useApiClient: () => apiClient }));
vi.mock('../../adapters', () => ({ getSportAdapter: () => adapter }));
vi.mock('@draco/shared-api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@draco/shared-api-client')>()),
  getCurrentSeason: vi.fn(async () => ({ data: { id: 'season-1' } })),
}));

const buildGame = (id: string, date: Date): Game => ({
  id,
  gameDate: date.toISOString(),
  homeTeamId: 'home',
  visitorTeamId: 'visitor',
  homeScore: 0,
  visitorScore: 0,
  comment: '',
  gameStatus: 0,
  gameStatusText: 'Scheduled',
  gameStatusShortText: '',
  gameType: 0,
  league: { id: 'league-1', name: 'League' },
  season: { id: 'season-1', name: 'Season' },
});

const storedGames = [
  buildGame('dec-26', new Date(2026, 11, 26, 12)),
  buildGame('dec-27', new Date(2026, 11, 27, 12)),
  buildGame('jan-15', new Date(2027, 0, 15, 12)),
  buildGame('feb-06', new Date(2027, 1, 6, 12)),
  buildGame('feb-07', new Date(2027, 1, 7, 12)),
];

const findStoredGames = ({ startDate, endDate }: LoadGamesArgs): Game[] =>
  storedGames.filter((game) => {
    const time = new Date(game.gameDate).getTime();
    return time >= startDate.getTime() && time <= endDate.getTime();
  });

const ids = (games: Game[]) => games.map((game) => game.id);

const january = new Date(2027, 0, 10);
const february = new Date(2027, 1, 10);
const setFilterDate = vi.fn();

const renderSchedule = (onError = vi.fn()) =>
  renderHook(
    ({ filterDate }: { filterDate: Date }) => {
      const data = useScheduleData({
        accountId: 'account-1',
        filterType: 'month',
        filterDate,
        onError,
      });
      const filters = useScheduleFilters({
        games: data.games,
        filterDate,
        setFilterDate,
        period: { startDate: data.startDate, endDate: data.endDate },
      });
      return { data, filters };
    },
    { initialProps: { filterDate: january } },
  );

describe('schedule calendar range', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adapter.loadTeams.mockResolvedValue({ leagues: [], leagueTeamsCache: new Map() });
    adapter.loadLocations.mockResolvedValue([]);
    adapter.loadGames.mockImplementation(async (args: LoadGamesArgs) => findStoredGames(args));
  });

  it('pads only the month range to whole weeks', () => {
    const month = computeCalendarDateRange('month', january);
    expect(month.startDate).toEqual(new Date(2026, 11, 27));
    expect(month.endDate).toEqual(new Date(2027, 1, 6, 23, 59, 59, 999));

    const year = computeCalendarDateRange('year', january);
    expect(year.startDate).toEqual(new Date(2027, 0, 1));
  });

  it('gives the calendar adjacent-month games while period results stay within the month', async () => {
    const { result } = renderSchedule();

    await waitFor(() =>
      expect(ids(result.current.filters.calendarGames)).toEqual(['dec-27', 'jan-15', 'feb-06']),
    );
    expect(ids(result.current.filters.filteredGames)).toEqual(['jan-15']);

    act(() => result.current.filters.setFilterLeagueSeasonId('other-league'));
    expect(result.current.filters.calendarGames).toEqual([]);
  });

  it('refetches shared months when navigating before the previous requests finish', async () => {
    const onError = vi.fn();
    adapter.loadGames.mockImplementation((args: LoadGamesArgs) =>
      args.startDate.getMonth() === 11 || adapter.loadGames.mock.calls.length <= 3
        ? new Promise<Game[]>((_, reject) => {
            args.signal?.addEventListener('abort', () =>
              setTimeout(() => reject(new DOMException('Aborted', 'AbortError')), 20),
            );
          })
        : Promise.resolve(findStoredGames(args)),
    );

    const { result, rerender } = renderSchedule(onError);
    await waitFor(() => expect(adapter.loadGames).toHaveBeenCalledTimes(3));

    rerender({ filterDate: february });

    await waitFor(() =>
      expect(ids(result.current.filters.filteredGames)).toEqual(['feb-06', 'feb-07']),
    );
    await act(() => new Promise((resolve) => setTimeout(resolve, 40)));
    expect(onError).not.toHaveBeenCalled();
  });
});
