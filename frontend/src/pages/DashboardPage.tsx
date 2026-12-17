import { Alert, Box, Flex, Grid, GridItem, Heading, Mark, Stack, Text } from '@chakra-ui/react';
import { CalendarSearch, FolderPlus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CategoryChart } from '@/components/analytics/CategoryChart';
import { DateRangePicker } from '@/components/analytics/DateRangePicker';
import { formatRange, getToday, readRange } from '@/components/analytics/dateRange';
import { FormsChart } from '@/components/analytics/FormsChart';
import { GettingStarted } from '@/components/analytics/GettingStarted';
import { ProjectSelect } from '@/components/analytics/ProjectSelect';
import { ProjectsChart } from '@/components/analytics/ProjectsChart';
import { RatingsChart } from '@/components/analytics/RatingsChart';
import { SentimentChart } from '@/components/analytics/SentimentChart';
import { SentimentTrendChart } from '@/components/analytics/SentimentTrendChart';
import { StatCards } from '@/components/analytics/StatCards';
import { TrendChart } from '@/components/analytics/TrendChart';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { GradientButton } from '@/components/ui/GradientButton';
import { LoadingState } from '@/components/ui/LoadingState';
import {
  useAnalyticsForms,
  useAnalyticsSummary,
  usePendingSentimentRefresh,
  useProjectChoices,
} from '@/hooks/useAnalytics';
import { useAuth } from '@/hooks/useAuth';
import { getDefaultProjectId } from '@/lib/preferences';
import type { AnalyticsScope, AnalyticsSummary, DateRange } from '@/types/analytics';
import type { Project } from '@/types/project';

/** `?project=all` shows every project together. */
const ALL = 'all';

function readProjectId(params: URLSearchParams): number | null {
  const value = Number(params.get('project'));
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const isOverview = params.get('project') === ALL;
  const urlProjectId = readProjectId(params);
  const defaultProjectId = user ? getDefaultProjectId(user.id) : null;
  const choices = useProjectChoices(
    isOverview ? null : (urlProjectId ?? defaultProjectId),
    defaultProjectId,
  );

  if (choices.isLoading || choices.error || choices.projects.length === 0) {
    return (
      <PageWrapper title="Dashboard" display="flex" flexDirection="column" gap="6">
        <Heading as="h1" size="3xl">
          Dashboard
        </Heading>
        {choices.isLoading ? (
          <LoadingState label="Loading your projects" />
        ) : choices.error ? (
          <ErrorState
            title="Your projects could not be loaded"
            error={choices.error}
            onRetry={choices.retry}
            isRetrying={choices.isRetrying}
          />
        ) : (
          <EmptyState
            icon={<FolderPlus />}
            title="Create your first project"
            description="A project holds the forms, feedback, and reviews for one product. Once you have one, its numbers show up here."
            action={
              <GradientButton asChild>
                <Link to="/projects">Create a project</Link>
              </GradientButton>
            }
          />
        )}
      </PageWrapper>
    );
  }

  const project = choices.wanted ?? choices.projects[0];
  const scope: AnalyticsScope = isOverview ? ALL : project.id;
  const today = getToday();
  const { choice, range, isInvalid } = readRange(params, today);

  // Both choices always go in together, so the address keeps showing the same thing.
  const updateUrl = (next: AnalyticsScope, dates: Record<string, string>) =>
    setParams({ project: String(next), ...dates });
  const currentDates: Record<string, string> =
    choice === 'custom' ? { ...range } : { range: String(choice) };
  const onShowLonger = choice === 90 ? undefined : () => updateUrl(scope, { range: '90' });

  return (
    <PageWrapper title="Dashboard">
      <Stack gap="6">
        <Box>
          <Heading as="h1" size="3xl" mb="2">
            Dashboard
          </Heading>
          <Text color="fg.muted">
            What people told you {range.from === range.to ? 'on' : 'from'}{' '}
            <Mark bg="marker.muted" color="fg" px="1" borderRadius="sm">
              {formatRange(range)}
            </Mark>
          </Text>
        </Box>

        <Flex wrap="wrap" gap="4" align="flex-start">
          <Box w={{ base: 'full', sm: '64' }}>
            <ProjectSelect
              value={isOverview ? null : project}
              projects={choices.projects}
              hasMore={choices.hasMore}
              emptyOption="All projects"
              onChange={(projectId) => updateUrl(projectId ?? ALL, currentDates)}
            />
          </Box>
          <DateRangePicker
            choice={choice}
            range={range}
            today={today}
            onPresetChange={(days) => updateUrl(scope, { range: String(days) })}
            onCustomChange={(next) => updateUrl(scope, { ...next })}
          />
        </Flex>

        {!isOverview && choices.isFirstMissing && (
          <Notice>
            {urlProjectId !== null
              ? 'The project in this link was deleted or belongs to another account.'
              : 'Your default project is no longer available. You can choose another one in Settings.'}{' '}
            Showing {project.name} instead.
          </Notice>
        )}
        {isInvalid && (
          <Notice>The dates in this link can’t be used. Showing the last {choice} days instead.</Notice>
        )}

        {isOverview ? (
          <OverviewAnalytics
            range={range}
            onShowLonger={onShowLonger}
            getProjectLink={(projectId) =>
              `/dashboard?${new URLSearchParams({ project: String(projectId), ...currentDates })}`
            }
          />
        ) : (
          <ProjectAnalytics
            key={project.id}
            project={project}
            range={range}
            onShowLonger={onShowLonger}
          />
        )}
      </Stack>
    </PageWrapper>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <Alert.Root status="info" colorPalette="brand">
      <Alert.Indicator />
      <Alert.Title fontWeight="normal">{children}</Alert.Title>
    </Alert.Root>
  );
}

