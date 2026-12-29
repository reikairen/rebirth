import { getMap, loadMap } from './board.js';
import { DEFAULTS, SETTLEMENT_HOUSES, irelandCards, scotlandCards, towerTiles } from './cards.js';

const PRIZES = { 2: [5, 3], 3: [8, 5], 4: [12, 8, 5] };

export function createGame(spec) {
  const names = spec.names.map((name) => String(name).slice(0, 24));
  if (names.length < 2 || names.length > 4) throw new Error('Rebirth is for 2, 3 or 4 players.');
  const rules = { ...DEFAULTS, ...spec.rules };
  const map = spec.map ? loadMap(spec.map.spaces, spec.map.id || 'custom', names.length) : getMap(spec.mapId || 'scotland', names.length);
  const rng = { state: (spec.seed ?? 1) >>> 0 };
  const state = {
    map,
    mapId: map.id,
    names,
    rules,
    rng,
    scores: names.map(() => 0),
    tiles: {},
    castles: Object.fromEntries(map.spaces.filter((s) => s.kind === 'castle').map((s) => [s.id, null])),
    visited: {},
    towersUsed: names.map(() => []),
    thirteen: names.map(() => false),
    marker: names.map(() => null),
    hand: names.map(() => []),
    supply: names.map(() => []),
    reserve: names.map(() => []),
    deck: [],
    missions: names.map(() => []),
    public: [],
    privateDeck: [],
    towerBonus: {},
    turn: 0,
    phase: 'play',
    drawThree: false,
    wantBonus: false,
    privateScored: [],
    afterMark: '',
    log: [],
    breakdown: null,
    winners: [],
  };
  if (spec.preset) applyPreset(state, spec.preset);
  else deal(state);
  if (spec.first != null) state.turn = spec.first;
  else if (spec.preset?.turn == null) state.turn = Math.floor(next(rng) * names.length);
  return state;
}

function applyPreset(state, preset) {
  state.hand = preset.hands ?? state.hand;
  state.supply = preset.supply ?? state.supply;
  state.reserve = preset.reserve ?? state.reserve;
  state.deck = preset.deck ?? [];
  state.missions = preset.missions ?? state.missions;
  state.public = (preset.public ?? []).map((card) => ({ card, claims: [] }));
  state.privateDeck = preset.privateDeck ?? [];
  state.towerBonus = preset.towers ?? {};
  if (preset.tiles) state.tiles = preset.tiles;
  if (preset.castles) state.castles = { ...state.castles, ...preset.castles };
  if (preset.scores) state.scores = preset.scores.slice();
  if (preset.visited) state.visited = preset.visited;
  if (preset.turn != null) state.turn = preset.turn;
}

function deal(state) {
  const ireland = state.mapId === 'ireland';
  for (let seat = 0; seat < state.names.length; seat += 1) {
    const tiles = freshSet();
    if (state.names.length === 4) removeForFour(tiles);
    shuffle(state.rng, tiles);
    const held = ireland ? 4 : 2;
    state.reserve[seat] = tiles.splice(0, held);
    if (ireland) shuffle(state.rng, state.reserve[seat]);
    state.hand[seat] = [tiles.pop()];
    state.supply[seat] = tiles;
  }
  assertTilesFit(state);
  if (ireland) {
    const cards = shuffle(state.rng, irelandCards());
    state.public = cards.slice(0, 8).map((card) => ({ card, claims: [] }));
    state.privateDeck = cards.slice(8);
    const bonuses = state.rules.towerLayout === 'fixed' ? towerTiles() : shuffle(state.rng, towerTiles());
    state.map.spaces.filter((s) => s.kind === 'tower').forEach((tower, index) => {
      state.towerBonus[tower.id] = bonuses[index];
    });
  } else {
    state.deck = shuffle(state.rng, scotlandCards());
  }
}

/**
 * Every tile that could be played has a space, so no turn can start with an unplaceable tile.
 * Settlements and farms never compete for a space, and a farm may use the other farm kind when its own are full.
 */
function assertTilesFit(state) {
  const tiles = state.names.flatMap((_, seat) => [...state.hand[seat], ...state.supply[seat], ...state.reserve[seat]]);
  const spaces = state.map.spaces.filter((s) => placeable(s.kind));
  const homes = (list) => list.filter((item) => item.kind === 'settlement').length;
  if (homes(tiles) > homes(spaces) || tiles.length - homes(tiles) > spaces.length - homes(spaces)) {
    throw new Error(`${state.mapId} has too few spaces for the tiles of ${state.names.length} players.`);
  }
}

