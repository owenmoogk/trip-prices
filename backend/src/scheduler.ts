/*
 * The server's scheduled jobs. Times are cron expressions in local time (TZ);
 * an empty one turns the job off (as in dev):
 *
 *   SCRAPE_CRON    scrape every month from this one on, as far as the time budget
 *                  allows (scraper/run.ts). A run is skipped if this month already
 *                  succeeded today, so a second time (e.g. "0 6,7 * * *") is a
 *                  retry that only costs Browserbase minutes when needed.
 *   SNAPSHOT_CRON  copy the database to DATA_DIR/snapshot/ for the backup
 *                  container. SQLite's backup API gives a consistent copy, which
 *                  archiving the live file (and its -wal) would not.
 */
import { Cron } from 'croner';
import { and, eq, gte } from 'drizzle-orm';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';

import type { Config } from './config';
import type { Db } from './db';
import { schema } from './db';
import { scrapeMonths, upcomingMonths } from './scraper/run';

export function startScheduler(config: Config, db: Db) {
  function succeededToday(searchMonth: string) {
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    return !!db
      .select({ id: schema.scrapeRuns.id })
      .from(schema.scrapeRuns)
      .where(
        and(
          eq(schema.scrapeRuns.searchMonth, searchMonth),
          eq(schema.scrapeRuns.status, 'ok'),
          gte(schema.scrapeRuns.startedAt, midnight.toISOString())
        )
      )
      .get();
  }

  async function scrape() {
    const months = upcomingMonths();
    if (succeededToday(months[0])) {
      console.log(`scrape: already done today`);
      return;
    }
    await scrapeMonths(config, db, months);
  }

  async function snapshot() {
    const file = config.snapshotFile;
    const partial = `${file}.partial`;
    mkdirSync(dirname(file), { recursive: true });
    rmSync(partial, { force: true });
    await db.$client.backup(partial);
    // Renamed into place so the backup container never archives half a copy.
    renameSync(partial, file);
    console.log(`snapshot: ${file}`);
  }

  const jobs = [
    { name: 'scrape', pattern: config.scrapeCron, run: scrape },
    { name: 'snapshot', pattern: config.snapshotCron, run: snapshot },
  ].filter((job) => job.pattern);

  const crons = jobs.map(
    (job) =>
      new Cron(
        job.pattern,
        {
          name: job.name,
          // Never two runs of a job at once.
          protect: true,
          catch: (error) => {
            console.error(`${job.name} failed:`, error);
          },
        },
        job.run
      )
  );
  for (const cron of crons) {
    console.log(`${String(cron.name)}: next at ${String(cron.nextRun())}`);
  }

  return {
    stop() {
      for (const cron of crons) cron.stop();
    },
  };
}
