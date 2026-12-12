// The tide-diver: smooth continuous swimming with circle-versus-wall collision, instant
// acceleration so movement answers at once, a charted-course autopilot for mouse clicks,
// bubble breadcrumbs that fade behind you (a dead end you can feel coming), and sentry eels
// that patrol the corridors and cost a heart when a wrong turn meets one.

import { isTileSwimmable } from './pathfinding.js';
import { swimSpeedFactorAtTile } from './tide-simulation.js';

export const DIVER_RADIUS_TILES = 0.3;
export const DIVER_SPEED_TILES_PER_SECOND = 5.4;
export const SENTRY_SPEED_TILES_PER_SECOND = 3.1;
export const SENTRY_HUNT_RADIUS_TILES = 7;

/** Fresh diver state at the maze entrance tile. */
export function createDiver(startTile) {
  return {
    x: startTile.x + 0.5, y: startTile.y + 0.5,
    vx: 0, vy: 0, facing: 0, swimPhase: 0,
    hearts: 3, air: 100, invulnerableUntil: 0,
    course: [], courseTarget: null,
    breadcrumbs: [], breadcrumbTimer: 0,
    lastTileX: startTile.x, lastTileY: startTile.y,
  };
}

/** Fresh sentry eel at its spawn tile, with a patrol heading and a repath timer. */
export function createSentryEel(spawnTile, index) {
  return {
    x: spawnTile.x + 0.5, y: spawnTile.y + 0.5,
    heading: index * 1.7, route: [], repathTimer: index * 0.23,
    hunting: false, wigglePhase: index * 2.1,
  };
}

/** True when a circle at (x, y) overlaps any solid tile; the gate is solid until opened. */
function circleHitsWall(maze, x, y, radius, gateOpen) {
  const minX = Math.floor(x - radius), maxX = Math.floor(x + radius);
  const minY = Math.floor(y - radius), maxY = Math.floor(y + radius);
  for (let ty = minY; ty <= maxY; ty += 1) {
    for (let tx = minX; tx <= maxX; tx += 1) {
      if (isTileSwimmable(maze, tx, ty, gateOpen, false)) continue;
      const nearestX = Math.max(tx, Math.min(x, tx + 1));
      const nearestY = Math.max(ty, Math.min(y, ty + 1));
      const dx = x - nearestX, dy = y - nearestY;
      if (dx * dx + dy * dy < radius * radius) return true;
    }
  }
  return false;
}

/** Move a swimmer by (dx, dy) with axis-separated sliding along walls. Returns distance moved. */
export function swimWithWallSliding(maze, swimmer, dx, dy, radius, gateOpen) {
  let moved = 0;
  if (dx !== 0 && !circleHitsWall(maze, swimmer.x + dx, swimmer.y, radius, gateOpen)) {
    swimmer.x += dx; moved += Math.abs(dx);
  }
  if (dy !== 0 && !circleHitsWall(maze, swimmer.x, swimmer.y + dy, radius, gateOpen)) {
    swimmer.y += dy; moved += Math.abs(dy);
  }
  return moved;
}

/**
 * Advance the diver one step. `input` is {x, y} in -1..1 from keys; with no keys held the
 * diver follows a charted mouse course if one is set. Returns events: enteredTile, bumpedGate.
 */
