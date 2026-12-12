import { Link } from '@chakra-ui/react';
import { Link as RouterLink } from 'react-router-dom';
import { useAnalyticsForms } from '@/hooks/useAnalytics';
import type { DateRange } from '@/types/analytics';
import { ChartCard } from './ChartCard';
import { ChartTable } from './ChartTable';
import { PURPOSE_NAMES } from './chartTheme';
import { formatCount } from './dateRange';
import { HorizontalBars } from './HorizontalBars';

interface FormsChartProps {
  projectId: number;
  range: DateRange;
}

const MAX_BARS = 8;

export function FormsChart({ projectId, range }: FormsChartProps) {
  const query = useAnalyticsForms(projectId, range);
  return (
    <ChartCard title="Responses per form" query={query}>
      {({ items }) => {
        if (items.length === 0) return 'This project has no forms yet.';
        const total = items.reduce((sum, { response_count }) => sum + response_count, 0);
        if (total === 0) return 'No form received a response during these dates.';
        const forms = `${formatCount(items.length)} ${items.length === 1 ? 'form' : 'forms'}`;
        return {
          summary:
            items.length > MAX_BARS
              ? `${formatCount(total)} in total. The chart shows the top ${MAX_BARS} of ${forms}, and the table shows them all.`
              : `${formatCount(total)} in total, from ${forms}.`,
          chart: (
            <HorizontalBars
              label="Responses per form"
              items={items.slice(0, MAX_BARS).map(({ form_id, title, purpose, response_count }) => ({
                id: String(form_id),
                name: title,
                value: response_count,
                detail: `${response_count === 1 ? 'response' : 'responses'} to this ${purpose} form`,
              }))}
            />
          ),
          table: (
            <ChartTable
              caption="Responses per form"
              headers={['Form', 'Responses', 'Type']}
              rows={items.map(({ form_id, title, purpose, response_count }) => ({
                id: form_id,
                cells: [
                  <Link asChild key="title" color="brand.fg" textDecoration="underline">
                    <RouterLink to={`/forms/${form_id}/responses`}>{title}</RouterLink>
                  </Link>,
                  formatCount(response_count),
                  PURPOSE_NAMES[purpose],
                ],
              }))}
            />
          ),
        };
      }}
    </ChartCard>
  );
}
