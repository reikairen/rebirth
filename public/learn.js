import { apply, createGame, missionCount, viewOf } from '../shared/rules.js';
import { picture, tileArt } from './art.js';
import { explain, standing, tileText } from './explain.js';
import { LESSONS, judge, lessonGame } from './lessons.js';
import { rulebook } from './rulebook.js';
import { art, createBoard, h, mapKey, missionCard, tileLabel, token } from './view.js';

const app = document.querySelector('#app');
const live = document.querySelector('#live');
const board = createBoard();
const MAPS = { scotland: 'Scotland', ireland: 'Ireland' };
const PACES = [['0.75', 'Slow'], ['1', 'Normal'], ['1.5', 'Fast']];
const games = {};
let leavePage = () => {};
let shownView = null;

/* Which lessons are done. Only a help to the reader, so a browser that blocks storage just forgets. */
function done() {
  try { return JSON.parse(localStorage.getItem('rebirth-lessons')) ?? []; } catch { return []; }
}
function markDone(index) {
  const list = new Set(done()).add(index);
  try { localStorage.setItem('rebirth-lessons', JSON.stringify([...list])); } catch { /* It is remembered for this visit only. */ }
}

const link = (query, text, attrs = {}) => h('a', { href: query ? `/learn.html?${query}` : '/learn.html', ...attrs, onclick: (event) => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.button) return;
  event.preventDefault();
  history.pushState(null, '', event.currentTarget.href);
  route();
} }, text);

function nav(current) {
  document.querySelector('#nav').replaceChildren(...[['rules', 'Read the rules'], ['lesson=1', 'Try it yourself'], ['watch=scotland', 'Watch a full game']]
    .map(([query, text]) => link(query, text, { 'aria-current': current === query.split('=')[0] ? 'page' : null })));
}

function route() {
  leavePage();
  leavePage = () => {};
  shownView = null;
  const query = new URLSearchParams(location.search);
  const mode = ['rules', 'lesson', 'watch'].find((name) => query.has(name)) ?? 'home';
  nav(mode);
  document.body.classList.toggle('playing', mode === 'lesson' || mode === 'watch');
  if (mode === 'rules') app.replaceChildren(h('div', { class: 'reading' }, h('h1', {}, 'How to play'), rulebook()));
  else if (mode === 'lesson') lesson(Math.min(LESSONS.length, Math.max(1, Number(query.get('lesson')) || 1)) - 1);
  else if (mode === 'watch') watch(MAPS[query.get('watch')] ? query.get('watch') : 'scotland', Number(query.get('step')) || 1);
  else home();
  scrollTo(0, 0);
}

function home() {
  const finished = done().length;
  const way = (title, text, ...links) => h('li', {}, h('h2', {}, title), h('p', {}, text), h('div', { class: 'actions' }, ...links));
  app.replaceChildren(h('div', { class: 'reading ways' },
    h('h1', {}, 'Learn to play'),
    h('ol', {},
      way('Read the rules', 'Every rule on one page, with pictures.', link('rules', 'Read the rules', { class: 'button' })),
      way('Try it yourself', `${LESSONS.length} short lessons. You make the move, then see what it did and why.${finished ? ` You have finished ${finished}.` : ''}`, link('lesson=1', 'Start the lessons', { class: 'button primary' })),
      way('Watch a full game', 'Two players, every move explained: why it was chosen, what it scored and what was turned down. Each map has its own game, because Scotland and Ireland have different rules.',
        link('watch=scotland', 'Watch Scotland', { class: 'button' }), link('watch=ireland', 'Watch Ireland', { class: 'button' })))));
}

/** Draws a position. Only a step forward by one move is animated. */
function show(state, options = {}, animate = true) {
  const view = viewOf(state, -1);
  board.note(animate ? shownView : null, view);
  shownView = view;
  const node = board.draw(view, options);
  requestAnimationFrame(board.fit);
  return node;
}

const paragraphs = (lines) => lines.map((line) => h('p', {}, line));

