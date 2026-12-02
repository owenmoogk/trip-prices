import type { Page } from 'playwright-core';

import type { Config } from '../config';
import type { Db } from '../db';
import { schema } from '../db';
import { withBrowserPage } from './browserbase';
import { savePrices } from './save';
import { parseGrid, searchUrl } from './tripcentral';

/*
 * Browserbase's Free plan has 60 browser-minutes a month, so a daily scrape gets
 * about 2. No month is started after START_CUTOFF_MS, and a page gives up after
 * PAGE_TIMEOUT_MS at each step, so a session lasts at most about 1m50s (and
 * Browserbase ends it at 2 minutes regardless; see browserbase.ts).
 */
const START_CUTOFF_MS = 80_000;
const PAGE_TIMEOUT_MS = 15_000;
/** Never search further ahead than this, even with time left. */
const MAX_MONTHS = 18;

/** Today in the local time zone (TZ), as an ISO date. */
export function today() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** This month and the ones after it, as "YYYYMM". */
export function upcomingMonths(count = MAX_MONTHS, from = new Date()) {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(from.getFullYear(), from.getMonth() + i, 1);
    return `${String(d.getFullYear())}${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
}

/** Loads one month's grid; the rows arrive from an XHR after the page loads. */
async function loadGrid(page: Page, searchMonth: string) {
  const grid = page
    .waitForResponse((r) => r.url().includes('/vacationgrid/int.php'), {
      timeout: PAGE_TIMEOUT_MS,
    })
    .catch(() => undefined);
  await page.goto(searchUrl(searchMonth), {
    waitUntil: 'domcontentloaded',
    timeout: PAGE_TIMEOUT_MS,
  });
  await grid;
  // A month with nothing on sale has no rows, so don't wait long for one.
  await page
    .waitForSelector('#resultstbody .linkRow', { timeout: 3_000 })
    .catch(() => undefined);
  return page.content();
}

/**
 * Scrapes `months` (YYYYMM, in order) in one Browserbase session until the time
 * budget runs out, a month has nothing on sale (later ones won't either), or
 * DataDome blocks the browser. Each month is a row in scrape_runs. Returns
 * whether every month it tried succeeded.
 */
export async function scrapeMonths(config: Config, db: Db, months: string[]) {
  const collectedOn = today();
  let sessionId: string | undefined;
  let allOk = true;

  const record = (
    searchMonth: string,
    startedAt: string,
    status: 'ok' | 'blocked' | 'error',
    message: string,
    pricesSaved = 0
  ) => {
    db.insert(schema.scrapeRuns)
      .values({
        startedAt,
        finishedAt: new Date().toISOString(),
        status,
        searchMonth,
        browserSessionId: sessionId,
        pricesSaved,
        message,
      })
      .run();
    console.log(`scrape ${searchMonth}: ${status}, ${message}`);
    if (status !== 'ok') allOk = false;
  };
  const errorMessage = (error: unknown) =>
    error instanceof Error ? error.message : String(error);

  const start = Date.now();
  try {
    await withBrowserPage(
      config,
      (id) => {
        sessionId = id;
        console.log(
          `scrape: replay at https://www.browserbase.com/sessions/${id}`
        );
      },
      async (page) => {
        for (const month of months) {
          if (Date.now() - start > START_CUTOFF_MS) {
            console.log(`scrape: out of time before ${month}`);
            return;
          }
          const startedAt = new Date().toISOString();
          try {
            const grid = parseGrid(await loadGrid(page, month), month);
            if (grid.status === 'blocked') {
              record(
                month,
                startedAt,
                'blocked',
                'DataDome blocked the browser. Try BROWSERBASE_PROXIES=true (paid plan).'
              );
              return;
            }
            if (grid.status === 'unexpected') {
              record(month, startedAt, 'error', grid.message);
              continue;
            }
            if (!grid.resorts.length) {
              record(month, startedAt, 'ok', 'Nothing on sale yet');
              return;
            }
            const found = grid.resorts.reduce((n, r) => n + r.prices.length, 0);
            const saved = savePrices(db, collectedOn, grid.resorts);
            record(
              month,
              startedAt,
              'ok',
              `${String(grid.resorts.length)} resorts, ${String(found)} prices found, ${String(saved)} new saved`,
              saved
            );
          } catch (error) {
            record(month, startedAt, 'error', errorMessage(error));
          }
        }
      }
    );
  } catch (error) {
    // The session itself failed (couldn't start, or ended under us).
    record(
      months[0] ?? '',
      new Date(start).toISOString(),
      'error',
      errorMessage(error)
    );
  }
  console.log(
    `scrape: ${((Date.now() - start) / 1000).toFixed(1)}s in Browserbase`
  );
  return allOk;
}
