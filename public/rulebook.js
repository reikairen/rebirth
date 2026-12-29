/** The rules, with pictures drawn from the lesson positions. Shown at the table and on the learning page. */
import { apply, viewOf } from '../shared/rules.js';
import { boardArt, keyArt } from './art.js';
import { LESSONS, lessonGame } from './lessons.js';
import { art, h } from './view.js';

/** A close-up of a lesson, after its first good answer when `played` is set. */
function figure(title, caption, played = true) {
  const lesson = LESSONS.find((item) => item.title === title);
  let state = lessonGame(lesson);
  let last = '';
  if (played) {
    const [step] = lesson.steps;
    [last] = step.best;
    state = apply(state, 0, { type: 'place', spaceId: last, handIndex: step.bestHand ?? 0 }).state;
  }
  const { box, svg, over } = boardArt(lesson.map, viewOf(state, -1).spaces, { label: caption, focus: lesson.focus, fx: { last } });
  return h('figure', {}, art(svg + over, 'crop'), h('figcaption', { style: `--shape:${box.w / box.h}` }, caption));
}

const p = (...text) => h('p', {}, ...text);
const part = (title, ...body) => h('section', {}, h('h2', {}, title), ...body);

export function rulebook() {
  const towers = keyArt('ireland').filter(([, text]) => text.startsWith('Tower: '));
  return h('article', { class: 'rules' },
    p('Two to four clans rebuild a ruined country. On your turn you place the tile in your hand, score it, then draw another. When every tile has been played, the highest score wins.'),
    part('Where tiles go',
      p('A food farm goes on barley or on plain green. An energy farm goes on a hill or on plain green. A settlement tile goes only inside walls. Castles, cathedrals and round towers are never built on.'),
      p('If a farm’s own spaces and the plain green ones are all full, it may go on the other farm’s spaces.')),
    part('Farms',
      figure('Join two farms', 'The marked tile joined two farms, so it scored 4.'),
      p('A farm is your touching tiles of one kind. Each tile you add scores the size of the whole farm, counting itself.'),
      p('Food and energy never mix, and another player’s tiles never count for you.')),
    part('Settlements',
      figure('Finish a settlement', 'Red has 6 houses and blue has 4. Red scores 8 and blue scores 5.'),
      p('With one space, you score your houses at once. A bigger settlement scores when its last space is filled. The most houses take first prize.'),
      h('table', {},
        h('tr', {}, h('th', {}, 'Spaces'), h('th', {}, 'First'), h('th', {}, 'Second'), h('th', {}, 'Third')),
        h('tr', {}, h('td', {}, '2'), h('td', {}, '5'), h('td', {}, '3'), h('td', {}, '')),
        h('tr', {}, h('td', {}, '3'), h('td', {}, '8'), h('td', {}, '5'), h('td', {}, '')),
        h('tr', {}, h('td', {}, '4, Ireland'), h('td', {}, '12'), h('td', {}, '8'), h('td', {}, '5'))),
      p('Whoever places the last tile loses every tie. Any other tie goes to the player who sits first clockwise from them. Prizes nobody claims go to the leader.'),
      p('A +1 on the coast is a port in Scotland and an offshore farm in Ireland. It pays 1 extra point when you build there.')),
    part('Castles',
      figure('Steal a castle', 'One tile each, but red’s is a farm. Red takes the castle.'),
      p('The first tile beside an empty castle takes it. After that it goes to whoever has more tiles beside it. If the tiles are level, more farms wins. If the farms are level too, it stays where it is.'),
      p('Each castle you hold at the end is worth 5.')),
    part('Scotland: cathedrals',
      figure('Visit a cathedral', 'This tile took a castle and visited a cathedral.'),
      p('The first time you build beside a cathedral, you draw a secret mission. It scores at the end if you have the most of what it asks. A tie for most still pays, but a count of zero never does. A few cards simply pay 3.')),
    part('Ireland: public missions',
      p('Eight missions lie face up. They are checked after each tile scores, before towers. The first player to complete one takes the higher value. Everyone else can complete it once for the lower value.')),
    part('Ireland: round towers',
      p('Each tower works once for each player, the first time you build beside it.'),
      h('ul', { class: 'plates' }, ...towers.map(([svg, text]) => h('li', {}, art(svg), text.slice(7).replace(/^./, (letter) => letter.toUpperCase())))),
      p('You get one second tile a turn at most. If it touches another second-tile tower, that tower is used up for nothing.'),
      p('The ×2 marker needs both of its towers. It goes on a mission you have not completed, stays there, and doubles it if you complete it with a later tile. A private mission scores at the end.')),
    part('End of the game',
      p('Each castle pays 5. Tiles in unfinished settlements score their houses. Secret and private missions are added.'),
      p('In Scotland, a tie goes to the leader who holds Edinburgh Castle. If no leader does, whoever holds Stirling Castle wins. In Ireland it is Blarney Castle, then the most tiles beside the Hill of Tara. If that is level too, the win is shared.')),
    part('Number of players',
      p('With two players, the crossed-out spaces are closed. With four, everyone first removes three food, three energy, and one settlement each of 2, 3 and 4 houses.')),
    part('This table',
      p('The maps follow the printed boards, space by space. No published art is used. Tiles and secret missions stay hidden until the end. The score is public.')));
}