function scoreStrip(names, scores, turn) {
  return h('ol', { class: 'scores' }, ...names.map((name, seat) => h('li', { class: seat === turn ? 'now' : '' }, token(seat), h('span', { class: 'who' }, name), h('b', {}, String(scores[seat])))));
}

/* Try it yourself */
function lesson(index) {
  const it = LESSONS[index];
  let state;
  let step;
  let hand;
  let aim;
  let result;
  const reset = () => {
    state = lessonGame(it);
    step = 0;
    hand = 0;
    aim = '';
    result = null;
    shownView = null;
    draw();
  };
  const answer = (action) => {
    const before = state;
    const played = apply(before, 0, action);
    if (!played.ok) throw new Error(played.error);
    const verdict = judge(it.steps[step], action);
    state = played.state;
    const { says } = explain(before, state, 0, action);
    result = { ...verdict, says, finished: verdict.good && step === it.steps.length - 1 };
    aim = '';
    if (result.finished) markDone(index);
    live.textContent = `${verdict.good ? 'Yes.' : 'Not the best one.'} ${says.join(' ')} ${verdict.text}`;
    draw();
    document.querySelector('#next')?.focus({ preventScroll: true });
  };
  const draw = () => {
    const now = it.steps[step];
    const tiles = state.hand[0];
    const placing = !result && (state.phase === 'play' || state.phase === 'bonus');
    const stage = show(state, {
      legal: placing ? now.allow : [],
      tile: tiles[hand],
      seat: 0,
      aim,
      focus: it.focus ?? null,
      onAim: (id) => { aim = id; draw(); },
      onPlace: (id) => answer({ type: 'place', spaceId: id, handIndex: hand }),
    });
    const marking = !result && state.phase === 'mark';
    const cards = [...state.public.map((row) => ({ ...row.card, claims: row.claims, marker: state.marker.flatMap((id, seat) => (id === row.card.id ? [seat] : [])) }))];
    const view = shownView;
    const mission = state.missions[0].find((card) => card.kind === 'adjacent');
    const close = state.phase === 'over' ? state.breakdown : null;
    app.replaceChildren(h('section', { class: 'learn' }, stage, h('div', { class: 'lesson-panel', id: 'panel' },
      h('div', { class: 'words' },
        h('p', { class: 'place' }, `Lesson ${index + 1} of ${LESSONS.length}`),
        h('h1', {}, it.title),
        result || step ? null : paragraphs(it.text),
        result ? null : h('p', { class: 'task' }, now.task),
        placing ? h('div', { class: 'hand' }, ...tiles.map((tile, i) => h('button', {
          type: 'button',
          class: `piece${i === hand ? ' picked' : ''}`,
          'aria-pressed': i === hand ? 'true' : 'false',
          onclick: () => { hand = i; draw(); },
        }, art(picture(tileArt(tile, 0), 47)), h('span', {}, tileLabel(tile))))) : null,
        aim ? h('p', { class: 'hint' }, 'Tap the same space again to place it.') : null,
        marking ? h('div', { class: 'choices' }, ...state.public.map((row) => h('button', { type: 'button', onclick: () => answer({ type: 'mark', missionId: row.card.id }) }, `Marker on ${row.card.title}`))) : null,
        result ? h('div', { class: `verdict ${result.good ? 'good' : 'better'}` },
          h('h2', {}, result.good ? 'Yes' : 'Not the best one'),
          paragraphs(result.says),
          h('p', {}, result.text)) : null,
        close ? h('table', { class: 'final' },
          h('tr', {}, h('td', {}), ...state.names.map((name) => h('th', {}, name))),
          ...[['Unfinished settlements', 'incomplete'], ['Castles', 'castles'], ['Missions', 'missions']].map(([text, key]) => h('tr', {}, h('th', {}, text), ...close.map((row) => h('td', {}, String(row[key]))))),
          h('tr', {}, h('th', {}, 'Final score'), ...state.scores.map((score) => h('td', {}, h('b', {}, String(score)))))) : null,
        mission ? h('p', { class: 'note' }, `Tiles beside ${state.map.byId[mission.spaceId].name}: you ${missionCount(state, 0, mission)}, Rory ${missionCount(state, 1, mission)}.`) : null,
        cards.length ? h('ul', { class: 'missions' }, ...cards.map((card) => missionCard(card, view, true))) : null,
        state.missions[0].length ? h('ul', { class: 'missions' }, ...state.missions[0].map((card) => missionCard(card, view, false))) : null,
        mapKey(it.map)),
      h('div', { class: 'controls' },
        h('button', { type: 'button', disabled: !index, onclick: () => go(index - 1) }, 'Back'),
        result && !result.good ? h('button', { type: 'button', id: 'next', class: 'primary', onclick: reset }, 'Try again')
          : result && !result.finished ? h('button', { type: 'button', id: 'next', class: 'primary', onclick: () => { step += 1; hand = 0; result = null; draw(); } }, 'Go on')
            : index < LESSONS.length - 1
              ? h('button', { type: 'button', id: 'next', class: result ? 'primary' : '', onclick: () => go(index + 1) }, result ? 'Next lesson' : 'Skip')
              : result ? link('watch=scotland', 'Watch a full game', { class: 'button primary', id: 'next' }) : null,
        h('label', { class: 'jump' }, h('span', { class: 'sr' }, 'Choose a lesson'), h('select', { onchange: (event) => go(Number(event.target.value)) },
          ...LESSONS.map((item, i) => h('option', { value: String(i), selected: i === index }, `${done().includes(i) ? '✓ ' : ''}${i + 1}. ${item.title}`))))))));
  };
  const go = (to) => {
    history.pushState(null, '', `/learn.html?lesson=${to + 1}`);
    route();
  };
  reset();
}

