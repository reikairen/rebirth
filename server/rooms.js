import { randomInt, randomUUID } from 'node:crypto';
import { chooseAction } from '../shared/bot.js';
import { actingSeat, apply, createGame, viewOf } from '../shared/rules.js';

const CODE_ALPHABET = 'BCDFGHJKMNPQRSTVWXZ';
const BOT_NAMES = ['MacLeod', 'MacDonald', 'Campbell'];
const TIMERS = [0, 60, 120, 240];
const MAPS = ['scotland', 'ireland'];
const CHAT_LIMIT = 200;
const QUIET_LOBBY_MS = 30 * 60_000;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;

function cleanText(raw, max) {
  return String(raw ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max);
}

/** The fields the rules engine reads. Anything else in the socket message is dropped. */
function actionFrom(msg) {
  const action = { type: cleanText(msg.type, 16) };
  if (typeof msg.spaceId === 'string') action.spaceId = cleanText(msg.spaceId, 24);
  if (Number.isInteger(msg.handIndex)) action.handIndex = msg.handIndex;
  if (typeof msg.missionId === 'string') action.missionId = cleanText(msg.missionId, 48);
  return action;
}

function fallbackAction(view) {
  const option = view?.options?.[0];
  if (!option) return { type: 'discard', handIndex: 0 };
  return { type: option.type, spaceId: option.spaceId, handIndex: option.handIndex ?? 0, missionId: option.missionId };
}

/**
 * Tables, seats and clocks. The rules live in shared/rules.js.
 * A clock belongs to the person who must decide, and starts again when that person or the
 * decision changes. A dropped player is given 20 seconds, then the computer plays the seat.
 * The computer sees only what that seat may see.
 */
export class Rooms {
  constructor(opts = {}) {
    this.rooms = new Map();
    this.now = opts.now ?? Date.now;
    this.graceMs = opts.graceMs ?? 20_000;
    this.lobbyGraceMs = opts.lobbyGraceMs ?? 30_000;
    this.botDelay = opts.botDelay ?? 900;
    this.emptyRoomMs = opts.emptyRoomMs ?? 10 * 60_000;
    this.maxRooms = opts.maxRooms ?? 500;
    /** True when this server tells Zone about waiting tables. */
    this.zone = opts.zone ?? false;
    this.seed = opts.seed ?? (() => randomInt(1, 2147483647));
    this.timer = null;
    if (opts.tickMs !== 0) {
      this.timer = setInterval(() => this.tick(), opts.tickMs ?? 200);
      this.timer.unref?.();
    }
  }

  get roomCount() {
    return this.rooms.size;
  }

  /** Tables a stranger could sit down at now. Zone shows these. */
  waitingTables() {
    const waiting = [];
    for (const room of this.rooms.values()) {
      if (room.game || !room.settings.listed || room.seats.size < 1 || room.seats.size >= MAX_PLAYERS) continue;
      const host = room.seats.get(room.hostId);
      if (!host || host.bot || !host.connected) continue;
      waiting.push({ code: room.code, host: host.name, seats: room.seats.size, capacity: MAX_PLAYERS });
    }
    return waiting;
  }

  close() {
    if (this.timer) clearInterval(this.timer);
  }

  handle(conn, msg) {
    try {
      this.dispatch(conn, msg);
    } catch (err) {
      console.error('room error', err);
      conn.send({ t: 'error', message: 'Something went wrong on the server.' });
    }
  }

  dispatch(conn, msg) {
    if (msg.t === 'create') return this.create(conn, cleanText(msg.name, 16), msg.listed !== false);
    if (msg.t === 'practice') return this.practice(conn, msg);
    if (msg.t === 'join') return this.join(conn, cleanText(msg.code, 8).toUpperCase(), cleanText(msg.name, 16));
    const room = conn.room ? this.rooms.get(conn.room) : undefined;
    if (!room) return conn.send({ t: 'error', message: 'You are not at a table.' });
    const fail = (message) => conn.send({ t: 'error', message });
    const host = room.hostId === conn.playerId;
    if (!room.game) room.usedAt = this.now();
    switch (msg.t) {
      case 'config':
        return this.configure(room, host, msg, fail);
      case 'add-bot':
        return this.addBot(room, host, fail);
      case 'remove-bot':
        return this.removeBot(room, host, msg.id, fail);
      case 'start':
        return this.start(room, host, fail);
      case 'rematch':
        return this.rematch(room, host, fail);
      case 'act':
        return this.act(room, conn, msg, fail);
      case 'chat':
        return this.chat(room, conn, msg.text, fail);
      case 'leave':
        return this.leave(conn, room);
      default:
        return fail('Unknown message.');
    }
  }

