/** Mission cards. Scotland's 32-card deck and Ireland's 12 public missions. */

/** Three of each value, as the tile picture on page 1 of the rulebook shows. */
export const SETTLEMENT_HOUSES = [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4];

/** Every rule choice, set to what the rulebook says. The other values are listed in rebirth-implementation-notes.md. */
export const DEFAULTS = {
  soloFourSpaceScore: 25,
  openHands: false,
  zeroSatisfiesMost: false,
  secondTileChoice: 'random',
  secondTileTowerPolicy: 'spent',
  irelandTimingOrder: 'missions-first',
  x2OnScoredMission: false,
  x2SameTurn: false,
  publicMissionMaxScorers: 0,
  privateMissionTiming: 'end',
  towerLayout: 'random-face-up',
  castlePieceLimit: 0,
  finalTieBreak: 'rulebook',
};

function card(id, title, text, extra) {
  return { id, title, text, ...extra };
}

const most = 'Ties count. A count of zero does not.';

/** Cards about one castle or cathedral point at its space in board.js, not at its name. */
export function scotlandCards() {
  const conditional = [
    ['most-cathedrals', 'Most Cathedrals', 'Have the most cathedrals on the board.', { kind: 'most-cathedrals' }],
    ['aberdeen-castle', 'Aberdeen Castle', 'Occupy the most spaces adjacent to Aberdeen Castle.', { kind: 'adjacent', spaceId: '6,6' }],
    ['blair-castle', 'Blair Castle', 'Occupy the most spaces adjacent to Blair Castle.', { kind: 'adjacent', spaceId: '2,8' }],
    ['edinburgh-castle', 'Edinburgh Castle', 'Occupy the most spaces adjacent to Edinburgh Castle.', { kind: 'adjacent', spaceId: '3,13' }],
    ['eilean-donan', 'Eilean Donan Castle', 'Occupy the most spaces adjacent to Eilean Donan Castle.', { kind: 'adjacent', spaceId: '1,4' }],
    ['invergarry', 'Invergarry Castle', 'Occupy the most spaces adjacent to Invergarry Castle.', { kind: 'adjacent', spaceId: '0,7' }],
    ['inveraray', 'Inveraray Castle', 'Occupy the most spaces adjacent to Inveraray Castle.', { kind: 'adjacent', spaceId: '-2,11' }],
    ['most-castles', 'Most Castles', 'Control the most castles on the board.', { kind: 'most-castles' }],
    ['dumfries', 'Dumfries Cathedral', 'Occupy the most spaces adjacent to Dumfries Cathedral.', { kind: 'adjacent', spaceId: '-1,16' }],
    ['edinburgh-cathedral', 'Edinburgh Cathedral', 'Occupy the most spaces adjacent to Edinburgh Cathedral.', { kind: 'adjacent', spaceId: '1,13' }],
    ['glasgow', 'Glasgow Cathedral', 'Occupy the most spaces adjacent to Glasgow Cathedral.', { kind: 'adjacent', spaceId: '-2,13' }],
    ['inverness', 'Inverness Cathedral', 'Occupy the most spaces adjacent to Inverness Cathedral.', { kind: 'adjacent', spaceId: '2,5' }],
    ['oban', 'Oban Cathedral', 'Occupy the most spaces adjacent to Oban Cathedral.', { kind: 'adjacent', spaceId: '-1,9' }],
    ['perth', 'Perth Cathedral', 'Occupy the most spaces adjacent to Perth Cathedral.', { kind: 'adjacent', spaceId: '1,10' }],
    ['most-ports', 'Most Ports', 'Occupy the most port spaces.', { kind: 'most-ports' }],
    ['coast', 'Longest Coastline', 'Occupy the longest run of coastline spaces. The line follows the coast and does not cut across land.', { kind: 'longest-coast' }],
    ['border', 'The English Border', 'Occupy the most English border spaces.', { kind: 'border' }],
    ['small-own', 'Small Settlements Ownership', 'Occupy the most small settlements.', { kind: 'small-own' }],
    ['medium-own', 'Medium Settlements Ownership', 'Fully occupy the most medium settlements.', { kind: 'medium-own' }],
    ['medium-presence', 'Medium Settlements Presence', 'Have the most medium settlements where you occupy at least one space.', { kind: 'medium-presence' }],
    ['large-presence', 'Large Settlements Presence', 'Have the most large settlements where you occupy at least one space.', { kind: 'large-presence' }],
    ['largest-energy', 'Largest Energy Farm', 'Have the largest energy farm.', { kind: 'largest', farm: 'energy' }],
    ['most-energy', 'Most Energy Farms', 'Have the most energy farms of 3 or more tiles.', { kind: 'most-clusters', farm: 'energy' }],
    ['largest-food', 'Largest Food Farm', 'Have the largest food farm.', { kind: 'largest', farm: 'food' }],
    ['most-food', 'Most Food Farms', 'Have the most food farms of 3 or more tiles.', { kind: 'most-clusters', farm: 'food' }],
  ];
  return [
    ...Array.from({ length: 7 }, (_, i) => card(`bonus-${i + 1}`, 'Cathedral Bonus', '3 bonus points.', { kind: 'bonus', points: 3 })),
    ...conditional.map(([id, title, text, extra]) => card(id, title, `${text} ${most}`, { points: 5, ...extra })),
  ];
}

