import assert from 'node:assert/strict';
import test from 'node:test';
import { auditMap, getMap } from '../shared/board.js';
import { chooseAction } from '../shared/bot.js';
import { irelandCards, scotlandCards } from '../shared/cards.js';
import { apply, breakTies, createGame, missionMet, rankSettlement, viewOf } from '../shared/rules.js';

const food = () => ({ kind: 'food', houses: 0 });
const energy = () => ({ kind: 'energy', houses: 0 });
const house = (houses) => ({ kind: 'settlement', houses });

function cell(q, r, extra = {}) {
  return {
    id: `${q},${r}`,
    q,
    r,
    kind: 'blank',
    name: '',
    settlement: '',
    settlementSize: 0,
    port: false,
    offshore: false,
    coast: false,
    border: false,
    tiebreak: 0,
    cover: false,
    ...extra,
  };
}

function line(kinds, r, extra = {}) {
  return kinds.map((kind, q) => cell(q, r, { kind, ...extra }));
}

function game(spaces, preset = {}, rules = {}, names = ['A', 'B'], mapId = 'custom') {
  return createGame({
    names,
    map: { id: mapId, spaces },
    preset: { hands: names.map(() => []), supply: names.map(() => []), turn: 0, ...preset },
    first: preset.turn ?? 0,
    rules,
    seed: 1,
  });
}

function place(state, spaceId, handIndex = 0) {
  const result = apply(state, state.turn, { type: 'place', spaceId, handIndex });
  assert.equal(result.ok, true, result.error);
  return result.state;
}

function scoresOf(state) {
  return state.scores.slice();
}

test('both maps match the published counts, and every site can be reached', () => {
  assert.deepEqual(auditMap('scotland').spaces > 0, true);
  const scotland = auditMap('scotland');
  const ireland = auditMap('ireland');
  assert.deepEqual(scotland, { spaces: 143, placeable: 114 });
  assert.deepEqual(ireland, { spaces: 150, placeable: 124 });
  for (const mapId of ['scotland', 'ireland']) {
    for (const players of [2, 3, 4]) {
      const map = getMap(mapId, players);
      const open = (s) => ['food', 'energy', 'blank', 'settlement'].includes(s.kind);
      const near = (s) => map.neighbors[s.id].map((id) => map.byId[id]);
      for (const site of map.spaces.filter((s) => !open(s))) {
        assert.ok(near(site).some(open), `${mapId} ${players}: ${site.name} ${site.id}`);
      }
      assert.ok(map.spaces.filter(open).every((s) => near(s).filter((n) => n.kind === 'castle').length <= 1));
    }
  }
  const full = getMap('scotland', 4);
  const beside = (s, name) => full.neighbors[s.id].some((id) => full.byId[id].name === name);
  assert.ok(full.spaces.some((s) => s.kind === 'energy' && beside(s, 'Neidpath Castle') && beside(s, 'Edinburgh Cathedral')));
  for (const item of scotlandCards()) {
    if (item.kind === 'adjacent') assert.equal(full.byId[item.spaceId].name, item.title);
  }
  const two = getMap('scotland', 2);
  assert.equal(two.spaces.filter((s) => s.kind === 'castle').length, 15);
  assert.equal(two.spaces.some((s) => s.cover), false);
  const card = scotlandCards().find((item) => item.id === 'edinburgh-cathedral');
  assert.equal(card.kind, 'adjacent');
  assert.equal(scotlandCards().length, 32);
  assert.equal(irelandCards().length, 12);
  for (const id of ['link-towers', 'link-castles']) {
    const link = irelandCards().find((item) => item.id === id);
    assert.deepEqual([link.first, link.second], [12, 8]);
  }
});

