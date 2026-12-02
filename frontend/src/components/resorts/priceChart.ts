import type { PricePoint } from '@trip/shared';
import { seasonOf } from '@trip/shared';

/** One chart row: a collection day, and a price for each series. */
type ChartRow = { dateCollected: string } & Record<string, number | string>;

/** Evenly spread, saturated colors: series `index` of `count`. */
export function colorWheel(index: number, count: number) {
  return `hsl(${(360 / count) * index},100%,40%)`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days strictly between two ISO dates. */
function daysBetween(from: string, to: string) {
  const days: string[] = [];
  const end = Date.parse(to);
  for (let t = Date.parse(from) + DAY_MS; t < end; t += DAY_MS) {
    days.push(new Date(t).toISOString().slice(0, 10));
  }
  return days;
}

/** Gaps between scrapes up to this long are filled in; longer ones stay empty. */
const MAX_FILL_DAYS = 14;

/**
 * Rows for a line chart, one per day, sorted by date. A day without a scrape
 * repeats the series' previous price, but only between two of that series' own
 * prices at most MAX_FILL_DAYS apart: no price is shown before a series' first
 * scrape, after its last, or across a long gap.
 */
export function chartRows(series: { key: string; prices: PricePoint[] }[]) {
  const byDate = new Map<string, ChartRow>();
  const rowFor = (dateCollected: string) => {
    let row = byDate.get(dateCollected);
    if (!row) {
      row = { dateCollected };
      byDate.set(dateCollected, row);
    }
    return row;
  };

  for (const { key, prices } of series) {
    const sorted = [...prices].sort((a, b) =>
      a.dateCollected.localeCompare(b.dateCollected)
    );
    sorted.forEach(({ dateCollected, price }, index) => {
      rowFor(dateCollected)[key] = price;
      const next = sorted.at(index + 1);
      if (!next) return;
      const gap = daysBetween(dateCollected, next.dateCollected);
      if (gap.length >= MAX_FILL_DAYS) return;
      for (const day of gap) rowFor(day)[key] = price;
    });
  }

  return [...byDate.values()].sort((a, b) =>
    a.dateCollected.localeCompare(b.dateCollected)
  );
}

/** Seasons that have prices, newest first. */
export function seasonsIn(seasons: number[]) {
  return [...new Set(seasons)].sort((a, b) => b - a);
}

/**
 * The season to show first: the one we're in now, if it has prices (a scrape
 * reaches a few weeks into the next season, which would otherwise win as the
 * newest), else the newest.
 */
export function defaultSeason(seasons: number[]) {
  const current = seasonOf(new Date().toISOString().slice(0, 10));
  return seasons.includes(current) ? current : seasons.at(0);
}

/** Y-axis range: every price, with $100 of padding. */
export function priceDomain(series: { prices: PricePoint[] }[]) {
  const prices = series.flatMap((s) => s.prices.map((p) => p.price));
  return [Math.min(...prices) - 100, Math.max(...prices) + 100];
}
