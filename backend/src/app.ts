import { Hono } from 'hono';
import { cors } from 'hono/cors';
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
      // The frontend (owenmoogk.com) and API (trips.) are different origins,
      // and requests carry the session cookie, so the origin must be named.
      .use(cors({ origin: config.frontendOrigin, credentials: true }))
      // Rejects form posts from other sites (they'd carry the cookie too).
      .use(csrf({ origin: config.frontendOrigin }))
      .route('/auth', authRoutes({ config, db, sessions, tools }))
      .route('/api', resortRoutes({ db, tools }))
      .notFound((c) => c.json({ error: 'Not found' }, 404))
      .onError(errorHandler)
  );
}

/** The full API's type, for a typed client (`hc<AppType>` from 'hono/client'). */
export type AppType = ReturnType<typeof createApp>;
