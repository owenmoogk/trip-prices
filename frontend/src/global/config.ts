const env = import.meta.env;

/**
 * Backend origin. The backend serves the frontend in production, and Vite
 * proxies /auth and /api in dev, so both are same-origin.
 */
export const API_URL = env.VITE_API_URL ?? '';
