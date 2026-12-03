import { LineChart } from '@mantine/charts';
import { Text } from '@mantine/core';

import PriceTooltip from './PriceTooltip';
import { formatDay, formatPrice, priceDomain } from './priceChart';

export type UpcomingSeries = {
  name: string;
  color: string;
  /** Dashed: a past year, drawn behind the solid line for now. */
  dashed?: boolean;
  /** A price for some of the upcoming weeks, by departure date. */
  prices: { startDate: string; price: number }[];
};

/**
 * The current price of each upcoming trip week, by departure date. The home
 * page has a line per starred resort; a resort's page has that resort, and
 * optionally the closest weeks in past years (`baseline`: the line for now, which
 * the tooltip compares with the others).
 */
export default function UpcomingPricesChart({
  series,
  baseline,
  onWeekClick,
}: {
  series: UpcomingSeries[];
  baseline?: string;
  /** Called with a week's departure date when the chart is clicked there. */
  onWeekClick?: (startDate: string) => void;
}) {
  const prices = series.flatMap((s) => s.prices.map((p) => p.price));
  if (!prices.length) {
    return (
      <Text c="dimmed" py="xl" ta="center">
        No upcoming weeks have prices yet.
      </Text>
    );
  }

  const byStart = new Map<string, Record<string, number | string>>();
  for (const { name, prices: points } of series) {
    for (const { startDate, price } of points) {
      let row = byStart.get(startDate);
      if (!row) {
        row = { startDate, week: formatDay(startDate) };
        byStart.set(startDate, row);
      }
      row[name] = price;
    }
  }
  const rows = [...byStart.values()].sort((a, b) =>
    String(a.startDate).localeCompare(String(b.startDate))
  );

  return (
    <LineChart
      h={360}
      data={rows}
      dataKey="week"
      series={series.map((s) => ({
        name: s.name,
        color: s.color,
        strokeDasharray: s.dashed ? '6 4' : undefined,
      }))}
      curveType="linear"
      strokeWidth={2}
      connectNulls
      withLegend={series.length > 1}
      // In series order (now first), not alphabetical.
      legendProps={{ height: 50, itemSorter: null }}
      valueFormatter={formatPrice}
      yAxisProps={{ domain: priceDomain(prices), width: 70 }}
      xAxisLabel="Departure week"
      gridAxis="x"
      tooltipProps={{
        content: ({ active, label, payload }) => (
          <PriceTooltip
            active={active}
            label={label}
            payload={payload}
            title={(week) => `Week of ${week}`}
            baseline={baseline}
          />
        ),
      }}
      lineChartProps={
        onWeekClick && {
          onClick: (state) => {
            const index = state.activeTooltipIndex;
            const row =
              index === null || index === undefined
                ? undefined
                : rows.at(Number(index));
            if (row) onWeekClick(String(row.startDate));
          },
          style: { cursor: 'pointer' },
        }
      }
    />
  );
}
