import { keyOf, neighborsOf } from './hex.js';

/**
 * The Scotland and Ireland maps, transcribed from the board pictures on pages 2 and 6 of the
 * rulebook. The two-player covers come from the diagrams on the same pages. Ports, offshore farms,
 * coast and border match the small maps printed on the mission cards.
 *
 * Each string is a row of hexes, north to south. Even rows sit half a hex to the right.
 *   .  water or England     f  food     e  energy     b  blank (either farm)
 *   C  castle   K  cathedral   T  round tower   Sx  settlement, one letter for each settlement
 *   *  covered with 2 players     +  port (Scotland) or offshore farm (Ireland)
 */
const SCOTLAND = [
  'Sa* Sa*+ . e* Sb* C* b*',
  'e* C* . C* e* e* b* Sc+',
  'e* . Sd* Sd* e Sf',
  '. . e e e C',
  'Sg+ e C f b . Sh K f f',
  'Sg b e f K Si C Sh f Sj K',
  'C e b f Si Si b f C Sj',
  '. Sk+ e C f b e Sl f Sj+',
  '. e e e f C e b* f*',
  '. C Sm K f b Sn e* C*',
  'f f Sm f e K e So* So*',
  '. . f C e e C e',
  'f* f* f e Sp e e Sq+ Sq f',
  'f* C* Sr* b K Sp e K Sq C f',
  '. Sr*+ . b Sp e C b f f',
  '. . . . C b e e f f',
  '. . . f f b K b C',
  '. . . f* Ss* f C St St',
  '. . f* C* Ss*+ b',
];

const IRELAND = [
  '. . . . b C Sa b C b',
  '. . . . e+ e Sa T b Sb b+',
  '. . . e e e* e* b* b T Sc',
  '. . . b C b b* Sd* f C Sc',
  '. . . . b b f f f b Sc',
  '. b+ b T Se b T f* b* b T',
  'b b b e e e e b* Sf Sf',
  '. T Sg f f f* b* b T b+',
  'b* f f T Sh* b* Si* b Sj Sj',
  '. b*+ Sk C b e e b b C Sj',
  '. . Sk b e Sl b Sm b Sj',
  '. . b T b C Sl b T b',
  '. b Sn b b b b C b So*',
  '. T Sn C Sp* T Sq Sq b b*+',
  'Sr f f Sp* b C b T Ss',
  '. C f b b b St* St* b*+',
  'b b b C Su b+',
  '. b T Su Su',
  'b+ b b* b*+',
];

/** Row and column of the land south and east of the border. It is not sea, so it makes no coast. */
const ENGLAND = [[13, 11], [14, 10], [15, 10], [16, 9], [17, 9], [18, 7], [18, 8]];

/** Names in reading order, checked against overhead photos of the printed boards. */
const SCOTLAND_CASTLES = [
  'Thurso', 'Stornoway', 'Ardvreck', 'Dornoch', 'Eilean Donan', 'Inverness', 'Armadale',
  'Aberdeen', 'Invergarry', 'Blair', 'Duart', 'Glamis', 'Inveraray', 'Stirling',
  'Kilberry', 'Edinburgh', 'Neidpath', 'Culzean', 'Hermitage', 'Caerlaverock', 'Kirkcudbright',
].map((name) => `${name} Castle`);

const SCOTLAND_CATHEDRALS = [
  'Elgin', 'Inverness', 'Aberdeen', 'Oban', 'Perth', 'Glasgow', 'Edinburgh', 'Dumfries',
].map((name) => `${name} Cathedral`);

const IRELAND_CASTLES = [
  'Doe', 'Dunluce', 'Donegal', 'Belfast', 'Dunguaire', 'Dublin',
  'Birr', 'Kilkenny', 'Bunratty', 'Cahir', 'Ross', 'Blarney',
].map((name) => `${name} Castle`);

/** The board names no tower but the Hill of Tara, the seventh in reading order. */
const IRELAND_TOWERS = Array.from({ length: 14 }, (_, i) => (i === 6 ? 'Hill of Tara' : 'Round tower'));

const TIEBREAK = { 'Edinburgh Castle': 1, 'Stirling Castle': 2, 'Blarney Castle': 1, 'Hill of Tara': 2 };
const KINDS = { f: 'food', e: 'energy', b: 'blank', C: 'castle', K: 'cathedral', T: 'tower', S: 'settlement' };

function hexAt(row, column) {
  return [column + 1 - Math.ceil(row / 2), row];
}

/** `sea` lists the sea positions a space touches. It is fixed before the 2-player covers come off, so those still count as land. */
function build(rows, names, england, bonus) {
  const queues = Object.fromEntries(Object.entries(names).map(([kind, list]) => [kind, [...list]]));
  const spaces = [];
  rows.forEach((line, row) => line.split(' ').forEach((token, column) => {
    if (token === '.') return;
    const [q, r] = hexAt(row, column);
    const kind = KINDS[token[0]];
    const name = queues[kind]?.shift() ?? '';
    spaces.push({
      id: keyOf(q, r),
      q,
      r,
      kind,
      name,
      settlement: kind === 'settlement' ? token[1] : '',
      settlementSize: 0,
      port: false,
      offshore: false,
      coast: false,
      sea: [],
      border: false,
      cover: token.includes('*'),
      tiebreak: TIEBREAK[name] ?? 0,
      ...(token.includes('+') ? { [bonus]: true } : {}),
    });
  }));
  const land = new Set(spaces.map((s) => s.id));
  const south = new Set(england.map(([row, column]) => keyOf(...hexAt(row, column))));
  for (const cell of spaces) {
    if (cell.settlement) cell.settlementSize = spaces.filter((s) => s.settlement === cell.settlement).length;
    if (!placeableKind(cell.kind)) continue;
    const outside = neighborsOf(cell.q, cell.r).map(([q, r]) => keyOf(q, r)).filter((id) => !land.has(id));
    cell.border = outside.some((id) => south.has(id));
    cell.sea = outside.filter((id) => !south.has(id));
    cell.coast = cell.sea.length > 0;
  }
  return spaces;
}

