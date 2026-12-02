import { Hono } from 'hono';
import { csrf } from 'hono/csrf';

import type { SessionTools } from './auth/middleware';
import { authRoutes } from './auth/routes';
import type { SessionStore } from './auth/sessions';
import type { Config } from './config';
import { APP_VERSION } from './config';
import type { Db } from './db';
import { errorHandler } from './http';
import { resortRoutes } from './resorts/routes';

export function createApp(deps: {
  config: Config;
  db: Db;
  sessions: SessionStore;
  tools: SessionTools;
}) {
  const { config, db, sessions, tools } = deps;

  return (
    new Hono()
      .get('/healthz', (c) => c.json({ ok: true, version: APP_VERSION }))
      // Rejects form posts from other sites (they'd carry the cookie too).
      .use(csrf({ origin: config.publicOrigin }))
      .route('/auth', authRoutes({ db, sessions, tools }))
      .route('/api', resortRoutes({ db, tools }))
      .onError(errorHandler)
  );
}

/** The full API's type, for a typed client (`hc<AppType>` from 'hono/client'). */
export type AppType = ReturnType<typeof createApp>;
