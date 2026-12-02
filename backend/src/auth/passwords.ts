import { pbkdf2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

/*
 * Passwords use Django's format, "pbkdf2_sha256$<iterations>$<salt>$<base64 hash>",
 * so accounts made by the old Django app keep working with the same password.
 */

const pbkdf2Async = promisify(pbkdf2);

const ALGORITHM = 'pbkdf2_sha256';
const ITERATIONS = 600_000;
const KEY_LENGTH = 32;

async function derive(password: string, salt: string, iterations: number) {
  return pbkdf2Async(password, salt, iterations, KEY_LENGTH, 'sha256');
}

export async function hashPassword(password: string) {
  // Django salts are alphanumeric text, used as-is (not decoded).
  const salt = randomBytes(16).toString('base64url').replace(/[-_]/g, '');
  const hash = await derive(password, salt, ITERATIONS);
  return `${ALGORITHM}$${ITERATIONS}$${salt}$${hash.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [algorithm, iterations, salt, expected] = stored.split('$');
  if (algorithm !== ALGORITHM || !iterations || !salt || !expected) {
    return false;
  }
  const expectedBytes = Buffer.from(expected, 'base64');
  const actual = await derive(password, salt, parseInt(iterations, 10));
  return (
    actual.length === expectedBytes.length &&
    timingSafeEqual(actual, expectedBytes)
  );
}

/** A hash with fewer iterations than new ones get; rehash it at sign-in. */
export function needsRehash(stored: string) {
  const iterations = parseInt(stored.split('$')[1] ?? '0', 10);
  return iterations < ITERATIONS;
}