test('farms score the size of the cluster, including a join', () => {
  const spaces = [...line(Array(8).fill('blank'), 0), ...line(Array(8).fill('blank'), 2)];
  // Supply is popped from the end, so the stopper sits at the front.
  let state = game(spaces, {
    hands: [[energy()], [energy()]],
    supply: [
      [food(), ...Array(7).fill(0).map(energy)],
      [food(), ...Array(7).fill(0).map(energy)],
    ],
  });
  const chain = [];
  for (let i = 0; i < 8; i += 1) {
    const before = state.scores[0];
    state = place(state, `${i},0`);
    chain.push(state.scores[0] - before);
    state = place(state, `${i},2`);
  }
  assert.deepEqual(chain, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(chain.reduce((sum, n) => sum + n, 0), 36);

  const joinSpaces = [...line(Array(6).fill('blank'), 0), ...line(Array(6).fill('blank'), 3)];
  let joined = game(joinSpaces, {
    hands: [[food()], [food()]],
    supply: [
      [food(), food(), food(), food(), food(), food()],
      [food(), food(), food(), food(), food(), food()],
    ],
  });
  const order = [0, 1, 3, 4, 5, 2];
  let joinedScore = 0;
  for (const q of order) {
    const before = joined.scores[0];
    joined = place(joined, `${q},0`);
    joinedScore = joined.scores[0] - before;
    joined = place(joined, `${q},3`);
  }
  assert.equal(joinedScore, 6);
});

test('a one-space port scores houses plus one, and the port is not scored again', () => {
  const port = cell(0, 0, { kind: 'settlement', settlement: 'p', settlementSize: 1, port: true });
  let state = game([port, cell(3, 0, { kind: 'blank' })], {
    hands: [[house(4)], [food()]],
    supply: [[food()], [food()]],
  });
  state = place(state, '0,0');
  assert.equal(state.scores[0], 5);

  const medium = [
    cell(0, 0, { kind: 'settlement', settlement: 'm', settlementSize: 2, port: true }),
    cell(1, 0, { kind: 'settlement', settlement: 'm', settlementSize: 2 }),
    cell(4, 0, { kind: 'blank' }),
  ];
  let again = game(medium, {
    hands: [[house(1)], [house(1)]],
    supply: [[food()], [food()]],
  });
  again = place(again, '0,0');
  assert.equal(again.scores[0], 1);
  again = place(again, '1,0');
  assert.deepEqual(scoresOf(again), [6, 3]);
});

test('settlement prizes follow the rank table, and the completer loses ties', () => {
  const split = rankSettlement([1, 1], 0, 2);
  assert.equal(split.get(0) + split.get(1), 8);
  const alone = rankSettlement([2], 0, 2);
  assert.equal(alone.get(0), 8);
  assert.equal(rankSettlement([1, 0, 0], 0, 3).get(0), 13);
  assert.equal(rankSettlement([4], 0, 4).get(0), 25);

  const large = rankSettlement([1, 1, 1], 2, 3);
  assert.deepEqual([large.get(0), large.get(1), large.get(2)], [8, 5, 0]);

  const tenA = rankSettlement([2, 1, 1], 0, 3);
  const tenC = rankSettlement([2, 1, 1], 2, 3);
  const tenB = rankSettlement([2, 1, 1], 1, 3);
  assert.equal(tenA.get(0), 8);
  assert.equal(tenA.get(1), 5);
  assert.equal(tenC.get(1), 5);
  assert.equal(tenB.get(2), 5);

  const elevenA = rankSettlement([3, 3, 1], 0, 3);
  const elevenB = rankSettlement([3, 3, 1], 1, 3);
  assert.deepEqual([elevenA.get(1), elevenA.get(0), elevenA.get(2)], [8, 5, 0]);
  assert.deepEqual([elevenB.get(0), elevenB.get(1)], [8, 5]);

  const twelveC = rankSettlement([2, 2, 3], 2, 3);
  const twelveA = rankSettlement([2, 2, 3], 0, 3);
  assert.equal(twelveC.get(2), 8);
  assert.equal(twelveC.get(0), 5);
  assert.equal(twelveA.get(1), 5);

  const sprawl = rankSettlement([4, 4], 1, 4);
  assert.deepEqual([sprawl.get(0), sprawl.get(1)], [17, 8]);
});

test('a completed settlement pays those prizes on the board', () => {
  const spaces = [0, 1, 2].map((q) => cell(q, 0, { kind: 'settlement', settlement: 'L', settlementSize: 3 }));
  spaces.push(cell(0, 3, { kind: 'blank' }), cell(1, 3, { kind: 'blank' }));
  let state = game(spaces, {
    hands: [[house(1)], [house(1)], [house(1)]],
    supply: [[food()], [food()], [food()]],
  }, {}, ['A', 'B', 'C']);
  state = place(state, '0,0');
  state = place(state, '1,0');
  state = place(state, '2,0');
  assert.deepEqual(scoresOf(state), [8, 5, 0]);

  const four = [0, 1, 2, 3].map((q) => cell(q, 0, { kind: 'settlement', settlement: 'S', settlementSize: 4 }));
  four.push(cell(0, 3, { kind: 'blank' }));
  let ireland = game(four, {
    hands: [[house(2)], [house(3)]],
    supply: [[food(), house(2)], [food(), house(1)]],
  }, {}, ['A', 'B'], 'ireland');
  ireland = place(ireland, '0,0');
  ireland = place(ireland, '1,0');
  ireland = place(ireland, '2,0');
  ireland = place(ireland, '3,0');
  assert.deepEqual(scoresOf(ireland), [17, 8]);
});

test('an incomplete settlement scores its houses at the end and nothing else', () => {
  const spaces = [
    cell(0, 0, { kind: 'settlement', settlement: 'm', settlementSize: 2 }),
    cell(1, 0, { kind: 'settlement', settlement: 'm', settlementSize: 2 }),
  ];
  let state = game(spaces, { hands: [[house(3)], []], supply: [[], []] });
  state = place(state, '0,0');
  assert.equal(state.phase, 'over');
  assert.equal(state.scores[0], 3);
  assert.equal(state.breakdown[0].incomplete, 3);
});

test('castles go to the most tiles, then the most farms, and the active player loses a tie', () => {
  const around = [
    cell(0, 0, { kind: 'castle', name: 'Keep' }),
    cell(1, 0, { kind: 'blank' }),
    cell(0, 1, { kind: 'blank' }),
    cell(1, -1, { kind: 'settlement', settlement: 's', settlementSize: 1 }),
    cell(-1, 0, { kind: 'blank' }),
    cell(-1, 1, { kind: 'settlement', settlement: 't', settlementSize: 1 }),
    cell(5, 0, { kind: 'blank' }),
    cell(5, 2, { kind: 'blank' }),
  ];
  let blue = game(around, {
    hands: [[food()], [food()]],
    supply: [[food()], [food()]],
  });
  blue = place(blue, '1,0');
  blue = place(blue, '0,1');
  assert.equal(blue.castles['0,0'], 0);

  let red = game(around, {
    hands: [[house(1)], [food()]],
    supply: [[food()], [food()]],
  });
  red = place(red, '1,-1');
  red = place(red, '0,1');
  assert.equal(red.castles['0,0'], 1);

  let mixed = game(around, {
    hands: [[food()], [food()]],
    supply: [[food(), food()], [food(), house(1)]],
  });
  mixed = place(mixed, '1,0');
  mixed = place(mixed, '0,1');
  assert.equal(mixed.castles['0,0'], 0);
  mixed = place(mixed, '5,0');
  mixed = place(mixed, '1,-1');
  assert.equal(mixed.castles['0,0'], 1);

  let houses = game(around, {
    hands: [[house(1)], [house(2)]],
    supply: [[food()], [food()]],
  });
  houses = place(houses, '1,-1');
  houses = place(houses, '-1,1');
  assert.equal(houses.castles['0,0'], 0);

  let reached = game(around, {
    hands: [[house(1)], [house(1)]],
    supply: [[food(), energy()], [food(), energy()]],
  });
  reached = place(reached, '1,-1');
  reached = place(reached, '-1,1');
  reached = place(reached, '-1,0');
  reached = place(reached, '1,0');
  assert.equal(reached.castles['0,0'], 0);

  let farms = game(around, {
    hands: [[house(1)], [food()]],
    supply: [[food(), house(1)], [food(), food()]],
  });
  farms = place(farms, '1,-1');
  farms = place(farms, '1,0');
  farms = place(farms, '-1,1');
  farms = place(farms, '0,1');
  assert.equal(farms.castles['0,0'], 1);

  let lone = game([
    cell(0, 0, { kind: 'castle', name: 'Keep' }),
    cell(1, 0, { kind: 'blank' }),
  ], {
    hands: [[food()], [food()]],
    supply: [[food()], [food()]],
  });
  lone = place(lone, '1,0');
  assert.equal(lone.castles['0,0'], 0);
  const seen = viewOf(lone, 0).spaces.find((s) => s.id === '0,0');
  assert.equal(seen.secured, true);
});

test('scotland missions use most, ignore zero, and ignore a second cathedral visit', () => {
  const cathedral = cell(0, 0, { kind: 'cathedral', name: 'Dumfries Cathedral' });
  const spaces = [
    cathedral,
    cell(1, 0, { kind: 'food' }),
    cell(0, 1, { kind: 'food' }),
    cell(1, -1, { kind: 'settlement', settlement: 's', settlementSize: 1 }),
    cell(0, -1, { kind: 'food' }),
    cell(-1, 0, { kind: 'food' }),
    cell(-1, 1, { kind: 'food' }),
    cell(3, 0, { kind: 'settlement', settlement: 'live', settlementSize: 1 }),
    cell(5, 0, { kind: 'settlement', settlement: 'gone', settlementSize: 2, cover: true }),
    cell(6, 0, { kind: 'settlement', settlement: 'gone', settlementSize: 2, cover: true }),
    cell(4, 2, { kind: 'blank' }),
  ];
  const tiles = {
    '1,0': { player: 0, kind: 'food', houses: 0 },
    '0,1': { player: 0, kind: 'food', houses: 0 },
    '1,-1': { player: 0, kind: 'settlement', houses: 1 },
    '0,-1': { player: 1, kind: 'food', houses: 0 },
    '-1,0': { player: 1, kind: 'food', houses: 0 },
    '-1,1': { player: 1, kind: 'food', houses: 0 },
  };
  const dumfries = { id: 'dumfries', title: 'Dumfries', kind: 'adjacent', spaceId: '0,0', points: 5 };
  const state = game(spaces, { tiles, hands: [[food()], [food()]], supply: [[food()], [food()]] }, {}, ['A', 'B'], 'scotland');
  assert.equal(missionMet(state, 0, dumfries), true);
  assert.equal(missionMet(state, 1, dumfries), true);

  const medium = { id: 'medium-own', kind: 'medium-own', points: 5 };
  const presence = { id: 'medium-presence', kind: 'medium-presence', points: 5 };
  const partial = game([
    cell(0, 0, { kind: 'settlement', settlement: 'm', settlementSize: 2 }),
    cell(1, 0, { kind: 'settlement', settlement: 'm', settlementSize: 2 }),
  ], {
    tiles: { '0,0': { player: 0, kind: 'settlement', houses: 1 } },
    hands: [[food()], [food()]],
    supply: [[food()], [food()]],
  }, {}, ['A', 'B'], 'scotland');
  assert.equal(missionMet(partial, 0, medium), false);
  assert.equal(missionMet(partial, 0, presence), true);

  const bonus = { id: 'bonus-1', kind: 'bonus', points: 3 };
  let ended = game([cell(0, 0, { kind: 'blank' })], {
    hands: [[food()], []],
    supply: [[], []],
    missions: [[bonus], []],
  }, {}, ['A', 'B'], 'scotland');
  ended = place(ended, '0,0');
  assert.equal(ended.scores[0], 1 + 3);

  let visit = game([
    cell(0, 0, { kind: 'cathedral', name: 'Edinburgh Cathedral' }),
    cell(1, 0, { kind: 'blank' }),
    cell(0, 1, { kind: 'blank' }),
    cell(3, 0, { kind: 'blank' }),
  ], {
    hands: [[food()], [food()]],
    supply: [[food(), food()], [food(), food()]],
    deck: [{ id: 'one', kind: 'bonus', points: 3 }, { id: 'two', kind: 'bonus', points: 3 }],
  }, {}, ['A', 'B'], 'scotland');
  visit = place(visit, '1,0');
  assert.equal(visit.missions[0].length, 1);
  visit = place(visit, '3,0');
  visit = place(visit, '0,1');
  assert.equal(visit.missions[0].length, 1);

  const covered = game(spaces, { hands: [[food()], [food()]], supply: [[food()], [food()]] }, {}, ['A', 'B'], 'scotland');
  assert.equal(covered.map.settlements.gone, undefined);
  assert.equal(missionMet(covered, 0, { kind: 'medium-own' }), false);

  const zeros = game([cell(0, 0, { kind: 'blank', port: true })], {
    hands: [[food()], [food()]],
    supply: [[food()], [food()]],
  });
  assert.equal(missionMet(zeros, 0, { kind: 'most-ports' }), false);
  const allowed = game([cell(0, 0, { kind: 'blank', port: true })], {
    hands: [[food()], [food()]],
    supply: [[food()], [food()]],
  }, { zeroSatisfiesMost: true });
  assert.equal(missionMet(allowed, 0, { kind: 'most-ports' }), true);
});

test('setup removes the published tiles and keeps equal placements', () => {
  const scotland = createGame({ names: ['A', 'B', 'C', 'D'], mapId: 'scotland', seed: 2, first: 0 });
  for (const seat of scotland.hand) {
    assert.equal(seat.length, 1);
  }
  assert.equal(scotland.reserve[0].length, 2);
  assert.equal(scotland.hand[0].length + scotland.supply[0].length, 25);
  const pile = [...scotland.hand[0], ...scotland.supply[0], ...scotland.reserve[0]];
  assert.equal(pile.filter((t) => t.kind === 'food').length, 9);
  assert.equal(pile.filter((t) => t.kind === 'energy').length, 9);
  const houses = (tiles) => tiles.filter((t) => t.kind === 'settlement').map((t) => t.houses).sort().join('');
  assert.equal(houses(pile), '111223344');
  for (const names of [['A', 'B'], ['A', 'B', 'C']]) {
    const whole = createGame({ names, mapId: 'scotland', seed: 2, first: 0 });
    const set = [...whole.hand[0], ...whole.supply[0], ...whole.reserve[0]];
    assert.equal(set.length, 36);
    assert.equal(houses(set), '111222333444');
  }

  const ireland = createGame({ names: ['A', 'B', 'C', 'D'], mapId: 'ireland', seed: 3, first: 0 });
  assert.equal(ireland.reserve[0].length, 4);
  assert.equal(ireland.hand[0].length + ireland.supply[0].length, 23);
  assert.equal(ireland.public.length, 8);
  assert.equal(ireland.privateDeck.length, 4);
  assert.equal(Object.keys(ireland.towerBonus).length, 14);
  const own = viewOf(ireland, 0);
  assert.equal(own.reserve[0].length, 4);
  assert.equal(own.reserve[1], 4);
  assert.equal(viewOf(ireland, null).reserve[0], 4);
  const begun = apply(ireland, 0, chooseAction(own)).state;
  assert.equal(viewOf(begun, 0).reserve[0], begun.reserve[0].length);
  assert.equal(viewOf(begun, 1).reserve[1].length, 4);
  const north = apply(scotland, 0, chooseAction(viewOf(scotland, 0))).state;
  assert.equal(viewOf(north, 0).reserve[0].length, 2);
  assert.equal(typeof own.hands[1], 'number');
  assert.ok(Array.isArray(own.hands[0]));
});

test('ireland towers, the doubling marker and link missions', () => {
  const towers = [
    cell(1, 0, { kind: 'tower', name: 'Score A' }),
    cell(0, 1, { kind: 'tower', name: 'Score B' }),
    cell(1, -1, { kind: 'tower', name: 'Thirteen A' }),
    cell(0, -1, { kind: 'tower', name: 'Thirteen B' }),
    cell(4, 0, { kind: 'tower', name: 'Thirteen C' }),
    cell(0, 0, { kind: 'blank' }),
    cell(6, 0, { kind: 'blank' }),
  ];
  let scored = game(towers, {
    hands: [[food()], [food()]],
    supply: [[food()], [food()]],
    towers: { '1,0': 'score3', '0,1': 'score3', '1,-1': 'thirteen', '0,-1': 'thirteen', '4,0': 'thirteen' },
  }, {}, ['A', 'B'], 'ireland');
  scored = place(scored, '0,0');
  assert.equal(scored.scores[0], 7);

  let mission = game([
    cell(0, 0, { kind: 'tower' }),
    cell(1, 0, { kind: 'blank' }),
    cell(0, 1, { kind: 'blank' }),
    cell(3, 0, { kind: 'blank' }),
  ], {
    hands: [[food()], [food()]],
    supply: [[food(), food()], [food(), food()]],
    towers: { '0,0': 'mission' },
    privateDeck: [{ id: 'p1', kind: 'offshore', n: 1, first: 8, second: 5 }, { id: 'p2', kind: 'offshore', n: 9, first: 8, second: 5 }],
  }, {}, ['A', 'B'], 'ireland');
  mission = place(mission, '1,0');
  assert.equal(mission.missions[0].length, 1);
  mission = place(mission, '3,0');
  mission = place(mission, '0,1');
  assert.equal(mission.missions[0].length, 1);

  const doubles = [
    cell(1, 0, { kind: 'tower' }),
    cell(0, 1, { kind: 'tower' }),
    cell(0, 0, { kind: 'blank', offshore: true }),
    cell(1, 1, { kind: 'blank' }),
    cell(4, 0, { kind: 'blank' }),
  ];
  let marked = game(doubles, {
    hands: [[food()], [food()]],
    supply: [[food()], [food()]],
    towers: { '1,0': 'double', '0,1': 'double' },
    public: [
      { id: 'easy', title: 'Easy', kind: 'offshore', n: 1, first: 8, second: 5 },
      { id: 'later', title: 'Later', kind: 'around-one', site: 'tower', n: 2, first: 8, second: 5 },
    ],
  }, {}, ['A', 'B'], 'ireland');
  marked = place(marked, '0,0');
  assert.equal(marked.phase, 'mark');
  assert.equal(marked.scores[0], 2 + 8);
  assert.equal(apply(marked, 0, { type: 'mark', missionId: 'easy' }).ok, false);
  const chosen = apply(marked, 0, { type: 'mark', missionId: 'later' });
  assert.equal(chosen.ok, true, chosen.error);
  assert.equal(chosen.state.scores[0], 10);
  let later = place(chosen.state, '4,0');
  const stuck = apply(later, 0, { type: 'mark', missionId: 'later' });
  assert.equal(stuck.ok, false);
  later = place(later, '1,1');
  assert.equal(later.marker[0], 'later');
  assert.equal(later.phase, 'play');
  assert.equal(later.scores[0], 10 + 1 + 16);

  let chained = game([
    cell(1, 0, { kind: 'tower' }),
    cell(2, 1, { kind: 'tower' }),
    cell(0, 1, { kind: 'blank' }),
    cell(2, 0, { kind: 'blank' }),
    cell(3, 1, { kind: 'blank' }),
    cell(5, 0, { kind: 'blank' }),
  ], {
    hands: [[food()], [food()]],
    supply: [[food(), food()], [food(), food()]],
    reserve: [[{ kind: 'energy', houses: 0 }, { kind: 'food', houses: 0 }], []],
    towers: { '1,0': 'second', '2,1': 'second' },
  }, {}, ['A', 'B'], 'ireland');
  chained = place(chained, '0,1');
  assert.equal(chained.phase, 'bonus');
  chained = place(chained, '2,0');
  assert.equal(chained.phase, 'play');
  assert.equal(chained.turn, 1);
  assert.equal(chained.towersUsed[0].includes('2,1'), true);
  assert.equal(chained.reserve[0].length, 1);
  chained = place(chained, '5,0');
  chained = place(chained, '3,1');
  assert.equal(chained.phase, 'play');
  assert.equal(chained.reserve[0].length, 1);

  const castles = [];
  for (let q = 0; q < 7; q += 1) castles.push(cell(q, 0, { kind: 'blank' }));
  for (const q of [0, 2, 4, 6]) castles.push(cell(q, -1, { kind: 'castle', name: `Castle ${q}` }));
  const linked = game(castles, {
    tiles: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((q) => [`${q},0`, { player: 0, kind: 'food', houses: 0 }])),
    castles: { '0,-1': 1, '2,-1': 1, '4,-1': 1, '6,-1': 1 },
    hands: [[food()], [food()]],
    supply: [[food()], [food()]],
  }, {}, ['A', 'B'], 'ireland');
  assert.equal(missionMet(linked, 0, { kind: 'link', site: 'castle', n: 4 }), true);

  const shore = (q) => [`${q},-1`, `${q + 1},-1`];
  const coast = [0, 1, 2, 3, 4, 5, 6].map((q) => cell(q, 0, { kind: 'blank', coast: q % 2 === 0, sea: q % 2 ? [] : shore(q) }));
  const gapped = game(coast, {
    tiles: { '0,0': { player: 0, kind: 'food', houses: 0 }, '2,0': { player: 0, kind: 'food', houses: 0 }, '4,0': { player: 0, kind: 'food', houses: 0 }, '6,0': { player: 0, kind: 'food', houses: 0 } },
    hands: [[food()], [food()]],
    supply: [[food()], [food()]],
  }, {}, ['A', 'B'], 'ireland');
  assert.equal(missionMet(gapped, 0, { kind: 'coast-run', n: 4 }), false);
  const run = game(coast.map((s) => ({ ...s, coast: true, sea: shore(s.q) })), {
    tiles: { '0,0': { player: 0, kind: 'food', houses: 0 }, '1,0': { player: 0, kind: 'food', houses: 0 }, '2,0': { player: 0, kind: 'food', houses: 0 }, '3,0': { player: 0, kind: 'food', houses: 0 } },
    hands: [[food()], [food()]],
    supply: [[food()], [food()]],
  }, {}, ['A', 'B'], 'ireland');
  assert.equal(missionMet(run, 0, { kind: 'coast-run', n: 4 }), true);
  const split = { ...run, map: { ...run.map, byId: { ...run.map.byId, '2,0': { ...run.map.byId['2,0'], sea: ['2,1'] } } } };
  assert.equal(missionMet(split, 0, { kind: 'coast-run', n: 4 }), false);
});

