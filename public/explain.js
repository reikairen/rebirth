/** Says what a move did, from the board before and after it. Used by the lessons and by the walkthrough. */
import { missionCount, rankSettlement, viewOf } from '../shared/rules.js';

export const TOWER_NAMES = { second: 'second-tile', score3: '+3', thirteen: '13-point', double: '×2', draw3: 'draw-3', mission: 'mission' };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const pointsText = (n) => plural(n, 'point');
const list = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

export function tileText(tile) {
  return tile.kind === 'settlement' ? `${tile.houses}-house settlement` : `${tile.kind} farm`;
}

/** Where a space is, in words: what it touches, or the nearest named place. */
export function placeText(state, id) {
  const space = state.map.byId[id];
  const sites = state.map.neighbors[id].map((nb) => state.map.byId[nb]).filter((s) => ['castle', 'cathedral', 'tower'].includes(s.kind));
  const nameOf = (s) => (s.name === 'Round tower' ? (state.towerBonus[s.id] ? `the ${TOWER_NAMES[state.towerBonus[s.id]]} tower` : 'a round tower') : s.name === 'Hill of Tara' ? 'the Hill of Tara' : s.name);
  if (sites.length) return `beside ${list([...new Set(sites.map(nameOf))])}`;
  const flat = (s) => [Math.sqrt(3) * (s.q + s.r / 2), 1.5 * s.r];
  const [x, y] = flat(space);
  const named = state.map.spaces.filter((s) => s.name && s.name !== 'Round tower')
    .map((s) => ({ s, dx: x - flat(s)[0], dy: y - flat(s)[1] }))
    .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))[0];
  if (!named) return 'here';
  const angle = (Math.atan2(named.dy, named.dx) * 180) / Math.PI;
  const compass = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][Math.round((angle + 360) / 45) % 8];
  return `${compass} of ${nameOf(named.s)}`;
}

function farmSizes(state, id, seat, kind) {
  const flood = (from) => {
    const seen = new Set([from]);
    const queue = [from];
    while (queue.length) {
      for (const nb of state.map.neighbors[queue.pop()]) {
        const tile = state.tiles[nb];
        if (seen.has(nb) || tile?.player !== seat || tile.kind !== kind) continue;
        seen.add(nb);
        queue.push(nb);
      }
    }
    return seen;
  };
  const whole = flood(id);
  const parts = [];
  const done = new Set([id]);
  for (const nb of state.map.neighbors[id]) {
    if (!whole.has(nb) || done.has(nb)) continue;
    const queue = [nb];
    let size = 0;
    done.add(nb);
    while (queue.length) {
      const cur = queue.pop();
      size += 1;
      for (const next of state.map.neighbors[cur]) {
        if (!whole.has(next) || done.has(next)) continue;
        done.add(next);
        queue.push(next);
      }
    }
    parts.push(size);
  }
  return { size: whole.size, parts };
}

/**
 * The sentences, and the events behind them. An event is a short key such as `castle-steal`,
 * which the walkthrough uses to teach a rule the first time it comes up.
 */
