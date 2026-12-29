import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { createApp } from '../server/app.js';
import { chooseAction } from '../shared/bot.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const app = createApp({
  root,
  brand: { name: 'Rebirth', tagline: 'Place farms and settlements, and take the castles beside them.', color: '#241c16' },
  sessionSecret: 'smoke-secret',
  roomOptions: { tickMs: 0, botDelay: 0, seed: () => 4 },
});

await new Promise((ready) => app.server.listen(0, '127.0.0.1', ready));
const port = app.server.address().port;
const base = `http://127.0.0.1:${port}`;
let failed = 0;

function check(cond, message) {
  if (!cond) {
    failed += 1;
    console.error('FAIL', message);
  }
}

const health = await fetch(`${base}/healthz`);
check(health.ok, 'health');
const guest = await (await fetch(`${base}/api/guest`, { method: 'POST' })).json();
const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
const msgs = [];
ws.on('message', (data) => msgs.push(JSON.parse(String(data))));
await new Promise((ready) => { ws.on('open', ready); });
ws.send(JSON.stringify({ t: 'hello', token: guest.token, name: 'Ada' }));
await wait((msg) => msg.t === 'welcome');
ws.send(JSON.stringify({ t: 'practice', name: 'Ada', mapId: 'scotland', players: 2 }));
let state = await wait((msg) => msg.t === 'state' && msg.game);
check(state.room.settings.listed === false, 'practice is unlisted');
check(app.rooms.waitingTables().length === 0, 'zone list empty');
const id = 'smoke-move';
if (state.game.turn === state.you.seat) {
  const action = chooseAction(state.game);
  ws.send(JSON.stringify({ t: 'act', id, ...action }));
  ws.send(JSON.stringify({ t: 'act', id, ...action }));
  const acks = [];
  const start = Date.now();
  while (acks.length < 2 && Date.now() - start < 4000) {
    acks.splice(0, acks.length, ...msgs.filter((msg) => msg.t === 'ack' && msg.id === id));
    await new Promise((r) => setTimeout(r, 20));
  }
  check(acks.length === 2, 'duplicate move acked twice');
}
for (let guard = 0; guard < 900 && !latest()?.game?.over; guard += 1) {
  const now = latest();
  if (now.game.turn === now.you.seat) {
    const move = chooseAction(now.game);
    const moveId = `s${guard}`;
    ws.send(JSON.stringify({ t: 'act', id: moveId, ...move }));
    await wait((msg) => msg.t === 'ack' && msg.id === moveId);
  } else {
    app.rooms.tick();
    await new Promise((r) => setTimeout(r, 0));
  }
}
state = latest();
check(state.game.over === true, 'game finished');
check(state.game.winners.length >= 1, 'a winner');
console.log(failed ? `${failed} failed` : `ok ${state.game.names[state.game.winners[0]]} ${state.game.scores.join('-')}`);
await app.close();
process.exit(failed ? 1 : 0);

function latest() {
  return [...msgs].reverse().find((msg) => msg.t === 'state' && msg.game);
}

async function wait(pred) {
  const start = Date.now();
  while (Date.now() - start < 8000) {
    const found = [...msgs].reverse().find(pred);
    if (found) return found;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error('timed out');
}
