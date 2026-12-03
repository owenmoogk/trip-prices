import { and, eq, gt, lt } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';

import type { Db } from '../db';
import { schema } from '../db';

export const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

export type SessionUser = {
  sessionId: string;
  id: number;
  login: string;
  name: string | null;
  avatarUrl: string;
};

export function sessionStore(db: Db) {
  return {
    create(userId: number) {
      const id = randomBytes(32).toString('base64url');
      const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);
      db.insert(schema.sessions)
        .values({ id, userId, expiresAt: expiresAt.toISOString() })
        .run();
      return id;
    },

    /** The session's user, if the session exists and hasn't expired. */
    get(id: string | undefined): SessionUser | undefined {
      if (!id) return undefined;
      const row = db
        .select({
          id: schema.users.id,
          login: schema.users.login,
          name: schema.users.name,
          avatarUrl: schema.users.avatarUrl,
        })
        .from(schema.sessions)
        .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
        .where(
          and(
            eq(schema.sessions.id, id),
            gt(schema.sessions.expiresAt, new Date().toISOString())
          )
        )
        .get();
      return row && { sessionId: id, ...row };
    },

    delete(id: string) {
      db.delete(schema.sessions).where(eq(schema.sessions.id, id)).run();
    },

    deleteExpired() {
      db.delete(schema.sessions)
        .where(lt(schema.sessions.expiresAt, new Date().toISOString()))
        .run();
    },
  };
}

export type SessionStore = ReturnType<typeof sessionStore>;
