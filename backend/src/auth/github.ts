import { z } from 'zod';

import type { Config } from '../config';
import { HttpError } from '../http';

/*
 * Sign-in through a GitHub App, as in the-compiler. GitHub's token is only used
 * to read who signed in, then revoked: after that the app's own session cookie
 * is all that's kept.
 */

const USER_AGENT = 'trip-prices';

const tokenResponseSchema = z.object({ access_token: z.string() });

const tokenErrorSchema = z.object({
  error: z.string(),
  error_description: z.string().optional(),
});

const callbackUrl = (config: Config) => `${config.publicUrl}/auth/callback`;

export function authorizeUrl(config: Config, state: string) {
  const url = new URL('https://github.com/login/oauth/authorize');
  url.searchParams.set('client_id', config.github.clientId);
  url.searchParams.set('redirect_uri', callbackUrl(config));
  url.searchParams.set('state', state);
  return url.toString();
}

export async function exchangeCode(config: Config, code: string) {
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': USER_AGENT,
    },
    body: JSON.stringify({
      client_id: config.github.clientId,
      client_secret: config.github.clientSecret,
      code,
      redirect_uri: callbackUrl(config),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body: unknown = await res.json();
  const parsed = tokenResponseSchema.safeParse(body);
  if (!res.ok || !parsed.success) {
    const error = tokenErrorSchema.safeParse(body);
    throw new HttpError(
      401,
      error.success
        ? `GitHub sign-in failed: ${error.data.error_description ?? error.data.error}`
        : 'GitHub sign-in failed'
    );
  }
  return parsed.data.access_token;
}

/** Best effort: the token isn't needed once we know who signed in. */
export async function revokeToken(config: Config, accessToken: string) {
  const basic = Buffer.from(
    `${config.github.clientId}:${config.github.clientSecret}`
  ).toString('base64');
  try {
    await fetch(
      `https://api.github.com/applications/${config.github.clientId}/token`,
      {
        method: 'DELETE',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Basic ${basic}`,
          'User-Agent': USER_AGENT,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ access_token: accessToken }),
        signal: AbortSignal.timeout(10_000),
      }
    );
  } catch (error) {
    console.warn('Token revoke failed:', error);
  }
}

const userSchema = z.object({
  id: z.number(),
  login: z.string(),
  name: z.string().nullable().optional(),
  avatar_url: z.string(),
});

export async function fetchUser(accessToken: string) {
  const res = await fetch('https://api.github.com/user', {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': USER_AGENT,
      Authorization: `Bearer ${accessToken}`,
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new HttpError(502, `GitHub sign-in failed: ${res.statusText}`);
  }
  return userSchema.parse(await res.json());
}