  create(conn, name, listed) {
    if (name) conn.name = name;
    if (this.rooms.size >= this.maxRooms) {
      conn.send({ t: 'error', message: 'Too many tables are open. Try again in a few minutes.' });
      return undefined;
    }
    if (conn.room) this.disconnect(conn);
    let code;
    do {
      code = Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    } while (this.rooms.has(code));
    const room = {
      code,
      hostId: conn.playerId,
      seats: new Map(),
      conns: new Map(),
      settings: { timer: 120, listed, mapId: 'scotland', openHands: false },
      game: null,
      seen: new Map(),
      chat: [],
      chatSeq: 0,
      turnKey: '',
      clockAt: null,
      botAt: null,
      emptyAt: null,
      usedAt: this.now(),
      quiet: false,
    };
    this.rooms.set(code, room);
    this.seat(room, conn);
    conn.room = code;
    this.sync(room);
    return room;
  }

  practice(conn, msg) {
    const room = this.create(conn, cleanText(msg.name, 16), false);
    if (!room) return;
    if (MAPS.includes(msg.mapId)) room.settings.mapId = msg.mapId;
    const players = [2, 3, 4].includes(msg.players) ? msg.players : 2;
    while (room.seats.size < players) this.addBot(room, true, () => {});
    this.start(room, true, (message) => conn.send({ t: 'error', message }));
  }

  join(conn, code, name) {
    const room = this.rooms.get(code);
    if (!room) return conn.send({ t: 'error', message: 'There is no table with that code.', gone: true });
    if (name) conn.name = name;
    if (conn.room && conn.room !== code) this.disconnect(conn);
    conn.room = code;
    room.conns.set(conn.playerId, conn);
    room.emptyAt = null;
    const seat = room.seats.get(conn.playerId);
    if (seat && !seat.left) {
      Object.assign(seat, { connected: true, auto: false, goneAt: null, name: conn.name });
      if (room.game && seat.seatIndex != null) room.game.names[seat.seatIndex] = conn.name;
      this.schedule(room);
    } else if (!room.game && room.seats.size < MAX_PLAYERS) this.seat(room, conn);
    this.sync(room);
  }

  seat(room, conn) {
    room.usedAt = this.now();
    room.seats.set(conn.playerId, this.blankSeat(conn.playerId, conn.name, false));
    room.conns.set(conn.playerId, conn);
    room.emptyAt = null;
  }

  blankSeat(id, name, bot) {
    return { id, name, bot, connected: true, auto: false, left: false, seatIndex: null, goneAt: null, chatAt: [] };
  }

  configure(room, host, msg, fail) {
    if (!host || room.game) return fail('Only the host can change the settings, before the game starts.');
    if (TIMERS.includes(msg.timer)) room.settings.timer = msg.timer;
    if (typeof msg.listed === 'boolean') {
      room.settings.listed = msg.listed;
      room.quiet = false;
    }
    if (MAPS.includes(msg.mapId)) room.settings.mapId = msg.mapId;
    if (typeof msg.openHands === 'boolean') room.settings.openHands = msg.openHands;
    this.sync(room);
  }

  addBot(room, host, fail) {
    if (!host || room.game) return fail('Only the host can add a computer player, before the game starts.');
    if (room.seats.size >= MAX_PLAYERS) return fail('A table holds at most 4 players.');
    const used = new Set([...room.seats.values()].map((s) => s.name));
    const name = BOT_NAMES.map((n) => `${n} (computer)`).find((n) => !used.has(n));
    if (!name) return fail('Every computer player is already at the table.');
    const id = `bot-${randomUUID()}`;
    room.seats.set(id, this.blankSeat(id, name, true));
    this.sync(room);
  }

