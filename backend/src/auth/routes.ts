import type { Me } from '@trip/shared';
import { credentialsSchema } from '@trip/shared';
import { eq } from 'drizzle-orm';
import { Hono } from 'hono';

import type { Db } from '../db';
import { schema } from '../db';
import { HttpError, json } from '../http';
import type { SessionTools } from './middleware';
import { hashPassword, needsRehash, verifyPassword } from './passwords';
import type { SessionStore } from './sessions';

export function authRoutes(deps: {
  db: Db;
  sessions: SessionStore;
  tools: SessionTools;
}) {
  const { db, sessions, tools } = deps;

  return (
    new Hono()
      .get('/me', tools.required, (c) => {
        const { id, username } = c.get('user');
        c.header('Cache-Control', 'no-store');
        return c.json<Me>({ id, username });
      })

      .post('/login', json(credentialsSchema), async (c) => {
        const { username, password } = c.req.valid('json');
        const user = db
          .select()
          .from(schema.users)
          .where(eq(schema.users.username, username))
          .get();
        if (!user || !(await verifyPassword(password, user.passwordHash))) {
          throw new HttpError(
            401,
            'No active account found with the given credentials'
          );
        }
        db.update(schema.users)
          .set({
            lastLoginAt: new Date().toISOString(),
            ...(needsRehash(user.passwordHash) && {
              passwordHash: await hashPassword(password),
            }),
          })
          .where(eq(schema.users.id, user.id))
          .run();
        tools.setCookie(c, sessions.create(user.id));
        return c.json<Me>({ id: user.id, username: user.username });
      })

      /** Creates the account and logs in. */
      .post('/signup', json(credentialsSchema), async (c) => {
        const { username, password } = c.req.valid('json');
        const taken = db
          .select({ id: schema.users.id })
          .from(schema.users)
          .where(eq(schema.users.username, username))
          .get();
        if (taken) {
          throw new HttpError(400, 'A user with this username already exists');
        }
        const now = new Date().toISOString();
        const user = db
          .insert(schema.users)
          .values({
            username,
            passwordHash: await hashPassword(password),
            createdAt: now,
            lastLoginAt: now,
          })
          .returning({ id: schema.users.id })
          .get();
        tools.setCookie(c, sessions.create(user.id));
        return c.json<Me>({ id: user.id, username }, 201);
      })

      .post('/logout', tools.optional, (c) => {
        const user = c.get('user');
        if (user) sessions.delete(user.sessionId);
        tools.clearCookie(c);
        return c.body(null, 204);
      })
  );
}