test('a food farm may use an energy space only when nothing else is open', () => {
  const spaces = [cell(0, 0, { kind: 'energy' }), cell(1, 0, { kind: 'food' })];
  const open = game(spaces, { hands: [[food()], [food()]], supply: [[food()], [food()]] });
  assert.equal(apply(open, 0, { type: 'place', spaceId: '0,0' }).ok, false);
  const forced = game([cell(0, 0, { kind: 'energy' })], {
    hands: [[food()], [energy()]],
    supply: [[food()], [food()]],
  });
  assert.equal(apply(forced, 0, { type: 'place', spaceId: '0,0' }).ok, true);
  const stuck = game([cell(0, 0, { kind: 'castle' })], {
    hands: [[house(1)], [food()]],
    supply: [[food()], [food()]],
  });
  assert.match(apply(stuck, 0, { type: 'place', spaceId: '0,0' }).error, /cannot/);
  assert.equal(apply(stuck, 0, { type: 'discard' }).ok, false);
});

test('draw 3 returns the tiles that were not played', () => {
  let state = game([
    cell(0, 0, { kind: 'tower' }),
    cell(1, 0, { kind: 'blank' }),
    cell(3, 0, { kind: 'blank' }),
    cell(5, 0, { kind: 'blank' }),
  ], {
    hands: [[energy()], [food()]],
    supply: [[food(), food(), food(), energy(), energy()], [food()]],
    towers: { '0,0': 'draw3' },
  }, {}, ['A', 'B'], 'ireland');
  state = place(state, '1,0');
  assert.equal(state.hand[0].length, 3);
  const kept = state.hand[0][1];
  const before = state.supply[0].length;
  state = place(state, '5,0');
  state = place(state, '3,0', 1);
  assert.equal(state.tiles['3,0'].kind, kept.kind);
  assert.equal(state.supply[0].length, before + 1);
});

