import { Box } from '@chakra-ui/react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DateRange } from '@/types/analytics';
import { AXIS_TICK, CHART_COLORS } from './chartTheme';
import { ChartTooltip, type ChartTooltipRow } from './ChartTooltip';
import { formatCount, formatRange, formatShortDate } from './dateRange';
import type { ChartPoint } from './trendPoints';

export interface DailyAreaChartProps {
  /** Names the chart for screen readers. */
  label: string;
  points: ChartPoint[];
  dataKey: Exclude<keyof ChartPoint, keyof DateRange>;
  color: string;
  height: number;
  /** Set the top of the scale and its only labels, so charts in a set can be compared. */
  max?: number;
  showDates?: boolean;
  getTooltipRows: (point: ChartPoint) => ChartTooltipRow[];
}

export function DailyAreaChart({
  label,
  points,
  dataKey,
  color,
  height,
  max,
  showDates = true,
  getTooltipRows,
}: DailyAreaChartProps) {
  const dot = { r: 4, fill: color, fillOpacity: 1, stroke: CHART_COLORS.surface, strokeWidth: 2 };
  return (
    // Axis labels take their size from here, because the theme's CSS reset beats SVG attributes.
    <Box textStyle="xs">
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart
          data={points}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          aria-label={`${label}. Use the left and right arrow keys to read each point.`}
        >
          <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
          <XAxis
            dataKey="from"
            hide={!showDates}
            tickFormatter={formatShortDate}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: CHART_COLORS.grid }}
            tickMargin={8}
            minTickGap={24}
            interval="equidistantPreserveStart"
          />
          <YAxis
            width={36}
            allowDecimals={false}
            domain={max === undefined ? [0, 'auto'] : [0, max]}
            ticks={max === undefined ? undefined : [0, max]}
            tickFormatter={formatCount}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ stroke: CHART_COLORS.cursor }}
            // Short charts have no room for it inside, and the next chart must not cover it.
            allowEscapeViewBox={{ x: false, y: true }}
            wrapperStyle={{ zIndex: 1 }}
            content={({ active, label: from }) => {
              const point = active ? points.find((item) => item.from === from) : undefined;
              if (!point) return null;
              return <ChartTooltip title={formatRange(point)} rows={getTooltipRows(point)} />;
            }}
          />
          <Area
            type="linear"
            dataKey={dataKey}
            stroke={color}
            strokeWidth={2}
            strokeLinejoin="round"
            fill={color}
            fillOpacity={0.1}
            // A single day has no line to draw.
            dot={points.length === 1 ? dot : false}
            activeDot={dot}
          />
        </AreaChart>
      </ResponsiveContainer>
    </Box>
  );
}
