import { serve } from '@hono/node-server';

import { createApp } from './app';
import { createSessionTools } from './auth/middleware';
import { sessionStore } from './auth/sessions';
import { APP_VERSION, loadConfig } from './config';
import { openDb } from './db';
import { startScheduler } from './scheduler';

const config = loadConfig();
// trip-prices.sqlite3 on this server is the only live copy; the scheduler
// snapshots it nightly for the backup container (see backend/deploy/compose.yaml).
const db = openDb(config.databaseFile, config.preMigrationBackupDir);
const sessions = sessionStore(db);
sessions.deleteExpired();
const tools = createSessionTools(config, sessions);

const app = createApp({ config, db, sessions, tools });

const server = serve(
  { fetch: app.fetch, port: config.port, hostname: config.host },
  () => {
    console.log(
      `trip-prices backend ${APP_VERSION} on http://${config.host}:${String(config.port)} ` +
        `(database ${config.databaseFile})`
    );
  }
);

const scheduler = startScheduler(config, db);

const shutdown = () => {
  scheduler.stop();
  server.close();
  db.$client.close();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