export function explain(before, after, seat, action) {
  const says = [];
  const events = new Set();
  const names = before.names;
  if (action.type === 'mark') {
    const row = before.public.find((item) => item.card.id === action.missionId);
    says.push(`The ×2 marker goes on ${row.card.title}. It stays there for the rest of the game.`);
    return { says, events: new Set(['mark']) };
  }
  if (action.type !== 'place') return { says, events };
  // Names start a sentence or sit inside one. Only "You" changes.
  const done = () => ({ says: says.map((line) => line.replace(/(?<=[^.!?] )You\b/g, 'you')), events });
  const id = action.spaceId;
  const space = before.map.byId[id];
  const tile = before.hand[seat][action.handIndex ?? 0];
  const extra = space.port || space.offshore;
  const bonus = extra ? `, plus 1 for the ${space.port ? 'port' : 'offshore farm'}` : '';
  if (extra) events.add(space.port ? 'port' : 'offshore');
  if (before.phase === 'bonus') events.add('bonus-tile');
  if (space.border) events.add('border');

  if (tile.kind !== 'settlement') {
    const { size, parts } = farmSizes(after, id, seat, tile.kind);
    if (size === 1) says.push(`The ${tile.kind} farm stands alone, so it scores 1${bonus}.`);
    else if (parts.length > 1) {
      says.push(`It joins ${tile.kind} farms of ${list(parts.map(String))} into one farm of ${size} tiles, so it scores ${size}${bonus}.`);
      events.add('farm-join');
    } else says.push(`The ${tile.kind} farm is now ${size} tiles, so it scores ${size}${bonus}.`);
    events.add(size === 1 ? 'farm-new' : 'farm-grow');
    if (space.kind === 'blank') events.add('blank');
    else if (space.kind !== tile.kind) events.add('fallback');
  } else if (space.settlementSize === 1) {
    says.push(`A one-space settlement scores its houses at once: ${pointsText(tile.houses)}${bonus}.`);
    events.add('settle-one');
  } else {
    const group = after.map.settlements[space.settlement];
    const influence = names.map((_, who) => group.spaces.reduce((sum, at) => sum + (after.tiles[at]?.player === who ? after.tiles[at].houses : 0), 0));
    const there = names.map((_, who) => who).filter((who) => influence[who] > 0);
    const counts = there.map((who) => `${names[who]} ${influence[who]}`).join(', ');
    const open = group.spaces.filter((at) => !after.tiles[at]).length;
    if (extra) says.push(`The ${space.port ? 'port' : 'offshore farm'} scores 1 at once.`);
    if (open) {
      says.push(`The settlement has ${plural(open, 'empty space')} left, so it does not score yet. Influence so far: ${counts}.`);
      events.add('settle-open');
    } else {
      const awards = rankSettlement(influence, seat, group.size);
      says.push(`That fills the settlement, so it scores now. Influence: ${counts}. Points: ${there.sort((a, b) => awards.get(b) - awards.get(a)).map((who) => `${awards.get(who)} to ${names[who]}`).join(', ')}.`);
      events.add('settle-finish');
      if (there.length === 1) {
        says.push('Nobody else is here, so one player collects every prize.');
        events.add('settle-alone');
      }
      const top = Math.max(...influence);
      if (influence[seat] === top && influence.filter((n) => n === top).length > 1) {
        says.push('The influence is tied, and whoever finishes the settlement loses the tie.');
        events.add('settle-tie');
      }
      if (group.size === 4) events.add('settle-four');
    }
  }

  const now = viewOf(after, seat);
  const then = viewOf(before, seat);
  for (const nb of before.map.neighbors[id]) {
    const site = before.map.byId[nb];
    if (site.kind === 'castle') {
      const from = before.castles[nb];
      const to = after.castles[nb];
      const around = after.map.neighbors[nb].map((at) => after.tiles[at]).filter(Boolean);
      const tiles = names.map((_, who) => around.filter((t) => t.player === who).length);
      const farms = names.map((_, who) => around.filter((t) => t.player === who && t.kind !== 'settlement').length);
      if (from == null) {
        says.push(`It is the first tile beside ${site.name}, so ${names[seat]} ${verb(names[seat], 'take')} the castle.`);
        events.add('castle-take');
      } else if (from !== to) {
        says.push(tiles[seat] > tiles[from]
          ? `${site.name} changes hands: ${names[seat]} now ${verb(names[seat], 'have')} ${plural(tiles[seat], 'tile')} beside it to ${tiles[from]}.`
          : `${site.name} changes hands: the tiles beside it are level at ${tiles[seat]}, and ${names[seat]} ${verb(names[seat], 'have')} more farms, ${farms[seat]} to ${farms[from]}.`);
        events.add('castle-steal');
        if (tiles[seat] === tiles[from]) events.add('castle-farms');
      } else if (from !== seat) {
        const level = tiles[seat] === tiles[from];
        says.push(level
          ? `${site.name} stays with ${names[from]}: the tiles are level at ${tiles[seat]}, but ${names[seat]} ${verb(names[seat], 'do')} not have more farms.`
          : `${site.name} stays with ${names[from]}, ${tiles[from]} to ${tiles[seat]}.`);
        if (level) events.add('castle-keep');
      }
      const lock = (view) => view.spaces.find((s) => s.id === nb)?.secured;
      if (after.phase !== 'over' && lock(now) && !lock(then) && to === seat) {
        says.push(`${site.name} is locked: nobody can take it now.`);
        events.add('castle-lock');
      }
    }
    if (site.kind === 'cathedral') {
      if (!(before.visited[nb] ?? []).includes(seat)) {
        const card = after.missions[seat][before.missions[seat].length];
        says.push(`First visit to ${site.name}: ${names[seat]} ${verb(names[seat], 'draw')} a secret mission${card ? `, ${card.title}` : ''}.`);
        events.add('cathedral');
        if (card?.kind === 'bonus') events.add('bonus-card');
      } else events.add('cathedral-again');
    }
    if (site.kind === 'tower') towerSays(before, after, seat, nb, says, events);
  }
  if (!before.thirteen[seat] && after.thirteen[seat]) {
    says.push(`That is a tile beside all three 13-point towers: 13 points.`);
    events.add('thirteen-done');
  }
  before.public.forEach((row, index) => {
    const claim = after.public[index].claims.find((c) => c.seat === seat);
    if (!claim || row.claims.some((c) => c.seat === seat)) return;
    const doubled = before.marker[seat] === row.card.id;
    says.push(`${row.card.title} is complete: ${doubled ? `${claim.points / 2} doubled to ${claim.points}` : claim.points} points${claim.first ? ', the higher value, for getting there first' : ', the lower value, because someone was first'}.`);
    events.add(claim.first ? 'public-first' : 'public-later');
    if (doubled) events.add('doubled');
  });
  return done();
}