  removeBot(room, host, id, fail) {
    if (!host || room.game) return fail('Only the host can remove a computer player, before the game starts.');
    if (room.seats.get(id)?.bot) room.seats.delete(id);
    this.sync(room);
  }

  start(room, host, fail) {
    if (!host) return fail('Only the host can start.');
    if (room.game) return fail('The game has already started.');
    if (room.seats.size < MIN_PLAYERS) return fail('Rebirth needs 2, 3 or 4 players. Add a computer player.');
    const names = [];
    for (const seat of room.seats.values()) {
      seat.seatIndex = names.length;
      seat.auto = false;
      names.push(seat.name);
    }
    const { mapId, openHands } = room.settings;
    room.game = createGame({ names, seed: this.seed(), mapId, rules: { openHands } });
    room.seen.clear();
    room.turnKey = '';
    this.schedule(room);
    this.sync(room);
  }

  rematch(room, host, fail) {
    if (!host || room.game?.phase !== 'over') return fail('Only the host can set up another game, once this one is over.');
    for (const [id, seat] of [...room.seats]) {
      if (seat.left || (!seat.bot && !seat.connected)) room.seats.delete(id);
      else Object.assign(seat, { auto: false, seatIndex: null });
    }
    room.game = null;
    room.usedAt = this.now();
    this.schedule(room);
    this.sync(room);
  }

  act(room, conn, msg, fail) {
    const seat = room.seats.get(conn.playerId);
    if (!room.game) return fail('The game has not started.');
    if (!seat || seat.left || seat.seatIndex == null) return fail('You are watching this game.');
    const id = cleanText(msg.id, 80);
    if (!id) return fail('That move has no id.');
    if (room.seen.has(id)) {
      if (room.seen.get(id) !== seat.seatIndex) return fail('That move id was already used.');
      conn.send({ t: 'ack', id });
      return this.syncOne(room, conn);
    }
    const result = apply(room.game, seat.seatIndex, actionFrom(msg));
    if (!result.ok) return fail(result.error);
    room.game = result.state;
    room.seen.set(id, seat.seatIndex);
    while (room.seen.size > 300) room.seen.delete(room.seen.keys().next().value);
    conn.send({ t: 'ack', id });
    this.schedule(room);
    this.sync(room);
  }

  chat(room, conn, text, fail) {
    const body = cleanText(text, 240);
    if (!body) return fail('Write a message first.');
    const now = this.now();
    const speaker = room.seats.get(conn.playerId) ?? conn;
    const recent = (speaker.chatAt ?? []).filter((t) => now - t < 10_000);
    if (recent.length >= 5) return fail('Slow down a moment.');
    speaker.chatAt = [...recent, now];
    room.chat.push({ id: ++room.chatSeq, name: speaker.name, text: body });
    while (room.chat.length > CHAT_LIMIT) room.chat.shift();
    this.sync(room);
  }

  leave(conn, room) {
    const seat = room.seats.get(conn.playerId);
    if (!room.game) room.seats.delete(conn.playerId);
    else if (seat) Object.assign(seat, { left: true, auto: true, connected: false });
    if (room.hostId === conn.playerId) this.passHost(room);
    room.conns.delete(conn.playerId);
    conn.room = undefined;
    conn.send({ t: 'state', now: this.now(), you: { host: false, seat: null, spectator: false, name: conn.name }, room: null, game: null });
    if (room.conns.size === 0 && ![...room.seats.values()].some((s) => !s.bot && !s.left)) {
      this.rooms.delete(room.code);
      return;
    }
    if (room.conns.size === 0) room.emptyAt = this.now();
    this.schedule(room);
    this.sync(room);
  }

  disconnect(conn) {
    const room = conn.room ? this.rooms.get(conn.room) : undefined;
    conn.room = undefined;
    if (!room || room.conns.get(conn.playerId) !== conn) return;
    room.conns.delete(conn.playerId);
    if (room.conns.size === 0) room.emptyAt = this.now();
    const seat = room.seats.get(conn.playerId);
    if (seat && !seat.left) Object.assign(seat, { connected: false, goneAt: this.now() });
    this.sync(room);
  }

