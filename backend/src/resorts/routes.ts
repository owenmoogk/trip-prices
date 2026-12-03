import type { ResortSummary, TripPrices, UpcomingPrices } from '@trip/shared';
import { resortIdSchema } from '@trip/shared';
import type { SQL } from 'drizzle-orm';
import { and, asc, eq, gte, inArray, max, sql } from 'drizzle-orm';
import { Hono } from 'hono';

import type { SessionTools } from '../auth/middleware';
import { today } from '../dates';
import type { Db } from '../db';
import { schema } from '../db';
import { HttpError, param } from '../http';

const { favorites, pricePoints, resorts } = schema;

/**
 * A week last seen this many days before the newest scrape is left out of
 * upcoming prices: it's no longer on sale (or sold out), so its last price
 * isn't current.
 */
const STALE_DAYS = 7;

export function resortRoutes(deps: { db: Db; tools: SessionTools }) {
  const { db, tools } = deps;

  function requireResort(id: number) {
    const resort = db
      .select({
        id: resorts.id,
        name: resorts.name,
        destination: resorts.destination,
      })
      .from(resorts)
      .where(eq(resorts.id, id))
      .get();
    if (!resort) throw new HttpError(404, 'Resort not found');
    return resort;
  }

  /**
   * Weeks departing today or later, each at the last price collected for it,
   * for the resorts `which` matches. Resorts without such weeks are left out.
   */
  function upcomingPrices(which: SQL | undefined) {
    const newest = db
      .select({ day: max(pricePoints.collectedOn) })
      .from(pricePoints)
      .get()?.day;
    if (!newest) return [];
    const freshSince = new Date(Date.parse(newest) - STALE_DAYS * 86_400_000)
      .toISOString()
      .slice(0, 10);

    const latest = db
      .select({
        resortId: pricePoints.resortId,
        tripStart: pricePoints.tripStart,
        tripEnd: pricePoints.tripEnd,
        collectedOn: max(pricePoints.collectedOn).as('latest_collected_on'),
      })
      .from(pricePoints)
      .where(gte(pricePoints.tripStart, today()))
      .groupBy(pricePoints.resortId, pricePoints.tripStart, pricePoints.tripEnd)
      .as('latest');

    const rows = db
      .select({
        id: resorts.id,
        name: resorts.name,
        destination: resorts.destination,
        startDate: pricePoints.tripStart,
        endDate: pricePoints.tripEnd,
        price: pricePoints.price,
        dateCollected: pricePoints.collectedOn,
      })
      .from(latest)
      .innerJoin(
        pricePoints,
        and(
          eq(pricePoints.resortId, latest.resortId),
          eq(pricePoints.tripStart, latest.tripStart),
          eq(pricePoints.tripEnd, latest.tripEnd),
          eq(pricePoints.collectedOn, latest.collectedOn)
        )
      )
      .innerJoin(resorts, eq(resorts.id, pricePoints.resortId))
      .where(and(which, gte(latest.collectedOn, freshSince)))
      .orderBy(asc(resorts.name), asc(pricePoints.tripStart))
      .all();

    const byResort = new Map<number, UpcomingPrices>();
    for (const { id, name, destination, ...trip } of rows) {
      let resort = byResort.get(id);
      if (!resort) {
        resort = { id, name, destination, trips: [] };
        byResort.set(id, resort);
      }
      resort.trips.push(trip);
    }
    return [...byResort.values()];
  }

  return (
    new Hono()
      /** Every resort, and whether the signed-in user favorited it. */
      .get('/resorts', tools.required, (c) => {
        const user = c.get('user');
        const rows = db
          .select({
            id: resorts.id,
            name: resorts.name,
            destination: resorts.destination,
            liked: sql<number>`${favorites.userId} is not null`,
          })
          .from(resorts)
          .leftJoin(
            favorites,
            and(
              eq(favorites.resortId, resorts.id),
              eq(favorites.userId, user.id)
            )
          )
          .orderBy(asc(resorts.destination), asc(resorts.name))
          .all();
        return c.json(
          rows.map((row): ResortSummary => ({ ...row, liked: !!row.liked }))
        );
      })

      /** The resort, and whether the signed-in user favorited it. */
      .get('/resorts/:id', tools.required, param(resortIdSchema), (c) => {
        const resort = requireResort(c.req.valid('param').id);
        const liked = !!db
          .select({ id: favorites.resortId })
          .from(favorites)
          .where(
            and(
              eq(favorites.userId, c.get('user').id),
              eq(favorites.resortId, resort.id)
            )
          )
          .get();
        return c.json<ResortSummary>({ ...resort, liked });
      })

      /** Prices grouped by trip window, each in the order they were collected. */
      .get(
        '/resorts/:id/prices',
        tools.required,
        param(resortIdSchema),
        (c) => {
          const { id } = requireResort(c.req.valid('param').id);
          const rows = db
            .select({
              startDate: pricePoints.tripStart,
              endDate: pricePoints.tripEnd,
              dateCollected: pricePoints.collectedOn,
              price: pricePoints.price,
            })
            .from(pricePoints)
            .where(eq(pricePoints.resortId, id))
            .orderBy(
              asc(pricePoints.tripStart),
              asc(pricePoints.tripEnd),
              asc(pricePoints.collectedOn)
            )
            .all();

          const trips = new Map<string, TripPrices>();
          for (const { startDate, endDate, dateCollected, price } of rows) {
            const key = `${startDate}/${endDate}`;
            let trip = trips.get(key);
            if (!trip) {
              trip = { startDate, endDate, prices: [] };
              trips.set(key, trip);
            }
            trip.prices.push({ dateCollected, price });
          }
          return c.json([...trips.values()]);
        }
      )

      /** The resort's upcoming weeks, each at its latest price. */
      .get(
        '/resorts/:id/upcoming',
        tools.required,
        param(resortIdSchema),
        (c) => {
          const resort = requireResort(c.req.valid('param').id);
          return c.json<UpcomingPrices>(
            upcomingPrices(eq(resorts.id, resort.id))[0] ?? {
              ...resort,
              trips: [],
            }
          );
        }
      )

      /** The signed-in user's favorites' upcoming weeks, each at its latest price. */
      .get('/favorites', tools.required, (c) => {
        const liked = db
          .select({ id: favorites.resortId })
          .from(favorites)
          .where(eq(favorites.userId, c.get('user').id));
        const found = upcomingPrices(inArray(resorts.id, liked));
        // Favorites with nothing on sale are listed too, with no weeks.
        const resortsLiked = db
          .select({
            id: resorts.id,
            name: resorts.name,
            destination: resorts.destination,
          })
          .from(resorts)
          .where(inArray(resorts.id, liked))
          .orderBy(asc(resorts.name))
          .all();
        return c.json(
          resortsLiked.map(
            (resort): UpcomingPrices =>
              found.find((r) => r.id === resort.id) ?? { ...resort, trips: [] }
          )
        );
      })

      .put('/favorites/:id', tools.required, param(resortIdSchema), (c) => {
        const { id } = requireResort(c.req.valid('param').id);
        db.insert(favorites)
          .values({ userId: c.get('user').id, resortId: id })
          .onConflictDoNothing()
          .run();
        return c.body(null, 204);
      })

      .delete('/favorites/:id', tools.required, param(resortIdSchema), (c) => {
        const { id } = c.req.valid('param');
        db.delete(favorites)
          .where(
            and(
              eq(favorites.userId, c.get('user').id),
              eq(favorites.resortId, id)
            )
          )
          .run();
        return c.body(null, 204);
      })
  );
}