function freshSet() {
  return [
    ...Array.from({ length: 12 }, () => ({ kind: 'food', houses: 0 })),
    ...Array.from({ length: 12 }, () => ({ kind: 'energy', houses: 0 })),
    ...SETTLEMENT_HOUSES.map((houses) => ({ kind: 'settlement', houses })),
  ];
}

function removeForFour(tiles) {
  pull(tiles, (tile) => tile.kind === 'food', 3);
  pull(tiles, (tile) => tile.kind === 'energy', 3);
  for (const houses of [2, 3, 4]) pull(tiles, (tile) => tile.kind === 'settlement' && tile.houses === houses, 1);
}

function pull(tiles, pred, count) {
  let left = count;
  for (let i = tiles.length - 1; i >= 0 && left > 0; i -= 1) {
    if (!pred(tiles[i])) continue;
    tiles.splice(i, 1);
    left -= 1;
  }
  if (left) throw new Error('The tile set is missing a required tile.');
}

export function apply(state, seat, action) {
  const next = structuredClone(state);
  const error = mutate(next, seat, action);
  return error ? { ok: false, error } : { ok: true, state: next };
}

function mutate(state, seat, action) {
  if (state.phase === 'over') return 'The game is over.';
  if (seat !== state.turn) return 'It is not your turn.';
  if (action.type === 'mark') return mark(state, seat, action);
  if (action.type === 'pick') return pick(state, seat, action);
  if (action.type === 'place') return place(state, seat, action);
  return 'Unknown action.';
}

function place(state, seat, action) {
  if (state.phase !== 'play' && state.phase !== 'bonus') return 'Finish the current choice before placing.';
  const hand = state.hand[seat];
  const tile = hand[action.handIndex ?? 0];
  if (!tile) return 'That tile is not in your hand.';
  const space = state.map.byId[action.spaceId];
  if (!space || !legalSpaces(state, tile).some((s) => s.id === space.id)) return 'That tile cannot go on that space.';
  const fromBonus = state.phase === 'bonus';
  returnOthers(state, seat, action.handIndex ?? 0);
  state.tiles[space.id] = { player: seat, kind: tile.kind, houses: tile.houses || 0 };
  say(state, seat, `${state.names[seat]} places ${tileName(tile)} on ${spaceName(space)}.`);
  if (state.mapId === 'ireland') resolveIreland(state, seat, space, fromBonus);
  else finishScotland(state, seat, space);
  return '';
}

/** Empties the hand. The tiles that were not chosen, after a draw of 3, go back into the supply. */
function returnOthers(state, seat, chosen) {
  const leftovers = state.hand[seat].filter((_, index) => index !== chosen);
  if (leftovers.length) {
    state.supply[seat].push(...leftovers);
    shuffle(state.rng, state.supply[seat]);
  }
  state.hand[seat] = [];
}

function finishScotland(state, seat, space) {
  const gained = scoreTile(state, seat, space);
  const taken = updateCastles(state, seat, space.id);
  const drawn = visitCathedrals(state, seat, space.id);
  if (gained) say(state, seat, `${state.names[seat]} scores ${gained}.`);
  if (taken) say(state, seat, `${state.names[seat]} takes ${taken} ${taken === 1 ? 'castle' : 'castles'}.`);
  if (drawn) say(state, seat, `${state.names[seat]} draws ${drawn} mission ${drawn === 1 ? 'card' : 'cards'}.`);
  draw(state, seat);
  advance(state);
}

function resolveIreland(state, seat, space, fromBonus) {
  const gained = scoreTile(state, seat, space);
  const taken = updateCastles(state, seat, space.id);
  if (gained) say(state, seat, `${state.names[seat]} scores ${gained}.`);
  if (taken) say(state, seat, `${state.names[seat]} takes ${taken} ${taken === 1 ? 'castle' : 'castles'}.`);
  // Missions come before towers, so a new marker never doubles a mission this tile completed.
  // A second tile is a later placement, so it can complete the marked mission for double.
  const missionsFirst = state.rules.irelandTimingOrder === 'missions-first' || !state.rules.x2SameTurn;
  if (missionsFirst) scorePublic(state, seat);
  resolveTowers(state, seat, space.id, fromBonus);
  if (state.rules.privateMissionTiming === 'immediate') scorePrivate(state, seat);
  if (state.wantMark) {
    state.wantMark = false;
    state.phase = 'mark';
    state.afterMark = missionsFirst ? 'draw' : 'missions';
    say(state, seat, `${state.names[seat]} may place the doubling marker.`);
    return;
  }
  if (!missionsFirst) scorePublic(state, seat);
  if (openBonus(state, seat)) return;
  draw(state, seat);
  advance(state);
}

