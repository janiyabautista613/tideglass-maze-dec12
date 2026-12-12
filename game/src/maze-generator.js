// Seeded procedural maze generation for Tideglass: a recursive-backtracker labyrinth on a cell
// grid, braided with a few loops so wrong turns can be escaped, then expanded to a tile grid
// (odd coordinates are chambers, even coordinates are sandstone wall blocks). It also places the
// exit beacon in the farthest chamber, tide-pearls in dead ends, a brass key and the sluice
// gate that blocks the true route, and gives every chamber a seabed elevation the tide floods.

export const TILE_WALL = 1;
export const TILE_FLOOR = 0;
export const TILE_GATE = 2;

/** Deterministic mulberry32 stream so a seed always builds the same sunken maze. */
export function makeSeededRandom(seed) {
  let a = (seed >>> 0) || 1;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable 0..1 hash of a tile and the maze seed, for cracks, moss and pebble decoration. */
export function tileDecorationHash(seed, x, y, salt = 0) {
  let h = (seed ^ Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const DIRS = [
  { dx: 0, dy: -1, bit: 1, opposite: 4 },
  { dx: 1, dy: 0, bit: 2, opposite: 8 },
  { dx: 0, dy: 1, bit: 4, opposite: 1 },
  { dx: -1, dy: 0, bit: 8, opposite: 2 },
];

/** Carve a perfect maze over cols x rows chambers, then knock through a few walls for loops. */
function carveChamberMaze(cols, rows, random, braidCount) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const seen = new Uint8Array(cols * rows);
  const stack = [0];
  seen[0] = 1;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const cx = current % cols, cy = Math.floor(current / cols);
    const options = DIRS.filter((d) => {
      const nx = cx + d.dx, ny = cy + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[ny * cols + nx];
    });
    if (options.length === 0) { stack.pop(); continue; }
    const dir = options[Math.floor(random() * options.length)];
    const next = (cy + dir.dy) * cols + (cx + dir.dx);
    walls[current] &= ~dir.bit;
    walls[next] &= ~dir.opposite;
    seen[next] = 1;
    stack.push(next);
  }
  // Braid: open extra passages, preferring dead ends, so the maze has escape loops.
  for (let i = 0; i < braidCount; i += 1) {
    const cx = 1 + Math.floor(random() * (cols - 2));
    const cy = 1 + Math.floor(random() * (rows - 2));
    const dir = DIRS[Math.floor(random() * 4)];
    const nx = cx + dir.dx, ny = cy + dir.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    walls[cy * cols + cx] &= ~dir.bit;
    walls[ny * cols + nx] &= ~dir.opposite;
  }
  return walls;
}

/** Breadth-first distances over chambers; `blocked` is an optional Set of chamber indices. */
export function chamberDistances(cols, rows, walls, startIndex, blocked = null) {
  const dist = new Int32Array(cols * rows).fill(-1);
  const queue = [startIndex];
  dist[startIndex] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    const cx = current % cols, cy = Math.floor(current / cols);
    for (const dir of DIRS) {
      if (walls[current] & dir.bit) continue;
      const nx = cx + dir.dx, ny = cy + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const next = ny * cols + nx;
      if (dist[next] !== -1 || (blocked && blocked.has(next))) continue;
      dist[next] = dist[current] + 1;
      queue.push(next);
    }
  }
  return dist;
}

/** Reconstruct one shortest chamber route from start to goal (inclusive), or null. */
function shortestChamberRoute(cols, rows, walls, startIndex, goalIndex) {
  const dist = chamberDistances(cols, rows, walls, goalIndex);
  if (dist[startIndex] < 0) return null;
  const route = [startIndex];
  let current = startIndex;
  while (current !== goalIndex) {
    const cx = current % cols, cy = Math.floor(current / cols);
    let advanced = false;
    for (const dir of DIRS) {
      if (walls[current] & dir.bit) continue;
      const nx = cx + dir.dx, ny = cy + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const next = ny * cols + nx;
      if (dist[next] === dist[current] - 1) { route.push(next); current = next; advanced = true; break; }
    }
    if (!advanced) return null;
  }
  return route;
}

/**
 * Build one depth of the sunken maze. Returns the tile grid plus everything placed in it:
 * start, exit beacon, pearls, brass key, sluice gate tile, sentry spawn chambers, elevations.
 */
