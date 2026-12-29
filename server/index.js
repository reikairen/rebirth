import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import zoneReporter from './zone-reporter.cjs';

/**
 * PORT            set by Render
 * SESSION_SECRET  signs guest identities so a seat survives a process restart
 * GAME_ZONE_URL, GAME_ZONE_KEY  where waiting tables are shown; without both, nothing is sent
 */
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const brand = JSON.parse(readFileSync(resolve(root, 'brand.config.json'), 'utf8'));
const app = createApp({ root, brand, sessionSecret: process.env.SESSION_SECRET });
app.rooms.zone = zoneReporter.startZoneReporter({ game: 'rebirth', getTables: () => app.rooms.waitingTables() }) !== null;
const port = Number(process.env.PORT ?? 8834);
const host = process.env.HOST || '0.0.0.0';

app.server.listen(port, host, () => {
  console.log(`${brand.name} listening on ${host}:${port}`);
  if (!process.env.SESSION_SECRET) console.log('SESSION_SECRET is not set: players are asked for a new identity after each restart.');
});

process.on('unhandledRejection', (reason) => {
  console.error('unhandled rejection', reason instanceof Error ? (reason.stack ?? reason.message) : reason);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    void app.close().finally(() => process.exit(0));
  });
}
