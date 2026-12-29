import { byCoord, keyOf, neighborsOf } from './hex.js';

/**
 * Playable maps for Scotland and Ireland.
 *
 * The rulebook, the colony sheet and the mission lists fix the counts, the
 * names and which sites break ties. They do not include hex coordinates.
 * These shapes are a reconstruction: same counts, same named sites, and the
 * adjacencies the missions need. They are not a tracing of the printed board.
 */

const SCOTLAND_ROWS = [
  [-9, -1, 1],
  [-8, -2, 2],
  [-7, -2, 3],
  [-6, -3, 3],
  [-5, -3, 4],
  [-4, -4, 4],
  [-3, -4, 5],
  [-2, -5, 5],
  [-1, -5, 6],
  [0, -5, 6],
  [1, -5, 5],
  [2, -4, 5],
  [3, -4, 4],
  [4, -3, 4],
  [5, -3, 3],
  [6, -2, 2],
  [7, -2, 1],
];

const IRELAND_ROWS = [
  [-8, -1, 1],
  [-7, -2, 2],
  [-6, -3, 3],
  [-5, -4, 4],
  [-4, -4, 5],
  [-3, -5, 5],
  [-2, -5, 6],
  [-1, -5, 6],
  [0, -6, 6],
  [1, -6, 5],
  [2, -4, 5],
  [3, -4, 4],
  [4, -3, 4],
  [5, -3, 3],
  [6, -2, 2],
  [7, -1, 1],
];

const SCOTLAND_CASTLES = [
  'Neidpath',
  'Edinburgh Castle',
  'Stirling Castle',
  'Kilberry Castle',
  'Aberdeen Castle',
  'Blair Castle',
  'Eilean Donan Castle',
  'Invergarry Castle',
  'Inveraray Castle',
  'Dunvegan Castle',
  'Urquhart Castle',
  'Dunnottar Castle',
  'Cawdor Castle',
  'Doune Castle',
  'Tantallon Castle',
  'Dirleton Castle',
  'Craigmillar Castle',
  'Blackness Castle',
  'Dunstaffnage Castle',
  'Castle Stalker',
  'Kisimul Castle',
];

const SCOTLAND_CATHEDRALS = [
  'Edinburgh Cathedral',
  'Dumfries Cathedral',
  'Perth Cathedral',
  'Glasgow Cathedral',
  'Oban Cathedral',
  'Inverness Cathedral',
  'St Andrews Cathedral',
  'Elgin Cathedral',
];

const IRELAND_CASTLES = [
  'Blarney Castle',
  'Rock of Cashel',
  'Bunratty Castle',
  'Trim Castle',
  'Cahir Castle',
  'Kilkenny Castle',
  'Dunluce Castle',
  'Ross Castle',
  'Dunguaire Castle',
  'King John\'s Castle',
  'Ashford Castle',
  'Lismore Castle',
];

const IRELAND_TOWERS = [
  'Hill of Tara',
  'Glendalough',
  'Cashel Tower',
  'Monasterboice',
  'Clonmacnoise',
  'Devenish',
  'Ardmore',
  'Kells',
  'Kilmacduagh',
  'Turlough',
  'Meelick',
  'Roscam',
  'Aghagower',
  'O\'Rourke\'s Tower',
];

function cellsFrom(rows) {
  const cells = [];
  for (const [r, a, b] of rows) {
    for (let q = a; q <= b; q += 1) cells.push([q, r]);
  }
  cells.sort(byCoord);
  return cells;
}

function landOf(cells) {
  const set = new Set(cells.map(([q, r]) => keyOf(q, r)));
  const degree = (q, r) => neighborsOf(q, r).filter(([nq, nr]) => set.has(keyOf(nq, nr))).length;
  return { cells, set, degree };
}

function parseKey(key) {
  const [q, r] = key.split(',').map(Number);
  return [q, r];
}

function takeConnected(free, n) {
  const list = [...free].sort((a, b) => {
    const [aq, ar] = parseKey(a);
    const [bq, br] = parseKey(b);
    return ar - br || aq - bq;
  });
  for (const seed of list) {
    const got = [];
    const seen = new Set([seed]);
    const queue = [seed];
    while (queue.length && got.length < n) {
      const cur = queue.shift();
      const cell = parseKey(cur);
      got.push(cell);
      for (const nb of neighborsOf(...cell).sort(byCoord)) {
        const id = keyOf(...nb);
        if (!free.has(id) || seen.has(id)) continue;
        seen.add(id);
        queue.push(id);
      }
    }
    if (got.length === n) {
      for (const cell of got) free.delete(keyOf(...cell));
      return got;
    }
  }
  throw new Error(`No connected group of ${n} in ${free.size} cells`);
}