export function irelandCards() {
  const row = (id, title, text, first, second, extra) => card(id, title, text, { first, second, ...extra });
  return [
    row('small-3', 'Three Small Settlements', 'Occupy 3 small settlements.', 6, 4, { kind: 'count-settlements', size: 1, own: false, n: 3 }),
    row('medium-own-2', 'Two Medium Settlements', 'Occupy every space of 2 medium settlements.', 8, 5, { kind: 'count-settlements', size: 2, own: true, n: 2 }),
    row('medium-4', 'Four Medium Settlements', 'Occupy at least one space in 4 medium settlements.', 8, 5, { kind: 'count-settlements', size: 2, own: false, n: 4 }),
    row('large-3', 'Three Large Settlements', 'Occupy at least one space in 3 large settlements.', 8, 5, { kind: 'count-settlements', size: 3, own: false, n: 3 }),
    row('coast-4', 'Four Coast Spaces', 'Occupy 4 contiguous coastline spaces.', 8, 5, { kind: 'coast-run', n: 4 }),
    row('offshore-3', 'Three Offshore Farms', 'Occupy 3 offshore farm spaces.', 8, 5, { kind: 'offshore', n: 3 }),
    row('tower-4', 'Four around a Tower', 'Occupy 4 spaces adjacent to one tower.', 8, 5, { kind: 'around-one', site: 'tower', n: 4 }),
    row('link-towers', 'Link Four Towers', 'Occupy contiguous spaces that link 4 towers.', 12, 8, { kind: 'link', site: 'tower', n: 4 }),
    row('castle-4', 'Four around a Castle', 'Occupy 4 spaces adjacent to one castle.', 8, 5, { kind: 'around-one', site: 'castle', n: 4 }),
    row('link-castles', 'Link Four Castles', 'Occupy contiguous spaces that link 4 castles. Who controls them does not matter.', 12, 8, { kind: 'link', site: 'castle', n: 4 }),
    row('food-split', 'Two Food Farms', 'Have 2 food farms of 3 or more tiles.', 8, 5, { kind: 'clusters-n', farm: 'food', n: 2 }),
    row('energy-split', 'Two Energy Farms', 'Have 2 energy farms of 3 or more tiles.', 8, 5, { kind: 'clusters-n', farm: 'energy', n: 2 }),
  ];
}

export const TOWER_BONUSES = [
  ['second', 4],
  ['score3', 2],
  ['thirteen', 3],
  ['double', 2],
  ['draw3', 2],
  ['mission', 1],
];

export function towerTiles() {
  return TOWER_BONUSES.flatMap(([bonus, count]) => Array.from({ length: count }, () => bonus));
}
