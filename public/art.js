/** Every picture in the game, drawn here as SVG. Hexes are pointy-top and centred on 0,0. */
import { englandCells, rawMap } from '../shared/board.js';

export const SIZE = 26;
const HALF = (Math.sqrt(3) / 2) * SIZE;
const EDGE = '#1b2a30';

/** Each clan has a shape as well as a colour, and the four differ in brightness. */
export const CLANS = [
  { fill: '#c0304a', side: '#7d1a2d', ink: '#fff8ee', shape: 'disc' },
  { fill: '#2a63b5', side: '#173c74', ink: '#fff8ee', shape: 'square' },
  { fill: '#fbf8ef', side: '#b9b29d', ink: '#1b2a30', shape: 'diamond' },
  { fill: '#33244a', side: '#170e26', ink: '#fff8ee', shape: 'shield' },
];

const SHAPES = {
  disc: '<circle r="18"/>',
  square: '<rect x="-16" y="-16" width="32" height="32" rx="4"/>',
  diamond: '<path d="M0-21.5L20.5 0L0 21.5L-20.5 0Z"/>',
  shield: '<path d="M-16.5-16.5H16.5V1C16.5 11 7 17 0 20.5C-7 17-16.5 11-16.5 1Z"/>',
};

const GROUND = {
  blank: '#86a95f',
  food: '#dcbb55',
  energy: '#94a7ae',
  settlement: '#e2d6bd',
  castle: '#a39c8c',
  cathedral: '#b49abf',
  tower: '#c3b893',
};

/** Neighbour across each side, in the order the corners are listed. */
const SIDES = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
const CORNERS = Array.from({ length: 6 }, (_, i) => {
  const angle = (Math.PI / 180) * (60 * i - 30);
  return [SIZE * Math.cos(angle), SIZE * Math.sin(angle)];
});

export const TOWER_TEXT = {
  second: 'place a second tile',
  score3: 'score 3',
  thirteen: 'score 13 once you have built beside all three',
  double: 'place your ×2 marker on a public mission',
  draw3: 'draw 3 tiles next, keep 1',
  mission: 'draw a private mission',
};

export function center(q, r) {
  return [SIZE * (Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r), SIZE * 1.5 * r];
}

const at = (x, y, body, cls = '') => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"${cls ? ` class="${cls}"` : ''}>${body}</g>`;
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hexPath = (x = 0, y = 0) => `M${CORNERS.map(([a, b]) => `${(x + a).toFixed(1)} ${(y + b).toFixed(1)}`).join('L')}Z`;

