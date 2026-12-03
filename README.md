# Trip Prices

Tracks the price of a week in the sun. Every day a cloud browser loads tripcentral.ca's
vacation grid (from Toronto to about 35 Caribbean and Mexico destinations and cruises,
7 nights, all-inclusive, any star rating, 2 adults) and saves each resort's price for each
of the 8 departure weeks it shows. Star resorts and the home page compares their current price for every upcoming
week; each resort's page shows the same chart for that resort, and how a week's price has
moved since it went on sale. Until December 2026 the search was Toronto → Riviera Maya
only, capped at 100 resorts.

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
  a day is harmless. A resort is its name plus its destination (some names repeat across
  destinations). Names are stored as the old scraper did (no rating, no apostrophes) so
  new prices join the existing history.
- **Data** is one SQLite file, `backend/.data/trip-prices.sqlite3`: the only copy of the
  price history since 2023. In production it's `~/trip-prices/data/` on the server,
  backed up nightly to the NAS.
- **Accounts** are GitHub accounts, signed in through a GitHub App the same way as
  the-compiler. GitHub's token is only used to read who signed in, then revoked; the app
  keeps its own session cookie. (Username/password accounts were deleted in December 2026.)

## Layout

Yarn workspaces:

| Folder | What |
|---|---|
| `shared/` | `@trip/shared`: API request/response types and schemas |
| `backend/` | Hono API + Drizzle (SQLite) + the scraper, bundled by tsup into `backend/dist/` |
| `frontend/` | Vite + React 19 + Mantine and Mantine Charts; built into `frontend/dist`, deployed to GitHub Pages |
| `legacy-data/` | The CSVs the first prices were imported from (already in the database) |
| `db-backup/` | Copies of the database (git-ignored) |
| `Dockerfile`, `backend/deploy/` | The backend image, its compose file and the deploy script |

## Development

```sh
yarn install
cp backend/.env.example backend/.env    # then add BROWSERBASE_API_KEY for scraping
yarn dev                                 # backend :8790 + frontend http://localhost:3000/trip-prices/
```

The example `.env` has `DEV_LOGIN=true`: "Sign in" logs you in as a fake local user, without
GitHub.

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

Before applying any migration, the backend copies the database to
`DATA_DIR/snapshot/pre-migration/<time>_before_<migrations>.sqlite3` (the newest 10 are
kept). On the server that's `~/trip-prices/data/snapshot/pre-migration/`, and the nightly
archive takes them to the NAS too. To undo a migration, stop the app and copy that file
back over `data/trip-prices.sqlite3` (deleting any `-wal` and `-shm` next to it), then
deploy the previous release.

To test against real data, replace the local database with the newest nightly backup
from the NAS (over `ssh austin`; stop `yarn dev` first):

```sh
yarn db:pull
```

It overwrites the local database without asking: the scraper only runs on the server, so
nothing local needs keeping. The backup is from the last nightly run, so it can be up to a
day behind the server.

## Scraping

```sh
yarn scrape                  # every month from this one on, within ~1m40s of Browserbase
yarn scrape 202702 202703    # other months (YYYYMM)
yarn workspace @trip/backend usage    # Browserbase minutes used this month
```

Each run is one Browserbase session. The grid shows 8 weeks around the searched month, so
a run loads every month from the current one on, one after another, and stops starting new
months after 200 seconds (or at the first month with nothing on sale). A month takes
10–13 s, so the ~13 months on sale take about 3 minutes, and Browserbase ends the session at
4 minutes regardless. The server scrapes every other day, so that's about 15 runs, within
the Free plan's 60 minutes a month. DataDome often challenges a
fresh session's first page; Browserbase solves the challenge in the background, so a
blocked page is retried up to 3 times, 10 s apart, before the run gives up. Tune these in
`backend/src/scraper/run.ts`. `yarn workspace @trip/backend tsx scripts/diagnose.ts` tests
whether sessions get through without saving anything. The command exits non-zero when a month is blocked or fails.

On the server the backend scrapes every other day on its own (`SCRAPE_CRON`, see Deploy).

## Deploy

The frontend is on GitHub Pages at https://owenmoogk.com/trip-prices/. The backend runs on
austin with Docker, from `~/trip-prices`, reached through the Cloudflare Tunnel at
https://trips.owenmoogk.com. `backend/deploy/compose.yaml` has two containers:

