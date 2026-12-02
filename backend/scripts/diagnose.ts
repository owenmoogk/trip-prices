/*
 * One Browserbase session that loads tripcentral.ca's grid a few ways, to see
 * which change gets blocked by DataDome. Saves nothing; prints what each page got.
 *
 *   yarn workspace @trip/backend tsx scripts/diagnose.ts
 *
 * Each step runs even if an earlier one was blocked. Uses about a minute of
 * Browserbase (the session is capped at 2 minutes).
 */
import type { Page } from 'playwright-core';

import { loadConfig } from '../src/config';
import { withBrowserPage } from '../src/scraper/browserbase';
import { parseGrid, searchUrl } from '../src/scraper/tripcentral';

const MONTH = '202701';
/** The search used until December 2026: Toronto → Riviera Maya, at most 100 resorts. */
const OLD_URL = `https://www.tripcentral.ca/vacationgrid/index.php?params=0,143,19942,0,2,1,2,${MONTH},0,11101,0,0,0,0,2,1,0,0-0-0,0,0,100,0,0,0,0,0,0,0,1,1,0,0&numberOfAdults=2&numberOfRooms=1`;
const PAUSE_MS = 5_000;

async function blockImagesFontsMedia(page: Page) {
  await page.route('**/*', async (route) =>
    ['image', 'media', 'font'].includes(route.request().resourceType())
      ? route.abort()
      : route.continue()
  );
}

async function load(page: Page, label: string, url: string, start: number) {
  const t0 = Date.now();
  const grid = page
    .waitForResponse((r) => r.url().includes('/vacationgrid/int.php'), {
      timeout: 15_000,
    })
    .catch(() => undefined);
  const response = await page
    .goto(url, { waitUntil: 'domcontentloaded', timeout: 15_000 })
    .catch((error: unknown) => {
      console.log(`  goto failed: ${String(error)}`);
      return null;
    });
  const xhr = await grid;
  await page
    .waitForSelector('#resultstbody .linkRow', { timeout: 3_000 })
    .catch(() => undefined);
  const result = parseGrid(await page.content(), MONTH);
  const detail =
    result.status === 'ok'
      ? `${String(result.resorts.length)} resorts`
      : result.status === 'blocked'
        ? 'BLOCKED (DataDome)'
        : `unexpected: ${result.message}`;
  console.log(
    `${label}: page HTTP ${String(response?.status() ?? '-')}, grid XHR ${xhr ? String(xhr.status()) : 'none'}, ${detail} ` +
      `(${((Date.now() - t0) / 1000).toFixed(1)}s, at +${((Date.now() - start) / 1000).toFixed(1)}s)`
  );
}

const config = loadConfig();
const start = Date.now();
await withBrowserPage(
  config,
  (id) => {
    console.log(`replay: https://www.browserbase.com/sessions/${id}`);
  },
  async (page) => {
    await load(page, '1. old URL, no interception', OLD_URL, start);
    await page.waitForTimeout(PAUSE_MS);
    await load(page, '2. new URL, no interception', searchUrl(MONTH), start);
    await page.waitForTimeout(PAUSE_MS);
    await blockImagesFontsMedia(page);
    await load(page, '3. new URL, interception on', searchUrl(MONTH), start);
  }
);
console.log(`session: ${((Date.now() - start) / 1000).toFixed(1)}s`);
process.exit(0);
