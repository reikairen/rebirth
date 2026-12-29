/**
 * A player that can say why. It adds up a few plain reasons for every legal move and takes the best total.
 * The walkthrough is narrated from these same reasons, so the words are always what decided the move.
 * It uses only what the seat can see: the board, its own tiles and its own missions.
 */
import { apply, missionCount, rankSettlement } from '../shared/rules.js';

const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const near = (state, id) => state.map.neighbors[id] ?? [];
const isFarm = (kind) => kind === 'food' || kind === 'energy';
const placeable = (space) => ['food', 'energy', 'blank', 'settlement'].includes(space.kind);

export function farmAt(state, id, seat, kind) {
  const seen = new Set([id]);
  const queue = [id];
  while (queue.length) {
    for (const nb of near(state, queue.pop())) {
      const tile = state.tiles[nb];
      if (seen.has(nb) || tile?.player !== seat || tile.kind !== kind) continue;
      seen.add(nb);
      queue.push(nb);
    }
  }
  return seen;
}

export function castleTally(state, id) {
  const spaces = near(state, id).filter((nb) => placeable(state.map.byId[nb]));
  const tiles = state.names.map((_, seat) => spaces.filter((nb) => state.tiles[nb]?.player === seat).length);
  const farms = state.names.map((_, seat) => spaces.filter((nb) => state.tiles[nb]?.player === seat && isFarm(state.tiles[nb].kind)).length);
  return { tiles, farms, open: spaces.filter((nb) => !state.tiles[nb]).length };
}

/** How likely the holder is to keep a castle: a bigger lead and fewer open spaces both help. */
function castleWorth(state, id, seat) {
  const holder = state.castles[id];
  if (holder == null) return 0;
  const { tiles, open } = castleTally(state, id);
  const lead = tiles[holder] - Math.max(...tiles.filter((_, other) => other !== holder));
  const keep = 1 - 0.5 * 0.45 ** Math.max(0, lead) * Math.min(1, open / 3);
  return 5 * (holder === seat ? keep : -keep);
}

export function influence(state, group) {
  return state.names.map((_, seat) => group.spaces.reduce((sum, id) => sum + (state.tiles[id]?.player === seat ? state.tiles[id].houses : 0), 0));
}

/** What an unfinished settlement is likely to pay this seat, less what it is likely to pay the best rival. */
function settlementWorth(state, group, seat) {
  const filled = group.spaces.filter((id) => state.tiles[id]);
  if (group.size < 2 || !filled.length || filled.length === group.size) return 0;
  const inf = influence(state, group);
  const open = group.size - filled.length;
  const prize = { 2: [5, 3], 3: [8, 5], 4: [12, 8] }[group.size];
  const worth = (who) => {
    if (!inf[who]) return 0;
    const rival = Math.max(...inf.filter((_, other) => other !== who));
    const win = sigmoid((inf[who] - (rival || 2.2)) / (1.6 * Math.sqrt(open)));
    return prize[0] * win + prize[1] * (1 - win);
  };
  return 0.75 * (worth(seat) - Math.max(...state.names.map((_, who) => (who === seat ? 0 : worth(who)))));
}

/** The chance a mission pays, from the gap to the target or to the best rival. */
function missionChance(state, seat, card, late) {
  if (card.kind === 'bonus') return 1;
  const mine = missionCount(state, seat, card);
  if (card.n != null) return mine >= card.n ? 1 : Math.exp(-(0.55 + late) * (card.n - mine));
  const rival = Math.max(...state.names.map((_, who) => (who === seat ? 0 : missionCount(state, who, card))));
  return sigmoid((mine - rival + 0.25) * (0.6 + 1.7 * late)) * (mine ? 1 : 0.35);
}

function tilesLeft(state) {
  return state.names.reduce((sum, _, seat) => sum + state.hand[seat].length + state.supply[seat].length, 0);
}

/** How far through the game we are, from 0 to 1. */
export function progress(state) {
  const placed = Object.keys(state.tiles).length;
  return placed / Math.max(1, placed + tilesLeft(state));
}

