import { rawMap } from '/shared/board.js';
import { SIZE, TOWER_TEXT, boardArt, center, keyArt, missionArt, picture, tileArt, tokenArt } from './art.js';

const app = document.querySelector('#app');
const leaveBtn = document.querySelector('#leave');
const helpBtn = document.querySelector('#help');
const sheet = document.querySelector('#sheet');
const params = new URLSearchParams(location.search);
const ui = {
  name: localStorage.getItem('rebirth-name') || '',
  token: localStorage.getItem('rebirth-token') || '',
  zone: false,
  room: null,
  game: null,
  you: null,
  skew: 0,
  error: '',
  handIndex: 0,
  stamp: '',
  zoom: 1,
  aim: '',
  draft: '',
  keyOpen: false,
  fx: { at: 0, tiles: new Set(), castles: new Set(), gains: [], last: '' },
};

let ws;
let welcomed = false;
let asleep = false;
let queue = [];
let sheetOk = null;

function h(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') node.className = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) node.setAttribute(key, '');
    else if (value != null && value !== false) node.setAttribute(key, String(value));
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

function show(...parts) {
  app.replaceChildren(...parts.filter(Boolean));
  leaveBtn.hidden = !ui.room;
}

function say(text) {
  const live = document.querySelector('#live');
  if (live && live.textContent !== text) live.textContent = text;
}

function send(msg) {
  if (ws?.readyState === 1 && welcomed) ws.send(JSON.stringify(msg));
  else queue.push(msg);
}

function act(body) {
  send({ t: 'act', id: crypto.randomUUID(), ...body });
}

async function ensureGuest() {
  if (ui.token) return;
  const res = await fetch('/api/guest', { method: 'POST' });
  const body = await res.json();
  ui.token = body.token;
  localStorage.setItem('rebirth-token', ui.token);
}

function connect() {
  if (asleep) return;
  const mine = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws = mine;
  mine.onopen = () => {
    if (ws !== mine) return;
    mine.send(JSON.stringify({ t: 'hello', token: ui.token, name: ui.name || 'Guest' }));
  };
  mine.onmessage = (event) => {
    if (ws !== mine) return;
    const msg = JSON.parse(event.data);
    if (msg.t === 'welcome') {
      welcomed = true;
      ui.zone = Boolean(msg.zone);
      const code = params.get('t') || sessionStorage.getItem('rebirth-room');
      const named = localStorage.getItem('rebirth-name');
      const busy = queue.some((item) => item.t === 'create' || item.t === 'join' || item.t === 'practice');
      if (code && named && !busy) queue.unshift({ t: 'join', code, name: ui.name });
      for (const item of queue) mine.send(JSON.stringify(item));
      queue = [];
      render();
    }
    if (msg.t === 'error') {
      ui.error = msg.message;
      say(msg.message);
      render();
    }
    if (msg.t === 'state') {
      ui.room = msg.room;
      noteChanges(ui.game, msg.game);
      ui.game = msg.game;
      ui.you = msg.you;
      ui.skew = msg.now - Date.now();
      ui.error = '';
      if (msg.room) {
        sessionStorage.setItem('rebirth-room', msg.room.code);
        const url = new URL(location.href);
        if (url.searchParams.get('t') !== msg.room.code) {
          url.searchParams.set('t', msg.room.code);
          history.replaceState(null, '', url);
          params.set('t', msg.room.code);
        }
      } else {
        sessionStorage.removeItem('rebirth-room');
        if (params.has('t')) {
          const url = new URL(location.href);
          url.searchParams.delete('t');
          history.replaceState(null, '', url);
          params.delete('t');
        }
      }
      const stamp = msg.game ? `${msg.game.turn}:${msg.game.phase}:${msg.game.log.length}:${msg.game.over}` : '';
      if (stamp !== ui.stamp) {
        ui.stamp = stamp;
        ui.handIndex = 0;
        ui.aim = '';
      }
      render();
    }
  };
  mine.onclose = () => {
    if (ws !== mine) return;
    welcomed = false;
    if (!asleep) setTimeout(connect, 800);
  };
}

addEventListener('pagehide', () => {
  asleep = true;
  welcomed = false;
  const old = ws;
  ws = null;
  old?.close();
});
addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  asleep = false;
  connect();
});