export function generateSunkenMaze({ cols, rows, seed, pearlCount, sentryCount }) {
  const random = makeSeededRandom(seed);
  const braidCount = Math.floor(cols * rows * 0.09);
  const walls = carveChamberMaze(cols, rows, random, braidCount);

  const startIndex = 0;
  const distFromStart = chamberDistances(cols, rows, walls, startIndex);
  let exitIndex = startIndex;
  for (let i = 0; i < cols * rows; i += 1) {
    if (distFromStart[i] > distFromStart[exitIndex]) exitIndex = i;
  }
  const route = shortestChamberRoute(cols, rows, walls, startIndex, exitIndex) || [startIndex, exitIndex];

  // The sluice gate sits on the true route about 60% of the way to the beacon. The brass key
  // hides in a dead end reachable without passing the gate, so the depth is always solvable.
  const gateRoutePos = Math.max(2, Math.min(route.length - 3, Math.floor(route.length * 0.6)));
  const gateChamber = route[gateRoutePos];
  const beforeGate = route[gateRoutePos - 1];
  const reachableBeforeGate = chamberDistances(cols, rows, walls, startIndex, new Set([gateChamber]));
  const deadEnds = [];
  for (let i = 0; i < cols * rows; i += 1) {
    if (i === startIndex || i === exitIndex) continue;
    const open = DIRS.filter((d) => !(walls[i] & d.bit)).length;
    if (open === 1) deadEnds.push(i);
  }
  const keyCandidates = deadEnds
    .filter((i) => reachableBeforeGate[i] > 4)
    .sort((a, b) => reachableBeforeGate[b] - reachableBeforeGate[a]);
  const keyIndex = keyCandidates.length > 0
    ? keyCandidates[Math.floor(random() * Math.min(3, keyCandidates.length))]
    : route[Math.max(1, Math.floor(route.length * 0.25))];

  // Pearls reward exploring dead ends (the wrong turns), a few sprinkled on long corridors.
  const shuffledDeadEnds = deadEnds.filter((i) => i !== keyIndex)
    .sort(() => random() - 0.5);
  const pearlIndices = shuffledDeadEnds.slice(0, pearlCount);
  if (pearlIndices.length < pearlCount) {
    const far = [];
    for (let i = 0; i < cols * rows; i += 1) {
      if (distFromStart[i] > 8 && i !== exitIndex && i !== keyIndex && !pearlIndices.includes(i)) far.push(i);
    }
    far.sort(() => random() - 0.5);
    pearlIndices.push(...far.slice(0, pearlCount - pearlIndices.length));
  }

  // Sentry eels spawn far from the start, spread apart, never on the exit or key chamber.
  const sentryIndices = [];
  const sentryPool = [];
  for (let i = 0; i < cols * rows; i += 1) {
    if (distFromStart[i] > cols * 0.55 && i !== exitIndex && i !== keyIndex) sentryPool.push(i);
  }
  sentryPool.sort(() => random() - 0.5);
  for (const candidate of sentryPool) {
    if (sentryIndices.length >= sentryCount) break;
    const cx = candidate % cols, cy = Math.floor(candidate / cols);
    const spread = sentryIndices.every((other) => {
      const ox = other % cols, oy = Math.floor(other / cols);
      return Math.abs(ox - cx) + Math.abs(oy - cy) >= 6;
    });
    if (spread) sentryIndices.push(candidate);
  }

  // Seabed elevation per chamber: smoothed value noise. Low chambers flood first as tide rises.
  const coarse = [];
  const coarseW = Math.ceil(cols / 4) + 1, coarseH = Math.ceil(rows / 4) + 1;
  for (let i = 0; i < coarseW * coarseH; i += 1) coarse.push(random());
  const elevation = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const gx = x / 4, gy = y / 4;
      const x0 = Math.floor(gx), y0 = Math.floor(gy);
      const fx = gx - x0, fy = gy - y0;
      const sample = (sx, sy) => coarse[Math.min(coarseH - 1, sy) * coarseW + Math.min(coarseW - 1, sx)];
      const top = sample(x0, y0) * (1 - fx) + sample(x0 + 1, y0) * fx;
      const bottom = sample(x0, y0 + 1) * (1 - fx) + sample(x0 + 1, y0 + 1) * fx;
      elevation[y * cols + x] = 0.12 + 0.76 * (top * (1 - fy) + bottom * fy);
    }
  }
  elevation[startIndex] = 0.95;
  elevation[exitIndex] = 0.95;

  // Expand chambers to tiles: tile (2x+1, 2y+1) is chamber (x,y); passages open between them.
  const tileW = cols * 2 + 1, tileH = rows * 2 + 1;
  const tiles = new Uint8Array(tileW * tileH).fill(TILE_WALL);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      tiles[(2 * y + 1) * tileW + (2 * x + 1)] = TILE_FLOOR;
      const w = walls[y * cols + x];
      if (!(w & 2)) tiles[(2 * y + 1) * tileW + (2 * x + 2)] = TILE_FLOOR;
      if (!(w & 4)) tiles[(2 * y + 2) * tileW + (2 * x + 1)] = TILE_FLOOR;
    }
  }
  const chamberTile = (index) => ({
    x: 2 * (index % cols) + 1,
    y: 2 * Math.floor(index / cols) + 1,
  });
  // The gate is the passage tile between the chamber before it and the gate chamber.
  const gateFrom = chamberTile(beforeGate), gateTo = chamberTile(gateChamber);
  const gateTile = { x: (gateFrom.x + gateTo.x) / 2, y: (gateFrom.y + gateTo.y) / 2 };
  tiles[gateTile.y * tileW + gateTile.x] = TILE_GATE;

  return {
    cols, rows, seed, walls, tiles, tileW, tileH, elevation,
    startTile: chamberTile(startIndex),
    exitTile: chamberTile(exitIndex),
    keyTile: chamberTile(keyIndex),
    gateTile,
    pearlTiles: pearlIndices.map(chamberTile),
    sentryTiles: sentryIndices.map(chamberTile),
    solutionSteps: distFromStart[exitIndex],
  };
}

/** Tile at (x, y); out of bounds reads as wall so collision code needs no edge cases. */
export function tileAt(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.tileW || y >= maze.tileH) return TILE_WALL;
  return maze.tiles[y * maze.tileW + x];
}

/** Chamber elevation under a tile position (passages take the lower neighbour, flooding early). */
export function elevationAtTile(maze, tileX, tileY) {
  const cx = Math.max(0, Math.min(maze.cols - 1, Math.floor(tileX / 2)));
  const cy = Math.max(0, Math.min(maze.rows - 1, Math.floor(tileY / 2)));
  return maze.elevation[cy * maze.cols + cx];
}
