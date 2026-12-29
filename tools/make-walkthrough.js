/**
 * Writes public/walkthrough-<map>.json: one whole game, with the reason for every action.
 *   node tools/make-walkthrough.js scotland 12      writes the game dealt from seed 12
 *   node tools/make-walkthrough.js scotland find    looks for deals that bring up the most rules
 * The page replays the actions through the rules engine. test/learn.test.js checks they still fit.
 */
import { writeFileSync } from 'node:fs';
import { explain, placeText, pointsText, standing, TOWER_NAMES, tileText } from '../public/explain.js';
import { apply, createGame, missionMet } from '../shared/rules.js';
import { decide } from './advisor.js';
import { RULES, SPARE, STRATEGY } from './teaching.js';

const NAMES = ['Isla', 'Rory'];
const [mapId = 'scotland', how = 'find', from = '1'] = process.argv.slice(2);

function play(seed) {
  let state = createGame({ names: NAMES, mapId, seed, first: 0 });
  const turns = [];
  while (state.phase !== 'over') {
    const seat = state.turn;
    const choice = decide(state);
    const result = apply(state, seat, choice.action);
    if (!result.ok) throw new Error(result.error);
    turns.push({ seat, before: state, after: result.state, choice, ...explain(state, result.state, seat, choice.action) });
    state = result.state;
  }
  return { state, turns };
}

if (how === 'find') {
  const stop = Date.now() + 45_000;
  const found = [];
  const wanted = Object.keys(RULES).filter((key) => (mapId === 'scotland' ? !/tower|public|second|offshore|mark|bonus-tile/.test(key) : !/cathedral|port|border|bonus-card/.test(key)));
  for (let seed = Number(from); Date.now() < stop; seed += 1) {
    const { state, turns } = play(seed);
    const events = new Set(turns.flatMap((turn) => [...turn.events]));
    const missing = wanted.filter((key) => !events.has(key));
    const gap = Math.abs(state.scores[0] - state.scores[1]);
    found.push({ seed, missing, gap, scores: state.scores.join('-'), extra: ['doubled', 'thirteen-done', 'fallback'].filter((key) => events.has(key)).join() });
  }
  found.sort((a, b) => a.missing.length - b.missing.length || b.extra.length - a.extra.length || a.gap - b.gap);
  console.log(mapId, 'from', from, 'tried', found.length);
  for (const row of found.slice(0, 5)) console.log(row.seed, row.scores, 'missing', row.missing.join() || 'none', '|', row.extra);
  process.exit(0);
}

