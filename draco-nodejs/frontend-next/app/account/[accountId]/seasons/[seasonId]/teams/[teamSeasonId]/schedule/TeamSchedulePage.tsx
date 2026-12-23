'use client';
import React, { useEffect, useState } from 'react';
import { useMediaQuery } from '@mui/material';
import Alert from '@mui/material/Alert';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Container from '@mui/material/Container';
import Link from '@mui/material/Link';
import Typography from '@mui/material/Typography';
import NextLink from 'next/link';
import { getTeamSeasonDetails as apiGetTeamSeasonDetails } from '@draco/shared-api-client';
import type { TeamSeasonRecordType } from '@draco/shared-schemas';
import { useAuth } from '../../../../../../../../context/AuthContext';
import { useAccountTimezone, useAccount } from '../../../../../../../../context/AccountContext';
import { useApiClient } from '../../../../../../../../hooks/useApiClient';
import { unwrapApiResult } from '../../../../../../../../utils/apiResult';
import { GameCardData } from '../../../../../../../../components/GameCard';
import { getGameSummary } from '../../../../../../../../lib/utils';
import { convertGameToGameCardData } from '../../../../../../../../utils/gameTransformers';
import { useGameRecapFlow } from '../../../../../../../../hooks/useGameRecapFlow';
import { useGameStatisticsFlow } from '../../../../../../../../hooks/useGameStatisticsFlow';
import {
  ScheduleLayout,
  useScheduleFilters,
  useTeamScheduleData,
  useSeasonLeagueTeams,
  Game,
  FilterType,
  ViewMode,
} from '../../../../../../../../components/schedule';
import { useTeamSeasonSummary } from '../../../../../../../../components/schedule/hooks/useTeamSeasonSummary';
import SeasonSummaryWidget from '../../../../../../../../components/schedule/SeasonSummaryWidget';
import usePrintAction from '../../../../../../../../components/print/usePrintAction';
import SchedulePrintView from '../../../../../../../../components/schedule/SchedulePrintView';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import PrintIcon from '@mui/icons-material/Print';
import EventIcon from '@mui/icons-material/Event';
import { isGolfLeagueAccountType } from '../../../../../../../../utils/accountTypeUtils';
import Stack from '@mui/material/Stack';
import {
  buildIcsContent,
  downloadIcsFile,
  formatLocalDateStamp,
  gameToCalendarEvent,
  sanitizeIcsFilename,
} from '../../../../../../../../utils/calendar';
import SubscribeToScheduleButton from '../../../../../../../../components/calendar/SubscribeToScheduleButton';

interface TeamSchedulePageProps {
  accountId: string;
  seasonId: string;
  teamSeasonId: string;
}

const CALENDAR_VIEW_BREAKPOINT = 900;