const hasActivity = ({
  feedback_count,
  review_count,
  response_count,
}: AnalyticsSummary): boolean => feedback_count + review_count + response_count > 0;

interface ProjectAnalyticsProps {
  project: Project;
  range: DateRange;
  onShowLonger?: () => void;
}

function ProjectAnalytics({ project, range, onShowLonger }: ProjectAnalyticsProps) {
  const { id: projectId, name } = project;
  // The cards below use the same queries, so these add no requests.
  const { data: summary } = useAnalyticsSummary(projectId, range);
  const { data: forms } = useAnalyticsForms(projectId, range);
  usePendingSentimentRefresh(projectId, (summary?.sentiment.pending ?? 0) > 0);

  if (summary && !hasActivity(summary)) {
    return (
      <GettingStarted
        projectId={projectId}
        projectName={name}
        dates={formatRange(summary)}
        hasForms={forms && forms.items.length > 0}
        onShowLonger={onShowLonger}
      />
    );
  }

  return (
    <Stack gap="4">
      <StatCards scope={projectId} range={range} />
      <ChartGrid>
        <GridItem colSpan={{ lg: 2 }}>
          <TrendChart scope={projectId} range={range} />
        </GridItem>
        <SentimentChart scope={projectId} range={range} />
        <GridItem colSpan={{ lg: 2 }}>
          <SentimentTrendChart scope={projectId} range={range} />
        </GridItem>
        <CategoryChart scope={projectId} range={range} />
        <GridItem colSpan={{ lg: 2 }}>
          <FormsChart projectId={projectId} range={range} />
        </GridItem>
        <RatingsChart scope={projectId} range={range} />
      </ChartGrid>
    </Stack>
  );
}

function ChartGrid({ children }: { children: ReactNode }) {
  return (
    <Grid templateColumns={{ base: 'minmax(0, 1fr)', lg: 'repeat(3, minmax(0, 1fr))' }} gap="4">
      {children}
    </Grid>
  );
}

interface OverviewAnalyticsProps {
  range: DateRange;
  onShowLonger?: () => void;
  getProjectLink: (projectId: number) => string;
}

/** The same reports as for one project, added up over all of them, and a comparison. */
function OverviewAnalytics({ range, onShowLonger, getProjectLink }: OverviewAnalyticsProps) {
  const { data: summary } = useAnalyticsSummary(ALL, range);
  usePendingSentimentRefresh(ALL, (summary?.sentiment.pending ?? 0) > 0);

  if (summary && !hasActivity(summary)) {
    return (
      <EmptyState
        icon={<CalendarSearch />}
        title="Nothing has come in for these dates"
        description={`None of your projects has feedback, reviews, or responses for ${formatRange(summary)}.`}
        action={
          onShowLonger && (
            <GradientButton onClick={onShowLonger}>Show the last 90 days</GradientButton>
          )
        }
      />
    );
  }

  return (
    <Stack gap="4">
      <StatCards scope={ALL} range={range} />
      <ChartGrid>
        <GridItem colSpan={{ lg: 2 }}>
          <TrendChart scope={ALL} range={range} />
        </GridItem>
        <SentimentChart scope={ALL} range={range} />
        <GridItem colSpan={{ lg: 2 }}>
          <SentimentTrendChart scope={ALL} range={range} />
        </GridItem>
        <CategoryChart scope={ALL} range={range} />
        <GridItem colSpan={{ lg: 2 }}>
          <ProjectsChart range={range} getProjectLink={getProjectLink} />
        </GridItem>
        <RatingsChart scope={ALL} range={range} />
      </ChartGrid>
    </Stack>
  );
}