function space(q, r, fields) {
  return {
    id: keyOf(q, r),
    q,
    r,
    name: '',
    settlement: '',
    settlementSize: 0,
    port: false,
    offshore: false,
    coast: false,
    border: false,
    cover: false,
    tiebreak: 0,
    ...fields,
  };
}

function isFarmKind(kind) {
  return kind === 'food' || kind === 'energy' || kind === 'blank';
}

function paintFarms(list) {
  const cycle = ['food', 'energy', 'blank'];
  list.forEach((cell, index) => {
    cell.kind = cycle[index % 3];
  });
}

function buildScotland() {
  const land = landOf(cellsFrom(SCOTLAND_ROWS));
  const coverCells = land.cells.filter(([, r]) => r <= -4);
  const mainCells = land.cells.filter(([, r]) => r >= -3);
  const cover = new Set(coverCells.map(([q, r]) => keyOf(q, r)));
  const main = new Set(mainCells.map(([q, r]) => keyOf(q, r)));
  const used = new Set();
  const spaces = [];

  const freeMain = () => [...main].filter((k) => !used.has(k)).map((k) => k.split(',').map(Number)).sort(byCoord);
  const neighFree = (q, r) => neighborsOf(q, r).filter(([nq, nr]) => main.has(keyOf(nq, nr)) && !used.has(keyOf(nq, nr))).sort(byCoord);

  const bridges = [];
  const cathCells = [];
  const castleCells = [];
  for (const [q, r] of freeMain()) {
    if (bridges.length >= 9) break;
    if (used.has(keyOf(q, r))) continue;
    if (neighFree(q, r).length < 2 && cathCells.length === 0) continue;
    let cathedral = cathCells.find(([cq, cr]) => neighborsOf(q, r).some(([nq, nr]) => nq === cq && nr === cr));
    let freshCathedral = null;
    if (!cathedral) {
      if (cathCells.length >= 8) continue;
      freshCathedral = neighFree(q, r)[0];
      if (!freshCathedral) continue;
      cathedral = freshCathedral;
    }
    let castle = castleCells.find(([kq, kr]) => neighborsOf(q, r).some(([nq, nr]) => nq === kq && nr === kr));
    let freshCastle = null;
    if (!castle) {
      freshCastle = neighFree(q, r).find(([nq, nr]) => !(cathedral[0] === nq && cathedral[1] === nr));
      if (!freshCastle) continue;
      castle = freshCastle;
    }
    if (freshCathedral) {
      cathCells.push(freshCathedral);
      used.add(keyOf(...freshCathedral));
    }
    if (freshCastle) {
      castleCells.push(freshCastle);
      used.add(keyOf(...freshCastle));
    }
    used.add(keyOf(q, r));
    bridges.push({ q, r, cathedral, castle, kind: bridges.length === 0 ? 'energy' : bridges.length % 2 === 0 ? 'energy' : 'blank' });
  }
  if (bridges.length < 9) throw new Error(`Scotland bridges ${bridges.length}`);

  const mainFree = new Set([...main].filter((k) => !used.has(k)));
  while (cathCells.length < 8) cathCells.push(takeConnected(mainFree, 1)[0]);
  while (castleCells.length < 15) {
    const cell = takeConnected(mainFree, 1)[0];
    castleCells.push(cell);
    used.add(keyOf(...cell));
  }

  const coverFree = new Set(cover);
  const coverCastles = [];
  while (coverCastles.length < 6) {
    const cell = takeConnected(coverFree, 1)[0];
    coverCastles.push(cell);
  }

  const settlementPlan = (free, groups, coverFlag) => {
    const made = [];
    groups.forEach(([size, count], groupIndex) => {
      for (let n = 0; n < count; n += 1) {
        const cells = takeConnected(free, size);
        const id = `${coverFlag ? 'c' : 'm'}${size}-${groupIndex}-${n}`;
        made.push({ id, size, cells, cover: coverFlag });
      }
    });
    return made;
  };

  const mainSettlements = settlementPlan(mainFree, [[3, 4], [2, 4], [1, 5]], false);
  const coverSettlements = settlementPlan(coverFree, [[2, 5], [1, 1]], true);

  const castleNames = assignScotlandCastles(land, bridges, castleCells, coverCastles);
  const cathedralNames = [...SCOTLAND_CATHEDRALS];

  for (const [q, r] of castleCells) {
    const name = castleNames.shift();
    spaces.push(space(q, r, {
      kind: 'castle',
      name,
      tiebreak: name === 'Edinburgh Castle' ? 1 : name === 'Stirling Castle' ? 2 : 0,
    }));
  }
  for (const [q, r] of coverCastles) {
    spaces.push(space(q, r, { kind: 'castle', name: castleNames.shift(), cover: true }));
  }
  cathCells.forEach(([q, r], index) => {
    spaces.push(space(q, r, { kind: 'cathedral', name: cathedralNames[index] }));
  });
  for (const group of [...mainSettlements, ...coverSettlements]) {
    for (const [q, r] of group.cells) {
      spaces.push(space(q, r, {
        kind: 'settlement',
        settlement: group.id,
        settlementSize: group.size,
        cover: group.cover,
      }));
    }
  }
  const bridgeFarms = bridges.map((bridge) => space(bridge.q, bridge.r, { kind: bridge.kind }));
  const rest = [];
  for (const key of [...mainFree, ...coverFree]) {
    const [q, r] = key.split(',').map(Number);
    rest.push(space(q, r, { kind: 'blank', cover: cover.has(key) }));
  }
  paintFarms(rest);
  spaces.push(...bridgeFarms, ...rest);

  const south = Math.max(...land.cells.map(([, r]) => r));
  for (const cell of spaces) {
    cell.coast = land.degree(cell.q, cell.r) < 6 && cell.kind !== 'castle' && cell.kind !== 'cathedral';
    cell.border = cell.r >= south - 1 && isFarmKind(cell.kind) || (cell.kind === 'settlement' && cell.r >= south - 1);
  }
  let ports = 0;
  for (const cell of spaces.filter((s) => s.kind === 'settlement' && !s.cover && s.coast)) {
    if (ports >= 6) break;
    cell.port = true;
    ports += 1;
  }
  if (ports < 4) {
    for (const cell of spaces.filter((s) => s.kind === 'settlement' && !s.cover && !s.port)) {
      cell.port = true;
      ports += 1;
      if (ports >= 4) break;
    }
  }
  return finish(spaces, 'scotland');
}

