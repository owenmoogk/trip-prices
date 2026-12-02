import { z } from 'zod';

/** Dates are ISO calendar days, e.g. "2027-01-13". */
export type IsoDate = string;

export type Resort = {
  id: number;
  name: string;
  /** As tripcentral.ca shows it, e.g. "Mayan Riviera, Mexico". */
  destination: string;
};

/** "Le Blanc Spa Resort (Cancun, Mexico)": names alone repeat across destinations. */
export function resortLabel(resort: Resort) {
  return `${resort.name} (${resort.destination})`;
}

/** One row of the resorts list: whether the signed-in user favorited it. */
export type ResortSummary = Resort & { liked: boolean };

export type PricePoint = {
  dateCollected: IsoDate;
  price: number;
};

/** Every price collected for one trip window (a week's departure and return). */
export type TripPrices = {
  startDate: IsoDate;
  endDate: IsoDate;
  prices: PricePoint[];
};

/**
 * A favorited resort's price on each collection day, averaged over the trip
 * windows of one season.
 */
export type FavoriteResortPrices = Resort & {
  prices: (PricePoint & { season: number })[];
};

/**
 * Trips are grouped into winter seasons, named by the year they start in: a
 * trip departing between July 2026 and June 2027 is in season 2026 ("2026–27").
 */
export const SEASON_START_MONTH = 7;

export function seasonOf(tripStart: IsoDate) {
  const year = parseInt(tripStart.slice(0, 4), 10);
  const month = parseInt(tripStart.slice(5, 7), 10);
  return month >= SEASON_START_MONTH ? year : year - 1;
}

/** 2026 → "2026–27". */
export function seasonLabel(season: number) {
  return `${String(season)}–${String(season + 1).slice(2)}`;
}

export const resortIdSchema = z.object({
  id: z.coerce.number().int().positive(),
});