test('named sites break a tie, and can crown someone who is not tied for the score', () => {
  const scotland = [
    cell(0, 0, { kind: 'castle', name: 'Edinburgh Castle', tiebreak: 1 }),
    cell(2, 0, { kind: 'castle', name: 'Stirling Castle', tiebreak: 2 }),
  ];
  const tied = game(scotland, {
    scores: [10, 3, 10],
    castles: { '2,0': 1 },
    hands: [[], [], []],
    supply: [[], [], []],
  }, {}, ['A', 'B', 'C'], 'scotland');
  assert.deepEqual(breakTies(tied), [1]);
  tied.castles['0,0'] = 0;
  assert.deepEqual(breakTies(tied), [0]);
  const share = game(scotland, {
    scores: [10, 4, 10],
    hands: [[], [], []],
    supply: [[], [], []],
  }, { finalTieBreak: 'shared' }, ['A', 'B', 'C'], 'scotland');
  assert.deepEqual(breakTies(share), [0, 2]);

  const ireland = [
    cell(0, 0, { kind: 'castle', name: 'Blarney Castle', tiebreak: 1 }),
    cell(2, 0, { kind: 'tower', name: 'Hill of Tara', tiebreak: 2 }),
    cell(2, 1, { kind: 'blank' }),
    cell(3, 0, { kind: 'blank' }),
    cell(1, 1, { kind: 'blank' }),
  ];
  const tara = game(ireland, {
    scores: [10, 0, 10],
    tiles: { '2,1': { player: 1, kind: 'food', houses: 0 }, '3,0': { player: 1, kind: 'food', houses: 0 } },
    hands: [[], [], []],
    supply: [[], [], []],
  }, {}, ['A', 'B', 'C'], 'ireland');
  assert.deepEqual(breakTies(tara), [1]);
  const none = game(ireland, {
    scores: [10, 0, 10],
    hands: [[], [], []],
    supply: [[], [], []],
  }, {}, ['A', 'B', 'C'], 'ireland');
  assert.deepEqual(breakTies(none), [0, 2]);
  none.castles['0,0'] = 0;
  assert.deepEqual(breakTies(none), [0]);
});

