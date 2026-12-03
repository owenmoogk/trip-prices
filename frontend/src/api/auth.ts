import { API_URL } from '@global/config';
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

/** The backend's sign-in, which goes to GitHub and comes back to this page. */
export function loginUrl() {
  const returnTo = window.location.href;
  return `${API_URL}/auth/login?returnTo=${encodeURIComponent(returnTo)}`;
}

export async function logout() {
  await parseResponse(client.auth.logout.$post());
}