function saveName(name) {
  ui.name = String(name ?? '').trim().slice(0, 16) || 'Guest';
  localStorage.setItem('rebirth-name', ui.name);
}

function openSheet({ title, body, ok, onOk, danger = false }) {
  document.querySelector('#sheet-title').textContent = title;
  const host = document.querySelector('#sheet-body');
  host.replaceChildren(body);
  const okBtn = document.querySelector('#sheet-ok');
  const cancel = document.querySelector('#sheet-cancel');
  okBtn.hidden = !onOk;
  okBtn.textContent = ok || 'Done';
  cancel.textContent = onOk ? 'Stay' : 'Close';
  sheetOk = onOk || null;
  sheet.returnValue = '';
  for (const node of sheet.querySelectorAll('[autofocus]')) node.removeAttribute('autofocus');
  const focus = danger || !onOk ? cancel : okBtn;
  focus.setAttribute('autofocus', '');
  sheet.showModal();
  focus.focus();
}

document.querySelector('#sheet-cancel').addEventListener('click', () => sheet.close());
sheet.addEventListener('close', () => {
  const value = sheet.returnValue;
  sheet.returnValue = '';
  const done = sheetOk;
  sheetOk = null;
  if (value === 'ok' && done) done();
});

if (!('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (event, dialog) => {
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  };
  let pressedOutside = false;
  sheet.addEventListener('pointerdown', (event) => { pressedOutside = outside(event, sheet); });
  sheet.addEventListener('pointerup', (event) => { if (pressedOutside && outside(event, sheet)) sheet.close(); });
}

helpBtn.addEventListener('click', () => {
  const body = document.querySelector('#rules-template').content.cloneNode(true);
  openSheet({ title: 'How to play', body: h('div', {}, ...body.childNodes) });
});

leaveBtn.addEventListener('click', () => {
  openSheet({
    title: 'Leave this table?',
    body: h('p', {}, ui.game && !ui.game.over
      ? 'The computer takes your seat for the rest of this game, and you cannot take it back. To step away and return, close the page and open the same link later.'
      : 'You give up your seat at this table.'),
    ok: 'Leave',
    danger: true,
    onOk: () => send({ t: 'leave' }),
  });
});

function tileLabel(tile) {
  if (!tile || typeof tile === 'number') return '';
  if (tile.kind === 'settlement') return `Settlement, ${tile.houses} ${tile.houses === 1 ? 'house' : 'houses'}`;
  if (tile.kind === 'food') return 'Food farm';
  return 'Energy farm';
}

function spaceLabel(space) {
  if (space.name) return space.name;
  if (space.port) return 'a port';
  if (space.offshore) return 'an offshore farm';
  if (space.kind === 'settlement') return 'a settlement space';
  if (space.kind === 'blank') return 'a blank space';
  if (space.kind === 'food') return 'a food space';
  return 'an energy space';
}

function myHand(game) {
  const tiles = game?.hands?.[game.you];
  return Array.isArray(tiles) ? tiles : [];
}

function clockText() {
  const at = ui.room?.clockAt;
  if (!at || !ui.game || ui.game.over) return '';
  const left = Math.max(0, Math.ceil((at - (Date.now() + ui.skew)) / 1000));
  const min = Math.floor(left / 60);
  const sec = String(left % 60).padStart(2, '0');
  return `${min}:${sec}`;
}

function home() {
  const code = params.get('t');
  const field = h('input', {
    id: 'name',
    name: 'name',
    value: ui.name,
    maxlength: '16',
    autocomplete: 'nickname',
    required: true,
  });
  const form = h('form', {
    id: 'join',
    onsubmit: (event) => {
      event.preventDefault();
      saveName(field.value);
      if (code) send({ t: 'join', code, name: ui.name });
    },
  }, h('label', {}, 'Your name', field), code ? h('button', { type: 'submit', class: 'primary' }, 'Join') : null);
  return h('section', { class: 'front' }, preview('scotland'), h('div', { class: 'panel' },
    h('h1', {}, 'Rebuild the islands'),
    h('p', { class: 'lead' }, 'Scotland scores secret missions from its cathedrals. Ireland races for public missions and the bonuses on its round towers.'),
    form,
    h('div', { class: 'actions' },
      h('button', {
        type: 'button',
        class: 'primary',
        onclick: () => {
          saveName(field.value);
          send({ t: 'create', name: ui.name, listed: true });
        },
      }, 'Host a table'),
      h('button', {
        type: 'button',
        onclick: () => {
          saveName(field.value);
          send({ t: 'practice', name: ui.name, mapId: 'scotland', players: 2 });
        },
      }, 'Play against the computer'),
    ),
    code ? h('p', { class: 'note' }, `Table ${code.toUpperCase()} is open. Enter joins it.`) : null,
    ui.error ? h('p', { class: 'error', role: 'alert' }, ui.error) : null,
  ));
}