function mark(state, seat, action) {
  if (state.phase !== 'mark') return 'There is no doubling marker to place.';
  const row = state.public.find((item) => item.card.id === action.missionId);
  if (!row) return 'That mission is not on the table.';
  const claimed = row.claims.some((claim) => claim.seat === seat);
  if (claimed && !state.rules.x2OnScoredMission) return 'Choose a public mission you have not scored.';
  if (state.marker[seat]) return 'Your doubling marker has already been placed.';
  state.marker[seat] = row.card.id;
  say(state, seat, `${state.names[seat]} puts the doubling marker on ${row.card.title}.`);
  state.phase = 'play';
  if (state.afterMark === 'missions') scorePublic(state, seat);
  state.afterMark = '';
  if (openBonus(state, seat)) return '';
  draw(state, seat);
  advance(state);
  return '';
}

function pick(state, seat, action) {
  if (state.phase !== 'pick') return 'There is no reserve tile to choose.';
  const tile = state.reserve[seat][action.handIndex ?? 0];
  if (!tile) return 'That reserve tile is not there.';
  state.reserve[seat].splice(action.handIndex ?? 0, 1);
  state.hand[seat] = [tile];
  state.phase = 'bonus';
  say(state, seat, `${state.names[seat]} draws a second tile.`);
  return '';
}

function scoreTile(state, seat, space) {
  const tile = state.tiles[space.id];
  let personal = 0;
  let awarded = 0;
  if (tile.kind === 'food' || tile.kind === 'energy') personal += clusterSize(state, space.id, seat, tile.kind);
  else if (space.settlementSize <= 1) personal += tile.houses;
  else {
    const group = state.map.settlements[space.settlement];
    if (group && group.spaces.every((id) => state.tiles[id])) {
      const influence = state.names.map(() => 0);
      for (const id of group.spaces) {
        const placed = state.tiles[id];
        influence[placed.player] += placed.houses;
      }
      for (const [who, points] of rankSettlement(influence, seat, group.size, state.rules.soloFourSpaceScore)) {
        state.scores[who] += points;
        if (who === seat) awarded += points;
      }
    }
  }
  if (space.port || space.offshore) personal += 1;
  state.scores[seat] += personal;
  return personal + awarded;
}

export function rankSettlement(influence, completer, size, soloFour = DEFAULTS.soloFourSpaceScore) {
  const prizes = PRIZES[size] ? [...PRIZES[size]] : [];
  const contenders = influence
    .map((inf, seat) => ({ seat, inf }))
    .filter((player) => player.inf > 0)
    .sort((a, b) => {
      if (b.inf !== a.inf) return b.inf - a.inf;
      if (a.seat === completer) return 1;
      if (b.seat === completer) return -1;
      const span = influence.length;
      return ((a.seat - completer + span) % span) - ((b.seat - completer + span) % span);
    });
  const awards = new Map();
  contenders.forEach((player, index) => {
    awards.set(player.seat, index < prizes.length ? prizes[index] : 0);
  });
  if (contenders.length > 0 && contenders.length < prizes.length) {
    const extra = prizes.slice(contenders.length).reduce((sum, points) => sum + points, 0);
    awards.set(contenders[0].seat, awards.get(contenders[0].seat) + extra);
  }
  if (size === 4 && contenders.length === 1) awards.set(contenders[0].seat, soloFour);
  return awards;
}

function updateCastles(state, seat, spaceId) {
  let taken = 0;
  for (const id of state.map.neighbors[spaceId] ?? []) {
    if (state.map.byId[id]?.kind !== 'castle') continue;
    const before = state.castles[id];
    considerCastle(state, id, seat);
    if (state.castles[id] === seat && before !== seat) taken += 1;
  }
  return taken;
}