const pick = (index, ...options) => options[index % options.length];
const other = (seat) => NAMES[1 - seat];
const cap = (text) => text[0].toUpperCase() + text.slice(1);
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** One reason in words. The value has already decided the move; this only says it. */
function because(reason, move, best, index) {
  const { seat } = move;
  const me = NAMES[seat];
  const rival = other(seat);
  const [a, b] = reason.tally ? [reason.tally.tiles[seat], reason.tally.tiles[1 - seat]] : [];
  switch (reason.key) {
    case 'points':
      if (best.gain < Math.max(...move.ranked.map((item) => item.gain))) return '';
      return reason.value >= 3 ? pick(index, `No other space scores more this turn: ${pointsText(reason.value)}.`, `${cap(pointsText(reason.value))} is the best score on the board this turn.`) : '';
    case 'growth': return reason.farm === 1
      ? pick(index, 'There is open ground around it, so this can grow into a bigger farm.', `${me} wants a new farm with room to spread.`)
      : `The farm still has room, so the next ${best.tile.kind} tile joined to it would score ${reason.farm + 1}.`;
    case 'influence': {
      const [mine, theirs] = [reason.inf[seat], reason.inf[1 - seat]];
      if (!theirs) return `${me} gets into this settlement first, with ${count(mine, 'house')} of influence and ${count(reason.open, 'space')} still open.`;
      if (mine > theirs) return `${me} leads this settlement ${mine} to ${theirs}, with ${count(reason.open, 'space')} still open.`;
      return `${me} is ${mine === theirs ? 'level' : 'behind'} here, ${mine} to ${theirs}, but second place pays too.`;
    }
    case 'finish':
      if (!reason.theirs) return `${me} is alone here, so finishing it collects all ${reason.mine} points before ${rival} can join in.`;
      return reason.mine > reason.theirs ? `${me} has the most influence, so finishing it now secures ${reason.mine} against ${rival}’s ${reason.theirs}.`
        : `Finishing it pays ${rival} more, ${reason.theirs} to ${reason.mine}, but ${me} could not have won it and takes the points while the space is free.`;
    case 'castle': return pick(index, `${reason.site} was empty, and one tile is enough to take it.`, `${reason.site} was still free: 5 points at the end if ${me} can hold it.`, `Nobody held ${reason.site}, so this tile brings a castle with it.`);
    case 'steal': return pick(index, `It takes ${reason.site} from ${rival}. That is worth 10: ${me} gains 5 and ${rival} loses 5.`, `${rival} was holding ${reason.site}. Taking it moves 5 points from one side to the other.`);
    case 'guard': return reason.tally.open ? `It makes ${reason.site} safer: ${a} to ${b}, with ${count(reason.tally.open, 'space')} left beside it.` : `It fills the last space beside ${reason.site}, so the castle is settled.`;
    case 'press': return reason.tally.open ? `It closes in on ${reason.site}: ${rival} has ${count(b, 'tile')} there and ${me} has ${a}.` : '';
    case 'cathedral': return pick(index, `A first visit to ${reason.site} is worth a card: 3 points for certain, or 5 with a condition.`, `${me} has not visited ${reason.site} yet, so this also draws a mission.`);
    case 'tower': return {
      second: 'The tower gives a whole extra tile, which is worth more than most single moves.',
      score3: 'The tower adds 3 points on top.',
      draw3: 'Drawing three tiles next turn gives a real choice instead of whatever turns up.',
      mission: 'The tower gives a private mission, and only its owner can score it.',
      thirteen: reason.count === 3 ? 'This is the last of the three 13-point towers.' : `It counts towards the 13-point bonus: ${reason.count} of 3 towers.`,
      double: reason.count === 2 ? 'This is the second ×2 tower, so the marker is earned.' : 'It is a first step towards the ×2 marker.',
    }[reason.bonus];
    case 'spentTower': return '';
    case 'secret': {
      const place = standing(best.board, seat, reason.card);
      return reason.count > reason.was || reason.card.n == null ? `It helps the ${mapId === 'ireland' ? 'private' : 'secret'} mission ${reason.card.title}: ${place}.` : '';
    }
    case 'claim': return `It completes ${reason.card.title} for ${reason.points}.`;
    case 'public': return `It moves ${reason.card.title} along: ${reason.count} of ${reason.card.n}.`;
    case 'block': return `It also blocks ${rival}, who could have scored ${reason.size} here.`;
    default: return '';
  }
}

/** Why a bigger score this turn was left alone. */
function forgo(top, reason, seat, index) {
  const me = NAMES[seat];
  const instead = {
    castle: ['but a castle is worth 5 at the end and may not be free next turn', 'but an empty castle will not wait'],
    steal: ['but a swing of 10 is worth more', 'but moving a castle across the table is worth more', 'but the castle matters more'],
    cathedral: ['but a mission card pays 3 or 5 later'],
    influence: [`but ${me} wants a place in this settlement first`, 'but this settlement can pay more once it fills'],
    finish: ['but this settlement is better settled now'],
    tower: ['but the tower bonus is worth more'],
    claim: ['but completing the mission is worth more'],
    guard: ['but keeping the castle matters more'],
    growth: ['but this farm can pay more over the next few turns'],
    secret: ['but the mission is worth more'],
    public: ['but the mission is worth more'],
    block: [`but this keeps ${other(seat)} from a big score`],
  }[reason?.key] ?? ['but this adds up to more by the end'];
  return `Another space would score ${top} now, ${pick(index, ...instead)}.`;
}

