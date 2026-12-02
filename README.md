# Trip Prices

Tracks the price of a week in Riviera Maya, Mexico. Every day a cloud browser loads
tripcentral.ca's vacation grid (Toronto → Riviera Maya, 7 nights, all-inclusive,
2 adults) and saves each resort's price for each departure week. The site shows how
those prices change over time, and you can star resorts to follow them on the home page.

## How it works

```
yarn scrape ──▶ Browserbase (cloud Chrome) ──▶ tripcentral.ca vacation grid
     │
     └─▶ backend/.data/trip-prices.sqlite3 ◀── Hono API ◀── React frontend
```

- **Scraping** runs in a Browserbase session, because tripcentral.ca is behind DataDome
  bot protection. A plain session gets through on the Free plan today; if runs start
  coming back `blocked`, set `BROWSERBASE_PROXIES=true` (paid plans). Each run is
  recorded in the `scrape_runs` table with its Browserbase session id, for the replay
  at `https://www.browserbase.com/sessions/<id>`.
- **Prices** are saved once per resort, trip week and day, so running the scraper twice in
  a day is harmless. Resort names are stored as the old scraper did (no rating, no
  apostrophes) so new prices join the existing history.
- **Data** is one SQLite file, `backend/.data/trip-prices.sqlite3`: the only copy of the
  price history since 2023. Back it up.
- **Accounts** are username and password. Passwords use Django's hash format, so accounts
  from the old Django app keep their passwords.

## Layout

Yarn workspaces:

| Folder | What |
|---|---|
| `shared/` | `@trip/shared`: API request/response types and schemas |
| `backend/` | Hono API + Drizzle (SQLite) + the scraper, bundled by tsup into `backend/dist/` |
| `frontend/` | Vite + React 19 + Recharts; built into `frontend/dist`, served by the backend |
| `legacy-data/` | The CSVs the first prices were imported from (already in the database) |
| `db-backup/` | Copies of the database (git-ignored) |

## Development

```sh
yarn install
cp backend/.env.example backend/.env    # then add BROWSERBASE_API_KEY for scraping
yarn dev                                 # backend :8790 + frontend http://localhost:3000
```

```sh
yarn lint        # eslint + prettier, all workspaces
yarn typecheck
yarn build
```

### Database

The schema is in `backend/src/db/schema.ts`. After changing it, generate a migration;
the backend applies pending migrations when it starts:

```sh
yarn workspace @trip/backend db:generate --name what-changed
```

## Scraping

```sh
yarn scrape                  # the coming January's weeks
yarn scrape 202702 202703    # other months (YYYYMM)
yarn workspace @trip/backend usage    # Browserbase minutes used this month
```

Each run is one Browserbase session, billed as at least one browser-minute; the Free plan
has 60 a month, so one run a day fits. The command exits non-zero when a month is blocked
or fails.

To run it daily on Windows, schedule `yarn scrape` in Task Scheduler with the project
folder as the working directory.

## Production

```sh
yarn build
yarn workspace @trip/backend start   # serves the API and frontend/dist on http://127.0.0.1:8790
```

Set `PUBLIC_URL` in `backend/.env` to the address people open (https turns on secure
cookies). `better-sqlite3` and `playwright-core` aren't bundled, so `node_modules` must be
installed where it runs.

## History

Until December 2026 this was a Django app with a Selenium scraper run from the desktop. The Django
database was imported with `yarn workspace @trip/backend import-django <db.sqlite3>`, which
checks every row against the original; the original file is kept in `db-backup/`.

After the import, the trip weeks saved as 17 Jan – 7 Feb **2023** were relabelled **2024**.
The old scraper searched January 2024 (`202401`) but hard-coded 2023 dates, and those
prices were collected May 2023 – January 2024, after the dates they claimed. Only the trip
dates changed; the database from before the fix is
`db-backup/2026-12-01-before-trip-year-fix.sqlite3`.