function considerCastle(state, castleId, seat) {
  const totals = castleCounts(state, castleId);
  if (totals[seat].tiles === 0) return;
  const holder = state.castles[castleId];
  const limited = state.rules.castlePieceLimit > 0 && castlesHeld(state, seat) >= state.rules.castlePieceLimit;
  if (holder == null) {
    if (!limited) state.castles[castleId] = seat;
    return;
  }
  if (holder === seat) return;
  const mine = totals[seat];
  const theirs = totals[holder];
  const better = mine.tiles > theirs.tiles || (mine.tiles === theirs.tiles && mine.farms > theirs.farms);
  if (better && !limited) state.castles[castleId] = seat;
}

function castleCounts(state, castleId) {
  const totals = state.names.map(() => ({ tiles: 0, farms: 0 }));
  for (const id of state.map.neighbors[castleId] ?? []) {
    const tile = state.tiles[id];
    if (!tile) continue;
    totals[tile.player].tiles += 1;
    if (tile.kind === 'food' || tile.kind === 'energy') totals[tile.player].farms += 1;
  }
  return totals;
}

function visitCathedrals(state, seat, spaceId) {
  let drawn = 0;
  for (const id of state.map.neighbors[spaceId] ?? []) {
    if (state.map.byId[id]?.kind !== 'cathedral') continue;
    state.visited[id] ??= [];
    if (state.visited[id].includes(seat)) continue;
    state.visited[id].push(seat);
    const card = state.deck.pop();
    if (card) {
      state.missions[seat].push(card);
      drawn += 1;
    }
  }
  return drawn;
}

function resolveTowers(state, seat, spaceId, fromBonus) {
  const adjacent = (state.map.neighbors[spaceId] ?? [])
    .map((id) => state.map.byId[id])
    .filter((site) => site?.kind === 'tower')
    .sort((a, b) => a.id.localeCompare(b.id));
  let granted = false;
  for (const tower of adjacent) {
    if (state.towersUsed[seat].includes(tower.id)) continue;
    const bonus = state.towerBonus[tower.id];
    if (bonus === 'second') {
      if (fromBonus || granted) {
        // The first time beside this tower has now passed, so its ability is gone, not saved.
        if (state.rules.secondTileTowerPolicy === 'spent') state.towersUsed[seat].push(tower.id);
        continue;
      }
      state.towersUsed[seat].push(tower.id);
      granted = true;
      state.wantBonus = true;
      continue;
    }
    if (bonus === 'score3') {
      state.towersUsed[seat].push(tower.id);
      state.scores[seat] += 3;
      say(state, seat, `${state.names[seat]} scores 3 from a round tower.`);
    } else if (bonus === 'draw3') {
      state.towersUsed[seat].push(tower.id);
      state.drawThree = true;
      say(state, seat, `${state.names[seat]} will draw 3 tiles.`);
    } else if (bonus === 'mission') {
      state.towersUsed[seat].push(tower.id);
      const card = state.privateDeck.pop();
      if (card) {
        state.missions[seat].push(card);
        say(state, seat, `${state.names[seat]} draws a private mission.`);
      }
    }
  }
  const thirteen = state.map.spaces.filter((s) => state.towerBonus[s.id] === 'thirteen');
  if (!state.thirteen[seat] && thirteen.length && thirteen.every((tower) => playerBeside(state, seat, tower.id))) {
    state.thirteen[seat] = true;
    for (const tower of thirteen) if (!state.towersUsed[seat].includes(tower.id)) state.towersUsed[seat].push(tower.id);
    state.scores[seat] += 13;
    say(state, seat, `${state.names[seat]} scores 13 from the linked towers.`);
  }
  const doubles = state.map.spaces.filter((s) => state.towerBonus[s.id] === 'double');
  if (!state.marker[seat] && doubles.length === 2 && doubles.every((tower) => playerBeside(state, seat, tower.id))) {
    for (const tower of doubles) if (!state.towersUsed[seat].includes(tower.id)) state.towersUsed[seat].push(tower.id);
    const choices = state.public.filter((row) => state.rules.x2OnScoredMission || !row.claims.some((claim) => claim.seat === seat));
    if (choices.length) state.wantMark = true;
  }
}

function playerBeside(state, seat, siteId) {
  return (state.map.neighbors[siteId] ?? []).some((id) => state.tiles[id]?.player === seat);
}