function handText(tiles) {
  const faces = tiles.map(tileText);
  const groups = [...new Set(faces)].map((face) => {
    const n = faces.filter((item) => item === face).length;
    return n > 1 ? `${n} ${face}s` : `${/^e/.test(face) ? 'an' : 'a'} ${face}`;
  });
  return groups.length < 2 ? groups.join('') : `${groups.slice(0, -1).join(', ')} and ${groups.at(-1)}`;
}

/** What an option offers, in a few words. */
function offer(item, seat) {
  const parts = [];
  if (item.now) parts.push(`scores ${item.now} now`);
  const finish = item.reasons.find((reason) => reason.key === 'finish');
  if (finish) parts.push(`finishes a settlement for ${finish.mine}`);
  for (const reason of item.reasons) {
    if (reason.value <= 0.3) continue;
    if (reason.key === 'castle') parts.push(`takes ${reason.site}`);
    if (reason.key === 'steal') parts.push(`takes ${reason.site} from ${other(seat)}`);
    if (reason.key === 'cathedral') parts.push(`draws a mission at ${reason.site}`);
    if (reason.key === 'claim') parts.push(`completes ${reason.card.title}`);
    if (reason.key === 'tower') parts.push(`${{ thirteen: 'counts towards', double: 'counts towards' }[reason.bonus] ?? 'uses'} the ${TOWER_NAMES[reason.bonus]} tower${{ thirteen: 's', double: 's' }[reason.bonus] ?? ''}`);
    if (reason.key === 'influence') parts.push('gains influence in a settlement');
  }
  return parts.slice(0, 3);
}

/** What the chosen move has and this one lacks. */
function lacks(item, best, seat) {
  const finish = item.reasons.find((reason) => reason.key === 'finish');
  if (finish?.theirs) return `it pays ${other(seat)} ${finish.theirs} as well`;
  for (const reason of best.reasons) {
    if (reason.value < 0.7) break;
    if (item.reasons.some((mine) => mine.key === reason.key && (mine.site ?? mine.card?.id ?? mine.bonus) === (reason.site ?? reason.card?.id ?? reason.bonus) && mine.value >= reason.value * 0.8)) continue;
    if (reason.key === 'points' && item.gain < best.gain) return `that is ${best.gain - item.gain} fewer`;
    if (reason.key === 'castle') return `leaves ${reason.site} empty for ${other(seat)}`;
    if (reason.key === 'steal') return `leaves ${reason.site} with ${other(seat)}`;
    if (reason.key === 'cathedral') return `does not visit ${reason.site}`;
    if (reason.key === 'claim') return `does not complete ${reason.card.title}`;
    if (reason.key === 'finish') return 'leaves the settlement at A open';
    if (reason.key === 'influence') return `leaves the settlement at A to ${other(seat)}`;
    if (reason.key === 'tower') return `misses the ${TOWER_NAMES[reason.bonus]} tower`;
    if (reason.key === 'secret' || reason.key === 'public') return `does less for ${reason.card.title}`;
    if (reason.key === 'guard') return `leaves ${reason.site} easier to take`;
    if (reason.key === 'press') return `puts no pressure on ${reason.site}`;
    if (reason.key === 'block') return `leaves ${other(seat)} a space worth ${reason.size}`;
    if (reason.key === 'growth') return 'leaves the farm less room to grow';
  }
  return 'adds up to a little less';
}

