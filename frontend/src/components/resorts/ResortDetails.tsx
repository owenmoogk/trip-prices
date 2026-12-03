import { LineChart } from '@mantine/charts';
import {
  Group,
  List,
  Loader,
  MultiSelect,
  Paper,
  Select,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import type { ResortSummary, TripPrices, UpcomingPrices } from '@trip/shared';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';

import { getResort, getResortPrices, getResortUpcoming } from '@api/resorts';
import { useSession } from '@global/session';

import FavoriteButton from './FavoriteButton';
import PriceTooltip from './PriceTooltip';
import type { HistorySeries } from './priceChart';
import {
  closestTrip,
  daysFrom,
  formatDate,
  formatDay,
  formatPrice,
  historyRows,
  pastTripsByYear,
  priceAtLead,
  priceChange,
  priceDomain,
  SERIES_COLORS,
  weekLabel,
} from './priceChart';
import UpcomingPricesChart from './UpcomingPricesChart';

/** The line for prices now, which the past years' are compared with. */
const NOW = 'Now';

/** A past year picked to compare with, and how it's drawn. */
type Comparison = { year: number; color: string };

/**
 * The picked years, in the picker's order. Each year keeps its color whichever
 * are picked: prices now have the first color, past years the ones after it.
 */
const toComparisons = (pastYears: number[], picked: string[]) =>
  pastYears
    .filter((year) => picked.includes(String(year)))
    .map((year): Comparison => ({
      year,
      color: SERIES_COLORS[pastYears.indexOf(year) + 1],
    }));

/** Picks past years' trips to overlay on a chart. None picked by default. */
function YearPicker({
  pastYears,
  value,
  onChange,
  description,
}: {
  pastYears: number[];
  value: string[];
  onChange: (value: string[]) => void;
  description: string;
}) {
  if (!pastYears.length) return null;
  return (
    <MultiSelect
      label="Compare with past years"
      description={description}
      placeholder={value.length ? undefined : 'Pick years'}
      data={pastYears.map(String)}
      value={value}
      onChange={onChange}
      clearable
      w={280}
    />
  );
}

/**
 * One line per comparison: how prices now compare with that year's for the
 * closest weeks at the same point before departure, in total.
 */
function ComparisonSummary({
  comparisons,
  current,
  pastPrices,
}: {
  comparisons: Comparison[];
  current: UpcomingPrices['trips'];
  pastPrices: Map<number, Map<string, number>>;
}) {
  if (!comparisons.length) return null;
  return (
    <List size="sm" mt="sm" spacing={2}>
      {comparisons.map(({ year }) => {
        const past = pastPrices.get(year);
        const pairs = current.flatMap((trip) => {
          const price = past?.get(trip.startDate);
          return price === undefined ? [] : [{ now: trip.price, then: price }];
        });
        if (!pairs.length) {
          return (
            <List.Item key={year} c="dimmed">
              {year}: no prices for these weeks from the same point before
              departure to compare with.
            </List.Item>
          );
        }
        const now = pairs.reduce((sum, p) => sum + p.now, 0);
        const then = pairs.reduce((sum, p) => sum + p.then, 0);
        const weeks =
          pairs.length === 1 ? '1 week' : `${String(pairs.length)} weeks`;
        return (
          <List.Item key={year}>
            Prices now are <b>{priceChange(now, then)}</b> than the same weeks
            in {year} ({weeks} compared).
          </List.Item>
        );
      })}
    </List>
  );
}

/**
 * How one week's price has moved as its departure got closer, and the same
 * closest week's in the years compared with.
 */
function PriceHistory({
  upcoming,
  byStart,
  pastByYear,
  pastYears,
  week,
  onWeekChange,
}: {
  upcoming: UpcomingPrices;
  byStart: Map<string, TripPrices>;
  pastByYear: Map<number, TripPrices[]>;
  pastYears: number[];
  week: string;
  onWeekChange: (startDate: string) => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const comparisons = toComparisons(pastYears, picked);
  const current = byStart.get(week);
  const series: (HistorySeries & { color: string; dashed: boolean })[] = [];
  const missing: string[] = [];
  if (current) {
    series.push({
      name: NOW,
      trip: current,
      color: SERIES_COLORS[0],
      dashed: false,
    });
  }
  for (const { year, color } of comparisons) {
    const trip = closestTrip(week, pastByYear.get(year) ?? []);
    if (trip) {
      const name = `${String(year)} (week of ${formatDay(trip.startDate)})`;
      series.push({ name, trip, color, dashed: true });
    } else missing.push(String(year));
  }
  const rows = historyRows(series);
  const prices = series.flatMap((s) => s.trip.prices.map((p) => p.price));
  const latest = upcoming.trips.find((t) => t.startDate === week);
  const now = latest && daysFrom(latest.dateCollected, latest.startDate);

  return (
    <Paper mt="xl">
      <Title order={4} m={0}>
        Price history
      </Title>
      <Text size="sm" c="dimmed" mb="sm">
        Every price collected for one week, by how long before departure. Click
        the chart above to pick a week.
      </Text>
      <Group align="end" mb="md" gap="md">
        <Select
          label="Week"
          data={upcoming.trips.map((t) => ({
            value: t.startDate,
            label: weekLabel(t),
          }))}
          value={week}
          onChange={(value) => value && onWeekChange(value)}
          allowDeselect={false}
          w={240}
        />
        <YearPicker
          pastYears={pastYears}
          value={picked}
          onChange={setPicked}
          description="The closest week in each year"
        />
      </Group>
      {rows.length ? (
        <LineChart
          h={280}
          data={rows}
          dataKey="days"
          series={series.map((s) => ({
            name: s.name,
            color: s.color,
            strokeDasharray: s.dashed ? '6 4' : undefined,
          }))}
          curveType="stepAfter"
          strokeWidth={2}
          // Small dots, so a week with one price so far still shows.
          dotProps={{ r: 3, strokeWidth: 0 }}
          connectNulls={false}
          withLegend={series.length > 1}
          legendProps={{ height: 40, itemSorter: null }}
          valueFormatter={formatPrice}
          yAxisProps={{ domain: priceDomain(prices), width: 70 }}
          // A real number line, so gaps between scrapes take their width;
          // departure is at the right.
          xAxisProps={{
            type: 'number',
            domain: [0, 'dataMax'],
            reversed: true,
            allowDecimals: false,
          }}
          xAxisLabel="Days before departure"
          gridAxis="x"
          referenceLines={
            now === undefined
              ? []
              : [
                  {
                    x: now,
                    label: 'Now',
                    color: 'gray.6',
                    strokeDasharray: '2 4',
                  },
                ]
          }
          tooltipProps={{
            content: ({ active, label, payload }) => (
              <PriceTooltip
                active={active}
                label={label}
                payload={payload}
                title={(days) => `${days} days before departure`}
                baseline={NOW}
              />
            ),
          }}
        />
      ) : (
        <Text c="dimmed">No prices for this week.</Text>
      )}
      {missing.length > 0 && (
        <Text size="sm" c="dimmed" mt="xs">
          No trips near the week of {formatDate(week)} in {missing.join(', ')}.
        </Text>
      )}
    </Paper>
  );
}

export default function ResortDetails() {
  const { id = '' } = useParams();
  const { me } = useSession();
  const [resort, setResort] = useState<ResortSummary>();
  const [upcoming, setUpcoming] = useState<UpcomingPrices>();
  const [history, setHistory] = useState<TripPrices[]>();
  const [chosenWeek, setWeek] = useState<string>();
  const [years, setYears] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    const failed = (error: unknown) => console.error(error);
    getResort(id)
      .then((data) => !cancelled && setResort(data))
      .catch(failed);
    getResortUpcoming(id)
      .then((data) => !cancelled && setUpcoming(data))
      .catch(failed);
    getResortPrices(id)
      .then((data) => !cancelled && setHistory(data))
      .catch(failed);
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (!resort || !upcoming) return <Loader />;

  const week = chosenWeek ?? upcoming.trips[0]?.startDate;
  const byStart = new Map(history?.map((t) => [t.startDate, t]));

  // Past years with trips, newest first.
  const pastByYear = pastTripsByYear(
    history ?? [],
    new Date().toISOString().slice(0, 10)
  );
  const pastYears = [...pastByYear.keys()]
    .sort((a, b) => b - a)
    .slice(0, SERIES_COLORS.length - 1);
  const comparisons = toComparisons(pastYears, years);

  // Each picked year's price for each upcoming week: its trip departing
  // closest to the same day of the year, at the same number of days before
  // departure as today's price.
  const pastPrices = new Map(
    comparisons.map(({ year }) => [
      year,
      new Map(
        upcoming.trips.flatMap((trip) => {
          const past = closestTrip(trip.startDate, pastByYear.get(year) ?? []);
          const price =
            past &&
            priceAtLead(past, daysFrom(trip.dateCollected, trip.startDate));
          return price === undefined ? [] : [[trip.startDate, price] as const];
        })
      ),
    ])
  );

  return (
    <>
      <Group gap="xs" align="center" wrap="nowrap">
        <Title order={2}>{resort.name.trim()}</Title>
        {me && (
          <FavoriteButton
            resortId={resort.id}
            liked={resort.liked}
            onChange={(liked) => setResort({ ...resort, liked })}
          />
        )}
      </Group>
      <Group justify="space-between" align="end" mb="md" gap="md">
        <Stack gap={0}>
          <Text c="dimmed">{resort.destination}</Text>
          <Text c="dimmed" size="sm">
            The latest price of each week that hasn&apos;t left yet, for two
            adults.
          </Text>
        </Stack>
        <YearPicker
          pastYears={pastYears}
          value={years}
          onChange={setYears}
          description="The closest weeks, priced as long before departure"
        />
      </Group>
      <Paper>
        <UpcomingPricesChart
          series={[
            {
              name: NOW,
              color: SERIES_COLORS[0],
              prices: upcoming.trips,
            },
            ...comparisons.map(({ year, color }) => ({
              name: String(year),
              color,
              dashed: true,
              prices: [...(pastPrices.get(year) ?? [])].map(
                ([startDate, price]) => ({ startDate, price })
              ),
            })),
          ]}
          baseline={NOW}
          onWeekClick={setWeek}
        />
        <ComparisonSummary
          comparisons={comparisons}
          current={upcoming.trips}
          pastPrices={pastPrices}
        />
      </Paper>
      {week && history && (
        <PriceHistory
          upcoming={upcoming}
          byStart={byStart}
          pastByYear={pastByYear}
          pastYears={pastYears}
          week={week}
          onWeekChange={setWeek}
        />
      )}
    </>
  );
}
