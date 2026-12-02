import Browserbase from '@browserbasehq/sdk';
import type { Page } from 'playwright-core';
import { chromium } from 'playwright-core';

import type { Config } from '../config';

/**
 * Browserbase ends the session by itself after this long, whatever the scraper
 * is doing, so a hung page can't use up the month's browser-minutes.
 */
const SESSION_LIMIT_SECONDS = 120;

/**
 * Runs `work` with a page in one Browserbase cloud browser session, then ends the
 * session. Billed by the session's length (at least one browser-minute).
 */
export async function withBrowserPage<T>(
  config: Config,
  onSession: (sessionId: string) => void,
  work: (page: Page) => Promise<T>
) {
  if (!config.browserbase.apiKey) {
    throw new Error(
      'BROWSERBASE_API_KEY is not set (see backend/.env.example)'
    );
  }
  const bb = new Browserbase({ apiKey: config.browserbase.apiKey });
  const session = await bb.sessions.create({
    api_timeout: SESSION_LIMIT_SECONDS,
    ...(config.browserbase.proxies && {
      proxies: [{ type: 'browserbase', geolocation: { country: 'CA' } }],
    }),
  });
  onSession(session.id);

  const browser = await chromium.connectOverCDP(session.connectUrl);
  try {
    const context = browser.contexts()[0] ?? (await browser.newContext());
    const page = context.pages()[0] ?? (await context.newPage());
    // Nothing the grid needs, and each page has many of them.
    await page.route('**/*', async (route) =>
      ['image', 'media', 'font'].includes(route.request().resourceType())
        ? route.abort()
        : route.continue()
    );
    return await work(page);
  } finally {
    // Closing the connection ends the Browserbase session (and its billing).
    await browser.close();
  }
}
