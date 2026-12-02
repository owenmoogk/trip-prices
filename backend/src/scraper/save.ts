import { inArray } from 'drizzle-orm';

import type { Db } from '../db';
import { schema } from '../db';
import type { GridResort } from './tripcentral';

/**
 * Saves one day's prices, adding resorts seen for the first time. Prices already
 * saved for that day are left alone, so running twice in a day is harmless.
 * Returns how many new prices were saved.
 */
export function savePrices(db: Db, collectedOn: string, resorts: GridResort[]) {
  return db.transaction((tx) => {
    const names = resorts.map((resort) => resort.name);
    if (names.length) {
      tx.insert(schema.resorts)
        .values(names.map((name) => ({ name })))
        .onConflictDoNothing()
        .run();
    }
    const ids = new Map(
      tx
        .select({ id: schema.resorts.id, name: schema.resorts.name })
        .from(schema.resorts)
        .where(inArray(schema.resorts.name, names))
        .all()
        .map((row) => [row.name, row.id])
    );

    let saved = 0;
    for (const resort of resorts) {
      const resortId = ids.get(resort.name);
      if (resortId === undefined || !resort.prices.length) continue;
      saved += tx
        .insert(schema.pricePoints)
        .values(
          resort.prices.map((price) => ({ resortId, collectedOn, ...price }))
        )
        .onConflictDoNothing()
        .run().changes;
    }
    return saved;
  });
}
