/*
 * Browserbase usage this billing period, to check the scraper fits the plan.
 *
 *   yarn workspace @trip/backend usage
 */
import Browserbase from '@browserbasehq/sdk';

import { loadConfig } from '../src/config';

/** The Free plan: one browser-hour a month; each session counts as at least a minute. */
const FREE_MINUTES = 60;

const config = loadConfig();
if (!config.browserbase.apiKey) {
  console.error('BROWSERBASE_API_KEY is not set (see backend/.env.example)');
  process.exit(1);
}
const bb = new Browserbase({ apiKey: config.browserbase.apiKey });

for (const project of await bb.projects.list()) {
  const usage = await bb.projects.usage(project.id);
  console.log(project.name);
  console.log(
    `  Browser minutes: ${usage.browserMinutes} / ${FREE_MINUTES} (Free plan)`
  );
  console.log(`  Proxy data:      ${(usage.proxyBytes / 1e6).toFixed(1)} MB`);
}
