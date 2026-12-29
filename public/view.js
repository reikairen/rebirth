/** Pieces of the page that the table, the lessons and the walkthrough all use. */
import { SIZE, TOWER_TEXT, boardArt, center, keyArt, missionArt, picture, tileArt, tokenArt } from './art.js';

export function h(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') node.className = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) node.setAttribute(key, '');
    else if (value != null && value !== false) node.setAttribute(key, String(value));
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

export function tileLabel(tile) {
  if (!tile || typeof tile === 'number') return '';
  if (tile.kind === 'settlement') return `Settlement, ${tile.houses} ${tile.houses === 1 ? 'house' : 'houses'}`;
  if (tile.kind === 'food') return 'Food farm';
  return 'Energy farm';
}

export function spaceLabel(space) {
  if (space.name) return space.name;
  if (space.port) return 'a port';
  if (space.offshore) return 'an offshore farm';
  if (space.kind === 'settlement') return 'a settlement space';
  if (space.kind === 'blank') return 'a blank space';
  if (space.kind === 'food') return 'a food space';
  return 'an energy space';
}

/** Everything the missions ask about a space, for its tooltip and for screen readers. */
export function spaceTitle(space, game) {
  const parts = [space.name || spaceLabel(space).replace(/^an? /, '')];
  if (space.kind === 'tower' && space.bonus) parts.push(TOWER_TEXT[space.bonus]);
  if (space.settlement) parts.push(`settlement of ${space.settlementSize}`);
  if (space.port && !space.name) parts.push('port +1');
  if (space.offshore) parts.push(`${space.kind} space, +1`);
  if (space.coast) parts.push('coast');
  if (space.border) parts.push('English border');
  if (space.kind === 'castle') parts.push(space.holder == null ? 'nobody holds it' : `held by ${game.names[space.holder]}`);
  if (space.secured) parts.push('nobody can take it now');
  if (space.visitors.length) parts.push(`visited by ${space.visitors.map((seat) => game.names[seat]).join(', ')}`);
  if (space.tile) parts.push(`${tileLabel(space.tile)}, ${game.names[space.tile.player]}`);
  return parts.join(', ');
}

export function art(svg, cls = '') {
  const node = h('span', { class: `art ${cls}` });
  node.innerHTML = svg;
  return node;
}

export function token(seat) {
  return art(picture(tokenArt(seat, 1), 46), 'token');
}

export function missionCard(card, game, isPublic) {
  const { ground, svg } = missionArt(card);
  const first = card.claims?.some((claim) => claim.first);
  return h('li', { class: 'mission' },
    h('div', { class: 'mission-art', style: `background:${ground}` }, art(svg),
      h('span', { class: 'coins' }, isPublic
        ? [h('b', { class: first ? 'gone' : '', title: 'For the first clan' }, String(card.first)), h('b', { class: 'later', title: 'For everyone after' }, String(card.second))]
        : h('b', {}, String(card.points ?? card.first)))),
    h('strong', {}, card.title),
    h('p', {}, card.text),
    isPublic && (card.marker.length || card.claims.length) ? h('ul', { class: 'claims' },
      ...card.marker.map((seat) => h('li', { title: `${game.names[seat]}’s ×2 marker` }, token(seat), '×2')),
      ...card.claims.map((claim) => h('li', { title: `${game.names[claim.seat]} scored ${claim.points}` }, token(claim.seat), String(claim.points)))) : null);
}

export function mapKey(mapId, attrs = {}) {
  return h('details', { class: 'key', id: 'key', ...attrs },
    h('summary', {}, 'Map key'),
    h('ul', {}, ...keyArt(mapId).map(([svg, text]) => h('li', {}, art(svg), text))));
}

const roughPointer = matchMedia('(pointer: coarse)');
const still = () => ({ at: 0, tiles: new Set(), castles: new Set(), gains: [], last: '' });

/** The board with its zoom and its movement. The stage stays in the page between updates, so a pinch or a scroll is not cut off. */
export function createBoard() {
  let zoom = 1;
  let fx = still();
  let sheetBox = null;
  const scroller = h('div', { class: 'stage-scroll' });
  const stage = h('div', { class: 'stage' }, scroller, h('div', { class: 'zoom' },
    h('button', { type: 'button', 'aria-label': 'Zoom in', onclick: () => setZoom(zoom * 1.35) }, '+'),
    h('button', { type: 'button', 'aria-label': 'Zoom out', onclick: () => setZoom(zoom / 1.35) }, '−'),
    h('button', { type: 'button', class: 'fit', onclick: () => setZoom(1) }, 'Fit')));

  /** The board fits the stage at zoom 1. The point under the fingers, or the middle, stays where it is. */
  function setZoom(to, clientX, clientY) {
    const wrap = scroller.firstElementChild;
    if (!wrap || !sheetBox) return;
    const view = scroller.getBoundingClientRect();
    const before = wrap.getBoundingClientRect();
    const px = clientX ?? view.left + view.width / 2;
    const py = clientY ?? view.top + view.height / 2;
    const rx = (px - before.left) / (before.width || 1);
    const ry = (py - before.top) / (before.height || 1);
    zoom = Math.min(4, Math.max(1, to));
    const fit = Math.min(view.width / sheetBox.w, view.height / sheetBox.h) * zoom;
    wrap.style.width = `${Math.floor(sheetBox.w * fit)}px`;
    wrap.style.height = `${Math.floor(sheetBox.h * fit)}px`;
    const after = wrap.getBoundingClientRect();
    scroller.scrollLeft += after.left + rx * after.width - px;
    scroller.scrollTop += after.top + ry * after.height - py;
    stage.classList.toggle('zoomed', zoom > 1);
  }

  new ResizeObserver(() => setZoom(zoom)).observe(scroller);
  scroller.addEventListener('wheel', (event) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    setZoom(zoom * Math.exp(-event.deltaY / 250), event.clientX, event.clientY);
  }, { passive: false });
  let pinch = null;
  const spread = (touches) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
  scroller.addEventListener('touchstart', (event) => {
    pinch = event.touches.length === 2 ? { from: spread(event.touches), zoom } : null;
  }, { passive: true });
  scroller.addEventListener('touchmove', (event) => {
    if (!pinch || event.touches.length !== 2) return;
    event.preventDefault();
    const [a, b] = event.touches;
    setZoom(pinch.zoom * (spread(event.touches) / pinch.from), (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
  }, { passive: false });

  /** Works out what the last update changed, so only that moves. A big jump, such as a reconnect, does not animate. */
  function note(before, after) {
    const same = before && after && before.mapId === after.mapId && before.names.join() === after.names.join() && after.log.length >= before.log.length;
    if (!same) {
      fx = still();
      return;
    }
    const old = new Map(before.spaces.map((space) => [space.id, space]));
    const tiles = after.spaces.filter((space) => space.tile && !old.get(space.id)?.tile).map((space) => space.id);
    const castles = after.spaces.filter((space) => space.holder != null && space.holder !== old.get(space.id)?.holder).map((space) => space.id);
    const gains = after.scores.map((score, seat) => score - before.scores[seat]);
    if (!tiles.length && !castles.length && gains.every((gain) => !gain)) return;
    if (tiles.length > 4 || after.over) {
      fx = still();
      return;
    }
    fx = { at: performance.now(), tiles: new Set(tiles), castles: new Set(castles), gains, last: tiles.at(-1) ?? fx.last };
  }

  function movement(game) {
    const age = performance.now() - fx.at;
    // A redraw part way through picks the movement up where it was.
    const wrap = (kind, id, body) => {
      const moves = age < 1600 && (kind === 'tile' ? fx.tiles : fx.castles).has(id);
      return moves ? `<g class="${kind}-in" style="animation-delay:${Math.round((kind === 'tile' ? 0 : 260) - age)}ms">${body}</g>` : body;
    };
    let over = '';
    const spot = game.spaces.find((space) => space.id === fx.last);
    const gain = spot?.tile ? fx.gains[spot.tile.player] : 0;
    if (gain > 0 && age < 1600) {
      const [x, y] = center(spot.q, spot.r);
      over = `<g transform="translate(${x.toFixed(1)} ${(y - 22).toFixed(1)})"><text class="gain" style="animation-delay:${Math.round(180 - age)}ms">+${gain}</text></g>`;
    }
    return { wrap, over, last: fx.last };
  }

  /**
   * Draws the board. `legal` lists the spaces `tile` may go on, `aim` is the one tapped once, and
   * `marks` puts a letter on a space. `focus` lists the spaces to show close up.
   */
  function draw(game, { legal = [], tile = null, seat = 0, aim = '', onAim, onPlace, marks = [], focus = null } = {}) {
    const byId = new Map(game.spaces.map((space) => [space.id, space]));
    const label = game.mapId === 'ireland' ? 'Ireland' : 'Scotland';
    const { box, svg, over } = boardArt(game.mapId, game.spaces, { label, titleOf: (space) => spaceTitle(space, game), fx: movement(game), focus, marks });
    sheetBox = box;
    const wrap = art(svg, 'board-wrap');
    const ghost = legal.length ? picture(tileArt(tile, seat)) : '';
    for (const id of legal) {
      const space = byId.get(id);
      const [cx, cy] = center(space.q, space.r);
      const width = Math.sqrt(3) * SIZE;
      const button = h('button', {
        type: 'button',
        class: `hex-hit${aim === id ? ' aimed' : ''}`,
        'data-space': id,
        style: `left:${((cx - width / 2 - box.x) / box.w) * 100}%;top:${((cy - SIZE - box.y) / box.h) * 100}%;width:${(width / box.w) * 100}%;height:${((SIZE * 2) / box.h) * 100}%`,
        'aria-label': `Place ${tileLabel(tile)} on ${spaceTitle(space, game)}`,
        title: spaceTitle(space, game),
        // Hexes are small under a finger, so the first tap shows the tile and the second places it.
        onclick: () => (roughPointer.matches && aim !== id ? onAim(id) : onPlace(id)),
      });
      button.innerHTML = `<svg class="ring" viewBox="0 0 45 52" aria-hidden="true"><path class="casing" d="M22.5 4L41 14.8V37.2L22.5 48L4 37.2V14.8Z"/><path d="M22.5 4L41 14.8V37.2L22.5 48L4 37.2V14.8Z"/></svg><span class="ghost">${ghost}</span>`;
      wrap.append(button);
    }
    wrap.insertAdjacentHTML('beforeend', over);
    scroller.replaceChildren(wrap);
    return stage;
  }

  return { scroller, note, draw, setZoom, fit: () => setZoom(zoom), get fx() { return fx; } };
}