test('a food tile on an empty board scores 1', () => {
  let state = game([cell(0, 0, { kind: 'food' }), cell(2, 0, { kind: 'food' })], {
    hands: [[food()], [food()]],
    supply: [[food()], [food()]],
  });
  state = place(state, '0,0');
  assert.equal(state.scores[0], 1);
});

test('a marker doubles a mission the second tile completes, but never one the first tile completed', () => {
  const spaces = [
    cell(1, 0, { kind: 'tower' }),
    cell(0, 1, { kind: 'tower' }),
    cell(1, -1, { kind: 'tower' }),
    cell(0, 0, { kind: 'blank' }),
    cell(5, 0, { kind: 'blank', offshore: true }),
    cell(8, 0, { kind: 'blank' }),
  ];
  const start = (rules, map = spaces) => {
    const state = game(map, {
      hands: [[food()], [food()]],
      supply: [[food()], [food()]],
      reserve: [[food()], []],
      towers: { '1,0': 'double', '0,1': 'double', '1,-1': 'second' },
      public: [
        { id: 'shore', title: 'Shore', kind: 'offshore', n: 1, first: 8, second: 5 },
        { id: 'far', title: 'Far', kind: 'offshore', n: 9, first: 8, second: 5 },
      ],
    }, rules, ['A', 'B'], 'ireland');
    return place(state, '0,0');
  };
  const run = (rules) => {
    let state = start(rules);
    state = apply(state, 0, { type: 'mark', missionId: 'shore' }).state;
    assert.equal(state.phase, 'bonus');
    return place(state, '5,0').scores[0];
  };
  assert.equal(run({}), 1 + 2 + 16);
  const done = start({}, spaces.map((s) => (s.id === '0,0' ? { ...s, offshore: true } : s)));
  assert.equal(done.scores[0], 2 + 8);
  assert.equal(apply(done, 0, { type: 'mark', missionId: 'shore' }).ok, false);
  assert.equal(run({ x2SameTurn: true, irelandTimingOrder: 'towers-first' }), 1 + 2 + 16);
});

