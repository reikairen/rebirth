import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { explain } from '../public/explain.js';
import { LESSONS, judge, lessonGame } from '../public/lessons.js';
import { apply, createGame, missionMet, viewOf } from '../shared/rules.js';
import { RULES, SPARE, STRATEGY } from '../tools/teaching.js';

const film = (mapId) => JSON.parse(readFileSync(new URL(`../public/walkthrough-${mapId}.json`, import.meta.url), 'utf8'));
const titles = Object.values(RULES).map(([title]) => title);

/** Plays a lesson to the step before `count`, with good answers. */
function upTo(lesson, count) {
  let state = lessonGame(lesson);
  for (const step of lesson.steps.slice(0, count)) state = apply(state, 0, first(step, state)).state;
  return state;
}
const answer = (state, where, handIndex = 0) => (state.phase === 'mark' ? { type: 'mark', missionId: where } : { type: 'place', spaceId: where, handIndex });
const first = (step, state) => answer(state, step.best[0], step.bestHand);

for (const [number, lesson] of LESSONS.entries()) {
  test(`lesson ${number + 1}, ${lesson.title}: the position could happen in a game`, () => {
    const { map, tiles, castles: held, visited } = lessonGame(lesson);
    for (const [id, tile] of Object.entries(tiles)) {
      const space = map.byId[id];
      assert.ok(space.kind === tile.kind || (space.kind === 'blank' && tile.kind !== 'settlement'), id);
      for (const site of map.neighbors[id].map((near) => map.byId[near])) {
        if (site.kind === 'castle') assert.ok(held[site.id] != null, `${site.name} needs an owner`);
        if (site.kind === 'cathedral') assert.ok(visited[site.id]?.includes(tile.player), `${site.name} was visited`);
      }
    }
  });

  test(`lesson ${number + 1}, ${lesson.title}: every offered move is legal and judged truthfully`, () => {
    lesson.steps.forEach((step, index) => {
      const state = upTo(lesson, index);
      assert.equal(state.turn, 0);
      const choices = step.allow ?? state.public.map((row) => row.card.id);
      for (const id of step.best) assert.ok(choices.includes(id));
      const cards = (from) => from.missions[0].length;
      const worth = (after) => after.scores[0] - state.scores[0] + 5 * (castles(after) - castles(state)) + 2 * (cards(after) - cards(state)) + (after.phase === 'mark' ? 2 : 0);
      const good = [];
      const poor = [];
      for (const where of choices) {
        state.hand[0].concat(state.phase === 'mark' ? [{}] : []).forEach((_, hand) => {
          const action = answer(state, where, hand);
          const result = apply(state, 0, action);
          assert.ok(result.ok, `${where}: ${result.error}`);
          const verdict = judge(step, action);
          assert.notEqual(verdict.text, 'There is a better space.', `${where} needs its own reply`);
          assert.ok(explain(state, result.state, 0, action).says.length);
          (verdict.good ? good : poor).push(worth(result.state));
          if (verdict.good && step.points != null) assert.equal(result.state.scores[0] - state.scores[0], step.points);
          if (lesson.last) assert.equal(result.state.winners.includes(0), verdict.good);
        });
      }
      assert.ok(good.length);
      if (poor.length && state.phase !== 'mark' && !lesson.missions && !lesson.reserve) assert.ok(Math.min(...good) > Math.max(...poor), 'a good answer beats every other one');
    });
  });
}

function castles(state) {
  return state.phase === 'over' ? 0 : Object.values(state.castles).filter((holder) => holder === 0).length;
}

test('the secret mission lesson is met by its good answers only', () => {
  const lesson = LESSONS.find((item) => item.missions);
  const state = lessonGame(lesson);
  for (const id of lesson.steps[0].allow) {
    const after = apply(state, 0, answer(state, id)).state;
    assert.equal(missionMet(after, 0, after.missions[0][0]), lesson.steps[0].best.includes(id));
  }
});

test('the marker lesson leads to a doubled mission', () => {
  const lesson = LESSONS.find((item) => item.title === 'Place the ×2 marker');
  let state = upTo(lesson, 2);
  for (const seat of [1, 2]) {
    const place = viewOf(state, seat).options.find((option) => option.type === 'place' && option.spaceId !== '3,13');
    state = apply(state, seat, place).state;
  }
  state.hand[0] = [{ kind: 'food', houses: 0 }];
  const after = apply(state, 0, answer(state, '3,13')).state;
  assert.equal(after.scores[0] - state.scores[0], 2 + 16);
});

for (const mapId of ['scotland', 'ireland']) {
  test(`the ${mapId} walkthrough replays, and says what the rules engine did`, () => {
    const { names, seed, first: opener, frames } = film(mapId);
    let state = createGame({ names, mapId, seed, first: opener });
    for (const frame of frames.filter((item) => item.type === 'move')) {
      const legal = frame.options.length ? viewOf(state, frame.seat).options : [];
      assert.equal(frame.seat, state.turn);
      const result = apply(state, frame.seat, frame.action);
      assert.ok(result.ok, result.error);
      assert.ok(frame.title && frame.why.some((line) => !/can use only one\.$/.test(line)), `${frame.title} has a reason`);
      const { says } = explain(state, result.state, frame.seat, frame.action);
      for (const line of says) assert.ok(frame.what.includes(line), line);
      if (result.state.phase !== 'over') assert.deepEqual(frame.scores, result.state.scores);
      for (const option of frame.options) {
        const claimed = Number(/scores (\d+) now/.exec(option.text)?.[1] ?? 0);
        const plays = legal.filter((item) => item.spaceId === option.id);
        assert.ok(plays.length, 'an option turned down was a legal one');
        assert.ok(plays.some((item) => claimed === 0 || claimed <= apply(state, frame.seat, item).state.scores[frame.seat] - state.scores[frame.seat]));
      }
      state = result.state;
    }
    assert.equal(state.phase, 'over');
    assert.deepEqual(frames.at(-1).scores, state.scores);
  });

  test(`the ${mapId} walkthrough teaches every rule of that map`, () => {
    const { frames } = film(mapId);
    const taught = frames.flatMap((frame) => [...(frame.notes ?? []).map((note) => note.title), ...(frame.text ?? [])]).join('\n');
    const others = mapId === 'scotland' ? /tower|public|second$|second-|offshore|mark|bonus-tile/ : /cathedral|port|border|bonus-card/;
    for (const [key, [title]] of Object.entries(RULES)) if (!others.test(key)) assert.ok(taught.includes(title), title);
    const elsewhere = mapId === 'scotland' ? ['public', 'claim', 'tower'] : ['cathedral'];
    for (const [key, [title]] of Object.entries(STRATEGY)) if (!elsewhere.includes(key)) assert.ok(taught.includes(title), title);
    assert.ok(taught.includes(SPARE.tie[mapId][1]));
    assert.ok(taught.includes(SPARE.fallback[1]));
  });
}

test('the lessons name only rules that exist, and cover the ones a player must know', () => {
  const named = new Set(LESSONS.flatMap((lesson) => lesson.rules));
  const extra = ['Your turn', 'Where farms go', 'Final scoring', 'When a farm has nowhere to go', 'A tied game'];
  for (const title of named) assert.ok(titles.includes(title) || extra.includes(title), title);
  const left = titles.filter((title) => !named.has(title));
  assert.deepEqual(left.sort(), ['Alone in a settlement', 'Growing a farm', 'Locked castles', 'The border', 'When everything is level'].sort());
});
