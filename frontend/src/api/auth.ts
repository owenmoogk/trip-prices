import type { Credentials, Me } from '@trip/shared';
import { parseResponse } from 'hono/client';

import { client, errorStatus } from './client';

export async function getMe() {
  try {
    return await parseResponse(client.auth.me.$get());
  } catch (error) {
    if (errorStatus(error) === 401) return undefined;
    throw error;
  }
}

export async function login(json: Credentials): Promise<Me> {
  return parseResponse(client.auth.login.$post({ json }));
}

export async function signup(json: Credentials): Promise<Me> {
  return parseResponse(client.auth.signup.$post({ json }));
}

export async function logout() {
  await parseResponse(client.auth.logout.$post());
}