function placeableKind(kind) {
  return kind === 'food' || kind === 'energy' || kind === 'blank' || kind === 'settlement';
}

function index(spaces) {
  const byId = Object.fromEntries(spaces.map((s) => [s.id, s]));
  const neighbors = {};
  for (const cell of spaces) {
    neighbors[cell.id] = neighborsOf(cell.q, cell.r).map(([q, r]) => keyOf(q, r)).filter((id) => byId[id]);
  }
  const settlements = {};
  for (const cell of spaces) {
    if (!cell.settlement) continue;
    settlements[cell.settlement] ??= { id: cell.settlement, size: cell.settlementSize, spaces: [] };
    settlements[cell.settlement].spaces.push(cell.id);
  }
  return { spaces, byId, neighbors, settlements };
}

let built;

function maps() {
  built ??= {
    scotland: build(SCOTLAND, { castle: SCOTLAND_CASTLES, cathedral: SCOTLAND_CATHEDRALS }, ENGLAND, 'port'),
    ireland: build(IRELAND, { castle: IRELAND_CASTLES, tower: IRELAND_TOWERS }, [], 'offshore'),
  };
  return built;
}

export function getMap(mapId, playerCount) {
  const source = maps()[mapId];
  if (!source) throw new Error(`Unknown map ${mapId}`);
  return loadMap(source, mapId, playerCount);
}

export function rawMap(mapId) {
  return maps()[mapId];
}

/** The hexes just over the English border. Nobody builds there; the client draws them as land. */
export function englandCells(mapId) {
  return mapId === 'scotland' ? ENGLAND.map(([row, column]) => hexAt(row, column)) : [];
}

/** What the rulebook and the cards fix about each map: [full board, 2 players]. */
const PUBLISHED = {
  scotland: { castle: [21, 15], cathedral: [8, 8], tower: [0, 0], covered: 32, sizes: { 1: [6, 5], 2: [9, 4], 3: [4, 4], 4: [0, 0] }, port: 8, offshore: 0, border: 5 },
  ireland: { castle: [12, 12], cathedral: [0, 0], tower: [14, 14], covered: 24, sizes: { 1: [10, 6], 2: [8, 6], 3: [2, 2], 4: [1, 1] }, port: 0, offshore: 10, border: 0 },
};

/** Throws if a map breaks a published count, or has a site that nobody could build beside. */
export function auditMap(mapId) {
  const want = PUBLISHED[mapId];
  const full = getMap(mapId, 4);
  const count = (map, pred) => map.spaces.filter(pred).length;
  const problems = [];
  const check = (ok, message) => { if (!ok) problems.push(message); };
  [full, getMap(mapId, 2)].forEach((map, index) => {
    const at = index ? ' at 2 players' : '';
    for (const kind of ['castle', 'cathedral', 'tower']) {
      check(count(map, (s) => s.kind === kind) === want[kind][index], `${kind} count${at}`);
    }
    for (const [size, counts] of Object.entries(want.sizes)) {
      const found = Object.values(map.settlements).filter((s) => s.size === Number(size)).length;
      check(found === counts[index], `settlements of ${size}${at}`);
    }
    for (const group of Object.values(map.settlements)) {
      check(group.spaces.length === group.size, `settlement ${group.id} size${at}`);
      check(connected(group.spaces, map.neighbors) === 1, `settlement ${group.id} in one piece${at}`);
    }
    for (const cell of map.spaces) {
      const near = map.neighbors[cell.id].map((id) => map.byId[id]);
      if (placeableKind(cell.kind)) {
        check(near.filter((s) => s.kind === 'castle').length <= 1, `${cell.id} touches two castles${at}`);
      } else check(near.some((s) => placeableKind(s.kind)), `${cell.name} ${cell.id} cannot be reached${at}`);
    }
  });
  check(count(full, (s) => s.cover) === want.covered, 'covered spaces');
  for (const flag of ['port', 'offshore', 'border']) check(count(full, (s) => s[flag]) === want[flag], `${flag} spaces`);
  if (problems.length) throw new Error(`${mapId}: ${problems.join('; ')}`);
  return { spaces: full.spaces.length, placeable: count(full, (s) => placeableKind(s.kind)) };
}

function connected(ids, neighbors) {
  const set = new Set(ids);
  const seen = new Set();
  let parts = 0;
  for (const id of ids) {
    if (seen.has(id)) continue;
    parts += 1;
    const queue = [id];
    seen.add(id);
    while (queue.length) {
      const cur = queue.pop();
      for (const nb of neighbors[cur] ?? []) {
        if (!set.has(nb) || seen.has(nb)) continue;
        seen.add(nb);
        queue.push(nb);
      }
    }
  }
  return parts;
}

export function loadMap(spaces, id = 'custom', playerCount = 4) {
  const live = playerCount === 2 ? spaces.filter((s) => !s.cover) : spaces;
  return { id, playerCount, ...index(live.map((s) => ({ ...s }))) };
}

export function settlementGroups(map) {
  return map.settlements;
}