/** What the best farm of a kind could still grow into. */
function farmHopes(state, seat, kind, late) {
  let best = 0;
  const seen = new Set();
  for (const [id, tile] of Object.entries(state.tiles)) {
    if (seen.has(id) || tile.player !== seat || tile.kind !== kind) continue;
    const farm = farmAt(state, id, seat, kind);
    farm.forEach((member) => seen.add(member));
    const open = new Set([...farm].flatMap((member) => near(state, member)).filter((nb) => !state.tiles[nb] && [kind, 'blank'].includes(state.map.byId[nb].kind)));
    if (open.size) best = Math.max(best, farm.size * Math.min(1, 0.45 + open.size * 0.2));
  }
  return best * 1.5 * (1 - late);
}

/** Every reason for one placement: { key, value, ...facts }. */
export function weigh(state, seat, option) {
  const result = apply(state, seat, option);
  if (!result.ok) throw new Error(result.error);
  const after = result.state;
  const tile = state.hand[seat][option.handIndex ?? 0];
  const space = state.map.byId[option.spaceId];
  const late = progress(state);
  const reasons = [];
  const add = (key, value, facts = {}) => { if (Math.abs(value) > 0.05) reasons.push({ key, value, ...facts }); };
  // The board with only this tile added. Nothing drawn afterwards is looked at.
  const board = { ...state, tiles: { ...state.tiles, [space.id]: { player: seat, kind: tile.kind, houses: tile.houses } }, castles: after.phase === 'over' ? state.castles : after.castles, visited: after.visited };

  let now = space.port || space.offshore ? 1 : 0;
  let farm = 0;
  if (isFarm(tile.kind)) {
    farm = farmAt(board, space.id, seat, tile.kind).size;
    now += farm;
  } else if (space.settlementSize === 1) now += tile.houses;
  add('points', now, { farm, extra: space.port || space.offshore });

  if (isFarm(tile.kind)) add('growth', farmHopes(board, seat, tile.kind, late) - farmHopes(state, seat, tile.kind, late), { farm });
  const wasted = tile.kind !== space.kind && space.kind === 'blank' && state.map.spaces.some((s) => s.kind === tile.kind && !state.tiles[s.id]);
  if (wasted) add('blank', -0.3);

  const group = state.map.settlements[space.settlement];
  if (group?.size > 1) {
    const inf = influence(board, group);
    if (group.spaces.every((id) => board.tiles[id])) {
      const awards = rankSettlement(inf, seat, group.size);
      const mine = awards.get(seat) ?? 0;
      const theirs = Math.max(0, ...[...awards].filter(([who]) => who !== seat).map(([, points]) => points));
      add('finish', mine - theirs - settlementWorth(state, group, seat), { mine, theirs, inf, size: group.size });
    } else add('influence', settlementWorth(board, group, seat) - settlementWorth(state, group, seat), { inf, size: group.size, open: group.spaces.filter((id) => !board.tiles[id]).length });
  } else if (tile.kind === 'settlement' && tile.houses > 1) add('spent', -0.15 * tile.houses * (1 - late), { houses: tile.houses });

  for (const id of near(state, space.id)) {
    const site = state.map.byId[id];
    if (site.kind === 'castle') {
      const from = state.castles[id];
      const to = board.castles[id];
      const tally = castleTally(board, id);
      const key = from !== to ? (from == null ? 'castle' : 'steal') : to === seat ? 'guard' : 'press';
      add(key, castleWorth(board, id, seat) - castleWorth(state, id, seat), { site: site.name, id, tally, from });
    }
    if (site.kind === 'cathedral' && !(state.visited[id] ?? []).includes(seat)) add('cathedral', 3.1, { site: site.name });
    if (site.kind === 'tower' && !state.towersUsed[seat].includes(id)) {
      const bonus = state.towerBonus[id];
      const beside = (kind) => state.map.spaces.filter((s) => state.towerBonus[s.id] === kind && near(state, s.id).some((nb) => state.tiles[nb]?.player === seat)).length;
      const known = near(state, id).some((nb) => state.tiles[nb]?.player === seat);
      const count = beside(bonus) + (known ? 0 : 1);
      if (bonus === 'second' && state.phase === 'bonus') add('spentTower', -3, { site: site.name });
      else if (bonus === 'second') add('tower', state.reserve[seat].length ? 4.5 : 0, { bonus });
      else if (bonus === 'score3') add('tower', 3, { bonus });
      else if (bonus === 'draw3') add('tower', 2, { bonus });
      else if (bonus === 'mission') add('tower', state.privateDeck.length ? 2.5 : 0, { bonus });
      else if (!known && bonus === 'thirteen') add('tower', [0, 2, 4, 13][count] - (count === 3 ? 4 : 0), { bonus, count });
      else if (!known && bonus === 'double') add('tower', [0, 1.5, 5][count] * (1 - 0.7 * late), { bonus, count });
    }
  }

  for (const card of state.missions[seat]) {
    if (card.kind === 'bonus') continue;
    const points = card.first ?? card.points;
    add('secret', points * (missionChance(board, seat, card, late) - missionChance(state, seat, card, late)), { card, count: missionCount(board, seat, card), was: missionCount(state, seat, card) });
  }
  for (const row of state.public) {
    if (row.claims.some((claim) => claim.seat === seat)) continue;
    const points = (row.claims.length ? row.card.second : row.card.first) * (state.marker[seat] === row.card.id ? 2 : 1);
    const count = missionCount(board, seat, row.card);
    add(count >= row.card.n ? 'claim' : 'public', points * (missionChance(board, seat, row.card, late) - missionChance(state, seat, row.card, late)), { card: row.card, count, was: missionCount(state, seat, row.card), points });
  }

  // What the best rival could have made of this space.
  let loss = 0;
  let rival = -1;
  for (const who of state.names.keys()) {
    if (who === seat || space.kind === 'settlement') continue;
    for (const kind of space.kind === 'blank' ? ['food', 'energy'] : [space.kind]) {
      const size = farmAt(state, space.id, who, kind).size;
      if (size > loss) [loss, rival] = [size, who];
    }
  }
  if (loss >= 4) add('block', 0.3 * (loss - 1), { size: loss, rival });
  reasons.sort((a, b) => b.value - a.value);
  const gain = now + (reasons.find((item) => item.key === 'finish')?.mine ?? 0);
  return { option, tile, space, after, board, now, gain, reasons, total: reasons.reduce((sum, item) => sum + item.value, 0) };
}

