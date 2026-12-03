/**
 * Replaces the local database with the newest nightly backup on the NAS, for
 * testing against real data (`yarn db:pull`). The local database is
 * overwritten without any check: the scraper only runs on the server, so
 * nothing local needs keeping.
 *
 * Reaches the NAS through the server over SSH (`ssh austin`, from your SSH
 * config); set DB_PULL_HOST or DB_PULL_DIR to look elsewhere. Stop `yarn dev`
 * first: the backend holds the database open.
 */
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { loadConfig } from '../src/config';

const HOST = process.env.DB_PULL_HOST ?? 'austin';
const DIR =
  process.env.DB_PULL_DIR ?? '/mnt/nas/minecraft/server-state/trip-prices';

const run = (command: string, args: string[], cwd?: string) =>
  execFileSync(command, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });

/** Every file under `dir`. */
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const config = loadConfig();
const local = config.databaseFile;
const work = mkdtempSync(join(tmpdir(), 'trip-prices-pull-'));

try {
  const newest = run('ssh', [
    HOST,
    `ls -1t ${DIR}/trip-prices_*.tar.gz | head -n 1`,
  ]).trim();
  if (!newest) throw new Error(`No backups found in ${HOST}:${DIR}`);
  console.log(`Newest backup: ${newest}`);

  const archive = join(work, 'backup.tar.gz');
  run('scp', ['-q', `${HOST}:${newest}`, archive]);
  // The archive holds /backup/data/snapshot/trip-prices.sqlite3 (and
  // pre-migration/ copies), as the backup container sees them.
  run('tar', ['-xzf', 'backup.tar.gz'], work);
  const pulled = walk(work).find((path) =>
    /snapshot[\\/]trip-prices\.sqlite3$/.test(path)
  );
  if (!pulled) throw new Error(`No snapshot/trip-prices.sqlite3 in ${newest}`);

  mkdirSync(dirname(local), { recursive: true });
  // A leftover -wal from the old database would be replayed onto the new one.
  for (const suffix of ['', '-wal', '-shm'])
    rmSync(`${local}${suffix}`, { force: true });
  copyFileSync(pulled, local);
  console.log(
    `Replaced ${local}. The backend applies any newer migrations when it starts.`
  );
} catch (error) {
  if ((error as NodeJS.ErrnoException).code === 'EBUSY') {
    console.error('The database is in use: stop `yarn dev` and try again.');
    process.exit(1);
  }
  throw error;
} finally {
  rmSync(work, { recursive: true, force: true });
}
