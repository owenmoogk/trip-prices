/*
 * Scrapes today's tripcentral.ca prices into the database. The server does this
 * daily on its own (SCRAPE_CRON, see scheduler.ts); this runs it by hand:
 *
 *   yarn scrape                  # the coming January
 *   yarn scrape 202702 202703    # specific months (YYYYMM)
 *
 * Every run is recorded in scrape_runs. Exits non-zero if a month was blocked
 * or failed.
 */
import { loadConfig } from './config';
import { openDb } from './db';
import { scrapeMonth } from './scraper/run';
import { defaultSearchMonth } from './scraper/tripcentral';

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

let allOk = true;
for (const month of months) {
  allOk = (await scrapeMonth(config, db, month)) && allOk;
}
db.$client.close();
process.exit(allOk ? 0 : 1);
