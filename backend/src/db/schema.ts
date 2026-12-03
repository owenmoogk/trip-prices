import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  unique,
} from 'drizzle-orm/sqlite-core';

/*
 * Dates are ISO calendar days ("2027-01-13") stored as text, so they sort and
 * compare correctly. Timestamps are ISO date-times.
 */

export const resorts = sqliteTable(
  'resorts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    /** As tripcentral.ca shows it, e.g. "Mayan Riviera, Mexico". */
    destination: text('destination').notNull(),
  },
  // Some names are used in more than one destination (e.g. Le Blanc Spa Resort).
  (table) => [
    unique('resorts_name_destination').on(table.name, table.destination),
  ]
);

export const pricePoints = sqliteTable(
  'price_points',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    resortId: integer('resort_id')
      .notNull()
      .references(() => resorts.id, { onDelete: 'cascade' }),
    /** Price for two adults, in CAD. */
    price: real('price').notNull(),
    collectedOn: text('collected_on').notNull(),
    tripStart: text('trip_start').notNull(),
    tripEnd: text('trip_end').notNull(),
  },
  (table) => [
    // One price per resort, trip window and day: re-running a scrape is a no-op.
    unique('price_points_unique').on(
      table.resortId,
      table.collectedOn,
      table.tripStart,
      table.tripEnd
    ),
    index('price_points_resort').on(table.resortId),
  ]
);

/** People who signed in with GitHub. */
export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  /** GitHub's numeric user id: stays the same when they rename their account. */
  githubId: integer('github_id').notNull().unique(),
  /** Their GitHub username, as of their last sign-in. */
  login: text('login').notNull(),
  name: text('name'),
  avatarUrl: text('avatar_url').notNull(),
  createdAt: text('created_at').notNull(),
  lastLoginAt: text('last_login_at'),
});

export const favorites = sqliteTable(
  'favorites',
  {
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    resortId: integer('resort_id')
      .notNull()
      .references(() => resorts.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.resortId] })]
);

export const sessions = sqliteTable('sessions', {
  /** Random token, also the cookie's value. */
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: text('expires_at').notNull(),
});

/** One row per scraper run, so blocked or failed runs are visible. */
export const scrapeRuns = sqliteTable('scrape_runs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  startedAt: text('started_at').notNull(),
  finishedAt: text('finished_at'),
  status: text('status', {
    enum: ['running', 'ok', 'blocked', 'error'],
  }).notNull(),
  /** Browserbase session, for the replay at browserbase.com/sessions/<id>. */
  browserSessionId: text('browser_session_id'),
  searchMonth: text('search_month').notNull(),
  pricesSaved: integer('prices_saved').notNull().default(0),
  message: text('message'),
});
