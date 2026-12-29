import assert from 'node:assert/strict';
import test from 'node:test';
import { Rooms } from '../server/rooms.js';
import { chooseAction } from '../shared/bot.js';

function fake(id, name) {
  const messages = [];
  return {
    playerId: id,
    name,
    messages,
    send: (msg) => messages.push(structuredClone(msg)),
    last: () => messages.at(-1),
    state: () => messages.findLast((msg) => msg.t === 'state'),
  };
}

function lobby(create = {}, options = {}) {
  const clock = { t: 0 };
  const rooms = new Rooms({ now: () => clock.t, tickMs: 0, graceMs: 1000, lobbyGraceMs: 1000, botDelay: 100, zone: true, seed: () => 7, ...options });
  const ada = fake('ada', 'Ada');
  rooms.handle(ada, { t: 'create', name: 'Ada', ...create });
  return { clock, rooms, ada, code: ada.last().room.code };
}

function playing(timer = 0, extra = {}) {
  const table = lobby();
  const bea = fake('bea', 'Bea');
  table.rooms.handle(bea, { t: 'join', code: table.code, name: 'Bea' });
  table.rooms.handle(table.ada, { t: 'config', timer, ...extra });
  table.rooms.handle(table.ada, { t: 'start' });
  const actor = table.ada.state().game.turn;
  const up = actor === table.ada.state().you.seat ? table.ada : bea;
  const down = up === table.ada ? bea : table.ada;
  return { ...table, bea, up, down };
}

function legal(conn) {
  return chooseAction(conn.state().game);
}

test('a waiting table has the shape Zone asks for', () => {
  const { rooms, code } = lobby();
  assert.deepEqual(rooms.waitingTables(), [{ code, host: 'Ada', seats: 1, capacity: 4 }]);
  assert.match(code, /^[BCDFGHJKMNPQRSTVWXZ]{4}$/);
});

test('a move is checked, acknowledged and done once', () => {
  const { rooms, up, down } = playing();
  const before = up.state().game.log.length;
  rooms.handle(down, { t: 'act', id: 'early', ...legal(up) });
  assert.match(down.last().message, /not your turn/);
  rooms.handle(up, { t: 'act', id: 'bad', type: 'place', spaceId: 'nope' });
  assert.equal(up.last().t, 'error');
  const action = legal(up);
  rooms.handle(up, { t: 'act', id: 'one', ...action });
  const after = up.state().game.log.length;
  assert.equal(after > before, true);
  rooms.handle(up, { t: 'act', id: 'one', ...action });
  assert.equal(up.messages.filter((msg) => msg.t === 'ack').length, 2);
  assert.equal(up.state().game.log.length, after);
  rooms.handle(down, { t: 'act', id: 'one', ...action });
  assert.equal(down.last().t, 'error');
});

test('an opponent sees a hand count, and a watcher cannot move', () => {
  const { rooms, up, down, code } = playing();
  const mine = up.state().you.seat;
  assert.equal(typeof down.state().game.hands[mine], 'number');
  assert.ok(Array.isArray(up.state().game.hands[mine]));
  assert.equal(typeof down.state().game.missions[mine], 'number');
  const cy = fake('cy', 'Cy');
  rooms.handle(cy, { t: 'join', code, name: 'Cy' });
  assert.equal(cy.state().you.spectator, true);
  assert.equal(cy.state().game.you, -1);
  rooms.handle(cy, { t: 'act', id: 'x', type: 'discard' });
  assert.match(cy.last().message, /watching/);
});

test('the same person reconnects to the same seat', () => {
  const { rooms, up, down, code } = playing();
  const seat = up.state().you.seat;
  rooms.disconnect(up);
  const back = fake(up.playerId, up.name);
  rooms.handle(back, { t: 'join', code, name: up.name });
  assert.equal(back.state().you.seat, seat);
  assert.equal(down.state().room.seats.filter((item) => !item.bot).length, 2);
});

test('a dropped player gets 20 seconds, then the computer moves until they return', () => {
  const { rooms, clock, up, down, code } = playing();
  const before = down.state().game.log.length;
  rooms.disconnect(up);
  clock.t = 999;
  rooms.tick();
  assert.equal(down.state().game.log.length, before);
  clock.t = 1000;
  rooms.tick();
  clock.t = 1100;
  rooms.tick();
  assert.equal(down.state().game.log.length > before, true);
  const back = fake(up.playerId, up.name);
  rooms.handle(back, { t: 'join', code, name: up.name });
  assert.equal(back.state().you.seat, up.state().you.seat);
  assert.equal(back.state().room.seats.some((seat) => seat.auto), false);
});

test('a decision that runs out of time is played, and the next decision has its own clock', () => {
  const { rooms, clock, up, down } = playing(60);
  assert.equal(up.state().room.clockAt, 60_000);
  const before = up.state().game.log.length;
  clock.t = 60_000;
  rooms.tick();
  assert.equal(down.state().game.log.length > before, true);
  assert.equal(down.state().room.clockAt, 120_000);
});

test('leaving hands the seat to the computer, and the host role to the other person', () => {
  const { rooms, clock, ada, bea } = playing();
  rooms.handle(ada, { t: 'leave' });
  assert.equal(ada.last().room, null);
  assert.equal(bea.state().you.host, true);
  for (let i = 0; i < 800 && bea.state().game.phase !== 'over'; i += 1) {
    clock.t += 100;
    rooms.tick();
    const { game, you } = bea.state();
    if (game.phase !== 'over' && game.turn === you.seat && game.options.length) {
      rooms.handle(bea, { t: 'act', id: `m${i}`, ...chooseAction(game) });
    }
  }
  assert.equal(bea.state().game.phase, 'over');
  assert.ok(bea.state().game.winners.length >= 1);
  rooms.handle(bea, { t: 'rematch' });
  assert.equal(bea.state().game, null);
  assert.deepEqual(bea.state().room.seats.map((seat) => seat.name), ['Bea']);
});

test('hiding a table takes it off the Zone list', () => {
  const { rooms, ada } = lobby();
  assert.equal(rooms.waitingTables().length, 1);
  rooms.handle(ada, { t: 'config', listed: false });
  assert.equal(rooms.waitingTables().length, 0);
  rooms.handle(ada, { t: 'config', listed: true });
  assert.equal(ada.state().room.settings.listed, true);
  assert.equal(rooms.waitingTables().length, 1);
});

test('a practice table is not listed and the computer can move', () => {
  const clock = { t: 0 };
  const rooms = new Rooms({ now: () => clock.t, tickMs: 0, botDelay: 50, zone: true, seed: () => 3 });
  const ada = fake('ada', 'Ada');
  rooms.handle(ada, { t: 'practice', name: 'Ada', mapId: 'ireland' });
  assert.equal(rooms.waitingTables().length, 0);
  assert.equal(ada.state().game.mapId, 'ireland');
  assert.equal(ada.state().room.seats.some((seat) => seat.bot), true);
  const before = ada.state().game.log.length;
  clock.t = 50;
  rooms.tick();
  if (ada.state().game.turn !== ada.state().you.seat) {
    clock.t = 100;
    rooms.tick();
  }
  assert.equal(ada.state().game.log.length > before, true);
});
