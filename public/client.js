const app = document.querySelector('#app');
const leaveBtn = document.querySelector('#leave');
const helpBtn = document.querySelector('#help');
const sheet = document.querySelector('#sheet');
const params = new URLSearchParams(location.search);
const SVG = 'http://www.w3.org/2000/svg';
const SIZE = 26;
const CLANS = ['#8f3d3a', '#2f5d50', '#3e4c68', '#a67c2d'];
const INK = ['#f6efe4', '#f6efe4', '#f4efe4', '#241c16'];
const GROUND = {
  blank: '#efe4d0',
  food: '#e4c56a',
  energy: '#b7c7d4',
  settlement: '#f7f1e6',
  castle: '#5c4636',
  cathedral: '#5f3f73',
  tower: '#6b6459',
};
/** Neighbour across each side of a hex, in the order hexCorners lists the corners. */
const SIDES = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
const BONUS = { second: '2nd', score3: '+3', thirteen: '13', double: 'x2', draw3: 'draw', mission: 'card' };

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
  return h('section', { class: 'home' },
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
  );
}

function chatBox() {
  const field = h('input', { name: 'chat', maxlength: '240', placeholder: 'Message the table', 'aria-label': 'Message' });
  return h('form', {
    class: 'chat',
    onsubmit: (event) => {
      event.preventDefault();
      const text = field.value.trim();
      if (!text) return;
      send({ t: 'chat', text });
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
  return h('section', { class: 'lobby' },
    h('p', { class: 'code' }, room.code),
    h('p', { class: 'note' }, 'Send this page’s address. Anyone with the link can take an empty seat.'),
    h('ul', { class: 'seats' }, ...room.seats.map((seat) => h('li', {},
      seat.name,
      seat.yours ? ' (you)' : '',
      seat.bot ? '' : seat.connected ? '' : ' (away)',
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
  );
}

function center(q, r) {
  return [SIZE * (Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r), SIZE * 1.5 * r];
}

function hexCorners(cx, cy) {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 180) * (60 * i - 30);
    return [(cx + SIZE * Math.cos(angle)).toFixed(1), (cy + SIZE * Math.sin(angle)).toFixed(1)];
  });
}

function shape(tag, attrs, text) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text != null) node.textContent = text;
  return node;
}

/** The outline round a settlement: every side that does not lead to a space of the same settlement. */
function outline(space, byId) {
  const corners = hexCorners(...center(space.q, space.r));
  return SIDES.flatMap(([dq, dr], side) => {
    if (byId.get(`${space.q + dq},${space.r + dr}`)?.settlement === space.settlement) return [];
    return [`M${corners[side].join(' ')}L${corners[(side + 1) % 6].join(' ')}`];
  }).join('');
}

/** Everything the missions ask about a space, for its tooltip and for screen readers. */
function spaceTitle(space, game) {
  const parts = [space.name || spaceLabel(space).replace(/^an? /, '')];
  if (space.settlement) parts.push(`settlement of ${space.settlementSize}`);
  if (space.port && !space.name) parts.push('port +1');
  if (space.offshore) parts.push(`${space.kind} space, +1`);
  if (space.coast) parts.push('coast');
  if (space.border) parts.push('English border');
  if (space.kind === 'castle') parts.push(space.holder == null ? 'nobody holds it' : `held by ${game.names[space.holder]}`);
  if (space.visitors.length) parts.push(`visited by ${space.visitors.map((seat) => game.names[seat]).join(', ')}`);
  if (space.tile) parts.push(`${tileLabel(space.tile)}, ${game.names[space.tile.player]}`);
  return parts.join(', ');
}

function markOf(space) {
  if (space.tile) {
    if (space.tile.kind === 'settlement') return String(space.tile.houses);
    return space.tile.kind === 'food' ? 'F' : 'E';
  }
  if (space.kind === 'food') return 'F';
  if (space.kind === 'energy') return 'E';
  if (space.kind === 'tower') return BONUS[space.bonus] || '';
  return '';
}

function board(game) {
  const spaces = game.spaces;
  const points = spaces.map((space) => center(space.q, space.r));
  const minX = Math.min(...points.map((p) => p[0])) - SIZE - 8;
  const minY = Math.min(...points.map((p) => p[1])) - SIZE - 8;
  const maxX = Math.max(...points.map((p) => p[0])) + SIZE + 8;
  const maxY = Math.max(...points.map((p) => p[1])) + SIZE + 8;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `${minX} ${minY} ${maxX - minX} ${maxY - minY}`);
  svg.setAttribute('width', String(Math.ceil(maxX - minX)));
  svg.setAttribute('height', String(Math.ceil(maxY - minY)));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', game.mapId === 'ireland' ? 'Ireland' : 'Scotland');
  const hand = myHand(game);
  const byId = new Map(spaces.map((space) => [space.id, space]));
  const over = [];
  const legal = new Map();
  if (game.you === game.turn && (game.phase === 'play' || game.phase === 'bonus')) {
    for (const option of game.options) {
      if (option.type === 'place' && (option.handIndex ?? 0) === ui.handIndex) legal.set(option.spaceId, option);
    }
  }
  for (const space of spaces) {
    const [cx, cy] = center(space.q, space.r);
    const poly = document.createElementNS(SVG, 'polygon');
    poly.setAttribute('points', hexCorners(cx, cy).join(' '));
    const fill = space.tile ? CLANS[space.tile.player] : (GROUND[space.kind] || GROUND.blank);
    poly.setAttribute('fill', fill);
    poly.setAttribute('stroke', space.secured ? '#1f6b45' : '#241c16');
    poly.setAttribute('stroke-width', space.secured ? '3' : '1.2');
    const title = document.createElementNS(SVG, 'title');
    title.textContent = spaceTitle(space, game);
    poly.append(title);
    svg.append(poly);
    const text = document.createElementNS(SVG, 'text');
    text.setAttribute('x', String(cx));
    text.setAttribute('y', String(cy + 4));
    text.setAttribute('text-anchor', 'middle');
    const dark = space.kind === 'castle' || space.kind === 'cathedral' || space.kind === 'tower';
    const ink = space.tile ? INK[space.tile.player] : dark ? '#f6efe4' : '#241c16';
    text.setAttribute('fill', ink);
    text.textContent = markOf(space);
    svg.append(text);
    if (space.holder != null && space.kind === 'castle') {
      const flag = document.createElementNS(SVG, 'circle');
      flag.setAttribute('cx', String(cx));
      flag.setAttribute('cy', String(cy - 10));
      flag.setAttribute('r', '4');
      flag.setAttribute('fill', CLANS[space.holder]);
      flag.setAttribute('stroke', '#f6efe4');
      svg.append(flag);
    }
    if (dark && space.name && space.name !== 'Round tower') {
      svg.append(shape('text', { x: cx, y: cy + (space.kind === 'tower' ? 14 : 6), class: 'site', fill: ink }, space.name.replace(/ (Castle|Cathedral)$/, '')));
    }
    space.visitors.forEach((seat, index) => {
      svg.append(shape('circle', { cx: cx + (index - (space.visitors.length - 1) / 2) * 9, cy: cy - 10, r: 3.5, fill: CLANS[seat], stroke: '#f6efe4' }));
    });
    if (space.port || space.offshore) svg.append(shape('text', { x: cx, y: cy - 11, class: 'extra', fill: ink }, '+1'));
    if (space.coast) svg.append(shape('circle', { cx: cx - 7, cy: cy + 15, r: 3, class: 'coast' }));
    if (space.border) svg.append(shape('rect', { x: cx + 4, y: cy + 12, width: 6, height: 6, class: 'border' }));
    if (space.settlement) over.push(shape('path', { d: outline(space, byId), class: 'group' }));
  }
  svg.append(...over);
  const hits = h('div', { class: 'hits' });
  for (const [id, option] of legal) {
    const space = spaces.find((item) => item.id === id);
    const [cx, cy] = center(space.q, space.r);
    hits.append(h('button', {
      type: 'button',
      class: 'hex-hit',
      style: `left:${cx - minX - SIZE}px;top:${cy - minY - SIZE}px;width:${SIZE * 2}px;height:${SIZE * 2}px`,
      'aria-label': `Place ${tileLabel(hand[ui.handIndex])} on ${spaceLabel(space)}`,
      onclick: () => act({ type: 'place', spaceId: option.spaceId, handIndex: option.handIndex ?? 0 }),
    }));
  }
  const wrap = h('div', { class: 'board-wrap' });
  wrap.style.width = `${Math.ceil(maxX - minX)}px`;
  wrap.style.height = `${Math.ceil(maxY - minY)}px`;
  wrap.append(svg, hits);
  return h('div', { class: 'board-side' }, h('div', { class: 'board-scroll' }, wrap), legend(game));
}

