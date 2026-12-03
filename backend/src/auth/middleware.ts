import type { Context } from 'hono';
import {
  deleteCookie,
  getCookie,
  setCookie as setHonoCookie,
} from 'hono/cookie';
import { createMiddleware } from 'hono/factory';

import type { Config } from '../config';
import type { SessionStore, SessionUser } from './sessions';
import { SESSION_LIFETIME_MS } from './sessions';

/** Set by tools.required; read with c.get('user'). */
export type UserEnv = { Variables: { user: SessionUser } };
/** Set by tools.optional. */
export type OptionalUserEnv = {
  Variables: { user: SessionUser | undefined };
};

export type SessionTools = ReturnType<typeof createSessionTools>;

export function createSessionTools(config: Config, sessions: SessionStore) {
  // __Host- pins the cookie to this exact host over HTTPS.
  const cookieName = config.secureCookies ? '__Host-sid' : 'sid';
  const cookieOptions = {
    httpOnly: true,
    secure: config.secureCookies,
    sameSite: 'Lax',
    path: '/',
  } as const;

  function load(c: Context) {
    return sessions.get(getCookie(c, cookieName));
  }

  function setCookie(c: Context, sessionId: string) {
    setHonoCookie(c, cookieName, sessionId, {
      ...cookieOptions,
      maxAge: Math.floor(SESSION_LIFETIME_MS / 1000),
    });
  }

  function clearCookie(c: Context) {
    deleteCookie(c, cookieName, cookieOptions);
  }

  /** c.get('user') is the signed-in user, or undefined. */
  const optional = createMiddleware<OptionalUserEnv>(async (c, next) => {
    c.set('user', load(c));
    await next();
  });

  /** Signed in; c.get('user') is the signed-in user. */
  const required = createMiddleware<UserEnv>(async (c, next) => {
    const user = load(c);
    if (!user) {
      clearCookie(c);
      return c.json({ error: 'Sign in first' }, 401);
    }
    c.set('user', user);
    await next();
  });

  return { load, setCookie, clearCookie, optional, required };
}