function chatBox() {
  const field = h('input', {
    id: 'chat',
    name: 'chat',
    value: ui.draft,
    maxlength: '240',
    autocomplete: 'off',
    placeholder: 'Message the table',
    'aria-label': 'Message',
    oninput: (event) => { ui.draft = event.target.value; },
  });
  return h('form', {
    class: 'chat',
    onsubmit: (event) => {
      event.preventDefault();
      const text = field.value.trim();
      if (!text) return;
      send({ t: 'chat', text });
      ui.draft = '';
      field.value = '';
    },
  },
  h('ol', {}, ...(ui.room.chat ?? []).slice(-8).map((line) => h('li', {}, h('strong', {}, line.name), ` ${line.text}`))),
  h('div', { class: 'row' }, field, h('button', { type: 'submit' }, 'Send')));
}

function lobby() {
  const room = ui.room;
  const host = ui.you?.host;
  const map = h('select', {
    id: 'map',
    disabled: !host,
    onchange: (event) => send({ t: 'config', mapId: event.target.value }),
  },
  h('option', { value: 'scotland', selected: room.settings.mapId === 'scotland' }, 'Scotland'),
  h('option', { value: 'ireland', selected: room.settings.mapId === 'ireland' }, 'Ireland'));
  const timer = h('select', {
    id: 'timer',
    disabled: !host,
    onchange: (event) => send({ t: 'config', timer: Number(event.target.value) }),
  }, ...[0, 60, 120, 240].map((value) => h('option', {
    value: String(value),
    selected: room.settings.timer === value,
  }, value ? `${value / 60} min` : 'No clock')));
  return h('section', { class: 'front' }, preview(room.settings.mapId), h('div', { class: 'panel' },
    h('h1', { class: 'code' }, room.code),
    h('p', { class: 'note' }, 'Send this page’s address. Anyone with the link can take an empty seat.'),
    h('ul', { class: 'seats' }, ...room.seats.map((seat) => h('li', {},
      h('span', {}, seat.name,
      seat.yours ? ' (you)' : '',
      seat.bot ? '' : seat.connected ? '' : ' (away)'),
      host && seat.bot ? h('button', { type: 'button', onclick: () => send({ t: 'remove-bot', id: seat.botId }) }, 'Remove') : null,
    ))),
    h('div', { class: 'settings' },
      h('label', {}, 'Map', map),
      h('label', {}, 'Clock', timer),
      room.zone ? h('label', {}, 'Show in Zone', h('input', {
        type: 'checkbox',
        checked: room.settings.listed,
        onchange: (event) => send({ t: 'config', listed: event.target.checked }),
      })) : null,
    ),
    room.quiet ? h('p', { class: 'note' }, 'This table left Zone after sitting quiet.') : null,
    host ? h('div', { class: 'actions' },
      h('button', { type: 'button', onclick: () => send({ t: 'add-bot' }) }, 'Add a computer'),
      h('button', { type: 'button', class: 'primary', disabled: room.seats.length < 2, onclick: () => send({ t: 'start' }) }, 'Start'),
    ) : h('p', {}, 'Waiting for the host to start.'),
    ui.error ? h('p', { class: 'error', role: 'alert' }, ui.error) : null,
    chatBox(),
  ));
}