function legend(game) {
  const item = (mark, text) => h('li', {}, h('i', { class: `key ${mark}` }), text);
  return h('ul', { class: 'legend' },
    item('group', 'One settlement'),
    item('coast', 'Coast'),
    game.mapId === 'scotland' ? item('border', 'English border') : null,
    h('li', {}, h('b', {}, '+1 '), game.mapId === 'ireland' ? 'Offshore farm' : 'Port'),
    item('secured', 'Castle nobody can take'),
    game.mapId === 'scotland' ? h('li', {}, 'Dots on a cathedral: who has drawn there') : null,
  );
}

/** The tiles set aside at the start. Only their owner sees them. */
function setAside(game) {
  const tiles = game.reserve?.[game.you];
  if (game.over || !tiles || (Array.isArray(tiles) && !tiles.length)) return null;
  if (typeof tiles === 'number') return h('p', {}, `${tiles} ${tiles === 1 ? 'tile' : 'tiles'} set aside, face down.`);
  return h('div', { class: 'aside' },
    h('h2', {}, game.mapId === 'ireland' ? 'Set aside for second-tile towers' : 'Set aside, out of this game'),
    h('p', {}, tiles.map(tileLabel).join(' · ')),
    game.mapId === 'ireland' ? h('p', { class: 'note' }, 'Look now. They turn face down when you place your first tile.') : null);
}