/* Symbols. They use currentColor, so the same drawing works on the ground and on a tile. */
const leaf = (y, turn) => `<path transform="translate(0 ${y}) rotate(${turn})" d="M0 0C-3.6-2.6-3.4-6.6 0-9.4C3.4-6.6 3.6-2.6 0 0Z"/>`;
const WHEAT = `<g fill="currentColor"><path d="M-.9-4H.9V12H-.9Z"/>${leaf(-4, 0)}${leaf(1, -48)}${leaf(1, 48)}${leaf(7, -52)}${leaf(7, 52)}</g>`;
const blade = (turn) => `<path transform="rotate(${turn} 0 -3)" d="M-1.1-3.6C-2.4-8-1.4-12 .3-14.4C1.4-11 1.7-7 1.1-3.6Z"/>`;
const TURBINE = `<g fill="currentColor"><path d="M-.8-3H.8L1.7 13H-1.7Z"/>${blade(8)}${blade(128)}${blade(248)}<circle cy="-3" r="2"/></g>`;
const house = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="M-5.4-.4L0-5.6L5.4-.4H4V5H1.3V1.6H-1.3V5H-4V-.4Z"/>`;
const HOUSES = {
  1: house(0, 0.8, 1.9),
  2: house(-5.6, 0.4, 1.06) + house(5.6, 0.4, 1.06),
  3: house(0, -5.4, 1) + house(-5.7, 5.6, 1) + house(5.7, 5.6, 1),
  4: house(-5.3, -5, 0.92) + house(5.3, -5, 0.92) + house(-5.3, 5.8, 0.92) + house(5.3, 5.8, 0.92),
};

function symbol(tile) {
  if (tile.kind === 'food') return WHEAT;
  if (tile.kind === 'energy') return TURBINE;
  return `<g fill="currentColor">${HOUSES[tile.houses] ?? HOUSES[1]}</g>`;
}

/** One clan's playing piece. */
export function tileArt(tile, seat) {
  const clan = CLANS[seat] ?? CLANS[0];
  const form = SHAPES[clan.shape];
  return `<g transform="translate(0 3)" fill="${clan.side}" stroke="${EDGE}" stroke-width="1.4" stroke-linejoin="round">${form}</g>`
    + `<g fill="${clan.fill}" stroke="${EDGE}" stroke-width="1.4" stroke-linejoin="round">${form}</g>`
    + `<g style="color:${clan.ink}">${symbol(tile)}</g>`;
}

/** The clan's shape and colour, small. */
export function tokenArt(seat, scale = 0.24) {
  const clan = CLANS[seat] ?? CLANS[0];
  return `<g transform="scale(${scale})" fill="${clan.fill}" stroke="${clan.shape === 'diamond' ? EDGE : '#fff8ee'}" stroke-width="${(1.2 / scale).toFixed(1)}" stroke-linejoin="round">${SHAPES[clan.shape]}</g>`;
}

/* Ground details. The variant only stops neighbouring spaces from looking stamped. */
const tuft = (x, y) => `<path d="M${x - 2.6} ${y}Q${x - 2} ${y - 3} ${x - 3.4} ${y - 4.6}M${x} ${y}V${y - 5.6}M${x + 2.6} ${y}Q${x + 2} ${y - 3} ${x + 3.4} ${y - 4.6}"/>`;
const TUFTS = [[[-9, -4], [7, 9]], [[8, -8], [-7, 11]], [[-11, 7], [4, -9]], [[10, 3], [-6, -10]]];
const DETAIL = {
  blank: (v) => `<path d="M-19 ${4 + v}Q-6 ${-3 - v} 5 ${3 + v}T20 ${1 - v}V11L0 23L-19 12Z" fill="#7a9e54"/><g fill="none" stroke="#5b7f3d" stroke-width="1.3" stroke-linecap="round">${TUFTS[v].map(([x, y]) => tuft(x, y)).join('')}</g>`,
  food: () => `<g fill="none" stroke="#c39c39" stroke-width="1.7"><path d="M-20-9Q0-17 20-9M-21-1Q0-9 21-1M-21 7Q0-1 21 7M-17 14Q0 7 17 14"/></g><g style="color:#7d5a14" transform="translate(0 -.5) scale(.92)">${WHEAT}</g>`,
  energy: (v) => `<path d="M-21 11L-${10 + v}-7L-3 3L${5 + v}-11L21 10V12L0 24L-21 12Z" fill="#7b9099"/><path d="M${5 + v}-11L${1 + v}-4L${5 + v}-6L${9 + v}-4Z" fill="#eef4f4"/><g style="color:#22424f" transform="translate(0 1) scale(.92)">${TURBINE}</g>`,
  settlement: (v) => `<g fill="none" stroke="#c4b391" stroke-width="2.2"><path d="${v % 2 ? 'M-22 5L22-6M-4-24L6 23' : 'M-22-6L22 5M6-24L-4 23'}"/></g><g fill="#cdbd9d" stroke="#ab9870" stroke-width=".9" stroke-dasharray="2 1.4"><path d="M-14-13H-6V-6H-14ZM8-14H15V-7H8ZM-15 9H-7V15H-15ZM7 8H14V15H7Z"/></g>`,
  castle: () => '<path d="M-19 9L-13-2L-4 1L4-4L13-1L19 9L10 16L0 20L-10 16Z" fill="#8b8475"/>',
  cathedral: () => '<g fill="#8f6f9d"><circle cx="-14" cy="6" r="2"/><circle cx="14" cy="8" r="2"/><circle cx="-10" cy="-14" r="1.7"/><circle cx="12" cy="-13" r="1.7"/></g>',
  tower: () => '<path d="M-19 9Q-6 1 6 6T19 8V11L0 22L-19 11Z" fill="#ab9f78"/>',
};

function castle(space) {
  const clan = CLANS[space.holder];
  const wall = clan?.fill ?? '#6d665b';
  const line = clan?.shape === 'diamond' ? EDGE : clan?.ink ?? '#d8d0bf';
  const body = `<g stroke="${EDGE}" stroke-width="1.2" stroke-linejoin="round" fill="${wall}">`
    + '<path d="M-8 8V-7H-5.4V-4.4H-2V-7H2V-4.4H5.4V-7H8V8Z"/>'
    + '<path d="M-15 9V-10H-12.6V-7.6H-10.4V-10H-8V-7.6H-6.4V9ZM15 9V-10H12.6V-7.6H10.4V-10H8V-7.6H6.4V9Z"/></g>'
    + `<path d="M-2.8 8V4A2.8 2.8 0 0 1 2.8 4V8ZM-11.7-3H-9.7V1H-11.7ZM9.7-3H11.7V1H9.7Z" fill="${line}"/>`;
  const flag = clan ? `<path d="M0-7V-19" stroke="${EDGE}" stroke-width="1.3"/>${at(0, -17, tokenArt(space.holder, 0.27))}` : '';
  const lock = space.secured
    ? `<g transform="translate(15 -14)"><path d="M-2.2-2V-4A2.2 2.2 0 0 1 2.2-4V-2" fill="none" stroke="#fff8ee" stroke-width="1.5"/><rect x="-3.6" y="-2" width="7.2" height="6" rx="1" fill="#fff8ee" stroke="${EDGE}"/></g>`
    : '';
  return body + flag + lock;
}

const CATHEDRAL = `<g stroke="${EDGE}" stroke-width="1.2" stroke-linejoin="round"><path d="M-10 9V-1L0-6L10-1V9Z" fill="#f1e8f2"/><path d="M-3.6-3V-10L0-21L3.6-10V-3Z" fill="#5d3b6e"/></g><circle cy="1" r="2.1" fill="#5d3b6e"/><path d="M-2 9V6.6A2 2 0 0 1 2 6.6V9ZM-7.6 7V3.6A1.2 1.2 0 0 1-5.2 3.6V7ZM5.2 7V3.6A1.2 1.2 0 0 1 7.6 3.6V7Z" fill="#5d3b6e"/>`;

const TOWER = `<g stroke="${EDGE}" stroke-width="1.2" stroke-linejoin="round"><path d="M-3.6 13L-2.6-9H2.6L3.6 13Z" fill="#efe6cf"/><path d="M-3.8-9L0-18L3.8-9Z" fill="#6a5838"/></g><path d="M-.9-5H.9V-1H-.9ZM-.9 4H.9V8H-.9Z" fill="#6a5838"/>`;

/** What a round tower gives, as a round plate. */
function plate(bonus) {
  const text = (value, size = 11) => `<text y="${size * 0.35}" font-size="${size}" class="plate-text">${value}</text>`;
  const card = (x, turn) => `<rect x="${x - 3}" y="-5" width="6" height="8.4" rx="1" transform="rotate(${turn})" fill="#2a7389" stroke="#fff8ee" stroke-width=".8"/>`;
  const inside = {
    score3: text('+3'),
    thirteen: text('13'),
    double: text('×2'),
    second: `<path d="${hexPath().replace(/-?[\d.]+/g, (n) => (n * 0.25).toFixed(1))}" fill="#2a7389"/><path d="M-3 0H3M0-3V3" stroke="#fff8ee" stroke-width="1.7"/>`,
    draw3: card(-3.4, -14) + card(3.4, 14) + card(0, 0),
    mission: '<rect x="-4.4" y="-6" width="8.8" height="12" rx="1.2" fill="#2a7389"/><path d="M0-3.6L1.1-1.2L3.6-.9L1.8.9L2.2 3.4L0 2.2L-2.2 3.4L-1.8.9L-3.6-.9L-1.1-1.2Z" fill="#fff8ee"/>',
  }[bonus];
  return inside ? `<circle r="9.6" fill="#fff8ee" stroke="${EDGE}" stroke-width="1.2"/>${inside}` : '';
}

/** A one-off picture for buttons, cards and the key. */
export function picture(body, box = 52) {
  return `<svg viewBox="${-box / 2} ${-box / 2} ${box} ${box}" aria-hidden="true">${body}</svg>`;
}

const ICONS = {
  castle: castle({ holder: null }),
  cathedral: CATHEDRAL,
  tower: TOWER,
  food: `<g style="color:#7d5a14">${WHEAT}</g>`,
  energy: `<g style="color:#22424f">${TURBINE}</g>`,
  town: (n) => `<g style="color:#5a4632"><g fill="currentColor">${HOUSES[n]}</g></g>`,
  coast: '<g fill="none" stroke-width="2.6" stroke-linecap="round"><path d="M-16-8Q-10-15-3-9T15-10" stroke="#5b7f3d" stroke-width="5"/><path d="M-15 1Q-11-3-7 1T1 1T9 1T15 0M-15 9Q-11 5-7 9T1 9T9 9T15 8" stroke="#1d5f74"/></g>',
  port: '<g fill="none" stroke="#1d5f74" stroke-width="2.6" stroke-linecap="round"><circle cy="-11" r="3"/><path d="M0-8V13M-6-3H6M-12 4Q-10 13 0 13Q10 13 12 4"/></g>',
  border: `<g fill="none" stroke-width="5"><path d="M-15 9L-5 2V-7L6-13L15-8" stroke="#fff8ee"/><path d="M-15 9L-5 2V-7L6-13L15-8" stroke="#c0304a" stroke-dasharray="5 4"/></g>`,
  star: '<path d="M0-14L4.2-5L14-3.8L6.8 3L8.7 13L0 8L-8.7 13L-6.8 3L-14-3.8L-4.2-5Z" fill="#5d3b6e"/>',
};

/** The picture and ground colour for a mission card. */
export function missionArt(card) {
  const kind = card.kind;
  const site = card.site ?? (kind === 'most-castles' ? 'castle' : kind === 'most-cathedrals' ? 'cathedral' : kind === 'adjacent' ? (/Cathedral$/.test(card.title) ? 'cathedral' : 'castle') : '');
  const size = card.size ?? { 'small-own': 1, 'medium-own': 2, 'medium-presence': 2, 'large-presence': 3 }[kind];
  const [body, ground] = site ? [ICONS[site], GROUND[site]]
    : card.farm ? [ICONS[card.farm], GROUND[card.farm]]
      : size ? [ICONS.town(size), GROUND.settlement]
        : kind === 'longest-coast' || kind === 'coast-run' ? [ICONS.coast, '#8fc3c9']
          : kind === 'most-ports' || kind === 'offshore' ? [ICONS.port, '#8fc3c9']
            : kind === 'border' ? [ICONS.border, GROUND.blank]
              : [ICONS.star, GROUND.cathedral];
  return { ground, svg: picture(body, 46) };
}

/** The board as SVG text, with the box it is drawn in: the whole country, or the `focus` spaces close up. `spaces` come from the table or, for a preview, from the map file. */
export function boardArt(mapId, spaces, { label = '', titleOf = () => '', fx = {}, focus = null, marks = [] } = {}) {
  const live = new Map(spaces.map((s) => [s.id, s]));
  const raw = rawMap(mapId);
  const england = englandCells(mapId);
  const south = new Set(england.map(([q, r]) => `${q},${r}`));
  const land = new Set(raw.map((s) => s.id));
  const points = [...raw.map((s) => center(s.q, s.r)), ...england.map(([q, r]) => center(q, r))];
  const pad = SIZE + 13;
  const inView = focus ? raw.filter((s) => focus.includes(s.id)).map((s) => center(s.q, s.r)) : points;
  const xs = inView.map((p) => p[0]);
  const ys = inView.map((p) => p[1]);
  const box = { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad };
  box.w = Math.max(...xs) + pad - box.x;
  box.h = Math.max(...ys) + pad - box.y;

  const shore = points.map(([x, y]) => hexPath(x, y)).join('');
  const out = [
    `<path d="${shore}" class="shoal far"/><path d="${shore}" class="shoal near"/><path d="${shore}" class="sand"/>`,
    `<path d="${england.map(([q, r]) => hexPath(...center(q, r))).join('')}" class="england"/>`,
  ];
  if (england.length) {
    const [x, y] = center(...england[3]);
    out.push(`<text x="${x.toFixed(1)}" y="${(y + 3).toFixed(1)}" class="england-name">England</text>`);
  }
  const walls = [];
  const border = [];
  const upper = [];
  const names = [];
  for (const cell of raw) {
    const [x, y] = center(cell.q, cell.r);
    const space = live.get(cell.id);
    if (!space) {
      out.push(at(x, y, `<path d="${hexPath()}" class="covered"/><path d="M-9-9L9 9M9-9L-9 9" class="covered-mark"/><title>Closed with 2 players</title>`));
      continue;
    }
    const v = Math.abs(cell.q * 7 + cell.r * 13) % 4;
    out.push(at(x, y, `<path d="${hexPath()}" fill="${GROUND[cell.kind]}" class="ground"/>${DETAIL[cell.kind](v)}<path d="${hexPath()}" class="touch"><title>${esc(titleOf(space))}</title></path>`));
    SIDES.forEach(([dq, dr], side) => {
      const id = `${cell.q + dq},${cell.r + dr}`;
      const [a, b] = [CORNERS[side], CORNERS[(side + 1) % 6]];
      const line = `M${(x + a[0]).toFixed(1)} ${(y + a[1]).toFixed(1)}L${(x + b[0]).toFixed(1)} ${(y + b[1]).toFixed(1)}`;
      if (cell.settlement && live.get(id)?.settlement !== cell.settlement) walls.push(line);
      if (cell.border && south.has(id)) border.push(line);
    });

    if (cell.kind === 'castle') upper.push(at(x, y - 1, fx.wrap ? fx.wrap('castle', cell.id, castle(space)) : castle(space)));
    if (cell.kind === 'cathedral') {
      const spots = [[-15, -8], [15, -8], [-15, 2], [15, 2]];
      upper.push(at(x, y - 1, CATHEDRAL + space.visitors.map((seat, i) => at(...spots[i], tokenArt(seat, 0.25))).join('')));
    }
    if (cell.kind === 'tower') upper.push(at(x, y, at(space.bonus ? -10 : 0, 0, TOWER) + at(8, 1, plate(space.bonus))));
    if (space.tile) {
      const art = tileArt(space.tile, space.tile.player) + (fx.last === cell.id ? '<circle r="22.5" class="last"/>' : '');
      upper.push(at(x, y - 1, fx.wrap ? fx.wrap('tile', cell.id, art) : art));
    }
    if (cell.port || cell.offshore) {
      const [q, r] = (cell.sea.find((id) => !land.has(id)) ?? '0,0').split(',').map(Number);
      const [sx, sy] = center(q, r);
      const [dx, dy] = [(sx - x) / (2 * HALF), (sy - y) / (2 * HALF)];
      upper.push(at(x + dx * 27, y + dy * 27, `<circle r="7.4" fill="#fff8ee" stroke="${EDGE}" stroke-width="1.2"/><text y="3.3" font-size="9.5" class="plate-text">+1</text>`));
    }
    if (cell.name && cell.name !== 'Round tower') {
      names.push(`<text x="${x.toFixed(1)}" y="${(y + 18.5).toFixed(1)}" class="site">${esc(cell.name.replace(/ (Castle|Cathedral)$/, ''))}</text>`);
    }
  }
  out.push(`<path d="${walls.join('')}" class="wall"/><path d="${walls.join('')}" class="wall-top"/>`);
  if (border.length) out.push(`<path d="${border.join('')}" class="border-base"/><path d="${border.join('')}" class="border-dash"/>`);
  out.push(...upper);
  for (const { id, text, strong } of marks) {
    const [x, y] = center(...id.split(',').map(Number));
    names.push(at(x + (strong ? 13 : 0), y - (strong ? 15 : 0), `<circle r="${strong ? 8 : 10}" class="letter${strong ? ' strong' : ''}"/><text y="4" font-size="${strong ? 11 : 13}" class="plate-text">${esc(text)}</text>`));
  }
  const view = `viewBox="${box.x.toFixed(1)} ${box.y.toFixed(1)} ${box.w.toFixed(1)} ${box.h.toFixed(1)}"`;
  // Names lie over the buttons on the board, so a highlighted space never cuts into one.
  const over = `<svg class="over" ${view} aria-hidden="true">${names.join('')}${fx.over ?? ''}</svg>`;
  return { box, over, svg: `<svg ${view} role="img" aria-label="${esc(label)}">${out.join('')}</svg>` };
}

/** Pictures for the map key. */
export function keyArt(mapId) {
  const plateOf = (bonus) => picture(plate(bonus), 24);
  const rows = [
    [picture(`<path d="${hexPath()}" fill="${GROUND.food}"/>${DETAIL.food(0)}`), 'Food space'],
    [picture(`<path d="${hexPath()}" fill="${GROUND.energy}"/>${DETAIL.energy(0)}`), 'Energy space'],
    [picture(`<path d="${hexPath()}" fill="${GROUND.blank}"/>${DETAIL.blank(0)}`), 'Blank, either farm'],
    [picture(`<path d="${hexPath()}" fill="${GROUND.settlement}" stroke="#4b3826" stroke-width="4"/>${DETAIL.settlement(0)}`), 'Settlement, walls show its size'],
    [picture(at(0, 2, castle({ holder: 0, secured: true })), 44), 'Castle with a lock, nobody can take it now'],
    [picture(`<circle r="7.4" fill="#fff8ee" stroke="${EDGE}"/><text y="3.3" font-size="9.5" class="plate-text">+1</text>`, 24), mapId === 'ireland' ? 'Offshore farm, 1 extra point' : 'Port, 1 extra point'],
  ];
  if (mapId === 'scotland') {
    rows.push([picture(CATHEDRAL + at(-15, -8, tokenArt(0, 0.25)) + at(15, -8, tokenArt(1, 0.25)), 44), 'Cathedral, with the clans who have visited']);
    rows.push([picture(ICONS.border, 40), 'English border']);
  } else {
    for (const [bonus, text] of Object.entries(TOWER_TEXT)) rows.push([plateOf(bonus), `Tower: ${text}`]);
  }
  return rows;
}