function verb(name, word) {
  if (name === 'You') return word;
  return { have: 'has', do: 'does' }[word] ?? `${word}s`;
}

function towerSays(before, after, seat, nb, says, events) {
  const bonus = before.towerBonus[nb];
  if (!bonus) return;
  const name = before.names[seat];
  if (before.towersUsed[seat].includes(nb)) return;
  const beside = before.map.neighbors[nb].some((id) => before.tiles[id]?.player === seat);
  const countOf = (state) => state.map.spaces.filter((s) => state.towerBonus[s.id] === bonus && state.map.neighbors[s.id].some((id) => state.tiles[id]?.player === seat)).length;
  if (bonus === 'score3') says.push('The +3 tower pays 3 points.');
  if (bonus === 'draw3') says.push(`The draw-3 tower: ${name} will draw three tiles, use one and shuffle the others back.`);
  if (bonus === 'mission') {
    const card = after.missions[seat].at(-1);
    says.push(`The mission tower gives a private mission${card ? `, ${card.title}` : ''}. It scores at the end of the game.`);
  }
  if (bonus === 'second') {
    if (before.phase === 'bonus') {
      says.push('This is another second-tile tower, but only one second tile is allowed each turn. Its bonus is used up for nothing.');
      events.add('second-wasted');
      return;
    }
    says.push(`The second-tile tower: ${name} ${verb(name, 'turn')} over one of the tiles set aside at the start and must place it now.`);
  }
  if (bonus === 'thirteen' && !beside && !after.thirteen[seat]) says.push(`That is ${countOf(after)} of the three 13-point towers.`);
  if (bonus === 'double' && !beside) says.push(countOf(after) === 2 ? 'That is both ×2 towers, which earns the doubling marker.' : 'That is one of the two ×2 towers. Both are needed for the marker.');
  if (!(['thirteen', 'double'].includes(bonus) && beside)) events.add(`tower-${bonus}`);
}

/** Where a mission stands, for one player against the target or the best rival. */
export function standing(state, seat, card) {
  if (card.kind === 'bonus') return 'it always pays';
  const mine = missionCount(state, seat, card);
  if (card.n != null) return `${mine} of ${card.n}`;
  return `${mine} against ${Math.max(...state.names.map((_, who) => (who === seat ? 0 : missionCount(state, who, card))))}`;
}
