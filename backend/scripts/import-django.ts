/*
 * One-off import of the old Django database into the new one.
 *
 *   yarn workspace @trip/backend import-django [path/to/django/db.sqlite3]
 *
 * The Django file is opened read-only and never changed. The import runs in one
 * transaction, then checks the copy against the original (row counts, and each
 * resort's price count and total); if anything differs it rolls back.
 */
import Database from 'better-sqlite3';
import type { AnySQLiteTable } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { resolve } from 'node:path';

import { loadConfig } from '../src/config';
import { openDb, schema } from '../src/db';

type DjangoResort = { id: number; name: string };
type DjangoPrice = {
  resort_id: number;
  price: number;
  dateCollected: string;
  tripStartDate: string;
  tripEndDate: string;
};
type DjangoUser = {
  id: number;
  username: string;
  password: string;
  date_joined: string;
  last_login: string | null;
};
type DjangoLike = { user_id: number; resort_id: number };
type ResortTotals = { resortId: number; count: number; total: number };

/** "2024-3-5" (how scraping.py wrote dates) → "2024-03-05". */
function isoDate(value: string) {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  if (!match) throw new Error(`Unexpected date: ${value}`);
  const [, year, month, day] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/** Django's "2021-10-07 23:52:32.783207" (UTC) → ISO date-time. */
function isoDateTime(value: string) {
  return new Date(`${value.replace(' ', 'T').slice(0, 23)}Z`).toISOString();
}

const sourceFile = resolve(process.argv[2] ?? '../src/db.sqlite3');
const config = loadConfig();

const django = new Database(sourceFile, {
  readonly: true,
  fileMustExist: true,
});
const db = openDb(config.databaseFile);

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function countRows(tx: typeof db | Tx, table: AnySQLiteTable) {
  return (
    tx
      .select({ count: sql<number>`count(*)` })
      .from(table)
      .get()?.count ?? 0
  );
}

const existing = countRows(db, schema.resorts) + countRows(db, schema.users);
if (existing > 0) {
  console.error(
    `${config.databaseFile} already has data; move it away to import again.`
  );
  process.exit(1);
}

const djangoResorts = django
  .prepare('SELECT id, name FROM api_resort ORDER BY id')
  .all() as DjangoResort[];
const djangoPrices = django
  .prepare(
    'SELECT resort_id, price, dateCollected, tripStartDate, tripEndDate FROM api_pricedatapoint'
  )
  .all() as DjangoPrice[];
const djangoUsers = django
  .prepare(
    'SELECT id, username, password, date_joined, last_login FROM auth_user ORDER BY id'
  )
  .all() as DjangoUser[];
const djangoLikes = django
  .prepare('SELECT user_id, resort_id FROM api_resortuserlike')
  .all() as DjangoLike[];

const prices = djangoPrices
  .map((row) => ({
    resortId: row.resort_id,
    price: row.price,
    collectedOn: isoDate(row.dateCollected),
    tripStart: isoDate(row.tripStartDate),
    tripEnd: isoDate(row.tripEndDate),
  }))
  // Old ids were random; number them in the order they were collected.
  .sort(
    (a, b) =>
      a.collectedOn.localeCompare(b.collectedOn) ||
      a.resortId - b.resortId ||
      a.tripStart.localeCompare(b.tripStart)
  );

function totalsOf(rows: { resortId: number; price: number }[]) {
  const totals = new Map<number, ResortTotals>();
  for (const row of rows) {
    const entry = totals.get(row.resortId) ?? {
      resortId: row.resortId,
      count: 0,
      total: 0,
    };
    entry.count += 1;
    entry.total += row.price;
    totals.set(row.resortId, entry);
  }
  return totals;
}

class VerificationError extends Error {}

try {
  db.transaction((tx) => {
    tx.insert(schema.resorts).values(djangoResorts).run();
    tx.insert(schema.users)
      .values(
        djangoUsers.map((user) => ({
          id: user.id,
          username: user.username,
          passwordHash: user.password,
          createdAt: isoDateTime(user.date_joined),
          lastLoginAt: user.last_login ? isoDateTime(user.last_login) : null,
        }))
      )
      .run();
    tx.insert(schema.favorites)
      .values(
        djangoLikes.map((like) => ({
          userId: like.user_id,
          resortId: like.resort_id,
        }))
      )
      .run();
    // SQLite caps the number of bound variables per statement.
    for (let start = 0; start < prices.length; start += 1000) {
      tx.insert(schema.pricePoints)
        .values(prices.slice(start, start + 1000))
        .run();
    }

    const problems: string[] = [];
    const expectCount = (name: string, actual: number, expected: number) => {
      if (actual !== expected) {
        problems.push(`${name}: ${actual} rows, expected ${expected}`);
      }
    };
    expectCount('resorts', countRows(tx, schema.resorts), djangoResorts.length);
    expectCount(
      'price_points',
      countRows(tx, schema.pricePoints),
      prices.length
    );
    expectCount('users', countRows(tx, schema.users), djangoUsers.length);
    expectCount(
      'favorites',
      countRows(tx, schema.favorites),
      djangoLikes.length
    );

    const imported = tx
      .select({
        resortId: schema.pricePoints.resortId,
        count: sql<number>`count(*)`,
        total: sql<number>`sum(${schema.pricePoints.price})`,
      })
      .from(schema.pricePoints)
      .groupBy(schema.pricePoints.resortId)
      .all();
    const expected = totalsOf(
      djangoPrices.map((row) => ({ resortId: row.resort_id, price: row.price }))
    );
    for (const row of imported) {
      const want = expected.get(row.resortId);
      if (
        want?.count !== row.count ||
        Math.abs(want.total - row.total) > 0.001
      ) {
        problems.push(`resort ${row.resortId}: prices differ`);
      }
    }
    if (imported.length !== expected.size) {
      problems.push('a resort is missing its prices');
    }

    if (problems.length) {
      throw new VerificationError(problems.join('\n'));
    }
  });
} catch (error) {
  if (error instanceof VerificationError) {
    console.error(
      `Import rolled back, the copy didn't match:\n${error.message}`
    );
    process.exit(1);
  }
  throw error;
}

console.log(
  `Imported ${djangoResorts.length} resorts, ${prices.length} prices, ` +
    `${djangoUsers.length} users and ${djangoLikes.length} favorites ` +
    `into ${config.databaseFile} (verified against ${sourceFile}).`
);
django.close();
