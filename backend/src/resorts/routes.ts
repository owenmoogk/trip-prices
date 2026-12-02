import type {
  FavoriteResortPrices,
  Resort,
  ResortSummary,
  TripPrices,
} from '@trip/shared';
import { resortIdSchema, SEASON_START_MONTH } from '@trip/shared';
import { and, asc, eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';

import type { SessionTools } from '../auth/middleware';
import type { Db } from '../db';
import { schema } from '../db';
import { HttpError, param } from '../http';

const { favorites, pricePoints, resorts } = schema;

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

      .get('/resorts/:id', param(resortIdSchema), (c) => {
        return c.json<Resort>(requireResort(c.req.valid('param').id));
      })

      /** Prices grouped by trip window, each in the order they were collected. */
      .get('/resorts/:id/prices', param(resortIdSchema), (c) => {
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
      })

      /** Each favorite's price per collection day, averaged over trip windows. */
      .get('/favorites', tools.required, (c) => {
        const user = c.get('user');
        // seasonOf() from @trip/shared, in SQL so prices can be averaged per season.
        const season = sql<number>`case
          when cast(substr(${pricePoints.tripStart}, 6, 2) as integer) >= ${SEASON_START_MONTH}
          then cast(substr(${pricePoints.tripStart}, 1, 4) as integer)
          else cast(substr(${pricePoints.tripStart}, 1, 4) as integer) - 1
        end`;
        const rows = db
          .select({
            id: resorts.id,
            name: resorts.name,
            destination: resorts.destination,
            season,
            dateCollected: pricePoints.collectedOn,
            price: sql<number>`round(avg(${pricePoints.price}))`,
          })
          .from(favorites)
          .innerJoin(resorts, eq(resorts.id, favorites.resortId))
          .innerJoin(pricePoints, eq(pricePoints.resortId, resorts.id))
          .where(eq(favorites.userId, user.id))
          .groupBy(resorts.id, season, pricePoints.collectedOn)
          .orderBy(asc(resorts.name), asc(pricePoints.collectedOn))
          .all();

        const byResort = new Map<number, FavoriteResortPrices>();
        for (const { id, name, destination, ...price } of rows) {
          let resort = byResort.get(id);
          if (!resort) {
            resort = { id, name, destination, prices: [] };
            byResort.set(id, resort);
          }
          resort.prices.push(price);
        }
        return c.json([...byResort.values()]);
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
