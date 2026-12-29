/**
 * Try it yourself. Each lesson is a small position on a real map, played with the real rules.
 * `allow` limits the spaces on offer, `best` lists the good answers and `points` is what one of them scores.
 * test/learn.test.js plays every answer.
 */
import { irelandCards, scotlandCards } from '../shared/cards.js';
import { createGame } from '../shared/rules.js';

const food = { kind: 'food', houses: 0 };
const energy = { kind: 'energy', houses: 0 };
const home = (houses) => ({ kind: 'settlement', houses });
const own = (player, tile) => ({ player, ...tile });
const [YOU, RORY] = [0, 1];

export const LESSONS = [
  {
    title: 'Place a farm',
    map: 'ireland',
    rules: ['Your turn', 'Where farms go'],
    text: ['On your turn you place one tile, score it, then draw the next. This is a food farm. It goes on a barley space or on plain green. Grey hills are for energy farms, so they are not on offer.'],
    hand: [food],
    focus: ['1,7', '4,7', '3,6', '2,9', '1,5'],
    steps: [{
      task: 'Place your food farm on any marked space.',
      allow: ['2,7', '3,7', '2,8'],
      best: ['2,7', '3,7', '2,8'],
      points: 1,
      right: 'A farm scores the number of tiles in it. This one is alone, so it is 1 point. The next one can do better.',
    }],
  },
  {
    title: 'Join two farms',
    map: 'ireland',
    rules: ['Farms', 'Joining farms'],
    text: ['A farm is all your touching tiles of one kind. Each tile you add scores the whole farm again, counting the new tile.', 'You have a farm of 2 and a single tile near it.'],
    hand: [food],
    tiles: { '0,7': own(YOU, food), '1,7': own(YOU, food), '2,8': own(YOU, food), '4,7': own(RORY, food) },
    focus: ['0,8', '4,7', '3,6', '2,9', '0,6'],
    steps: [{
      task: 'Find the space that scores the most.',
      allow: ['2,7', '3,7', '0,6'],
      best: ['2,7'],
      points: 4,
      right: 'One tile joined both farms, so it scored all 4. Rory’s food tile never counts for you.',
      wrong: {
        '3,7': 'It touches one of your tiles, and Rory’s tile does not count. Look for a space that touches both of your farms.',
        '0,6': 'Good, but it grows only the farm of 2. One space touches both of your farms.',
      },
    }],
  },
  {
    title: 'Use the plain green spaces',
    map: 'ireland',
    rules: ['Blank spaces', 'When a farm has nowhere to go'],
    text: ['Plain green takes food or energy. That makes it the glue between spaces of one kind.', 'If every hill and every plain space is full, an energy farm may go on barley. Food may go on hills in the same way. It is rare.'],
    hand: [energy],
    tiles: { '1,9': own(YOU, energy), '2,9': own(YOU, energy) },
    focus: ['0,10', '4,7', '3,6', '2,10', '1,6'],
    steps: [{
      task: 'Place your energy farm where it scores the most.',
      allow: ['2,8', '2,6', '1,6'],
      best: ['2,8'],
      points: 3,
      right: 'The plain space let the farm grow to 3. There is still room around it, so the next energy tile can score 4.',
      wrong: { '2,6': 'A hill is allowed, but it starts a new farm for 1 point.', '1,6': 'A hill is allowed, but it starts a new farm for 1 point.' },
    }],
  },
  {
    title: 'One-space settlements and ports',
    map: 'scotland',
    rules: ['One-space settlements', 'Ports'],
    text: ['A settlement tile goes only inside walls. When the walls hold a single space, you score your houses at once.', 'A +1 on the coast is a port. It pays 1 extra point as soon as you build there. Ireland has offshore farms, which pay the same for a farm.'],
    hand: [home(3)],
    focus: ['7,1', '4,7', '6,1', '2,5', '7,5'],
    steps: [{
      task: 'Place your 3-house settlement for the most points.',
      allow: ['7,1', '4,7'],
      best: ['7,1'],
      points: 4,
      right: '3 houses plus 1 for the port.',
      wrong: { '4,7': 'That is 3 for the houses. The port pays 1 more.' },
    }],
  },
  {
    title: 'Finish a settlement',
    map: 'ireland',
    rules: ['Settlements', 'Settlement prizes', 'Ties in a settlement', 'The draw-3 towers'],
    text: [
      'A bigger settlement scores when its last space is filled. Then the houses are counted. Three spaces pay 8 for first and 5 for second. Two spaces pay 5 and 3. Ireland’s four-space settlement pays 12, 8 and 5.',
      'You have 2 houses here and Rory has 4. You built beside a draw-3 tower last turn, so you choose one of three tiles.',
      'Watch out: whoever places the last tile loses every tie.',
    ],
    hand: [home(1), home(2), home(4)],
    tiles: { '10,2': own(YOU, home(2)), '9,3': own(RORY, home(4)) },
    castles: { '8,3': RORY },
    focus: ['10,1', '10,2', '9,4', '7,4', '8,5'],
    steps: [{
      task: 'Choose a tile, then fill the last space.',
      allow: ['9,4'],
      best: ['9,4'],
      bestHand: 2,
      points: 8,
      right: '6 houses beat 4, so you take the 8. The other two tiles go back into your pile.',
      wrongHand: {
        0: 'That makes 3 against 4, so Rory takes the 8 and you get 5. Finishing a settlement you lose pays your rival.',
        1: 'That makes 4 against 4. You placed the last tile, so you lose the tie: Rory gets 8 and you get 5.',
      },
    }],
  },
  {
    title: 'Take an empty castle',
    map: 'ireland',
    rules: ['Castles'],
    text: ['Nobody builds on a castle. The first tile beside it takes it. A castle pays nothing now, but each one you hold at the end is worth 5.'],
    hand: [energy],
    focus: ['1,11', '3,12', '2,13', '3,10'],
    steps: [{
      task: 'Take Kilkenny Castle.',
      allow: ['2,11', '1,12', '2,13', '2,10'],
      best: ['2,11', '1,12', '2,13'],
      points: 1,
      right: 'Your flag is on it. You scored 1 now, and 5 more are waiting if you hold it to the end.',
      wrong: { '2,10': 'That is one space too far. The tile must touch the castle.' },
    }],
  },
  {
    title: 'Steal a castle',
    map: 'ireland',
    rules: ['Taking a castle', 'Level at a castle'],
    text: ['A castle goes to whoever has more tiles beside it. If the tiles are level, the player with more farms among them has it. If the farms are level too, it stays where it is.', 'Rory holds Kilkenny Castle with one settlement tile.'],
    hand: [food],
    tiles: { '1,13': own(RORY, home(2)), '1,7': own(YOU, food), '2,7': own(YOU, food) },
    castles: { '2,12': RORY },
    focus: ['1,7', '3,7', '3,12', '1,13', '3,10'],
    steps: [{
      task: 'Which is worth more: growing your farm to 3, or going to the castle?',
      allow: ['2,8', '2,13', '2,11'],
      best: ['2,13', '2,11'],
      points: 1,
      right: 'Level at one tile each, and yours is a farm. You gain 5 at the end and Rory loses 5: a swing of 10 for one tile. Had Rory’s tile been a farm, the castle would have stayed.',
      wrong: { '2,8': '3 points now is fine, but a stolen castle moves 10 points between you and Rory by the end.' },
    }],
  },
  {
    title: 'Settlements count beside castles too',
    map: 'ireland',
    rules: ['Taking a castle'],
    text: ['You and Rory each have two farms beside Kilkenny Castle. Rory was there first, so Rory holds it.'],
    hand: [home(1)],
    tiles: { '3,12': own(YOU, energy), '1,12': own(YOU, food), '2,11': own(RORY, food), '2,13': own(RORY, energy) },
    castles: { '2,12': RORY },
    focus: ['1,11', '3,12', '1,13', '3,10', '2,14'],
    steps: [{
      task: 'Take the castle with a settlement tile.',
      allow: ['1,13', '2,14'],
      best: ['1,13'],
      points: 0,
      right: 'Three tiles to two. Every space beside the castle is full now, so nobody can take it back. You also have 1 house in that settlement.',
      wrong: { '2,14': 'That scores 1 now, but it does not touch the castle. Taking the castle moves 10 points.' },
    }],
  },
  {
    title: 'Visit a cathedral',
    map: 'scotland',
    rules: ['Cathedrals', 'A second visit', 'Cathedral Bonus'],
    text: ['Scotland has eight cathedrals. The first time you build beside one, you draw a secret mission. Each cathedral gives you one card in the whole game.', 'Good spaces do more than one job.'],
    hand: [food],
    deck: ['aberdeen-castle'],
    focus: ['6,4', '6,6', '5,8', '4,7', '7,5'],
    steps: [{
      task: 'Find the space that touches a cathedral and a castle.',
      allow: ['6,5', '5,7', '7,4'],
      best: ['6,5'],
      points: 1,
      right: 'One tile took Aberdeen Castle and drew a mission. Most missions pay 5 at the end if you have the most of something. Seven of the 32 simply pay 3.',
      wrong: { '5,7': 'That takes the castle, but it does not touch Elgin Cathedral.', '7,4': 'That visits the cathedral, but it does not touch a castle.' },
    }],
  },
  {
    title: 'Meet a secret mission',
    map: 'scotland',
    rules: ['Cathedrals'],
    text: ['Your card asks for the most spaces beside Aberdeen Castle. Rory has 2 and you have 1. A tie for most still pays, but having none never does.'],
    hand: [food],
    missions: ['aberdeen-castle'],
    tiles: { '6,5': own(YOU, food), '6,7': own(RORY, home(1)), '7,5': own(RORY, home(3)) },
    castles: { '6,6': RORY },
    visited: { '6,4': [YOU, RORY], '8,5': [RORY] },
    focus: ['6,4', '6,7', '5,8', '4,7', '7,5'],
    steps: [{
      task: 'Place a tile that meets your mission.',
      allow: ['5,6', '5,7', '7,4'],
      best: ['5,6', '5,7'],
      right: 'Two each, and a tie is enough. It also took the castle, because both your tiles are farms.',
      wrong: { '7,4': 'Your farm grew, but the tile does not touch Aberdeen Castle, so your mission is still behind.' },
    }],
  },
  {
    title: 'Race for a public mission',
    map: 'ireland',
    rules: ['Offshore farms', 'Public missions', 'Second to a mission'],
    text: ['Ireland has eight face-up missions that anyone can complete. They are checked right after your tile scores. The first player there takes the higher value. Everyone else can still complete it once, for the lower value.'],
    hand: [food],
    public: ['offshore-3', 'castle-4', 'link-towers'],
    tiles: { '10,1': own(YOU, food), '6,7': own(YOU, energy), '1,7': own(YOU, food), '2,7': own(YOU, food) },
    steps: [{
      task: 'You have two offshore farms. Complete Three Offshore Farms.',
      allow: ['3,13', '2,8', '3,7'],
      best: ['3,13'],
      points: 10,
      right: '1 for the farm, 1 for the offshore space and 8 for being first. The next player to do it gets 5.',
      wrong: { '2,8': 'That scores 3. Completing the mission scores 10. Look for a +1 on the coast.', '3,7': 'That scores 3. Completing the mission scores 10. Look for a +1 on the coast.' },
    }],
  },
  {
    title: 'Use a round tower',
    map: 'ireland',
    rules: ['The second-tile tower', 'A second tile', 'Two of them in one turn', 'The +3 towers', 'The 13-point towers', 'The mission tower'],
    text: ['Each tower works once for each player, the first time you build beside it. This one lets you turn over one of your set-aside tiles and place it at once.', 'Other towers pay 3 points, let you draw three tiles, or give you a private mission. Three towers pay 13 once you have built beside all three.'],
    hand: [energy],
    reserve: [food],
    towers: { '4,5': 'second' },
    tiles: { '5,6': own(YOU, food) },
    focus: ['4,4', '1,6', '5,6', '4,7', '6,4'],
    steps: [{
      task: 'Build beside the second-tile tower.',
      allow: ['3,6', '4,6', '1,6'],
      best: ['3,6', '4,6'],
      points: 1,
      right: 'The tower gave you a food farm. Your turn goes on.',
      wrong: { '1,6': 'That space does not touch the tower.' },
    }, {
      task: 'Now place the second tile for the most points.',
      allow: ['5,5', '5,4', '2,7'],
      best: ['5,5'],
      points: 2,
      right: 'A second tile scores in full. You may place only one each turn. If it touches another second-tile tower, that tower is used up for nothing.',
      wrong: { '5,4': 'That starts a new farm for 1. Your other food farm is close by.', '2,7': 'That starts a new farm for 1. Your other food farm is close by.' },
    }],
  },
  {
    title: 'Place the ×2 marker',
    map: 'ireland',
    rules: ['The ×2 towers', 'The ×2 marker'],
    text: ['Two towers carry a ×2. Once you have built beside both, you put your marker on a public mission you have not completed. Complete it with a later tile and it pays double. The marker never moves.', 'You have built beside the Hill of Tara, which is one of them. You also hold two offshore farms.'],
    hand: [food],
    towers: { '5,7': 'double', '0,8': 'double' },
    public: ['offshore-3', 'castle-4', 'link-towers', 'food-split'],
    tiles: { '10,1': own(YOU, food), '6,7': own(YOU, energy) },
    steps: [{
      task: 'Build beside the other ×2 tower.',
      allow: ['0,7', '1,7', '2,7'],
      best: ['0,7', '1,7'],
      points: 1,
      right: 'You have both towers, so the marker is yours.',
      wrong: { '2,7': 'That is one space too far. The tile must touch the tower.' },
    }, {
      task: 'Choose the mission to double.',
      best: ['offshore-3'],
      right: 'You need only one more offshore farm, and 8 becomes 16. A bigger prize you never finish is worth nothing.',
      wrong: {
        'castle-4': 'You have no tiles beside a castle yet. One mission needs only one more tile.',
        'link-towers': '24 points sounds good, but you are far from it. One mission needs only one more tile.',
        'food-split': 'That needs two farms of 3, and you have single tiles. One mission needs only one more tile.',
      },
    }],
  },
  {
    title: 'The last tile',
    map: 'ireland',
    rules: ['Final scoring', 'A tied game'],
    text: [
      'The game ends when every tile has been played. Then each castle pays 5, and tiles in unfinished settlements score their houses. Secret and private missions are added too.',
      'You are 2 points ahead of Rory. But Rory holds Kilkenny Castle and Cahir Castle, and has 2 houses in an unfinished settlement.',
      'If the leaders end level, Edinburgh Castle decides in Scotland, then Stirling Castle. In Ireland it is Blarney Castle, then the most tiles beside the Hill of Tara.',
    ],
    hand: [food],
    last: true,
    scores: [30, 28, 22],
    tiles: { '1,7': own(YOU, food), '2,7': own(YOU, food), '2,8': own(YOU, food), '3,12': own(YOU, energy), '1,12': own(RORY, food), '0,13': own(RORY, home(2)) },
    castles: { '2,12': RORY, '-1,14': RORY },
    focus: ['1,7', '4,7', '3,12', '0,13', '2,13'],
    steps: [{
      task: 'Place the last tile and win.',
      allow: ['3,7', '2,11', '2,13'],
      best: ['2,11', '2,13'],
      right: 'You scored 1, and the castle moved 10 points between you and Rory. That beats a 4-point farm, and it wins the game.',
      wrong: { '3,7': 'That scored 4, but Rory’s castles and houses add 12. Count the end of the game too.' },
    }],
  },
];