/** Everything the missions ask about a space, for its tooltip and for screen readers. */
function spaceTitle(space, game) {
  const parts = [space.name || spaceLabel(space).replace(/^an? /, '')];
  if (space.kind === 'tower' && space.bonus) parts.push(TOWER_TEXT[space.bonus]);
  if (space.settlement) parts.push(`settlement of ${space.settlementSize}`);
  if (space.port && !space.name) parts.push('port +1');
  if (space.offshore) parts.push(`${space.kind} space, +1`);
  if (space.coast) parts.push('coast');
  if (space.border) parts.push('English border');
  if (space.kind === 'castle') parts.push(space.holder == null ? 'nobody holds it' : `held by ${game.names[space.holder]}`);
  if (space.secured) parts.push('nobody can take it now');
  if (space.visitors.length) parts.push(`visited by ${space.visitors.map((seat) => game.names[seat]).join(', ')}`);
  if (space.tile) parts.push(`${tileLabel(space.tile)}, ${game.names[space.tile.player]}`);
  return parts.join(', ');
}

function art(svg, cls = '') {
  const node = h('span', { class: `art ${cls}` });
  node.innerHTML = svg;
  return node;
}

/* The stage holds the board. It stays in the page between updates, so a pinch or a scroll is not cut off. */
const scroller = h('div', { class: 'stage-scroll' });
const stage = h('div', { class: 'stage' }, scroller, h('div', { class: 'zoom' },
  h('button', { type: 'button', 'aria-label': 'Zoom in', onclick: () => setZoom(ui.zoom * 1.35) }, '+'),
  h('button', { type: 'button', 'aria-label': 'Zoom out', onclick: () => setZoom(ui.zoom / 1.35) }, '−'),
  h('button', { type: 'button', class: 'fit', onclick: () => setZoom(1) }, 'Fit')));
let sheetBox = null;

/** The board fits the stage at zoom 1. The point under the fingers, or the middle, stays where it is. */
function setZoom(zoom, clientX, clientY) {
  const wrap = scroller.firstElementChild;
  if (!wrap || !sheetBox) return;
  const view = scroller.getBoundingClientRect();
  const before = wrap.getBoundingClientRect();
  const px = clientX ?? view.left + view.width / 2;
  const py = clientY ?? view.top + view.height / 2;
  const fx = (px - before.left) / (before.width || 1);
  const fy = (py - before.top) / (before.height || 1);
  ui.zoom = Math.min(4, Math.max(1, zoom));
  const fit = Math.min(view.width / sheetBox.w, view.height / sheetBox.h) * ui.zoom;
  wrap.style.width = `${Math.floor(sheetBox.w * fit)}px`;
  wrap.style.height = `${Math.floor(sheetBox.h * fit)}px`;
  const after = wrap.getBoundingClientRect();
  scroller.scrollLeft += after.left + fx * after.width - px;
  scroller.scrollTop += after.top + fy * after.height - py;
  stage.classList.toggle('zoomed', ui.zoom > 1);
}