function scorePublic(state, seat) {
  for (const row of state.public) {
    if (row.claims.some((claim) => claim.seat === seat)) continue;
    if (!missionMet(state, seat, row.card)) continue;
    const cap = state.rules.publicMissionMaxScorers;
    if (cap > 0 && row.claims.length >= cap) continue;
    const first = row.claims.length === 0;
    let points = first ? row.card.first : row.card.second;
    if (state.marker[seat] === row.card.id) points *= 2;
    row.claims.push({ seat, points, first });
    state.scores[seat] += points;
    say(state, seat, `${state.names[seat]} scores ${points} for ${row.card.title}.`);
  }
}

/** Only for the house rule that pays private missions as soon as they are met. */
function scorePrivate(state, seat) {
  for (const card of state.missions[seat]) {
    if (state.privateScored.includes(card.id)) continue;
    const points = missionPoints(state, seat, card);
    if (!points) continue;
    state.privateScored.push(card.id);
    state.scores[seat] += points;
    say(state, seat, `${state.names[seat]} scores ${points} for a private mission, ${card.title}.`);
  }
}

function openBonus(state, seat) {
  if (!state.wantBonus) return false;
  state.wantBonus = false;
  if (!state.reserve[seat].length) return false;
  if (state.rules.secondTileChoice === 'choose') {
    state.phase = 'pick';
    say(state, seat, `${state.names[seat]} chooses a second tile.`);
    return true;
  }
  state.hand[seat] = [state.reserve[seat].pop()];
  state.phase = 'bonus';
  say(state, seat, `${state.names[seat]} draws a second tile.`);
  return true;
}

function draw(state, seat) {
  const want = state.drawThree ? Math.min(3, state.supply[seat].length) : Math.min(1, state.supply[seat].length);
  state.drawThree = false;
  const drawn = [];
  for (let i = 0; i < want; i += 1) drawn.push(state.supply[seat].pop());
  state.hand[seat] = drawn.filter(Boolean);
}

function advance(state) {
  const n = state.names.length;
  for (let step = 1; step <= n; step += 1) {
    const seat = (state.turn + step) % n;
    if (!state.hand[seat].length && state.supply[seat].length) {
      state.hand[seat] = [state.supply[seat].pop()];
    }
    if (state.hand[seat].length) {
      state.turn = seat;
      state.phase = 'play';
      return;
    }
  }
  endGame(state);
}

function endGame(state) {
  if (state.phase === 'over') return;
  const add = state.names.map(() => ({ incomplete: 0, castles: 0, missions: 0 }));
  for (const group of Object.values(state.map.settlements)) {
    if (group.spaces.every((id) => state.tiles[id])) continue;
    for (const id of group.spaces) {
      const tile = state.tiles[id];
      if (!tile) continue;
      state.scores[tile.player] += tile.houses;
      add[tile.player].incomplete += tile.houses;
    }
  }
  for (const holder of Object.values(state.castles)) {
    if (holder == null) continue;
    state.scores[holder] += 5;
    add[holder].castles += 5;
  }
  state.names.forEach((_, seat) => {
    if (state.mapId === 'ireland' && state.rules.privateMissionTiming !== 'end') return;
    for (const card of state.missions[seat]) {
      const points = missionPoints(state, seat, card);
      state.scores[seat] += points;
      add[seat].missions += points;
    }
  });
  state.breakdown = add;
  state.phase = 'over';
  state.turn = -1;
  state.winners = breakTies(state);
  const names = state.winners.map((seat) => state.names[seat]).join(' and ');
  say(state, null, state.winners.length > 1 ? `${names} share the win.` : `${names} wins.`);
}

export function breakTies(state) {
  const leaders = seatsAt(state.scores, Math.max(...state.scores));
  if (leaders.length <= 1 || state.rules.finalTieBreak === 'shared') return leaders;
  const primary = state.map.spaces.find((s) => s.tiebreak === 1);
  const secondary = state.map.spaces.find((s) => s.tiebreak === 2);
  const primaryHolder = primary ? state.castles[primary.id] : null;
  if (primaryHolder != null && leaders.includes(primaryHolder)) return [primaryHolder];
  if (secondary?.kind === 'tower') {
    const counts = state.names.map((_, seat) => (state.map.neighbors[secondary.id] ?? []).filter((id) => state.tiles[id]?.player === seat).length);
    const best = Math.max(...counts);
    if (best <= 0) return leaders;
    return seatsAt(counts, best);
  }
  const secondHolder = secondary ? state.castles[secondary.id] : null;
  if (secondHolder != null) return [secondHolder];
  return leaders;
}

