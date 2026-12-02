/*
 * Scrapes today's tripcentral.ca prices into the database. Run once a day:
 *
 *   yarn scrape                  # the coming January
 *   yarn scrape 202702 202703    # specific months (YYYYMM)
 *
 * Every run is recorded in scrape_runs. Exits non-zero if a month was blocked
 * or failed, so a scheduler can flag it.
 */
import { eq } from 'drizzle-orm';

import { loadConfig } from './config';
import { openDb, schema } from './db';
import { fetchPage } from './scraper/browserbase';
import { savePrices } from './scraper/save';
import {
  defaultSearchMonth,
  parseGrid,
  searchUrl,
} from './scraper/tripcentral';

const config = loadConfig();
const db = openDb(config.databaseFile);

const months = process.argv.slice(2);
for (const month of months) {
  if (!/^\d{4}(0[1-9]|1[0-2])$/.test(month)) {
    console.error(`"${month}" isn't a month like 202701`);
    process.exit(1);
  }
}
if (!months.length) months.push(defaultSearchMonth());

/** Today in the local time zone, as an ISO date. */
function today() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

async function scrapeMonth(searchMonth: string) {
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
    console.log(`${searchMonth}: ${status}, ${message}`);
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
          `${searchMonth}: replay at https://www.browserbase.com/sessions/${sessionId}`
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

let allOk = true;
for (const month of months) {
  allOk = (await scrapeMonth(month)) && allOk;
}
db.$client.close();
process.exit(allOk ? 0 : 1);