test('the longest coastline follows the shore and does not cut across land', () => {
  const card = scotlandCards().find((item) => item.id === 'coast');
  for (const names of [['A', 'B', 'C'], ['A', 'B']]) {
    const start = createGame({ names, mapId: 'scotland', seed: 1, first: 0 });
    const own = (seat, ids) => Object.fromEntries(ids.map((id) => [id, { player: seat, kind: 'food', houses: 0 }]));
    const met = (mine, theirs) => {
      const state = { ...start, tiles: { ...own(0, mine), ...own(1, theirs) } };
      return [missionMet(state, 0, card), missionMet(state, 1, card)];
    };
    const rival = ['-4,10', '-3,10'];
    // Three spaces round the bay beside Edinburgh follow one shore.
    assert.deepEqual(met(['2,12', '3,12', '4,12'], rival), [true, false]);
    if (names.length === 2) continue;
    // North and south of the neck beside Kilberry: neighbours, but on different shores.
    assert.ok(start.map.neighbors['-4,12'].includes('-4,13'));
    assert.deepEqual(met(['-4,12', '-4,13'], rival), [false, true]);
    assert.deepEqual(met(['-5,12', '-4,12', '-4,13'], rival), [true, true]);
  }
});

test('hints do not reveal the card a move would draw', () => {
  const hints = (card) => viewOf(game([
    cell(0, 0, { kind: 'cathedral', name: 'Perth Cathedral' }),
    cell(1, 0, { kind: 'blank' }),
    cell(4, 0, { kind: 'blank' }),
  ], { hands: [[food()], [food()]], supply: [[food()], [food()]], deck: [card] }), 0).options.map((o) => o.hint);
  const bonus = hints({ id: 'bonus-1', kind: 'bonus', points: 3 });
  assert.deepEqual(hints({ id: 'ports', kind: 'most-ports', points: 5 }), bonus);
  assert.deepEqual(hints({ id: 'most-cathedrals', kind: 'most-cathedrals', points: 5 }), bonus);
  assert.ok(bonus[0] > bonus[1]);
});