  passHost(room) {
    const seats = [...room.seats.values()].filter((s) => !s.bot && !s.left);
    room.hostId = (seats.find((s) => s.connected) ?? seats[0])?.id ?? null;
  }

  tick() {
    const now = this.now();
    for (const room of [...this.rooms.values()]) {
      if (room.conns.size === 0 && room.emptyAt != null && now - room.emptyAt > this.emptyRoomMs) this.rooms.delete(room.code);
      else if (room.game) this.tickGame(room, now);
      else this.tickLobby(room, now);
    }
  }

  tickLobby(room, now) {
    let changed = false;
    if (room.settings.listed && now - room.usedAt >= QUIET_LOBBY_MS) {
      room.settings.listed = false;
      room.quiet = true;
      changed = true;
    }
    for (const [id, seat] of [...room.seats]) {
      if (seat.bot || seat.connected || now - seat.goneAt <= this.lobbyGraceMs) continue;
      room.seats.delete(id);
      if (room.hostId === id) this.passHost(room);
      changed = true;
    }
    if (room.conns.size === 0 && ![...room.seats.values()].some((s) => !s.bot)) this.rooms.delete(room.code);
    else if (changed) this.sync(room);
  }

  tickGame(room, now) {
    let changed = false;
    for (const seat of room.seats.values()) {
      if (seat.bot || seat.connected || seat.auto || now - seat.goneAt < this.graceMs) continue;
      seat.auto = true;
      changed = true;
      if (room.hostId === seat.id) this.passHost(room);
    }
    if (changed) this.schedule(room);
    const late = room.clockAt != null && now >= room.clockAt;
    if (late || (room.botAt != null && now >= room.botAt)) {
      this.playFor(room);
      room.botAt = null;
      this.schedule(room);
      changed = true;
    }
    if (changed) this.sync(room);
  }

  /** One clock per decision. It restarts when the seat or the choice changes. */
  schedule(room) {
    if (!room.game || room.game.phase === 'over') {
      Object.assign(room, { turnKey: '', clockAt: null, botAt: null });
      return;
    }
    const actor = actingSeat(room.game);
    const seat = [...room.seats.values()].find((item) => item.seatIndex === actor);
    const hand = actor == null ? 0 : room.game.hand[actor].length;
    const key = `${actor}:${room.game.phase}:${room.game.log.length}:${hand}`;
    const byComputer = !seat || seat.bot || seat.auto;
    if (key !== room.turnKey) Object.assign(room, { turnKey: key, clockAt: null, botAt: null });
    if (byComputer) {
      room.clockAt = null;
      room.botAt ??= this.now() + this.botDelay;
    } else {
      room.botAt = null;
      if (room.settings.timer) room.clockAt ??= this.now() + room.settings.timer * 1000;
    }
  }

  playFor(room) {
    const seat = actingSeat(room.game);
    if (seat == null) return;
    const view = viewOf(room.game, seat);
    let action;
    try {
      action = chooseAction(view);
    } catch (err) {
      console.error('computer could not choose', err);
      action = fallbackAction(view);
    }
    let result = apply(room.game, seat, action);
    if (!result.ok) {
      console.error('computer move refused', result.error);
      result = apply(room.game, seat, fallbackAction(view));
    }
    if (result.ok) room.game = result.state;
  }

  sync(room) {
    for (const conn of room.conns.values()) this.syncOne(room, conn);
  }

  syncOne(room, conn) {
    const seat = room.seats.get(conn.playerId);
    const index = seat && !seat.left ? seat.seatIndex : null;
    conn.send({
      t: 'state',
      now: this.now(),
      you: { host: room.hostId === conn.playerId, seat: index, spectator: !!room.game && index == null, name: conn.name },
      room: {
        code: room.code,
        settings: room.settings,
        zone: this.zone,
        quiet: room.quiet,
        chat: room.chat,
        clockAt: room.clockAt,
        seats: [...room.seats.values()].map((s) => ({
          name: s.name,
          bot: s.bot,
          connected: s.connected,
          auto: s.auto,
          left: s.left,
          index: s.seatIndex,
          yours: s.id === conn.playerId,
          botId: s.bot ? s.id : null,
        })),
      },
      game: room.game ? viewOf(room.game, index) : null,
    });
  }
}
