import { Link } from '@chakra-ui/react';
import { Link as RouterLink } from 'react-router-dom';
import { useProjectActivity } from '@/hooks/useAnalytics';
import type { DateRange, ProjectActivity } from '@/types/analytics';
import { ChartCard } from './ChartCard';
import { ChartTable } from './ChartTable';
import { formatCount, formatRating, formatShare } from './dateRange';

import { HorizontalBars } from './HorizontalBars';

interface ProjectsChartProps {
  range: DateRange;
  /** Opens one project on the dashboard. */
  getProjectLink: (projectId: number) => string;
}

const MAX_BARS = 8;

const activityOf = ({ feedback_count, review_count, response_count }: ProjectActivity): number =>
  feedback_count + review_count + response_count;

const describe = ({ feedback_count, review_count, response_count }: ProjectActivity): string =>
  [
    `${formatCount(feedback_count)} feedback`,
    `${formatCount(review_count)} ${review_count === 1 ? 'review' : 'reviews'}`,
    `${formatCount(response_count)} ${response_count === 1 ? 'response' : 'responses'}`,
  ].join(', ');

function positiveShare({ sentiment }: ProjectActivity): string {
  const analyzed = sentiment.positive + sentiment.neutral + sentiment.negative;
  return analyzed === 0 ? '–' : formatShare(sentiment.positive, analyzed);
}

/** Compares projects by everything that came in: feedback, reviews, and form responses. */
export function ProjectsChart({ range, getProjectLink }: ProjectsChartProps) {
  const query = useProjectActivity(range);
  return (
    <ChartCard title="Activity by project" query={query}>
      {({ items, total: projectCount }) => {
        const active = items.filter((item) => activityOf(item) > 0);
        if (active.length === 0) return 'None of your projects had activity during these dates.';
        const total = active.reduce((sum, item) => sum + activityOf(item), 0);
        const [busiest] = active;
        const sentences = [
          `${busiest.name} is the busiest, with ${formatShare(activityOf(busiest), total)} of ${formatCount(total)} items.`,
        ];
        if (active.length > MAX_BARS) {
          sentences.push(`The chart shows the top ${MAX_BARS}, and the table shows them all.`);
        }
        if (projectCount > items.length) {
          sentences.push(`Only the ${formatCount(items.length)} busiest projects are listed.`);
        }
        return {
          summary: sentences.join(' '),
          chart: (
            <HorizontalBars
              label="Feedback, reviews, and responses by project"
              items={active.slice(0, MAX_BARS).map((item) => ({
                id: String(item.project_id),
                name: item.name,
                value: activityOf(item),
                detail: describe(item),
              }))}
            />
          ),
          table: (
            <ChartTable
              caption="Activity by project"
              headers={['Project', 'Feedback', 'Reviews', 'Responses', 'Avg. rating', 'Positive']}
              rows={items.map((item) => ({
                id: item.project_id,
                cells: [
                  <Link asChild key="name" color="brand.fg" textDecoration="underline">
                    <RouterLink to={getProjectLink(item.project_id)}>{item.name}</RouterLink>
                  </Link>,
                  formatCount(item.feedback_count),
                  formatCount(item.review_count),
                  formatCount(item.response_count),
                  item.average_rating === null ? '–' : formatRating(item.average_rating),
                  positiveShare(item),
                ],
              }))}
            />
          ),
        };
      }}
    </ChartCard>
  );
}
