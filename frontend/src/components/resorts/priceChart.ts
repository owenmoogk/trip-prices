import type { TripPrices } from '@trip/shared';

/**
 * Series colors, assigned in this order and never cycled. Mantine's blue.8,
 * orange.8, teal.8, grape.8, red.8, cyan.8, pink.7 and indigo.7: checked with
 * the dataviz palette validator against white and Mantine's dark background
 * (lightness, colorblind separation, 3:1 contrast).
 */
export const SERIES_COLORS = [
  '#1c7ed6',
  '#f76707',
  '#0ca678',
  '#ae3ec9',
  '#e03131',
  '#1098ad',
  '#d6336c',
  '#4263eb',
];

const priceFormat = new Intl.NumberFormat('en-CA', {
  style: 'currency',
  currency: 'CAD',
  maximumFractionDigits: 0,
});
/** 2345 → "$2,345". */
export const formatPrice = (price: number) => priceFormat.format(price);

const shortDay = new Intl.DateTimeFormat('en-CA', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const longDay = new Intl.DateTimeFormat('en-CA', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});
/** "2026-12-23" → "Dec 23". */
export const formatDay = (date: string) => shortDay.format(new Date(date));
/** "2026-12-23" → "Dec 23, 2026". */
export const formatDate = (date: string) => longDay.format(new Date(date));
/** "Dec 23 – Dec 30, 2026". */
export const weekLabel = (trip: { startDate: string; endDate: string }) =>
  `${formatDay(trip.startDate)} – ${formatDate(trip.endDate)}`;

/** Y-axis range: every price, padded out to whole hundreds. */
export function priceDomain(prices: number[]): [number, number] {
  return [
    Math.floor(Math.min(...prices) / 100) * 100 - 100,
    Math.ceil(Math.max(...prices) / 100) * 100 + 100,
  ];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days from one ISO date to a later one. */
export const daysFrom = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/** "2026-12-23" → 2026. */
const yearOf = (date: string) => parseInt(date.slice(0, 4), 10);

/**
 * Trips that have already departed (before `today`), by the year they
 * departed in: the years a resort's upcoming weeks can be compared with.
 */
export function pastTripsByYear(trips: TripPrices[], today: string) {
  const byYear = new Map<number, TripPrices[]>();
  for (const trip of trips) {
    if (trip.startDate >= today) continue;
    const year = yearOf(trip.startDate);
    byYear.set(year, [...(byYear.get(year) ?? []), trip]);
  }
  return byYear;
}

/**
 * How far a past trip's departure may be from the same day in its year to
 * stand in for a week. Trips leave a week apart, so within 3 days each past
 * trip stands in for at most one week, and a year that was scraped then
 * always has one.
 */
const MATCH_DAYS = 3;

/**
 * The trip among `trips` (one year's) departing closest to `startDate`'s day
 * of the year, within MATCH_DAYS: e.g. the 2024 trip for the week of Jan 20,
 * 2027 is the one departing nearest Jan 20, 2024 (Jan 17).
 */
export function closestTrip(startDate: string, trips: TripPrices[]) {
  const first = trips.at(0);
  if (!first) return undefined;
  // Date.UTC rolls Feb 29 over to Mar 1 in a year without one.
  const target = Date.UTC(
    yearOf(first.startDate),
    parseInt(startDate.slice(5, 7), 10) - 1,
    parseInt(startDate.slice(8, 10), 10)
  );
  let best: { trip: TripPrices; off: number } | undefined;
  for (const trip of trips) {
    const off = Math.abs(Date.parse(trip.startDate) - target) / DAY_MS;
    if (off <= MATCH_DAYS && (!best || off < best.off)) best = { trip, off };
  }
  return best?.trip;
}

/**
 * A past price only compares with today's if it was collected about as long
 * before its departure: prices move a lot as a week gets closer.
 */
const LEAD_TOLERANCE_DAYS = 7;

/**
 * The price `past` had the same number of days before its departure as
 * `daysBefore` (the closest scrape, within LEAD_TOLERANCE_DAYS), if any.
 */
export function priceAtLead(past: TripPrices, daysBefore: number) {
  let best: { price: number; off: number } | undefined;
  for (const { dateCollected, price } of past.prices) {
    const off = Math.abs(daysFrom(dateCollected, past.startDate) - daysBefore);
    if (off <= LEAD_TOLERANCE_DAYS && (!best || off < best.off)) {
      best = { price, off };
    }
  }
  return best?.price;
}

/** How `price` compares with `than`: "12% cheaper", "8% more expensive". */
export function priceChange(price: number, than: number) {
  const percent = Math.round(((price - than) / than) * 100);
  if (percent === 0) return 'about the same';
  return percent < 0
    ? `${String(-percent)}% cheaper`
    : `${String(percent)}% more expensive`;
}

/** Gaps between scrapes up to this long are filled in; longer ones stay empty. */
const MAX_FILL_DAYS = 14;

export type HistorySeries = { name: string; trip: TripPrices };

/**
 * Rows for the price history chart: one per number of days before departure,
 * furthest first, with each series' price then. Counting days before
 * departure (not the date collected) lines different years' weeks up. A day
 * without a scrape repeats the previous price, across gaps of at most
 * MAX_FILL_DAYS.
 */
export function historyRows(series: HistorySeries[]) {
  const byDays = new Map<number, Record<string, number>>();
  for (const { name, trip } of series) {
    const points = trip.prices
      .map((p) => ({
        days: daysFrom(p.dateCollected, trip.startDate),
        price: p.price,
      }))
      .filter((p) => p.days >= 0)
      .sort((a, b) => b.days - a.days);
    points.forEach(({ days, price }, index) => {
      const next = points.at(index + 1);
      const gap = next ? days - next.days : 0;
      // Down to (not including) the next scrape's day, if the gap is short.
      const last = gap <= MAX_FILL_DAYS && next ? next.days + 1 : days;
      for (let d = days; d >= last; d--) {
        let row = byDays.get(d);
        if (!row) {
          row = { days: d };
          byDays.set(d, row);
        }
        row[name] = price;
      }
    });
  }
  return [...byDays.values()].sort((a, b) => b.days - a.days);
}