function side(game) {
  const you = game.you;
  const hand = myHand(game);
  const mine = you === game.turn;
  const handButtons = hand.map((tile, index) => h('button', {
    type: 'button',
    disabled: !mine,
    class: index === ui.handIndex ? 'picked' : '',
    'aria-pressed': index === ui.handIndex ? 'true' : 'false',
    onclick: () => {
      ui.handIndex = index;
      render();
    },
  }, tileLabel(tile)));
  const marks = mine && game.phase === 'mark'
    ? game.options.filter((option) => option.type === 'mark').map((option) => h('button', {
      type: 'button',
      onclick: () => act({ type: 'mark', missionId: option.missionId }),
    }, `Marker on ${option.title}`))
    : [];
  const picks = mine && game.phase === 'pick'
    ? game.options.filter((option) => option.type === 'pick').map((option) => h('button', {
      type: 'button',
      onclick: () => act({ type: 'pick', handIndex: option.handIndex }),
    }, tileLabel(option.tile)))
    : [];
  const winners = game.over
    ? h('p', { class: 'result' }, game.winners.length > 1
      ? `${game.winners.map((seat) => game.names[seat]).join(' and ')} share the win.`
      : `${game.names[game.winners[0]]} wins.`)
    : null;
  return h('aside', { class: 'side' },
    h('p', { id: 'clock', class: 'clock' }, clockText()),
    winners,
    h('ol', { class: 'scores' }, ...game.names.map((name, seat) => h('li', {},
      h('i', { style: `background:${CLANS[seat]}` }),
      h('span', {}, name),
      h('b', {}, String(game.scores[seat])),
      h('small', {}, `${game.supply[seat]} in supply`),
    ))),
    (mine || hand.length) && !game.over ? h('div', { class: 'hand' },
      h('h2', {}, !mine ? 'Your next turn' : game.phase === 'bonus' ? 'Second tile' : 'Your tile'),
      ...handButtons,
      ...marks,
      ...picks,
    ) : null,
    setAside(game),
    game.you < 0 && !game.over ? h('p', {}, 'You are watching.') : null,
    missionList(game),
    h('h2', {}, 'Log'),
    h('ol', { class: 'log' }, ...game.log.slice(-12).map((line) => h('li', {}, line.text))),
    ui.you?.host && game.over ? h('button', { type: 'button', class: 'primary', onclick: () => send({ t: 'rematch' }) }, 'Play again') : null,
    ui.error ? h('p', { class: 'error', role: 'alert' }, ui.error) : null,
    chatBox(),
  );
}

function missionList(game) {
  const parts = [];
  if (game.public?.length) {
    parts.push(h('h2', {}, 'Public missions'));
    parts.push(h('ul', { class: 'missions' }, ...game.public.map((card) => h('li', {},
      h('strong', {}, card.title),
      ` ${card.first}/${card.second} · ${card.text}`,
      card.marker.length ? ` · marker ${card.marker.map((seat) => game.names[seat]).join(', ')}` : '',
      card.claims.length ? h('small', {}, card.claims.map((claim) => `${game.names[claim.seat]} ${claim.points}`).join(', ')) : null,
    ))));
  }
  const mine = game.missions?.[game.you];
  if (Array.isArray(mine) && mine.length) {
    parts.push(h('h2', {}, game.mapId === 'ireland' ? 'Private missions' : 'Your missions'));
    parts.push(h('ul', { class: 'missions' }, ...mine.map((card) => h('li', {}, h('strong', {}, card.title), ` ${card.text}`))));
  } else if (typeof mine === 'number' && mine) {
    parts.push(h('p', {}, `${mine} secret ${mine === 1 ? 'mission' : 'missions'}.`));
  }
  return parts;
}

function table() {
  const game = ui.game;
  const who = game.over ? 'The game is over.' : `${game.names[game.turn]} to play.`;
  return h('section', { class: 'table' },
    h('p', { class: 'turn' }, who),
    board(game),
    side(game),
  );
}

function render() {
  if (!ui.room) show(home());
  else if (!ui.game) show(lobby());
  else show(table());
  const clock = document.querySelector('#clock');
  if (clock) clock.textContent = clockText();
}

setInterval(() => {
  const clock = document.querySelector('#clock');
  if (clock) clock.textContent = clockText();
}, 250);

await ensureGuest();
render();
connect();