const TeamSchedulePage: React.FC<TeamSchedulePageProps> = ({
  accountId,
  seasonId,
  teamSeasonId,
}) => {
  const { token, user } = useAuth();
  const timeZone = useAccountTimezone();
  const { currentAccount } = useAccount();
  const accountType = currentAccount?.accountType;
  const apiClient = useApiClient();
  const isGolfLeague = isGolfLeagueAccountType(accountType);

  const [teamName, setTeamName] = useState<string | null>(null);
  const [seasonName, setSeasonName] = useState<string | null>(null);

  const [filterType, setFilterType] = useState<FilterType>('month');
  const [filterDate, setFilterDate] = useState<Date | undefined>(undefined);
  const prefersListView = useMediaQuery(`(max-width:${CALENDAR_VIEW_BREAKPOINT}px)`);
  const defaultViewMode = prefersListView ? 'list' : 'calendar';
  const [manualViewMode, setManualViewMode] = useState<ViewMode | null>(null);
  const viewMode = manualViewMode ?? defaultViewMode;
  const [scrollToTodayNonce, setScrollToTodayNonce] = useState(0);

  const handleScrollToToday = () => {
    setScrollToTodayNonce((nonce) => nonce + 1);
  };

  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);

  const [feedback, setFeedback] = useState<{
    severity: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleFeedbackClose = () => {
    setFeedback(null);
  };

  const setError = (message: string | null) => {
    if (message) {
      setFeedback({ severity: 'error', message });
    } else {
      setFeedback((prev) => (prev?.severity === 'error' ? null : prev));
    }
  };

  useEffect(() => {
    if (!accountId || !seasonId || !teamSeasonId) {
      return;
    }

    const controller = new AbortController();

    const loadTeamDetails = async () => {
      try {
        const result = await apiGetTeamSeasonDetails({
          client: apiClient,
          path: { accountId, seasonId, teamSeasonId },
          signal: controller.signal,
          throwOnError: false,
        });
        if (controller.signal.aborted) return;
        const data = unwrapApiResult<TeamSeasonRecordType>(result, 'Failed to load team details');
        setTeamName(data.name ?? null);
        setSeasonName(data.season?.name ?? null);
      } catch (err) {
        if (controller.signal.aborted) return;
        const message = err instanceof Error ? err.message : 'Failed to load team details';
        setFeedback({ severity: 'error', message });
      }
    };

    void loadTeamDetails();

    return () => {
      controller.abort();
    };
  }, [accountId, seasonId, teamSeasonId, apiClient]);

  const {
    games,
    locations,
    loadingGames,
    loadingStaticData,
    loadingDateRange,
    earliestGameDate,
    latestGameDate,
    startDate,
    endDate,
    GameDialog,
    supportsTeamSchedule,
  } = useTeamScheduleData({
    accountId,
    seasonId,
    teamSeasonId,
    accountType,
    filterType,
    filterDate,
    timeZone,
    onError: setError,
  });

  const { leagues: seasonLeagues, leagueTeamsCache: seasonLeagueTeamsCache } = useSeasonLeagueTeams(
    {
      accountId,
      seasonId,
      accountType,
      onError: setError,
    },
  );

  const updateFilterDate = (date: Date) => {
    setFilterDate(date);
  };

  if (filterDate === undefined && !loadingDateRange) {
    const today = new Date();
    if (earliestGameDate && latestGameDate) {
      const withinRange = today >= earliestGameDate && today <= latestGameDate;
      setFilterDate(withinRange ? today : earliestGameDate);
    } else {
      setFilterDate(today);
    }
    setScrollToTodayNonce((nonce) => nonce + 1);
  }

  const {
    filterLeagueSeasonId,
    filterTeamSeasonId,
    setFilterLeagueSeasonId,
    setFilterTeamSeasonId,
    navigateToWeek,
    navigate,
    isNavigating,
    filteredGames,
    calendarGames,
  } = useScheduleFilters({
    games,
    filterDate: filterDate ?? new Date(),
    setFilterDate: updateFilterDate,
    period: { startDate, endDate },
  });

  const {
    summary: seasonSummary,
    loading: loadingSeasonSummary,
    games: summaryGames,
  } = useTeamSeasonSummary({
    accountId,
    seasonId,
    teamSeasonId,
    accountType,
    earliestGameDate,
    latestGameDate,
    timeZone,
    onError: setError,
  });

  const convertGameToGameCardDataWithTeams = (game: Game): GameCardData => {
    return convertGameToGameCardData(game, [], locations);
  };

  const fetchRecapForTeam = async (game: Game, targetTeamId: string): Promise<string | null> => {
    const recap = await getGameSummary({
      accountId,
      seasonId,
      gameId: game.id,
      teamSeasonId: targetTeamId,
      token: token ?? undefined,
    });

    return recap ?? null;
  };

  const {
    openViewRecap,
    dialogs: recapDialogs,
    error: recapError,
    clearError: clearRecapError,
  } = useGameRecapFlow<Game>({
    accountId,
    seasonId,
    fetchRecap: fetchRecapForTeam,
  });

  const { openViewStatistics, dialogs: statsDialogs } = useGameStatisticsFlow<Game>({
    accountId,
    seasonId,
  });

  const { triggerPrint } = usePrintAction();

  const printLeagueNames = Array.from(
    new Set(summaryGames.map((game) => game.league.name).filter(Boolean)),
  );
  const printLeagueName = printLeagueNames.length === 1 ? printLeagueNames[0] : null;
  const printTitle = [printLeagueName, teamName ?? 'Team'].filter(Boolean).join(' ');
  const printSubtitle = [seasonName, 'Full Season Schedule'].filter(Boolean).join(' ');

  const handleDownloadCalendar = () => {
    if (filteredGames.length === 0) return;
    const pageHref = `/account/${accountId}/seasons/${seasonId}/teams/${teamSeasonId}/schedule`;
    const origin = window.location.origin;
    const events = filteredGames.map((game) =>
      gameToCalendarEvent(convertGameToGameCardDataWithTeams(game), { origin, pageHref }),
    );
    const baseName = teamName ?? 'team';
    const yyyymmdd = formatLocalDateStamp(new Date());
    const filename = `${sanitizeIcsFilename(`${baseName}_schedule_${yyyymmdd}`)}.ics`;
    downloadIcsFile(filename, buildIcsContent(events));
  };

  const handleViewModeChange = (mode: ViewMode) => {
    setManualViewMode(mode === defaultViewMode ? null : mode);
  };

  const handleGameClick = (game: Game) => {
    setSelectedGame(game);
    setViewDialogOpen(true);
  };

  const handleViewDialogClose = () => {
    setViewDialogOpen(false);
    setSelectedGame(null);
  };

  if (isGolfLeague) {
    return (
      <Container maxWidth="md" sx={{ py: 6 }}>
        <Alert severity="info">The team schedule view is not available for golf leagues.</Alert>
      </Container>
    );
  }

  if (!supportsTeamSchedule && !loadingStaticData) {
    return (
      <Container maxWidth="md" sx={{ py: 6 }}>
        <Alert severity="info">This league does not support the team schedule view.</Alert>
      </Container>
    );
  }

  const isResolvingInitialDate = filterDate === undefined;

  const teamHomeHref = `/account/${accountId}/seasons/${seasonId}/teams/${teamSeasonId}`;

  return (
    <ScheduleLayout
      accountId={accountId}
      currentTeamSeasonId={teamSeasonId}
      title={teamName ?? 'Team Schedule'}
      titleExtra={
        seasonName ? (
          <Typography
            variant="body1"
            sx={{ mt: 1, textAlign: 'center', color: 'text.secondary', fontWeight: 'normal' }}
          >
            {seasonName} Season
          </Typography>
        ) : null
      }
      subtitle="Schedule"
      breadcrumbs={
        <Stack
          direction="row"
          alignItems="flex-start"
          justifyContent="space-between"
          sx={{ mb: 2 }}
        >
          <Breadcrumbs aria-label="breadcrumb">
            <Link component={NextLink} underline="hover" color="inherit" href={teamHomeHref}>
              Team Overview
            </Link>
            <Typography color="text.primary">Schedule</Typography>
          </Breadcrumbs>
          <Stack direction="row" spacing={1}>
            {user && (
              <SubscribeToScheduleButton
                teamSeasonId={teamSeasonId}
                teamName={teamName ?? 'Team'}
                size="small"
                variant="outlined"
              />
            )}
            <Tooltip
              title={filteredGames.length === 0 ? 'No games to export' : 'Download schedule (.ics)'}
            >
              <span>
                <Button
                  className="print-hidden"
                  variant="outlined"
                  size="small"
                  startIcon={<EventIcon />}
                  onClick={handleDownloadCalendar}
                  disabled={filteredGames.length === 0}
                >
                  Download .ics
                </Button>
              </span>
            </Tooltip>
            <Button
              className="print-hidden"
              variant="outlined"
              size="small"
              startIcon={<PrintIcon />}
              onClick={triggerPrint}
            >
              Print
            </Button>
          </Stack>
        </Stack>
      }
      seasonName={null}
      filteredGames={filteredGames}
      calendarGames={calendarGames}
      teams={[]}
      locations={locations}
      leagues={[]}
      leagueTeams={[]}
      loadingGames={loadingGames || isResolvingInitialDate}
      loadingStaticData={loadingStaticData || isResolvingInitialDate}
      filterType={filterType}
      filterDate={filterDate ?? new Date()}
      filterLeagueSeasonId={filterLeagueSeasonId}
      filterTeamSeasonId={filterTeamSeasonId}
      viewMode={viewMode}
      setFilterType={setFilterType}
      setFilterLeagueSeasonId={setFilterLeagueSeasonId}
      setFilterTeamSeasonId={setFilterTeamSeasonId}
      onViewModeChange={handleViewModeChange}
      clearLeagueTeams={() => {}}
      startDate={startDate}
      endDate={endDate}
      isNavigating={isNavigating}
      navigateToWeek={navigateToWeek}
      navigate={navigate}
      setFilterDate={updateFilterDate}
      timeZone={timeZone}
      convertGameToGameCardData={convertGameToGameCardDataWithTeams}
      onViewRecap={openViewRecap}
      onViewStatistics={openViewStatistics}
      onGameClick={handleGameClick}
      feedback={feedback}
      onFeedbackClose={handleFeedbackClose}
      recapError={recapError}
      onRecapErrorClose={clearRecapError}
      scrollToTodayNonce={scrollToTodayNonce}
      onScrollToToday={handleScrollToToday}
      showLeagueTeamFilters={false}
      summaryContent={
        <SeasonSummaryWidget
          summary={seasonSummary}
          loading={loadingSeasonSummary}
          ready={!loadingDateRange}
          games={summaryGames}
          timeZone={timeZone}
          printTitle={printTitle}
          printSubtitle={printSubtitle}
        />
      }
    >
      <GameDialog
        open={viewDialogOpen}
        mode="edit"
        accountId={accountId}
        seasonId={seasonId}
        timeZone={timeZone}
        selectedGame={selectedGame}
        leagues={seasonLeagues}
        locations={locations}
        leagueTeamsCache={seasonLeagueTeamsCache}
        canEditSchedule={false}
        onClose={handleViewDialogClose}
        onSuccess={() => {}}
        onError={() => {}}
      />

      {recapDialogs}
      {statsDialogs}

      <SchedulePrintView
        games={summaryGames}
        title={printTitle}
        subtitle={printSubtitle}
        timeZone={timeZone}
        showLeagueColumn={printLeagueName === null}
      />
    </ScheduleLayout>
  );
};

export default TeamSchedulePage;
