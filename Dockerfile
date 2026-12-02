# Backend (prices API and the daily scrape). Built and pushed to ghcr.io by CI for each
# v* tag; backend/deploy/compose.yaml runs it on the server. The frontend is on GitHub Pages.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json yarn.lock ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN yarn install --frozen-lockfile --non-interactive
COPY tsconfig.base.json ./
COPY shared shared
COPY backend backend
# tsup bundles backend/dist/server.js and scrape.js and copies the migrations next to them.
RUN yarn workspace @trip/backend build

# Unlike the other apps, two dependencies can't be bundled: better-sqlite3 (a native
# addon) and playwright-core (loads its own files at runtime). Install just those, at
# the versions the lockfile resolved.
FROM node:22-alpine AS runtime-deps
WORKDIR /deps
COPY --from=build /app/node_modules/better-sqlite3/package.json bs.json
COPY --from=build /app/node_modules/playwright-core/package.json pw.json
RUN node -e "const v=(f)=>require('./'+f).version; \
  require('fs').writeFileSync('package.json', JSON.stringify({private:true, \
  dependencies:{'better-sqlite3':v('bs.json'),'playwright-core':v('pw.json')}}))" \
  && npm install --omit=dev --no-audit --no-fund

FROM node:22-alpine
# Time zone data, for TZ (the scrape's cron times and the date prices are saved under).
RUN apk add --no-cache tzdata
ENV NODE_ENV=production
WORKDIR /app
COPY --from=runtime-deps /deps/node_modules ./node_modules
COPY --from=build /app/backend/dist ./dist
USER node
EXPOSE 8790
CMD ["node", "--enable-source-maps", "dist/server.js"]