function rejected(move, best) {
  const chosen = [];
  const far = (item) => [best, ...chosen].every((done) => done.space.id !== item.space.id && !(done.reasons[0]?.key === item.reasons[0]?.key && done.reasons[0]?.site === item.reasons[0]?.site && done.now === item.now));
  const richest = [...move.ranked].sort((a, b) => b.gain - a.gain)[0];
  if (richest && richest.gain > best.gain) chosen.push(richest);
  for (const item of move.ranked.slice(1)) {
    if (chosen.length === 2) break;
    if (far(item) && [best, ...chosen].every((done) => placeText(move.before, done.space.id) !== placeText(move.before, item.space.id))) chosen.push(item);
  }
  return chosen.map((item, index) => {
    const parts = offer(item, move.seat);
    const what = `${item.tile.kind !== best.tile.kind || item.tile.houses !== best.tile.houses ? `The ${tileText(item.tile)} ` : 'It '}${parts.length ? parts.join(' and ') : 'scores nothing now'}`;
    const less = lacks(item, best, move.seat);
    return { id: item.space.id, mark: 'BC'[index], text: `${cap(placeText(move.before, item.space.id))}. ${what}, but ${less}.` };
  });
}

const { state: end, turns } = play(Number(how));
const taughtRules = new Set();
const taughtIdeas = new Set();
const frames = [];
const talk = (chapter, title, text, more = {}) => frames.push({ type: 'talk', chapter, title, text, ...more });
const start = turns[0].before;
const each = start.supply[0].length + 1;

talk('Before the first tile', 'What you are about to see', [
  `Isla (red discs) and Rory (blue squares) play a whole game on the ${cap(mapId)} map. Every move is explained: why it was chosen, what it scored, and which other spaces were considered.`,
  'You can see both players’ tiles and missions here. In a real game you see only your own. Neither of them uses what the other is hiding.',
  'The highest score at the end wins.',
]);
talk('Before the first tile', 'The map', [
  mapId === 'scotland' ? 'Barley spaces are for food, hills are for energy, and plain green takes either. Walled spaces are settlements. Castles and cathedrals are never built on: you build beside them.' : 'Barley spaces are for food, hills are for energy, and plain green takes either. Walled spaces are settlements. Castles and round towers are never built on: you build beside them.',
  'With two players, the crossed-out spaces are closed. They still count as land, so they make no coast.',
]);
if (mapId === 'ireland') {
  talk('Before the first tile', 'Missions and towers', [
    `Eight public missions lie face up: ${start.public.map((row) => row.card.title).join(', ')}.`,
    'Each round tower has a bonus, dealt at random before the game. Each player can use each tower once.',
  ]);
}
talk('Before the first tile', 'The tiles', [
  `Each player has the same 36 tiles: 12 food, 12 energy and 12 settlements, three each of 1, 2, 3 and 4 houses. ${mapId === 'scotland' ? 'Two are set aside at random and stay out of the game.' : 'Four are set aside at random. Only second-tile towers bring them back.'} That leaves ${each} turns each.`,
  'With four players, everyone first takes out the same nine tiles: three food, three energy and one settlement each of 2, 3 and 4 houses.',
  'A turn is short: place your tile, score it, then draw the next one. You draw at the end so you can plan while the other player moves.',
]);

