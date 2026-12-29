/** Pointy-top axial hexes. s = -q - r, so the six neighbours stay on the grid. */

export const DIRS = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

export const keyOf = (q, r) => `${q},${r}`;

export function neighborsOf(q, r) {
  return DIRS.map(([dq, dr]) => [q + dq, r + dr]);
}

export function byCoord(a, b) {
  return a[1] - b[1] || a[0] - b[0];
}