function seatsAt(values, target) {
  return values.map((value, seat) => (value === target ? seat : -1)).filter((seat) => seat >= 0);
}

export function missionMet(state, seat, card) {
  if (card.kind === 'bonus') return true;
  if (card.kind === 'adjacent') return most(state, seat, (who) => adjacentTo(state, who, card.spaceId));
  if (card.kind === 'most-cathedrals') return most(state, seat, (who) => cathedralsVisited(state, who));
  if (card.kind === 'most-castles') return most(state, seat, (who) => castlesHeld(state, who));
  if (card.kind === 'most-ports') return most(state, seat, (who) => countSpaces(state, who, (s) => s.port));
  if (card.kind === 'longest-coast') return most(state, seat, (who) => longestRun(state, who, (s) => s.coast, sharesShore));
  if (card.kind === 'border') return most(state, seat, (who) => countSpaces(state, who, (s) => s.border));
  if (card.kind === 'small-own') return most(state, seat, (who) => settlementCount(state, who, 1, true));
  if (card.kind === 'medium-own') return most(state, seat, (who) => settlementCount(state, who, 2, true));
  if (card.kind === 'medium-presence') return most(state, seat, (who) => settlementCount(state, who, 2, false));
  if (card.kind === 'large-presence') return most(state, seat, (who) => settlementCount(state, who, 3, false));
  if (card.kind === 'largest') return most(state, seat, (who) => maxCluster(state, who, card.farm));
  if (card.kind === 'most-clusters') return most(state, seat, (who) => clusters(state, who, card.farm).filter((size) => size >= 3).length);
  if (card.kind === 'count-settlements') return settlementCount(state, seat, card.size, card.own) >= card.n;
  if (card.kind === 'coast-run') return longestRun(state, seat, (s) => s.coast, sharesShore) >= card.n;
  if (card.kind === 'offshore') return countSpaces(state, seat, (s) => s.offshore) >= card.n;
  if (card.kind === 'around-one') return bestAround(state, seat, card.site) >= card.n;
  if (card.kind === 'link') return bestLink(state, seat, card.site) >= card.n;
  if (card.kind === 'clusters-n') return clusters(state, seat, card.farm).filter((size) => size >= 3).length >= card.n;
  return false;
}

function missionPoints(state, seat, card) {
  if (!missionMet(state, seat, card)) return 0;
  if (card.first != null) return card.first;
  return card.points ?? 0;
}

function most(state, seat, valueOf) {
  const mine = valueOf(seat);
  if (!state.rules.zeroSatisfiesMost && mine <= 0) return false;
  return state.names.every((_, other) => other === seat || mine >= valueOf(other));
}

function adjacentTo(state, seat, spaceId) {
  return (state.map.neighbors[spaceId] ?? []).filter((id) => state.tiles[id]?.player === seat).length;
}

function cathedralsVisited(state, seat) {
  return Object.values(state.visited).filter((list) => list.includes(seat)).length;
}

function castlesHeld(state, seat) {
  return Object.values(state.castles).filter((holder) => holder === seat).length;
}

function countSpaces(state, seat, pred) {
  return state.map.spaces.filter((s) => pred(s) && state.tiles[s.id]?.player === seat).length;
}

function settlementCount(state, seat, size, own) {
  let count = 0;
  for (const group of Object.values(state.map.settlements)) {
    if (group.size !== size) continue;
    const mine = group.spaces.filter((id) => state.tiles[id]?.player === seat).length;
    if (own ? mine === group.spaces.length : mine > 0) count += 1;
  }
  return count;
}

function clusters(state, seat, kind) {
  const seen = new Set();
  const sizes = [];
  for (const [id, tile] of Object.entries(state.tiles)) {
    if (seen.has(id) || tile.player !== seat || tile.kind !== kind) continue;
    sizes.push(flood(state, id, seen, (other) => other.player === seat && other.kind === kind));
  }
  return sizes;
}

function maxCluster(state, seat, kind) {
  const sizes = clusters(state, seat, kind);
  return sizes.length ? Math.max(...sizes) : 0;
}

function clusterSize(state, spaceId, seat, kind) {
  return flood(state, spaceId, new Set(), (tile) => tile.player === seat && tile.kind === kind);
}

