import { serve } from '@hono/node-server';
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';

import { createApp } from './app';
import { createSessionTools } from './auth/middleware';
import { sessionStore } from './auth/sessions';
import { APP_VERSION, loadConfig } from './config';
import { openDb } from './db';

const config = loadConfig();
const db = openDb(config.databaseFile);
const sessions = sessionStore(db);
sessions.deleteExpired();
const tools = createSessionTools(config, sessions);

const app = createApp({ config, db, sessions, tools });

// The production build also serves the built frontend. In dev Vite does, and
// serve-static is only loaded here: importing it stalls `tsx watch`.
const index = join(config.frontendDist, 'index.html');
if (APP_VERSION !== 'dev' && existsSync(index)) {
  const { serveStatic } = await import('@hono/node-server/serve-static');
  // serveStatic wants a path relative to the working directory.
  const root = relative(process.cwd(), config.frontendDist) || '.';
  app.use('*', serveStatic({ root }));
  // Client-side routes (/resorts/12, /login, ...) all load index.html.
  app.get('*', serveStatic({ path: relative(process.cwd(), index) }));
}
app.notFound((c) => c.json({ error: 'Not found' }, 404));

const server = serve(
  { fetch: app.fetch, port: config.port, hostname: config.host },
  () => {
    console.log(
      `trip-prices backend ${APP_VERSION} on http://${config.host}:${String(config.port)} ` +
        `(database ${config.databaseFile})`
    );
  }
);

const shutdown = () => {
  server.close();
  db.$client.close();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
