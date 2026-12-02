const env = import.meta.env;

/** Backend origin. In dev, Vite proxies /auth and /api, so it is same-origin. */
export const API_URL =
  env.VITE_API_URL ?? (env.DEV ? '' : 'https://trips.owenmoogk.com');
