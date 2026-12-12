// Breadth-first course charting over the tile grid: powers click-to-swim for the player,
// the hunting of the sentry eels, and the autopilot that stages the screenshot scenes.
// A closed sluice gate is solid unless the swimmer carries the brass key.

import { TILE_GATE, TILE_WALL, tileAt } from './maze-generator.js';

const STEPS = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }];

/** True when a swimmer may enter this tile (walls never; the gate only with the key or open). */
export function isTileSwimmable(maze, x, y, gateOpen, hasKey) {
  const tile = tileAt(maze, x, y);
  if (tile === TILE_WALL) return false;
  if (tile === TILE_GATE) return gateOpen || hasKey;
  return true;
}

/**
 * Shortest tile route from (fromX, fromY) to (toX, toY) as a list of tile centres to swim
 * through, excluding the start tile and including the goal. Null when no route exists.
 */
export function chartCourse(maze, fromX, fromY, toX, toY, gateOpen, hasKey) {
  if (fromX === toX && fromY === toY) return [];
  if (!isTileSwimmable(maze, toX, toY, gateOpen, hasKey)) return null;
  const { tileW, tileH } = maze;
  const cameFrom = new Int32Array(tileW * tileH).fill(-2);
  const queue = [fromY * tileW + fromX];
  cameFrom[fromY * tileW + fromX] = -1;
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    const cx = current % tileW, cy = Math.floor(current / tileW);
    if (cx === toX && cy === toY) break;
    for (const step of STEPS) {
      const nx = cx + step.dx, ny = cy + step.dy;
      if (nx < 0 || ny < 0 || nx >= tileW || ny >= tileH) continue;
      const next = ny * tileW + nx;
      if (cameFrom[next] !== -2) continue;
      if (!isTileSwimmable(maze, nx, ny, gateOpen, hasKey)) continue;
      cameFrom[next] = current;
      queue.push(next);
    }
  }
  const goal = toY * tileW + toX;
  if (cameFrom[goal] === -2) return null;
  const route = [];
  for (let at = goal; at !== -1; at = cameFrom[at]) {
    route.push({ x: at % tileW, y: Math.floor(at / tileW) });
  }
  route.reverse();
  route.shift();
  return route;
}

/** Tile distance between two tiles along swimmable water, or Infinity when cut off. */
export function swimDistance(maze, fromX, fromY, toX, toY, gateOpen, hasKey) {
  const route = chartCourse(maze, fromX, fromY, toX, toY, gateOpen, hasKey);
  return route === null ? Infinity : route.length;
}

/** Nearest swimmable tile to a clicked tile (searches outward), so clicks on walls still work. */
export function nearestSwimmableTile(maze, x, y, gateOpen, hasKey) {
  if (isTileSwimmable(maze, x, y, gateOpen, hasKey)) return { x, y };
  for (let radius = 1; radius <= 3; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        if (isTileSwimmable(maze, x + dx, y + dy, gateOpen, hasKey)) return { x: x + dx, y: y + dy };
      }
    }
  }
  return null;
}