function assignScotlandCastles(land, bridges, mainCastles, coverCastles) {
  const names = new Map();
  const firstCastle = bridges[0].castle;
  names.set(keyOf(...firstCastle), 'Neidpath');
  const coastal = mainCastles.filter(([q, r]) => land.degree(q, r) < 6 && !names.has(keyOf(q, r)));
  const inland = mainCastles.filter(([q, r]) => !names.has(keyOf(q, r)) && !coastal.some(([cq, cr]) => cq === q && cr === r));
  const ordered = [...inland, ...coastal];
  const wanted = ['Edinburgh Castle', 'Stirling Castle'];
  if (coastal.length) wanted.push('Kilberry Castle');
  else wanted.splice(2, 0, 'Kilberry Castle');
  const rest = SCOTLAND_CASTLES.filter((name) => !wanted.includes(name) && name !== 'Neidpath');
  const sequence = [...wanted, ...rest];
  for (const cell of [...ordered, ...coverCastles]) {
    if (names.has(keyOf(...cell))) continue;
    names.set(keyOf(...cell), sequence.shift());
  }
  return [...mainCastles, ...coverCastles].map((cell) => {
    const name = names.get(keyOf(...cell));
    if (!name) throw new Error('Castle left unnamed');
    return name;
  });
}

function buildIreland() {
  const land = landOf(cellsFrom(IRELAND_ROWS));
  const coverCells = land.cells.filter(([, r]) => r <= -5);
  const mainCells = land.cells.filter(([, r]) => r >= -4);
  const cover = new Set(coverCells.map(([q, r]) => keyOf(q, r)));
  const mainFree = new Set(mainCells.map(([q, r]) => keyOf(q, r)));
  const coverFree = new Set(cover);
  const spaces = [];

  const castles = [];
  while (castles.length < 12) castles.push(takeConnected(mainFree, 1)[0]);
  const towers = [];
  while (towers.length < 14) towers.push(takeConnected(mainFree, 1)[0]);

  const groups = [];
  const plan = (free, spec, coverFlag) => {
    for (const [size, count] of spec) {
      for (let n = 0; n < count; n += 1) {
        groups.push({ id: `${coverFlag ? 'c' : 'm'}${size}-${n}-${groups.length}`, size, cells: takeConnected(free, size), cover: coverFlag });
      }
    }
  };
  plan(mainFree, [[4, 1], [3, 2], [2, 6], [1, 6]], false);
  plan(coverFree, [[2, 2], [1, 4]], true);

  castles.forEach(([q, r], index) => {
    const name = IRELAND_CASTLES[index];
    spaces.push(space(q, r, { kind: 'castle', name, tiebreak: name === 'Blarney Castle' ? 1 : 0 }));
  });
  towers.forEach(([q, r], index) => {
    const name = IRELAND_TOWERS[index];
    spaces.push(space(q, r, { kind: 'tower', name, tiebreak: name === 'Hill of Tara' ? 2 : 0 }));
  });
  for (const group of groups) {
    for (const [q, r] of group.cells) {
      spaces.push(space(q, r, {
        kind: 'settlement',
        settlement: group.id,
        settlementSize: group.size,
        cover: group.cover,
      }));
    }
  }
  const farms = [];
  for (const key of [...mainFree, ...coverFree]) {
    const [q, r] = key.split(',').map(Number);
    farms.push(space(q, r, { kind: 'blank', cover: cover.has(key) }));
  }
  paintFarms(farms);
  spaces.push(...farms);
  repairHighDegree(spaces, 'tower');
  repairHighDegree(spaces, 'castle');

  for (const cell of spaces) {
    cell.coast = land.degree(cell.q, cell.r) < 6 && isFarmKind(cell.kind) || (cell.kind === 'settlement' && land.degree(cell.q, cell.r) < 6);
  }
  let offshore = 0;
  for (const cell of spaces.filter((s) => !s.cover && s.coast && (s.kind === 'blank' || s.kind === 'food' || s.kind === 'energy'))) {
    if (offshore >= 8) break;
    cell.kind = 'blank';
    cell.offshore = true;
    offshore += 1;
  }
  return finish(spaces, 'ireland');
}