/** Two neighbouring coast spaces follow the same shore when one sea position touches both of them. */
function sharesShore(a, b) {
  return a.sea.some((id) => b.sea.includes(id));
}

function longestRun(state, seat, pred, linked = () => true) {
  const ids = state.map.spaces.filter((s) => pred(s) && state.tiles[s.id]?.player === seat).map((s) => s.id);
  const set = new Set(ids);
  const seen = new Set();
  let best = 0;
  for (const id of ids) {
    if (seen.has(id)) continue;
    let size = 0;
    const queue = [id];
    seen.add(id);
    while (queue.length) {
      const cur = queue.pop();
      size += 1;
      for (const nb of state.map.neighbors[cur] ?? []) {
        if (!set.has(nb) || seen.has(nb) || !linked(state.map.byId[cur], state.map.byId[nb])) continue;
        seen.add(nb);
        queue.push(nb);
      }
    }
    best = Math.max(best, size);
  }
  return best;
}

function bestAround(state, seat, kind) {
  let best = 0;
  for (const site of state.map.spaces) {
    if (site.kind !== kind) continue;
    const count = (state.map.neighbors[site.id] ?? []).filter((id) => state.tiles[id]?.player === seat).length;
    best = Math.max(best, count);
  }
  return best;
}

function bestLink(state, seat, kind) {
  const seen = new Set();
  let best = 0;
  for (const [id, tile] of Object.entries(state.tiles)) {
    if (tile.player !== seat || seen.has(id)) continue;
    const members = [];
    flood(state, id, seen, (other) => other.player === seat, members);
    const sites = new Set();
    for (const member of members) {
      for (const nb of state.map.neighbors[member] ?? []) {
        if (state.map.byId[nb]?.kind === kind) sites.add(nb);
      }
    }
    best = Math.max(best, sites.size);
  }
  return best;
}

function flood(state, start, seen, pred, members = null) {
  const queue = [start];
  seen.add(start);
  let size = 0;
  while (queue.length) {
    const cur = queue.pop();
    size += 1;
    members?.push(cur);
    for (const nb of state.map.neighbors[cur] ?? []) {
      const tile = state.tiles[nb];
      if (!tile || seen.has(nb) || !pred(tile)) continue;
      seen.add(nb);
      queue.push(nb);
    }
  }
  return size;
}

function legalSpaces(state, tile) {
  const open = state.map.spaces.filter((s) => placeable(s.kind) && !state.tiles[s.id]);
  if (tile.kind === 'settlement') return open.filter((s) => s.kind === 'settlement');
  const normal = open.filter((s) => s.kind === tile.kind || s.kind === 'blank');
  if (normal.length) return normal;
  const other = tile.kind === 'food' ? 'energy' : 'food';
  return open.filter((s) => s.kind === other);
}

function placeable(kind) {
  return kind === 'food' || kind === 'energy' || kind === 'blank' || kind === 'settlement';
}

function optionsFor(state, seat) {
  if (state.phase === 'over' || seat !== state.turn) return [];
  if (state.phase === 'mark') {
    return state.public
      .filter((row) => state.rules.x2OnScoredMission || !row.claims.some((claim) => claim.seat === seat))
      .map((row) => ({ type: 'mark', missionId: row.card.id, title: row.card.title, hint: row.card.first }));
  }
  if (state.phase === 'pick') {
    return state.reserve[seat].map((tile, handIndex) => ({ type: 'pick', handIndex, hint: tile.houses || 1, tile }));
  }
  const options = [];
  state.hand[seat].forEach((tile, handIndex) => {
    for (const space of legalSpaces(state, tile)) options.push({ type: 'place', spaceId: space.id, handIndex, hint: 0 });
  });
  return options;
}

/** Hints use only what the seat can see. A card drawn by the move counts as a card, never by its face. */
function withHints(state, seat, options) {
  return options.map((option) => {
    if (option.type !== 'place') return option;
    const result = apply(state, seat, option);
    if (!result.ok) return option;
    const after = result.state;
    let hint = after.scores[seat] - state.scores[seat];
    hint += 5 * (castlesHeld(after, seat) - castlesHeld(state, seat));
    hint += 2 * (after.missions[seat].length - state.missions[seat].length);
    hint += missionOutlook(after, seat, state.missions[seat]) - missionOutlook(state, seat, state.missions[seat]);
    return { ...option, hint };
  });
}

