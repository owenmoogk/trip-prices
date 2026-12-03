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

/** A trip week that hasn't departed, at the last price collected for it. */
export type UpcomingTrip = {
  startDate: IsoDate;
  endDate: IsoDate;
  price: number;
  dateCollected: IsoDate;
};

/** A resort's upcoming trip weeks, in departure order. */
export type UpcomingPrices = Resort & { trips: UpcomingTrip[] };

export const resortIdSchema = z.object({
  id: z.coerce.number().int().positive(),
});