function placeableKind(kind) {
  return kind === 'food' || kind === 'energy' || kind === 'blank' || kind === 'settlement';
}

function repairHighDegree(spaces, kind) {
  const byId = new Map(spaces.map((s) => [s.id, s]));
  const neighbors = (cell) => neighborsOf(cell.q, cell.r).map(([q, r]) => byId.get(keyOf(q, r))).filter(Boolean);
  const score = (cell) => neighbors(cell).filter((s) => placeableKind(s.kind)).length;
  if (spaces.some((s) => s.kind === kind && score(s) >= 4)) return;
  const poor = spaces.filter((s) => s.kind === kind).sort((a, b) => score(a) - score(b))[0];
  const rich = spaces.filter((s) => isFarmKind(s.kind) && !s.cover && score(s) >= 4)[0];
  if (!poor || !rich) return;
  const richKind = rich.kind;
  rich.kind = kind;
  rich.name = poor.name;
  rich.tiebreak = poor.tiebreak;
  poor.kind = richKind;
  poor.name = '';
  poor.tiebreak = 0;
}

function finish(spaces, id) {
  const seen = new Set();
  for (const cell of spaces) {
    if (seen.has(cell.id)) throw new Error(`Duplicate ${cell.id} on ${id}`);
    seen.add(cell.id);
  }
  return spaces;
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
  if (!built) {
    built = {
      scotland: buildScotland(),
      ireland: buildIreland(),
    };
  }
  return built;
}

export function getMap(mapId, playerCount) {
  const source = maps()[mapId];
  if (!source) throw new Error(`Unknown map ${mapId}`);
  const spaces = playerCount === 2 ? source.filter((s) => !s.cover) : source.map((s) => ({ ...s }));
  return { id: mapId, playerCount, ...index(spaces.map((s) => ({ ...s }))) };
}

export function rawMap(mapId) {
  return maps()[mapId];
}