export function updateDiver(state, input, dt) {
  const diver = state.diver;
  const maze = state.maze;
  const events = { enteredTile: false, bumpedGate: false };
  let wantX = input.x, wantY = input.y;

  if (wantX !== 0 || wantY !== 0) {
    diver.course = [];
    diver.courseTarget = null;
  } else if (diver.course.length > 0) {
    const waypoint = diver.course[0];
    const dx = waypoint.x + 0.5 - diver.x;
    const dy = waypoint.y + 0.5 - diver.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 0.12) {
      diver.course.shift();
      if (diver.course.length === 0) diver.courseTarget = null;
    } else {
      wantX = dx / distance; wantY = dy / distance;
    }
  }

  const tileX = Math.floor(diver.x), tileY = Math.floor(diver.y);
  const speedFactor = swimSpeedFactorAtTile(maze, tileX, tileY, state.tideLevel);
  const magnitude = Math.hypot(wantX, wantY);
  const targetVx = magnitude > 0 ? (wantX / Math.max(1, magnitude)) * DIVER_SPEED_TILES_PER_SECOND * speedFactor : 0;
  const targetVy = magnitude > 0 ? (wantY / Math.max(1, magnitude)) * DIVER_SPEED_TILES_PER_SECOND * speedFactor : 0;
  // Snappy approach to the wanted velocity: answers at once, still glides like water.
  const blend = Math.min(1, dt * 14);
  diver.vx += (targetVx - diver.vx) * blend;
  diver.vy += (targetVy - diver.vy) * blend;

  const beforeX = diver.x, beforeY = diver.y;
  swimWithWallSliding(maze, diver, diver.vx * dt, diver.vy * dt, DIVER_RADIUS_TILES, state.gateOpen);
  if (Math.hypot(diver.vx, diver.vy) > 0.4) {
    diver.facing = Math.atan2(diver.vy, diver.vx);
    diver.swimPhase += dt * Math.hypot(diver.vx, diver.vy) * 2.4;
  }
  // Pressing into the closed sluice gate is reported so the game can open it with the key.
  const gate = maze.gateTile;
  if (!state.gateOpen && Math.abs(diver.x - (gate.x + 0.5)) < 1.05 && Math.abs(diver.y - (gate.y + 0.5)) < 1.05
      && Math.hypot(diver.x - beforeX, diver.y - beforeY) < Math.hypot(diver.vx, diver.vy) * dt * 0.4
      && Math.hypot(diver.vx, diver.vy) > 1) {
    events.bumpedGate = true;
  }

  const nowTileX = Math.floor(diver.x), nowTileY = Math.floor(diver.y);
  if (nowTileX !== diver.lastTileX || nowTileY !== diver.lastTileY) {
    diver.lastTileX = nowTileX; diver.lastTileY = nowTileY;
    events.enteredTile = true;
  }

  // Bubble breadcrumbs: a fading trail that tells you where you have already been.
  diver.breadcrumbTimer -= dt;
  if (Math.hypot(diver.vx, diver.vy) > 1 && diver.breadcrumbTimer <= 0) {
    diver.breadcrumbs.push({ x: diver.x, y: diver.y, age: 0 });
    if (diver.breadcrumbs.length > 90) diver.breadcrumbs.shift();
    diver.breadcrumbTimer = 0.16;
  }
  for (const crumb of diver.breadcrumbs) crumb.age += dt;
  diver.breadcrumbs = diver.breadcrumbs.filter((crumb) => crumb.age < 14);
  return events;
}

/** Advance one sentry eel: hunts along a charted route when close, otherwise patrols. */
export function updateSentryEel(state, sentry, dt, chartCourseFn, randomFn) {
  const maze = state.maze;
  const diver = state.diver;
  sentry.wigglePhase += dt * 7;
  sentry.repathTimer -= dt;
  const sentryTileX = Math.floor(sentry.x), sentryTileY = Math.floor(sentry.y);
  const diverTileX = Math.floor(diver.x), diverTileY = Math.floor(diver.y);
  const tileGap = Math.abs(diverTileX - sentryTileX) + Math.abs(diverTileY - sentryTileY);
  sentry.hunting = tileGap <= SENTRY_HUNT_RADIUS_TILES;

  if (sentry.repathTimer <= 0 || sentry.route.length === 0) {
    sentry.repathTimer = sentry.hunting ? 0.45 : 1.6;
    let goal = null;
    if (sentry.hunting) {
      goal = { x: diverTileX, y: diverTileY };
    } else {
      // Patrol: pick a random reachable chamber a few tiles away.
      for (let tries = 0; tries < 8 && goal === null; tries += 1) {
        const gx = sentryTileX + Math.floor((randomFn() - 0.5) * 13);
        const gy = sentryTileY + Math.floor((randomFn() - 0.5) * 13);
        if (isTileSwimmable(maze, gx, gy, state.gateOpen, false)) goal = { x: gx, y: gy };
      }
    }
    if (goal) {
      const route = chartCourseFn(maze, sentryTileX, sentryTileY, goal.x, goal.y, state.gateOpen, false);
      if (route && route.length > 0) sentry.route = route;
    }
  }

  if (sentry.route.length > 0) {
    const waypoint = sentry.route[0];
    const dx = waypoint.x + 0.5 - sentry.x;
    const dy = waypoint.y + 0.5 - sentry.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 0.1) {
      sentry.route.shift();
    } else {
      const speed = SENTRY_SPEED_TILES_PER_SECOND * (sentry.hunting ? 1.12 : 0.8);
      sentry.heading = Math.atan2(dy, dx);
      swimWithWallSliding(maze, sentry, (dx / distance) * speed * dt, (dy / distance) * speed * dt, 0.28, state.gateOpen);
    }
  }
}
