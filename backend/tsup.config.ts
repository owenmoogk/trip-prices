import { readFileSync } from 'node:fs';
import { cp } from 'node:fs/promises';
import { defineConfig } from 'tsup';

const { version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
) as { version: string };

// Bundles everything except the native SQLite driver and Playwright, which
// load files at runtime and stay in node_modules.
export default defineConfig({
  entry: ['src/server.ts', 'src/scrape.ts'],
  format: 'esm',
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  noExternal: [/^(?!better-sqlite3$|playwright-core$).*/],
  external: ['better-sqlite3', 'playwright-core'],
  define: { __APP_VERSION__: JSON.stringify(version) },
  // CommonJS deps call require() for node builtins; give the ESM bundle one.
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
  onSuccess: async () => {
    await cp('drizzle', 'dist/drizzle', { recursive: true });
  },
});
