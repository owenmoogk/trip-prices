import { eq } from 'drizzle-orm';

import type { Config } from '../config';
import type { Db } from '../db';
import { schema } from '../db';
import { fetchPage } from './browserbase';
import { savePrices } from './save';
import { parseGrid, searchUrl } from './tripcentral';

/** Today in the local time zone (TZ), as an ISO date. */
export function today() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Scrapes one search month (YYYYMM) into the database, recording the run in
 * scrape_runs. Returns whether it succeeded.
 */
export async function scrapeMonth(config: Config, db: Db, searchMonth: string) {
  const run = db
    .insert(schema.scrapeRuns)
    .values({
      startedAt: new Date().toISOString(),
      status: 'running',
      searchMonth,
    })
    .returning({ id: schema.scrapeRuns.id })
    .get();
  const finish = (
    status: 'ok' | 'blocked' | 'error',
    message: string,
    pricesSaved = 0
  ) => {
    db.update(schema.scrapeRuns)
      .set({
        status,
        message,
        pricesSaved,
        finishedAt: new Date().toISOString(),
      })
      .where(eq(schema.scrapeRuns.id, run.id))
      .run();
    console.log(`scrape ${searchMonth}: ${status}, ${message}`);
    return status === 'ok';
  };

  try {
    const html = await fetchPage(
      config,
      searchUrl(searchMonth),
      '#resultstbody .linkRow',
      (sessionId) => {
        db.update(schema.scrapeRuns)
          .set({ browserSessionId: sessionId })
          .where(eq(schema.scrapeRuns.id, run.id))
          .run();
        console.log(
          `scrape ${searchMonth}: replay at https://www.browserbase.com/sessions/${sessionId}`
        );
      }
    );
    const grid = parseGrid(html, searchMonth);
    if (grid.status === 'blocked') {
      return finish(
        'blocked',
        'DataDome blocked the browser. Try BROWSERBASE_PROXIES=true (paid plan).'
      );
    }
    if (grid.status === 'unexpected') {
      return finish('error', grid.message);
    }
    const found = grid.resorts.reduce((n, r) => n + r.prices.length, 0);
    const saved = savePrices(db, today(), grid.resorts);
    return finish(
      'ok',
      `${grid.resorts.length} resorts, ${found} prices found, ${saved} new saved`,
      saved
    );
  } catch (error) {
    return finish(
      'error',
      error instanceof Error ? error.message : String(error)
    );
  }
}