export function auditMap(mapId) {
  const full = getMap(mapId, 4);
  const two = getMap(mapId, 2);
  const count = (map, pred) => map.spaces.filter(pred).length;
  const problems = [];
  const check = (ok, message) => { if (!ok) problems.push(message); };
  if (mapId === 'scotland') {
    check(count(full, (s) => s.kind === 'castle') === 21, 'scotland castles');
    check(count(two, (s) => s.kind === 'castle') === 15, 'scotland castles at 2 players');
    check(count(full, (s) => s.kind === 'cathedral') === 8, 'cathedrals');
    check(count(full, (s) => s.cover) === 32 + 6, 'scotland covered cells');
    check(count(two, (s) => s.kind === 'settlement' && s.settlementSize === 1) === 5, '2p small');
    check(Object.values(two.settlements).filter((s) => s.size === 2).length === 4, '2p medium');
    check(Object.values(full.settlements).filter((s) => s.size === 1).length === 6, 'small');
    check(Object.values(full.settlements).filter((s) => s.size === 2).length === 9, 'medium');
    check(Object.values(full.settlements).filter((s) => s.size === 3).length === 4, 'large');
    const energy = full.spaces.find((s) => s.kind === 'energy' && touches(full, s, 'Neidpath') && touches(full, s, 'Edinburgh Cathedral'));
    check(Boolean(energy), 'energy between Neidpath and Edinburgh Cathedral');
    const bridges = two.spaces.filter((s) => (s.kind === 'energy' || s.kind === 'blank') && beside(two, s, 'castle') && beside(two, s, 'cathedral'));
    check(bridges.length >= 9, `2p castle-and-cathedral farm spaces ${bridges.length}`);
    for (const name of ['Edinburgh Castle', 'Stirling Castle', 'Dumfries Cathedral', 'Kilberry Castle']) {
      check(full.spaces.some((s) => s.name === name), name);
    }
  }
  if (mapId === 'ireland') {
    check(count(full, (s) => s.kind === 'castle') === 12, 'ireland castles');
    check(count(full, (s) => s.kind === 'tower') === 14, 'towers');
    check(count(full, (s) => s.cover) === 24, 'ireland covers');
    check(Object.values(full.settlements).filter((s) => s.size === 1).length === 10, 'small');
    check(Object.values(full.settlements).filter((s) => s.size === 2).length === 8, 'medium');
    check(Object.values(full.settlements).filter((s) => s.size === 3).length === 2, 'large');
    check(Object.values(full.settlements).filter((s) => s.size === 4).length === 1, 'sprawling');
    check(Object.values(two.settlements).filter((s) => s.size === 1).length === 6, '2p small');
    check(Object.values(two.settlements).filter((s) => s.size === 2).length === 6, '2p medium');
    check(full.spaces.some((s) => s.name === 'Blarney Castle' && s.tiebreak === 1), 'Blarney');
    check(full.spaces.some((s) => s.name === 'Hill of Tara' && s.tiebreak === 2), 'Tara');
    check(count(two, (s) => s.offshore) >= 3, 'offshore');
    check(full.spaces.some((s) => s.kind === 'tower' && around(full, s).filter((n) => placeableKind(n.kind)).length >= 4), 'tower with 4 neighbours');
    check(full.spaces.some((s) => s.kind === 'castle' && around(full, s).filter((n) => placeableKind(n.kind)).length >= 4), 'castle with 4 neighbours');
  }
  for (const group of Object.values(full.settlements)) {
    check(group.spaces.length === group.size, `${group.id} size`);
    check(group.spaces.every((id) => group.spaces.some((other) => other === id || full.neighbors[id].includes(other)) || group.size === 1), `${group.id} connected`);
    const linked = connected(group.spaces, full.neighbors);
    check(linked === 1, `${group.id} one piece`);
  }
  if (problems.length) throw new Error(`${mapId}: ${problems.join('; ')}`);
  return { spaces: full.spaces.length, placeable: count(full, (s) => placeableKind(s.kind)) };
}

function around(map, cell) {
  return map.neighbors[cell.id].map((id) => map.byId[id]);
}

function beside(map, cell, kind) {
  return around(map, cell).some((s) => s.kind === kind);
}

function touches(map, cell, name) {
  return around(map, cell).some((s) => s.name === name);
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