/* Watch a full game */
async function load(mapId) {
  if (games[mapId]) return games[mapId];
  const res = await fetch(`/walkthrough-${mapId}.json`);
  if (!res.ok) throw new Error('The game could not be loaded.');
  const film = await res.json();
  let state = createGame({ names: film.names, mapId, seed: film.seed, first: film.first });
  const scenes = film.frames.map((frame) => {
    if (frame.type !== 'move') return { frame, before: state, state };
    const played = apply(state, frame.seat, frame.action);
    if (!played.ok) throw new Error(played.error);
    const before = state;
    state = played.state;
    return { frame, before, state };
  });
  games[mapId] = { film, scenes };
  return games[mapId];
}

async function watch(mapId, from) {
  let gone = false;
  let timer = 0;
  leavePage = () => { gone = true; clearTimeout(timer); globalThis.speechSynthesis?.cancel(); };
  app.replaceChildren(h('p', { class: 'reading' }, 'Loading the game.'));
  let game;
  try {
    game = await load(mapId);
  } catch (err) {
    if (!gone) app.replaceChildren(h('p', { class: 'reading' }, `${err.message} Check your connection, then reload this page.`));
    return;
  }
  if (gone) return;
  const { film, scenes } = game;
  const moves = scenes.filter(({ frame }) => frame.type === 'move').length;
  const lessons = scenes.flatMap(({ frame }, i) => (frame.notes ?? []).map((note) => ({ ...note, i })));
  const chapters = scenes.map(({ frame }, i) => ({ name: frame.chapter, i })).filter(({ name, i }) => i === 0 || scenes[i - 1].frame.chapter !== name);
  let at = Math.min(scenes.length, Math.max(1, from)) - 1;
  let playing = false;
  let aloud = false;
  let pace = 1;
  let openList = false;
  let openCards = false;
  // A whole country is too small to follow on a phone, so there the view follows the move.
  let close = matchMedia('(max-width: 760px)').matches;

  const spoken = (frame) => [frame.title, ...(frame.type === 'talk' ? frame.text : [...frame.why, ...frame.what, ...frame.notes.flatMap((note) => [note.title, note.text])])].map((line) => (/[.!?]$/.test(line) ? line : `${line}.`)).join(' ');
  const queue = () => {
    clearTimeout(timer);
    globalThis.speechSynthesis?.cancel();
    const words = spoken(scenes[at].frame);
    const onward = () => {
      if (!playing || gone) return;
      if (at < scenes.length - 1) goTo(at + 1);
      else { playing = false; draw(); }
    };
    if (aloud) {
      const speech = new SpeechSynthesisUtterance(words);
      speech.lang = 'en-GB';
      speech.rate = pace;
      const mine = at;
      speech.onend = () => { if (mine === at) timer = setTimeout(onward, 500); };
      speechSynthesis.speak(speech);
    } else if (playing) timer = setTimeout(onward, Math.max(4000, (words.split(/\s+/).length / 3.4) * 1000) / pace);
  };
  const goTo = (to) => {
    const forward = to === at + 1;
    at = Math.min(scenes.length - 1, Math.max(0, to));
    history.replaceState(null, '', `/learn.html?watch=${mapId}&step=${at + 1}`);
    if (!playing) live.textContent = scenes[at].frame.title;
    draw(forward);
    document.querySelector('.words')?.scrollTo(0, 0);
    queue();
  };
  const setPlaying = (on) => { playing = on; draw(false); queue(); };

  /** The spaces around the move, and any option turned down that is not far away. */
  function near(state, frame) {
    const spots = [frame.action.spaceId, ...frame.options.map(({ id }) => id)].map((id) => state.map.byId[id]);
    const away = (a, b) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r));
    const kept = spots.filter((spot) => away(spot, spots[0]) <= 5);
    return state.map.spaces.filter((space) => kept.some((spot, i) => away(space, spot) <= (i ? 1 : 3))).map((space) => space.id);
  }

  function cardsOf(state) {
    const view = viewOf(state, -1);
    const kind = mapId === 'ireland' ? 'private' : 'secret';
    return h('details', { class: 'key', open: openCards, ontoggle: (event) => { openCards = event.target.open; } },
      h('summary', {}, 'Missions'),
      view.public.length ? h('ul', { class: 'missions' }, ...view.public.map((card) => missionCard(card, view, true))) : null,
      ...film.names.map((name, seat) => h('div', {}, h('h3', {}, `${name}’s ${kind} missions`), state.missions[seat].length
        ? h('ul', { class: 'plain' }, ...state.missions[seat].map((card) => h('li', {}, h('strong', {}, card.title), ` ${standing(state, seat, card)}`)))
        : h('p', { class: 'note' }, 'None yet.'))));
  }

  function draw(animate = false) {
    const { frame, before, state } = scenes[at];
    const move = frame.type === 'move';
    const held = document.activeElement?.id;
    const scroll = document.querySelector('.words')?.scrollTop ?? 0;
    const placed = move && frame.action.type === 'place';
    if (!animate) shownView = null;
    const marks = [...(placed ? [{ id: frame.action.spaceId, text: 'A', strong: true }] : []), ...(move ? frame.options.map(({ id, mark }) => ({ id, text: mark })) : [])];
    const stage = show(state, { marks, focus: close && placed ? near(state, frame) : null }, animate);
    const number = scenes.slice(0, at + 1).filter((scene) => scene.frame.type === 'move').length;
    const tile = placed ? before.hand[frame.seat][frame.action.handIndex ?? 0] : null;
    const seen = lessons.filter(({ i }) => i <= at).length;
    app.replaceChildren(h('section', { class: 'learn' }, stage, h('div', { class: 'lesson-panel' },
      scoreStrip(film.names, frame.scores ?? state.scores, move ? frame.seat : -1),
      h('div', { class: 'words', tabindex: '0', role: 'region', 'aria-label': 'What is happening' },
        h('p', { class: 'place' }, move ? `${frame.chapter}, move ${number} of ${moves}` : frame.chapter),
        h('div', { class: 'headline' }, tile ? art(picture(tileArt(tile, frame.seat), 47), 'played') : null, h('h1', {}, frame.title)),
        move ? [
          h('h2', {}, 'Why'), paragraphs(frame.why),
          h('h2', {}, 'What happened'), h('p', {}, frame.what.join(' ')),
          frame.options.length ? [h('h2', {}, 'Turned down'), h('ul', { class: 'options' }, ...frame.options.map((option) => h('li', {}, h('b', { class: 'badge' }, option.mark), h('span', {}, option.text))))] : null,
          ...frame.notes.map((note) => h('aside', { class: `lesson-note ${note.kind}` }, h('h2', {}, `${note.kind === 'rule' ? 'Rule' : 'Strategy'}: ${note.title}`), h('p', {}, note.text))),
        ] : paragraphs(frame.text),
        move && state.phase !== 'over' ? h('p', { class: 'note' }, film.names.map((name, seat) => `${name} holds ${state.hand[seat].length ? state.hand[seat].map((item) => tileText(item)).join(', ') : 'no tile'}.`).join(' ')) : null,
        cardsOf(state),
        h('details', { class: 'key', open: openList, ontoggle: (event) => { openList = event.target.open; } },
          h('summary', {}, `Rules and strategy so far, ${seen} of ${lessons.length}`),
          h('ul', { class: 'plain' }, ...lessons.map((note) => h('li', { class: note.i <= at ? 'seen' : '' },
            h('button', { type: 'button', class: 'text', onclick: () => goTo(note.i) }, note.title), note.kind === 'strategy' ? ' strategy' : '')))),
        mapKey(mapId)),
      h('div', { class: 'controls film' },
        h('input', { type: 'range', id: 'slider', min: '1', max: String(scenes.length), value: String(at + 1), 'aria-label': 'Place in the game', 'aria-valuetext': frame.title, oninput: (event) => goTo(Number(event.target.value) - 1) }),
        h('button', { type: 'button', id: 'back', disabled: at === 0, onclick: () => goTo(at - 1) }, 'Back'),
        h('button', { type: 'button', id: 'play', onclick: () => setPlaying(!playing) }, playing ? 'Pause' : 'Play'),
        h('button', { type: 'button', id: 'forward', class: 'primary', disabled: at === scenes.length - 1, onclick: () => goTo(at + 1) }, 'Next'),
        h('div', { class: 'extras' },
          h('select', { id: 'chapter', 'aria-label': 'Part of the game', onchange: (event) => goTo(Number(event.target.value)) }, ...chapters.map(({ name, i }) => h('option', { value: String(i), selected: name === frame.chapter }, name))),
          h('select', { id: 'pace', 'aria-label': 'Speed', onchange: (event) => { pace = Number(event.target.value); queue(); } }, ...PACES.map(([value, text]) => h('option', { value, selected: Number(value) === pace }, text))),
          'speechSynthesis' in globalThis ? h('button', { type: 'button', id: 'aloud', 'aria-pressed': aloud ? 'true' : 'false', onclick: () => { aloud = !aloud; draw(); queue(); } }, aloud ? 'Stop reading' : 'Read aloud') : null,
          h('button', { type: 'button', id: 'close', onclick: () => { close = !close; draw(); } }, close ? 'Whole map' : 'Close-up'),
          link(`watch=${mapId === 'ireland' ? 'scotland' : 'ireland'}`, `Watch ${mapId === 'ireland' ? 'Scotland' : 'Ireland'}`))))));
    if (!animate || at) document.querySelector('.words').scrollTop = animate ? 0 : scroll;
    if (held) document.getElementById(held)?.focus({ preventScroll: true });
  }

  const keys = (event) => {
    if (event.target.closest('input, select, summary') || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'ArrowRight' && at < scenes.length - 1) goTo(at + 1);
    else if (event.key === 'ArrowLeft' && at > 0) goTo(at - 1);
    else return;
    event.preventDefault();
  };
  addEventListener('keydown', keys);
  const stop = leavePage;
  leavePage = () => { stop(); removeEventListener('keydown', keys); };
  draw();
}

addEventListener('popstate', route);
addEventListener('pagehide', () => globalThis.speechSynthesis?.cancel());
route();