let lastLead = -1;
turns.forEach((turn, index) => {
  const { seat, before, after, choice, says, events } = turn;
  const me = NAMES[seat];
  const share = index / turns.length;
  const chapter = share < 0.25 ? 'Opening' : share < 0.7 ? 'Middle game' : 'Endgame';
  const frame = { type: 'move', chapter, seat, action: choice.action, title: '', why: [], what: says, notes: [], options: [], scores: after.phase === 'over' ? before.scores.slice() : after.scores.slice() };
  if (choice.action.type === 'mark') {
    const [top, second] = choice.ranked;
    frame.title = `${me} places the ×2 marker on ${top.row.card.title}`;
    frame.why = [`${me} is at ${top.count} of ${top.row.card.n} there, and doubling turns ${top.points} into ${top.points * 2}. The marker belongs on a mission that is both likely and well paid.`];
    if (second) frame.why.push(`${second.row.card.title} was the next choice, at ${second.count} of ${second.row.card.n}.`);
  } else {
    const best = choice.ranked[0];
    const move = { ...turn, ranked: choice.ranked };
    frame.title = `${me} places a${best.tile.kind === 'energy' ? 'n' : ''} ${tileText(best.tile)} ${placeText(before, best.space.id)}`;
    const good = best.reasons.filter((reason) => reason.value >= 0.45);
    const lines = [];
    for (const reason of good) {
      const line = because(reason, move, best, index);
      if (line && lines.length < 3) lines.push(line);
    }
    const top = Math.max(...choice.ranked.map((item) => item.gain));
    const patient = top > best.gain + 1 && best.reasons[0]?.key !== 'points';
    if (patient) lines.push(forgo(top, best.reasons[0], seat, index));
    if (!lines.length && best.gain >= 4 && !best.reasons.some((reason) => reason.key === 'finish')) lines.push(`It scores ${best.gain} and gives ${other(seat)} nothing.`);
    if (!lines.length) lines.push(`There is no strong place for this tile now, so ${me} takes a small one${best.gain ? ` for ${pointsText(best.gain)}` : ''}.`);
    if (before.hand[seat].length > 1) lines.unshift(`${me} drew ${handText(before.hand[seat])}, and can use only one.`);
    frame.why = lines;
    frame.options = rejected(move, best);
    for (const reason of [...(patient ? [{ key: 'later', value: 9 }] : []), ...good]) {
      if (!STRATEGY[reason.key] || taughtIdeas.has(reason.key) || reason.value < 0.8) continue;
      if (reason.key === 'growth' && reason.farm < 2) continue;
      taughtIdeas.add(reason.key);
      frame.notes.push({ kind: 'strategy', title: STRATEGY[reason.key][0], text: STRATEGY[reason.key][1] });
      break;
    }
    if (after.phase === 'over') {
      frame.what = [...frame.what, 'That was the last tile. Now the end-of-game points are added.'];
      // The engine adds the final points in the same step, so this move's own points are worked out here.
      const extra = after.breakdown.map((row) => row.incomplete + row.castles + row.missions);
      frame.scores = after.scores.map((score, who) => score - extra[who]);
    }
  }
  // Two new rules a move is plenty. A rule waits for its next turn to come up, unless this is its last chance.
  const fresh = Object.keys(RULES).filter((key) => events.has(key) && !taughtRules.has(key));
  const urgent = fresh.filter((key) => !turns.slice(index + 1).some((later) => later.events.has(key)));
  for (const key of [...urgent, ...fresh.filter((name) => !urgent.includes(name)).slice(0, Math.max(0, 2 - urgent.length))].reverse()) {
    taughtRules.add(key);
    frame.notes.unshift({ kind: 'rule', title: RULES[key][0], text: RULES[key][1] });
  }
  const lead = Math.sign(frame.scores[0] - frame.scores[1]);
  if (lead && lead !== lastLead && index > 8) frame.what = [...frame.what, `${NAMES[lead > 0 ? 0 : 1]} moves into the lead, ${Math.max(...frame.scores)} to ${Math.min(...frame.scores)}.`];
  if (lead) lastLead = lead;
  frames.push(frame);
});

const shown = (key) => mapId === 'scotland' ? !/tower|public|second|offshore|mark|bonus-tile|settle-four/.test(key) : !/cathedral|port|border|bonus-card/.test(key);
const missed = Object.keys(RULES).filter((key) => shown(key) && !taughtRules.has(key)).map((key) => RULES[key]);
const base = end.scores.map((score, who) => score - end.breakdown[who].incomplete - end.breakdown[who].castles - end.breakdown[who].missions);
const running = base.slice();
const step = (title, key, text) => {
  end.breakdown.forEach((row, who) => { running[who] += row[key]; });
  talk('Final scoring', title, [...text, `Score: Isla ${running[0]}, Rory ${running[1]}.`], { scores: running.slice(), over: true });
};
const unfinished = Object.values(end.map.settlements).filter((group) => group.spaces.some((id) => !end.tiles[id]) && group.spaces.some((id) => end.tiles[id]));
step('Unfinished settlements', 'incomplete', [
  'A settlement that was never filled pays no prizes. Each tile in one scores its houses instead.',
  unfinished.length ? `${count(unfinished.length, 'settlement')} with tiles in ${unfinished.length === 1 ? 'it was' : 'them were'} left open. Isla gets ${end.breakdown[0].incomplete} and Rory gets ${end.breakdown[1].incomplete}.` : 'Every settlement with a tile in it was finished, so nobody scores here.',
]);
const held = NAMES.map((_, who) => Object.values(end.castles).filter((holder) => holder === who).length);
step('Castles', 'castles', [`Each castle pays 5. Isla holds ${held[0]} for ${held[0] * 5}, and Rory holds ${held[1]} for ${held[1] * 5}.`]);
step(mapId === 'ireland' ? 'Private missions' : 'Secret missions', 'missions', end.missions.some((cards) => cards.length)
  ? NAMES.flatMap((name, who) => end.missions[who].map((card) => {
    const met = missionMet(end, who, card);
    return `${name}, ${card.title}: ${card.kind === 'bonus' ? '' : `${standing(end, who, card)}, `}${met ? `${card.first ?? card.points} points` : 'no points'}.`;
  }))
  : ['Nobody drew one in this game.']);