| Service | What |
|---|---|
| `backend` | The image CI builds from `Dockerfile`: the API on `127.0.0.1:8790`, plus its scheduled jobs (`backend/src/scheduler.ts`): the scrape every other day (`SCRAPE_CRON`) and a nightly consistent copy of the database to `data/snapshot/` (`SNAPSHOT_CRON`) |
| `backup` | Archives `data/snapshot/` to the NAS every night, kept 30 days |

Release with `yarn ver:patch` (or `ver:minor`, `ver:major`). The `v*` tag makes CI deploy the
frontend to Pages, push the image to ghcr.io and run `~/trip-prices/deploy.sh` on the server
over SSH, which swaps in the new compose file and image and rolls back if `/healthz` doesn't
answer.

On the server:

```sh
cd ~/trip-prices
docker compose ps
docker compose logs -f backend                       # scrape results
docker compose exec backend node dist/scrape.js      # scrape now
```

The server, Cloudflare and the repo's GitHub settings need setting up once first (see One-time setup).

## One-time setup

### 1. GitHub App
GitHub → Settings → Developer settings → GitHub Apps → New:
- **Callback URL:** `https://trips.owenmoogk.com/auth/callback`
- **Webhook:** off
- **Permissions:** none. It is only used to sign in.

Generate a client secret. Put the client ID in `GITHUB_APP_CLIENT_ID` in
`backend/deploy/compose.yaml` and the secret in this repo's `APP_CLIENT_SECRET` secret
(secret names can't start with `GITHUB_`). The backend won't start without both.

### 2. Server (same box and pattern as the-compiler)
The backend runs in Docker from `~/trip-prices`:
```
~/trip-prices/
  compose.yaml   installed by each deploy (from backend/deploy/compose.yaml)
  .env           TAG=vX.Y.Z, APP_UID=, APP_GID= (the user that owns data/)
  secrets.env    installed by each deploy from GitHub secrets (chmod 600)
  deploy.sh      copy of backend/deploy/deploy.sh (the deploy key's forced command)
  data/          trip-prices.sqlite3 (the only live copy) and snapshot/
```
```sh
mkdir -p ~/trip-prices/data && cd ~/trip-prices
cp <repo>/backend/deploy/deploy.sh . && chmod +x deploy.sh
printf 'TAG=\nAPP_UID=%s\nAPP_GID=%s\n' "$(id -u)" "$(id -g)" > .env
```
Before the first deploy, copy the database in, or the server starts with an empty one. Stop
`yarn dev` first so the copy is complete (no `-wal` file next to it):
```sh
scp backend/.data/trip-prices.sqlite3 USER@SERVER:~/trip-prices/data/
```
The deploy user must be in the `docker` group. The container shares the host network and
listens on `127.0.0.1:8790`. Logs: `docker compose logs -f` in `~/trip-prices`.

Add a **new** deploy key to `~/.ssh/authorized_keys`. A forced command is set per key,
so it can't share the other apps' keys:
```
command="/home/USER/trip-prices/deploy.sh",no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty ssh-ed25519 AAAA... trip-prices-deploy
```

### 3. Cloudflare
In the existing tunnel, add a public hostname `trips.owenmoogk.com` → `http://localhost:8790`.
SSH for deploys reuses the existing SSH hostname and Access service token.

### 4. This repo's settings
- **Pages:** Source = *GitHub Actions*.
- **Secrets:** `DEPLOY_SSH_KEY` (the new key's private half), `DEPLOY_KNOWN_HOSTS`,
  `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET` (the same values as the other apps),
  `BROWSERBASE_API_KEY` and `APP_CLIENT_SECRET` (the GitHub App's client secret). GitHub never shows a secret again, so keep your own copy.
- **Variables:** `DEPLOY_HOST`, `DEPLOY_USER`

## History

Until December 2026 this was a Django app with a Selenium scraper run from the desktop. Its
database was imported by a one-off script that checked every row against the original (in
git history, `backend/scripts/import-django.ts`); the original file is kept in `db-backup/`.

After the import, the trip weeks saved as 17 Jan – 7 Feb **2023** were relabelled **2024**.
The old scraper searched January 2024 (`202401`) but hard-coded 2023 dates, and those
prices were collected May 2023 – January 2024, after the dates they claimed. Only the trip
dates changed; the database from before the fix is
`db-backup/2026-12-01-before-trip-year-fix.sqlite3`.