export function placements(state, seat) {
  const options = [];
  const seen = new Set();
  state.hand[seat].forEach((tile, handIndex) => {
    const face = `${tile.kind}${tile.houses}`;
    if (seen.has(face)) return;
    seen.add(face);
    const open = state.map.spaces.filter((s) => placeable(s) && !state.tiles[s.id]);
    const normal = open.filter((s) => (tile.kind === 'settlement' ? s.kind === 'settlement' : s.kind === tile.kind || s.kind === 'blank'));
    const spaces = normal.length || tile.kind === 'settlement' ? normal : open.filter((s) => isFarm(s.kind));
    for (const space of spaces) options.push({ type: 'place', spaceId: space.id, handIndex });
  });
  return options;
}

/** The move, with every option weighed, best first. */
export function decide(state) {
  const seat = state.turn;
  if (state.phase === 'mark') {
    const late = progress(state);
    const ranked = state.public.filter((row) => !row.claims.some((claim) => claim.seat === seat)).map((row) => {
      const chance = missionChance(state, seat, row.card, late);
      const points = row.claims.length ? row.card.second : row.card.first;
      return { row, points, count: missionCount(state, seat, row.card), total: chance * points };
    }).sort((a, b) => b.total - a.total);
    return { action: { type: 'mark', missionId: ranked[0].row.card.id }, ranked };
  }
  const ranked = placements(state, seat).map((option) => weigh(state, seat, option)).sort((a, b) => b.total - a.total);
  return { action: ranked[0].option, ranked };
}