const winner = end.winners.map((who) => NAMES[who]).join(' and ');
talk('Final scoring', end.winners.length > 1 ? 'A shared win' : `${winner} wins, ${Math.max(...end.scores)} to ${Math.min(...end.scores)}`, [SPARE.tie[mapId][1]], { scores: end.scores.slice(), over: true });
const gained = (test) => NAMES.map((_, who) => turns.reduce((sum, turn) => sum + test(turn, who), 0));
const farms = gained((turn, who) => (turn.seat === who && turn.choice.action.type === 'place' && turn.choice.ranked[0].tile.kind !== 'settlement' ? turn.choice.ranked[0].now : 0));
talk('Final scoring', 'Where the points came from', [
  `Farms: Isla ${farms[0]}, Rory ${farms[1]}.`,
  `Castles: Isla ${end.breakdown[0].castles}, Rory ${end.breakdown[1].castles}.`,
  `Everything else, mostly settlements${mapId === 'ireland' ? ', missions and towers' : ' and missions'}: Isla ${end.scores[0] - farms[0] - end.breakdown[0].castles}, Rory ${end.scores[1] - farms[1] - end.breakdown[1].castles}.`,
], { scores: end.scores.slice(), over: true });
const spare = [...missed, ...(turns.some((turn) => turn.events.has('fallback')) ? [] : [SPARE.fallback])];
talk('Final scoring', 'Rules this game did not need', spare.map(([title, text]) => `${title}. ${text}`), { scores: end.scores.slice(), over: true });
const unseen = Object.entries(STRATEGY).filter(([key]) => !taughtIdeas.has(key) && !(mapId === 'scotland' ? ['public', 'claim', 'tower'] : ['cathedral']).includes(key));
if (unseen.length) talk('Final scoring', 'More strategy', unseen.map(([, [title, text]]) => `${title}. ${text}`), { scores: end.scores.slice(), over: true });
talk('Final scoring', 'What to remember', [
  'Grow one or two big farms instead of many small ones.',
  'Look for spaces that do two jobs: a farm that also touches a castle, a cathedral or a tower.',
  'Taking a castle from a rival counts twice. Lead by two where you want to keep one.',
  'Use big settlement tiles where you compete, and small ones where you are alone.',
  'Before you finish a settlement, count the influence. You lose ties.',
  mapId === 'ireland' ? 'Check the public missions every turn, and be first where your farms already fit.' : 'Visit cathedrals early, then let your missions decide between two close moves.',
], { scores: end.scores.slice(), over: true });

const file = new URL(`../public/walkthrough-${mapId}.json`, import.meta.url);
writeFileSync(file, `${JSON.stringify({ mapId, names: NAMES, seed: Number(how), first: 0, frames }, null, 1)}\n`);
console.log(mapId, 'seed', how, 'frames', frames.length, 'moves', turns.length, 'scores', end.scores.join('-'), 'rules in play', taughtRules.size, 'missed', missed.map(([title]) => title).join('; ') || 'none', '| ideas', taughtIdeas.size);
