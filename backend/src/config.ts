import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import { z } from 'zod';

declare const __APP_VERSION__: string | undefined;

export const APP_VERSION =
  typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(8790),
  HOST: z.string().default('127.0.0.1'),
  /** Where this API is reached. https:// turns on secure cookies. */
  PUBLIC_URL: z.url().default('http://localhost:3000'),
  /** The frontend (GitHub Pages in production): the one origin allowed to call the API. */
  FRONTEND_URL: z.url().default('http://localhost:3000/trip-prices/'),
  DATA_DIR: z.string().default('.data'),
  BROWSERBASE_API_KEY: z.string().default(''),
  /** Use Browserbase's residential proxies (paid plans only). */
  BROWSERBASE_PROXIES: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  /** The server's scheduled jobs (scheduler.ts): cron expressions in local time (TZ). Empty = off. */
  SCRAPE_CRON: z.string().default(''),
  SNAPSHOT_CRON: z.string().default(''),
});

export type Config = ReturnType<typeof loadConfig>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  loadDotenv({ quiet: true });
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(parsed.error)}`);
  }
  const e = parsed.data;
  const publicUrl = e.PUBLIC_URL.replace(/\/+$/, '');

  return {
    port: e.PORT,
    host: e.HOST,
    publicUrl,
    frontendUrl: e.FRONTEND_URL,
    frontendOrigin: new URL(e.FRONTEND_URL).origin,
    secureCookies: publicUrl.startsWith('https://'),
    dataDir: resolve(e.DATA_DIR),
    /** The SQLite database: the only copy of the price history. */
    databaseFile: resolve(e.DATA_DIR, 'trip-prices.sqlite3'),
    /** A consistent copy of the database for the backup container to archive. */
    snapshotFile: resolve(e.DATA_DIR, 'snapshot', 'trip-prices.sqlite3'),
    browserbase: {
      apiKey: e.BROWSERBASE_API_KEY,
      proxies: e.BROWSERBASE_PROXIES,
    },
    scrapeCron: e.SCRAPE_CRON,
    snapshotCron: e.SNAPSHOT_CRON,
  };
}