new ResizeObserver(() => setZoom(ui.zoom)).observe(scroller);
scroller.addEventListener('wheel', (event) => {
  if (!event.ctrlKey) return;
  event.preventDefault();
  setZoom(ui.zoom * Math.exp(-event.deltaY / 250), event.clientX, event.clientY);
}, { passive: false });
let pinch = null;
const spread = (touches) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
scroller.addEventListener('touchstart', (event) => {
  pinch = event.touches.length === 2 ? { from: spread(event.touches), zoom: ui.zoom } : null;
}, { passive: true });
scroller.addEventListener('touchmove', (event) => {
  if (!pinch || event.touches.length !== 2) return;
  event.preventDefault();
  const [a, b] = event.touches;
  setZoom(pinch.zoom * (spread(event.touches) / pinch.from), (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
}, { passive: false });

/** Works out what the last update changed, so only that moves. A big jump, such as a reconnect, does not animate. */
function noteChanges(before, after) {
  const same = before && after && before.mapId === after.mapId && before.names.join() === after.names.join() && after.log.length >= before.log.length;
  if (!same) {
    ui.fx = { at: 0, tiles: new Set(), castles: new Set(), gains: [], last: '' };
    return;
  }
  const old = new Map(before.spaces.map((space) => [space.id, space]));
  const tiles = after.spaces.filter((space) => space.tile && !old.get(space.id)?.tile).map((space) => space.id);
  const castles = after.spaces.filter((space) => space.holder != null && space.holder !== old.get(space.id)?.holder).map((space) => space.id);
  const gains = after.scores.map((score, seat) => score - before.scores[seat]);
  if (!tiles.length && !castles.length && gains.every((gain) => !gain)) return;
  if (tiles.length > 4 || after.over) {
    ui.fx = { at: 0, tiles: new Set(), castles: new Set(), gains: [], last: '' };
    return;
  }
  ui.fx = { at: performance.now(), tiles: new Set(tiles), castles: new Set(castles), gains, last: tiles.at(-1) ?? ui.fx.last };
}

function boardFx(game) {
  const age = performance.now() - ui.fx.at;
  // A redraw part way through picks the movement up where it was.
  const wrap = (kind, id, body) => {
    const moves = age < 1600 && (kind === 'tile' ? ui.fx.tiles : ui.fx.castles).has(id);
    return moves ? `<g class="${kind}-in" style="animation-delay:${Math.round((kind === 'tile' ? 0 : 260) - age)}ms">${body}</g>` : body;
  };
  let over = '';
  const spot = game.spaces.find((space) => space.id === ui.fx.last);
  const gain = spot?.tile ? ui.fx.gains[spot.tile.player] : 0;
  if (gain > 0 && age < 1600) {
    const [x, y] = center(spot.q, spot.r);
    over = `<g transform="translate(${x.toFixed(1)} ${(y - 22).toFixed(1)})"><text class="gain" style="animation-delay:${Math.round(180 - age)}ms">+${gain}</text></g>`;
  }
  return { wrap, over, last: ui.fx.last };
}

const roughPointer = matchMedia('(pointer: coarse)');

function board(game) {
  const hand = myHand(game);
  const byId = new Map(game.spaces.map((space) => [space.id, space]));
  const legal = new Map();
  if (game.you === game.turn && (game.phase === 'play' || game.phase === 'bonus')) {
    for (const option of game.options) {
      if (option.type === 'place' && (option.handIndex ?? 0) === ui.handIndex) legal.set(option.spaceId, option);
    }
  }
  if (!legal.has(ui.aim)) ui.aim = '';
  const label = game.mapId === 'ireland' ? 'Ireland' : 'Scotland';
  const { box, svg, over } = boardArt(game.mapId, game.spaces, { label, titleOf: (space) => spaceTitle(space, game), fx: boardFx(game) });
  sheetBox = box;
  const wrap = art(svg, 'board-wrap');
  const ghost = legal.size ? picture(tileArt(hand[ui.handIndex], game.you)) : '';
  for (const [id, option] of legal) {
    const space = byId.get(id);
    const [cx, cy] = center(space.q, space.r);
    const width = Math.sqrt(3) * SIZE;
    const button = h('button', {
      type: 'button',
      class: `hex-hit${ui.aim === id ? ' aimed' : ''}`,
      style: `left:${((cx - width / 2 - box.x) / box.w) * 100}%;top:${((cy - SIZE - box.y) / box.h) * 100}%;width:${(width / box.w) * 100}%;height:${((SIZE * 2) / box.h) * 100}%`,
      'aria-label': `Place ${tileLabel(hand[ui.handIndex])} on ${spaceTitle(space, game)}`,
      title: spaceTitle(space, game),
      onclick: () => {
        // Hexes are small under a finger, so the first tap shows the tile and the second places it.
        if (roughPointer.matches && ui.aim !== id) {
          ui.aim = id;
          render();
          return;
        }
        ui.aim = '';
        act({ type: 'place', spaceId: option.spaceId, handIndex: option.handIndex ?? 0 });
      },
    });
    button.innerHTML = `<svg class="ring" viewBox="0 0 45 52" aria-hidden="true"><path class="casing" d="M22.5 4L41 14.8V37.2L22.5 48L4 37.2V14.8Z"/><path d="M22.5 4L41 14.8V37.2L22.5 48L4 37.2V14.8Z"/></svg><span class="ghost">${ghost}</span>`;
    wrap.append(button);
  }
  wrap.insertAdjacentHTML('beforeend', over);
  scroller.replaceChildren(wrap);
  return stage;
}

function key(game) {
  return h('details', { class: 'key', id: 'key', open: ui.keyOpen, ontoggle: (event) => { ui.keyOpen = event.target.open; } },
    h('summary', {}, 'Map key'),
    h('ul', {}, ...keyArt(game.mapId).map(([svg, text]) => h('li', {}, art(svg), text))));
}

function token(seat) {
  return art(picture(tokenArt(seat, 1), 46), 'token');
}

/** The tiles set aside at the start. Only their owner sees them. */
function setAside(game) {
  const tiles = game.reserve?.[game.you];
  if (game.over || !tiles || (Array.isArray(tiles) && !tiles.length)) return null;
  if (typeof tiles === 'number') return h('p', { class: 'aside' }, `${tiles} ${tiles === 1 ? 'tile' : 'tiles'} set aside, face down.`);
  return h('div', { class: 'aside' },
    h('p', {}, game.mapId === 'ireland' ? 'Set aside for second-tile towers. Look now: they turn face down when you place your first tile.' : 'Set aside, out of this game'),
    h('div', { class: 'aside-tiles' }, ...tiles.map((tile) => h('span', { role: 'img', 'aria-label': tileLabel(tile), title: tileLabel(tile) }, art(picture(tileArt(tile, game.you)))))));
}

function status(game) {
  const age = performance.now() - ui.fx.at;
  const who = game.over
    ? game.winners.length > 1
      ? `${game.winners.map((seat) => game.names[seat]).join(' and ')} share the win.`
      : `${game.names[game.winners[0]]} wins.`
    : game.you === game.turn ? 'Your turn' : `${game.names[game.turn].replace(' (computer)', '')} to play`;
  return h('section', { class: 'status' },
    h('div', { class: 'turn' }, h('h1', {}, who), h('p', { id: 'clock', class: 'clock' }, clockText())),
    h('ol', { class: 'scores' }, ...game.names.map((name, seat) => {
      const gain = age < 1900 ? ui.fx.gains[seat] : 0;
      return h('li', { class: seat === game.turn && !game.over ? 'now' : '' },
        token(seat),
        h('span', { class: 'who' }, name.replace(' (computer)', ''), name.endsWith(' (computer)') ? h('span', { class: 'bot' }, ' (computer)') : null, h('small', {}, `${game.supply[seat]} left`)),
        gain > 0 ? h('span', { class: 'plus', style: `animation-delay:${Math.round(180 - age)}ms` }, `+${gain}`) : null,
        h('b', {}, String(game.scores[seat])));
    })),
    ui.you?.host && game.over ? h('button', { type: 'button', class: 'primary', onclick: () => send({ t: 'rematch' }) }, 'Play again') : null,
  );
}

function tileButton(tile, seat, attrs) {
  return h('button', { type: 'button', ...attrs, class: `piece ${attrs.class ?? ''}` }, art(picture(tileArt(tile, seat), 47)), h('span', {}, tileLabel(tile)));
}

/** Your tile and any choice you owe. On a phone it stays at the bottom of the screen. */
function dock(game) {
  if (game.you < 0) return h('section', { class: 'dock' }, h('p', {}, game.over ? 'The game is over.' : 'You are watching.'));
  if (game.over) return null;
  const hand = myHand(game);
  const mine = game.you === game.turn;
  const marks = mine && game.phase === 'mark' ? game.options.filter((option) => option.type === 'mark') : [];
  const picks = mine && game.phase === 'pick' ? game.options.filter((option) => option.type === 'pick') : [];
  const heading = marks.length ? 'Put your ×2 marker on a mission'
    : picks.length ? 'Choose your second tile'
      : !mine ? 'Your next tile'
        : game.phase === 'bonus' ? 'Place your second tile'
          : hand.length > 1 ? 'Choose one of these tiles' : 'Place your tile';
  return h('section', { class: `dock${mine ? ' mine' : ''}` },
    h('h2', {}, heading),
    h('div', { class: `hand${marks.length ? ' marks' : ''}` },
      ...hand.map((tile, index) => tileButton(tile, game.you, {
        disabled: !mine,
        class: mine && index === ui.handIndex ? 'picked' : '',
        'aria-pressed': index === ui.handIndex ? 'true' : 'false',
        onclick: () => {
          ui.handIndex = index;
          render();
        },
      })),
      ...picks.map((option) => tileButton(option.tile, game.you, { onclick: () => act({ type: 'pick', handIndex: option.handIndex }) })),
      ...marks.map((option) => h('button', { type: 'button', class: 'mark', onclick: () => act({ type: 'mark', missionId: option.missionId }) }, `Marker on ${option.title}`))),
    ui.aim ? h('p', { class: 'hint' }, 'Tap the same space again to place it.') : null,
    setAside(game),
    ui.error ? h('p', { class: 'error', role: 'alert' }, ui.error) : null,
  );
}

function missionCard(card, game, isPublic) {
  const { ground, svg } = missionArt(card);
  const first = card.claims?.some((claim) => claim.first);
  return h('li', { class: 'mission' },
    h('div', { class: 'mission-art', style: `background:${ground}` }, art(svg),
      h('span', { class: 'coins' }, isPublic
        ? [h('b', { class: first ? 'gone' : '', title: 'For the first clan' }, String(card.first)), h('b', { class: 'later', title: 'For everyone after' }, String(card.second))]
        : h('b', {}, String(card.points ?? card.first)))),
    h('strong', {}, card.title),
    h('p', {}, card.text),
    isPublic && (card.marker.length || card.claims.length) ? h('ul', { class: 'claims' },
      ...card.marker.map((seat) => h('li', { title: `${game.names[seat]}’s ×2 marker` }, token(seat), '×2')),
      ...card.claims.map((claim) => h('li', { title: `${game.names[claim.seat]} scored ${claim.points}` }, token(claim.seat), String(claim.points)))) : null);
}

function missionList(game) {
  const parts = [];
  const group = (title, cards, isPublic) => parts.push(h('h2', {}, title), h('ul', { class: 'missions' }, ...cards.map((card) => missionCard(card, game, isPublic))));
  const mine = game.missions?.[game.you];
  if (game.public?.length) group('Public missions', game.public, true);
  if (Array.isArray(mine) && mine.length) group(game.mapId === 'ireland' ? 'Private missions' : 'Your missions', mine, false);
  else if (typeof mine === 'number' && mine) parts.push(h('p', {}, `${mine} secret ${mine === 1 ? 'mission' : 'missions'}.`));
  else if (game.mapId === 'scotland' && game.you >= 0) parts.push(h('h2', {}, 'Your missions'), h('p', { class: 'note' }, 'Build beside a cathedral to draw your first secret mission.'));
  return parts;
}

function table() {
  const game = ui.game;
  return h('section', { class: 'table' },
    status(game),
    board(game),
    dock(game),
    h('aside', { class: 'info', id: 'info' },
      missionList(game),
      key(game),
      h('h2', {}, 'Log'),
      h('ol', { class: 'log', id: 'log' }, ...game.log.slice(-12).reverse().map((line) => h('li', {}, line.text))),
      chatBox()),
  );
}

/** A quiet picture of the country, before a game has started. */
function preview(mapId) {
  const bare = rawMap(mapId).map((space) => ({ ...space, bonus: '', tile: null, holder: null, visitors: [], secured: false }));
  const { svg, over } = boardArt(mapId, bare, { label: mapId === 'ireland' ? 'Map of Ireland' : 'Map of Scotland' });
  return art(svg + over, 'preview');
}

function render() {
  const held = document.activeElement?.id;
  const places = ['info', 'log'].map((id) => [id, document.getElementById(id)?.scrollTop ?? 0]);
  const [left, top] = [scroller.scrollLeft, scroller.scrollTop];
  document.body.classList.toggle('playing', Boolean(ui.room && ui.game));
  if (!ui.room) show(home());
  else if (!ui.game) show(lobby());
  else show(table());
  if (ui.game) {
    setZoom(ui.zoom);
    scroller.scrollTo(left, top);
  }
  for (const [id, place] of places) if (place) document.getElementById(id)?.scrollTo(0, place);
  if (held) document.getElementById(held)?.focus({ preventScroll: true });
}

setInterval(() => {
  const clock = document.querySelector('#clock');
  if (clock) clock.textContent = clockText();
}, 250);

await ensureGuest();
render();
connect();
