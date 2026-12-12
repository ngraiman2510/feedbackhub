import { Box, chakra } from '@chakra-ui/react';
import type { LucideIcon } from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  usePlotArea,
  useXAxisScale,
  XAxis,
  YAxis,
} from 'recharts';
import { CHART_COLORS } from './chartTheme';
import { ChartTooltip } from './ChartTooltip';
import { formatCount } from './dateRange';

export interface BarItem {
  id: string;
  name: string;
  value: number;
  /** More about the value, for the tooltip, such as "48% of all feedback". */
  detail: string;
  icon?: LucideIcon;
  color?: string;
  token?: string;
}

export interface HorizontalBarsProps {
  /** Names the chart for screen readers. */
  label: string;
  items: BarItem[];
}

const ROW_HEIGHT = 48;
const BAR_HEIGHT = 12;
const ICON_SIZE = 16;
const CHARACTER_WIDTH = 7.5;

// The theme's CSS reset beats SVG font attributes, so font styles need real CSS.
const BarValue = chakra('text', { base: { fontWeight: 'semibold' } });

function shorten(text: string, width: number): string {
  const limit = Math.max(8, Math.floor(width / CHARACTER_WIDTH));
  return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text;
}

/** Names sit above the bars, not beside them, so long ones fit on a phone. */
function RowLabels({ items }: { items: BarItem[] }) {
  const plot = usePlotArea();
  const scaleX = useXAxisScale();
  if (!plot || !scaleX) return null;

  return (
    <g pointerEvents="none">
      {items.map(({ id, name, value, icon: Icon, color }, index) => {
        const barY = plot.y + (plot.height * (index + 0.5)) / items.length;
        const textX = plot.x + (Icon ? ICON_SIZE + 6 : 0);
        return (
          <g key={id}>
            {Icon && (
              <Icon
                x={plot.x}
                y={barY - BAR_HEIGHT - ICON_SIZE}
                size={ICON_SIZE}
                color={color}
                aria-hidden
              />
            )}
            <text x={textX} y={barY - BAR_HEIGHT - 3} fill={CHART_COLORS.mutedText}>
              {shorten(name, plot.width)}
            </text>
            <BarValue
              x={(scaleX(value) ?? plot.x) + (value > 0 ? 8 : 0)}
              y={barY + 5}
              fill={CHART_COLORS.text}
            >
              {formatCount(value)}
            </BarValue>
          </g>
        );
      })}
    </g>
  );
}

export function HorizontalBars({ label, items }: HorizontalBarsProps) {
  return (
    <Box textStyle="sm">
      <ResponsiveContainer width="100%" height={items.length * ROW_HEIGHT + BAR_HEIGHT}>
        <BarChart
          data={items}
          layout="vertical"
          margin={{ top: BAR_HEIGHT, right: 56, bottom: 0, left: 0 }}
          aria-label={`${label}. Use the arrow keys to read each bar.`}
        >
          <XAxis type="number" domain={[0, 'dataMax']} hide />
          <YAxis type="category" dataKey="id" interval={0} hide />
          <Tooltip
            cursor={{ fill: CHART_COLORS.hover }}
            allowEscapeViewBox={{ x: false, y: true }}
            wrapperStyle={{ zIndex: 1 }}
            content={({ active, label: id }) => {
              const item = active ? items.find((candidate) => candidate.id === id) : undefined;
              if (!item) return null;
              const { name, value, detail, token = 'brand.solid' } = item;
              return (
                <ChartTooltip title={name} rows={[{ name: detail, value: formatCount(value), token }]} />
              );
            }}
          />
          <Bar dataKey="value" barSize={BAR_HEIGHT} radius={[0, 4, 4, 0]}>
            {items.map(({ id, color = CHART_COLORS.series }) => (
              <Cell key={id} fill={color} />
            ))}
          </Bar>
          <RowLabels items={items} />
        </BarChart>
      </ResponsiveContainer>
    </Box>
  );
}
