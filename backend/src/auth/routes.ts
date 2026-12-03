import type { Me } from '@trip/shared';
import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { randomBytes } from 'node:crypto';

import type { Config } from '../config';
import type { Db } from '../db';
import { schema } from '../db';
import { HttpError } from '../http';
import { authorizeUrl, exchangeCode, fetchUser, revokeToken } from './github';
import type { SessionTools } from './middleware';
import type { SessionStore, SessionUser } from './sessions';

const STATE_COOKIE = 'oauth_state';
const STATE_TTL = 10 * 60 * 1000;
/** /auth/login is public; this bounds the memory repeated hits can use. */
const MAX_PENDING = 1000;

type GithubUser = {
  githubId: number;
  login: string;
  name: string | null;
  avatarUrl: string;
};

/** The account for DEV_LOGIN (no GitHub involved). */
const DEV_USER: GithubUser = {
  githubId: 0,
  login: 'local-dev',
  name: 'Local dev',
  avatarUrl: '',
};

const toMe = ({ id, login, name, avatarUrl }: SessionUser): Me => ({
  id,
  login,
  name,
  avatarUrl,
});

export function authRoutes(deps: {
  config: Config;
  db: Db;
  sessions: SessionStore;
  tools: SessionTools;
}) {
  const { config, db, sessions, tools } = deps;
  const pending = new Map<string, { returnTo: string; expires: number }>();

  const safeReturnTo = (value: unknown) =>
    typeof value === 'string' && value.startsWith(config.frontendUrl)
      ? value
      : config.frontendUrl;

  /** Creates the account on first sign-in; later ones refresh its profile. */
  function upsertUser(user: GithubUser) {
    const now = new Date().toISOString();
    return db
      .insert(schema.users)
      .values({ ...user, createdAt: now, lastLoginAt: now })
      .onConflictDoUpdate({
        target: schema.users.githubId,
        set: {
          login: user.login,
          name: user.name,
          avatarUrl: user.avatarUrl,
          lastLoginAt: now,
        },
      })
      .returning({ id: schema.users.id })
      .get();
  }

  return (
    new Hono()
      /** Sends the browser to GitHub, which comes back to /auth/callback. */
      .get('/login', (c) => {
        const returnTo = safeReturnTo(c.req.query('returnTo'));
        if (config.devLogin) {
          tools.setCookie(c, sessions.create(upsertUser(DEV_USER).id));
          return c.redirect(returnTo);
        }

        const now = Date.now();
        for (const [key, value] of pending) {
          if (value.expires < now) pending.delete(key);
        }
        // Maps keep insertion order, so this drops the oldest sign-in attempt.
        if (pending.size >= MAX_PENDING) {
          pending.delete(pending.keys().next().value ?? '');
        }
        const state = randomBytes(16).toString('hex');
        pending.set(state, { returnTo, expires: now + STATE_TTL });
        setCookie(c, STATE_COOKIE, state, {
          httpOnly: true,
          secure: config.secureCookies,
          sameSite: 'Lax',
          path: '/auth',
          maxAge: STATE_TTL / 1000,
        });
        return c.redirect(authorizeUrl(config, state));
      })

      .get('/callback', async (c) => {
        const code = c.req.query('code');
        const state = c.req.query('state');
        const cookieState = getCookie(c, STATE_COOKIE);
        deleteCookie(c, STATE_COOKIE, { path: '/auth' });

        const entry =
          typeof state === 'string' ? pending.get(state) : undefined;
        if (typeof state === 'string') pending.delete(state);
        if (!entry || state !== cookieState || entry.expires < Date.now()) {
          throw new HttpError(
            400,
            'Sign-in expired or was tampered with, try again'
          );
        }
        if (typeof code !== 'string') {
          // The user cancelled on GitHub.
          return c.redirect(entry.returnTo);
        }

        const accessToken = await exchangeCode(config, code);
        const user = await fetchUser(accessToken);
        await revokeToken(config, accessToken);
        const { id } = upsertUser({
          githubId: user.id,
          login: user.login,
          name: user.name ?? null,
          avatarUrl: user.avatar_url,
        });
        tools.setCookie(c, sessions.create(id));
        console.log(`Signed in: ${user.login}`);
        return c.redirect(entry.returnTo);
      })

      .get('/me', tools.required, (c) => {
        c.header('Cache-Control', 'no-store');
        return c.json(toMe(c.get('user')));
      })

      .post('/logout', tools.optional, (c) => {
        const user = c.get('user');
        if (user) sessions.delete(user.sessionId);
        tools.clearCookie(c);
        return c.body(null, 204);
      })
  );
}
