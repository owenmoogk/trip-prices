import Browserbase from '@browserbasehq/sdk';
import { chromium } from 'playwright-core';

import type { Config } from '../config';

/**
 * Loads `url` in a Browserbase cloud browser and returns the page's HTML once
 * `waitForSelector` shows up (or after the timeout, so a block page is still
 * returned). Each session is billed as at least one browser-minute.
 */
export async function fetchPage(
  config: Config,
  url: string,
  waitForSelector: string,
  onSession: (sessionId: string) => void
) {
  if (!config.browserbase.apiKey) {
    throw new Error(
      'BROWSERBASE_API_KEY is not set (see backend/.env.example)'
    );
  }
  const bb = new Browserbase({ apiKey: config.browserbase.apiKey });
  const session = await bb.sessions.create(
    config.browserbase.proxies
      ? {
          proxies: [{ type: 'browserbase', geolocation: { country: 'CA' } }],
        }
      : {}
  );
  onSession(session.id);

  const browser = await chromium.connectOverCDP(session.connectUrl);
  try {
    const context = browser.contexts()[0] ?? (await browser.newContext());
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page
      .waitForSelector(waitForSelector, { timeout: 45_000 })
      .catch(() => undefined);
    return await page.content();
  } finally {
    // Closing the connection ends the Browserbase session (and its billing).
    await browser.close();
  }
}