function missionOutlook(state, seat, cards) {
  return cards.reduce((sum, card) => sum + missionPoints(state, seat, card), 0);
}

export function viewOf(state, seat) {
  const you = Number.isInteger(seat) ? seat : -1;
  const reveal = state.phase === 'over';
  const options = you === state.turn ? withHints(state, you, optionsFor(state, you)) : [];
  return {
    mapId: state.mapId,
    names: state.names,
    you,
    turn: state.turn,
    phase: state.phase,
    over: state.phase === 'over',
    winners: state.winners,
    scores: state.scores.slice(),
    breakdown: state.breakdown,
    spaces: state.map.spaces.map((s) => ({
      id: s.id,
      q: s.q,
      r: s.r,
      kind: s.kind,
      name: s.name,
      settlement: s.settlement,
      settlementSize: s.settlementSize,
      port: s.port,
      offshore: s.offshore,
      coast: s.coast,
      border: s.border,
      tiebreak: s.tiebreak,
      bonus: state.towerBonus[s.id] ?? '',
      tile: state.tiles[s.id] ?? null,
      holder: s.kind === 'castle' ? state.castles[s.id] : null,
      visitors: s.kind === 'cathedral' ? (state.visited[s.id] ?? []).slice() : [],
      secured: s.kind === 'castle' ? secured(state, s.id) : false,
    })),
    public: state.public.map((row) => ({
      ...row.card,
      claims: row.claims,
      marker: state.marker.map((id, owner) => (id === row.card.id ? owner : -1)).filter((owner) => owner >= 0),
    })),
    hands: state.hand.map((tiles, owner) => (reveal || state.rules.openHands || owner === you ? tiles : tiles.length)),
    missions: state.missions.map((cards, owner) => (reveal || owner === you ? cards : cards.length)),
    supply: state.supply.map((tiles) => tiles.length),
    reserve: state.reserve.map((tiles, owner) => (owner === you && maySeeReserve(state, you) ? sorted(tiles) : tiles.length)),
    deck: state.deck.length,
    privateDeck: state.privateDeck.length,
    options,
    log: state.log.slice(-40),
  };
}

/** Scotland: the owner may look at any time. Ireland: only during setup, so until their first tile is down. */
function maySeeReserve(state, seat) {
  return state.mapId !== 'ireland' || !Object.values(state.tiles).some((tile) => tile.player === seat);
}

/** Sorted, so the list shows which tiles were set aside but not which comes next. */
function sorted(tiles) {
  return [...tiles].sort((a, b) => a.kind.localeCompare(b.kind) || a.houses - b.houses);
}

function secured(state, castleId) {
  const holder = state.castles[castleId];
  if (holder == null) return false;
  const empty = (state.map.neighbors[castleId] ?? [])
    .map((id) => state.map.byId[id])
    .filter((s) => s && placeable(s.kind) && !state.tiles[s.id]);
  const totals = castleCounts(state, castleId);
  return state.names.every((_, seat) => {
    if (seat === holder) return true;
    const tiles = totals[seat].tiles + empty.length;
    const farms = totals[seat].farms + empty.filter((s) => s.kind === 'food' || s.kind === 'energy' || s.kind === 'blank').length;
    if (tiles > totals[holder].tiles) return false;
    if (tiles === totals[holder].tiles && farms > totals[holder].farms) return false;
    return true;
  });
}

function say(state, seat, text) {
  state.log.push({ seat, text });
}

function tileName(tile) {
  if (tile.kind === 'settlement') return `a ${tile.houses}-house settlement`;
  if (tile.kind === 'food') return 'a food farm';
  return 'an energy farm';
}

function spaceName(space) {
  if (space.name) return space.name;
  if (space.port) return 'a port';
  if (space.offshore) return 'an offshore farm';
  if (space.kind === 'settlement') return 'a settlement space';
  if (space.kind === 'blank') return 'a blank space';
  if (space.kind === 'food') return 'a food space';
  return 'an energy space';
}

function next(rng) {
  rng.state = (rng.state + 0x6D2B79F5) >>> 0;
  let t = Math.imul(rng.state ^ (rng.state >>> 15), 1 | rng.state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffle(rng, list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next(rng) * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function actingSeat(state) {
  return state.phase === 'over' ? null : state.turn;
}
