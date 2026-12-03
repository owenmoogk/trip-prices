/*
 * Scrapes today's tripcentral.ca prices into the database. The server does this
 * every other day on its own (SCRAPE_CRON, see scheduler.ts); this runs it by hand:
 *
 *   yarn scrape                  # every month from this one on, within the time budget
 *   yarn scrape 202702 202703    # specific months (YYYYMM)
 *
 * One Browserbase session either way (see scraper/run.ts). Every month is recorded in scrape_runs. Exits non-zero if a month was blocked
 * or failed.
 */
import { loadConfig } from './config';
import { openDb } from './db';
import { scrapeMonths, upcomingMonths } from './scraper/run';

const config = loadConfig();
const db = openDb(config.databaseFile, config.preMigrationBackupDir);

const months = process.argv.slice(2);
for (const month of months) {
  if (!/^\d{4}(0[1-9]|1[0-2])$/.test(month)) {
    console.error(`"${month}" isn't a month like 202701`);
    process.exit(1);
  }
}
const allOk = await scrapeMonths(
  config,
  db,
  months.length ? months : upcomingMonths()
);
db.$client.close();
process.exit(allOk ? 0 : 1);