test('every tile that can be dealt has a space', () => {
  for (const mapId of ['scotland', 'ireland']) {
    for (const names of [['A', 'B'], ['A', 'B', 'C'], ['A', 'B', 'C', 'D']]) {
      const state = createGame({ names, mapId, seed: 3, first: 0 });
      const tiles = names.flatMap((_, seat) => [...state.hand[seat], ...state.supply[seat], ...state.reserve[seat]]);
      const homes = (list) => list.filter((item) => item.kind === 'settlement').length;
      const spaces = state.map.spaces.filter((s) => ['food', 'energy', 'blank', 'settlement'].includes(s.kind));
      assert.ok(homes(tiles) <= homes(spaces), `${mapId} ${names.length} settlements`);
      assert.ok(tiles.length - homes(tiles) <= spaces.length - homes(spaces), `${mapId} ${names.length} farms`);
    }
  }
  assert.throws(() => createGame({ names: ['A', 'B'], map: { id: 'small', spaces: [cell(0, 0)] }, seed: 1 }), /too few spaces/);
});

test('the remaining rule settings change the game', () => {
  const alone = (rules) => {
    const spaces = [0, 1, 2, 3].map((q) => cell(q, 0, { kind: 'settlement', settlement: 'S', settlementSize: 4 }));
    const tiles = Object.fromEntries([0, 1, 2].map((q) => [`${q},0`, { player: 0, kind: 'settlement', houses: 1 }]));
    return place(game(spaces, { tiles, hands: [[house(1)], []] }, rules), '3,0').scores[0];
  };
  assert.equal(alone({}), 25);
  assert.equal(alone({ soloFourSpaceScore: 12 }), 12);

  const towers = (seed) => Object.values(createGame({ names: ['A', 'B'], mapId: 'ireland', seed, rules: { towerLayout: 'fixed' } }).towerBonus);
  assert.deepEqual(towers(1), towers(2));

  const met = { id: 'shore', title: 'Shore', kind: 'offshore', n: 1, first: 8, second: 5 };
  const secret = (rules) => {
    const state = place(game([cell(0, 0, { kind: 'blank', offshore: true }), cell(2, 0)], {
      hands: [[food()], [food()]], missions: [[met], []],
    }, rules, ['A', 'B'], 'ireland'), '0,0');
    return [state.scores[0], place(state, '2,0').scores[0]];
  };
  assert.deepEqual(secret({}), [2, 10]);
  assert.deepEqual(secret({ privateMissionTiming: 'immediate' }), [10, 10]);
});

for (const mapId of ['scotland', 'ireland']) {
  test(`two computer players finish a game on ${mapId}`, { timeout: 120_000 }, () => {
    let state = createGame({ names: ['MacLeod (computer)', 'MacDonald (computer)'], mapId, seed: 11, first: 0 });
    for (let guard = 0; guard < 800 && state.phase !== 'over'; guard += 1) {
      const view = viewOf(state, state.turn);
      const action = chooseAction(view);
      const result = apply(state, state.turn, action);
      assert.equal(result.ok, true, `${mapId} ${action.type} ${result.error}`);
      state = result.state;
    }
    assert.equal(state.phase, 'over');
    assert.ok(state.winners.length >= 1);
    assert.ok(state.scores.every((score) => Number.isFinite(score)));
  });
}