/** The position a lesson starts from. The third player only keeps the whole map open. */
export function lessonGame(lesson) {
  const cards = lesson.map === 'ireland' ? irelandCards() : scotlandCards();
  const card = (id) => cards.find((item) => item.id === id);
  const spare = lesson.last ? [] : [food, energy, home(2), food];
  return createGame({
    names: ['You', 'Rory', 'Ewan'],
    mapId: lesson.map,
    seed: 7,
    first: 0,
    preset: structuredClone({
      hands: [lesson.hand, lesson.last ? [] : [food], lesson.last ? [] : [energy]],
      supply: [spare, spare, spare],
      reserve: [lesson.reserve ?? [], [], []],
      deck: (lesson.deck ?? []).map(card),
      missions: [(lesson.missions ?? []).map(card), [], []],
      public: (lesson.public ?? []).map(card),
      towers: lesson.towers ?? {},
      tiles: lesson.tiles ?? {},
      castles: lesson.castles ?? {},
      visited: lesson.visited ?? {},
      scores: lesson.scores ?? [0, 0, 0],
    }),
  });
}

/** Judges one action: was it a good answer, and what should be said about it. */
export function judge(step, action) {
  const where = action.type === 'mark' ? action.missionId : action.spaceId;
  const hand = action.handIndex ?? 0;
  const good = step.best.includes(where) && (step.bestHand == null || step.bestHand === hand);
  return { good, text: good ? step.right : (step.wrongHand?.[hand] ?? step.wrong?.[where] ?? 'There is a better space.') };
}
