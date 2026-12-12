// Tideglass game state and rules: five depths of increasing size, sentries and tide speed,
// the explored-map memory that fills as you swim, pickups, hearts, air, scoring and the
// win/lose decisions. Rendering lives elsewhere; this file only advances the simulation.

import { generateSunkenMaze, makeSeededRandom, TILE_GATE } from './maze-generator.js';
import { chartCourse } from './pathfinding.js';
import { createDiver, createSentryEel, updateDiver, updateSentryEel } from './player-controller.js';
import {
  PEARL_TIME_BONUS_SECONDS, isTileFlooded, secondsUntilFullTide, tideLevelAt, updateAirTank,
} from './tide-simulation.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_LOSE = 'lose';

export const VIEW_WIDTH = 872;
export const VIEW_HEIGHT = 720;
export const PANEL_X = 872;
export const PANEL_WIDTH = 408;
export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;
export const TILE_PIXELS = 48;

/** The five depths: bigger mazes, more pearls and sentries, tighter tide budgets. */
export const DEPTHS = [
  { depth: 1, name: 'Shallows', cols: 15, rows: 11, pearls: 6, sentries: 0, budgetSeconds: 150 },
  { depth: 2, name: 'Kelp Vaults', cols: 19, rows: 13, pearls: 8, sentries: 1, budgetSeconds: 185 },
  { depth: 3, name: 'Brass Deep', cols: 23, rows: 15, pearls: 10, sentries: 2, budgetSeconds: 220 },
  { depth: 4, name: 'Eel Warrens', cols: 27, rows: 17, pearls: 12, sentries: 3, budgetSeconds: 260 },
  { depth: 5, name: 'Drowned Heart', cols: 31, rows: 19, pearls: 14, sentries: 4, budgetSeconds: 305 },
];

/** Whole-game state: current screen, depth, best times, and the live run. */
export function createGameState() {
  return {
    screen: SCREEN_TITLE,
    depthIndex: 1,
    seed: 20261212,
    bestTimes: {},
    totalPearlsBanked: 0,
    run: null,
    message: '',
    messageUntil: 0,
    clock: 0,
  };
}

/** Start (or restart) a depth: fresh maze from the seed, fresh diver, empty explored map. */
export function startDepthRun(state, depthIndex, seed) {
  const config = DEPTHS[depthIndex];
  const maze = generateSunkenMaze({
    cols: config.cols, rows: config.rows, seed,
    pearlCount: config.pearls, sentryCount: config.sentries,
  });
  const run = {
    config, maze, seed,
    diver: createDiver(maze.startTile),
    sentries: maze.sentryTiles.map((tile, i) => createSentryEel(tile, i)),
    explored: new Uint8Array(maze.tileW * maze.tileH),
    pearls: maze.pearlTiles.map((tile) => ({ x: tile.x, y: tile.y, taken: false })),
    pearlsCollected: 0,
    hasKey: false, keyTaken: false, gateOpen: false,
    elapsed: 0, budget: config.budgetSeconds, tideLevel: 0,
    steps: 0, pearlCombo: 0,
    particles: [], floaters: [],
    random: makeSeededRandom(seed ^ 0x9e3779b9),
    finishedAt: null, loseReason: '',
    invulnerable: false,
  };
  state.run = run;
  state.depthIndex = depthIndex;
  state.screen = SCREEN_PLAY;
  revealAroundDiver(run);
  return run;
}

/** Mark tiles around the diver as explored — this is what fills the minimap as you swim. */
export function revealAroundDiver(run) {
  const { maze, diver, explored } = run;
  const cx = Math.floor(diver.x), cy = Math.floor(diver.y);
  const radius = 3;
  for (let y = cy - radius; y <= cy + radius; y += 1) {
    for (let x = cx - radius; x <= cx + radius; x += 1) {
      if (x < 0 || y < 0 || x >= maze.tileW || y >= maze.tileH) continue;
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= radius * radius + 2) {
        explored[y * maze.tileW + x] = 1;
      }
    }
  }
}

/** Fraction of the maze revealed on the map so far, 0..1. */
export function exploredFraction(run) {
  let seen = 0;
  for (let i = 0; i < run.explored.length; i += 1) seen += run.explored[i];
  return seen / run.explored.length;
}

/** Spawn a burst of sparkle/bubble particles at a tile position. */
export function spawnParticleBurst(run, x, y, count, color, speed = 2.2) {
  for (let i = 0; i < count; i += 1) {
    const angle = run.random() * Math.PI * 2;
    const velocity = (0.3 + run.random() * 0.7) * speed;
    run.particles.push({
      x, y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 0.7,
      age: 0, life: 0.5 + run.random() * 0.7,
      size: 2 + run.random() * 4, color,
    });
  }
}

/** Floating label ("+3s", "KEY!") that rises and fades over the maze. */
export function spawnFloater(run, x, y, text, color) {
  run.floaters.push({ x, y, text, color, age: 0 });
}

/** Objective line shown in the HUD; it tracks key, gate and beacon progress. */
export function currentObjective(run) {
  if (!run.keyTaken) return 'Find the brass key';
  if (!run.gateOpen) return 'Open the sluice gate';
  return 'Reach the glowing beacon!';
}

/**
 * Advance the live run by dt seconds. `input` is the keyboard vector; `hooks` receives sound
 * and message callbacks so this file stays free of audio and DOM concerns.
 */
export function updateRun(state, input, dt, hooks) {
  const run = state.run;
  if (!run || state.screen !== SCREEN_PLAY) return;
  const { maze, diver } = run;
  run.elapsed += dt;
  run.tideLevel = tideLevelAt(run.elapsed, run.budget);

  const diverEvents = updateDiver(
    { maze, diver, gateOpen: run.gateOpen, tideLevel: run.tideLevel }, input, dt,
  );
  if (diverEvents.enteredTile) {
    run.steps += 1;
    revealAroundDiver(run);
  }

  // The sluice gate: bump it with the brass key and it grinds open for good.
  if (diverEvents.bumpedGate && !run.gateOpen) {
    if (run.hasKey) {
      run.gateOpen = true;
      maze.tiles[maze.gateTile.y * maze.tileW + maze.gateTile.x] = 0;
      spawnParticleBurst(run, maze.gateTile.x + 0.5, maze.gateTile.y + 0.5, 26, '#ffd76a', 2.6);
      spawnFloater(run, maze.gateTile.x + 0.5, maze.gateTile.y, 'GATE OPEN!', '#ffd76a');
      hooks.onGateOpen();
      hooks.onMessage('The sluice gate grinds open!');
    } else {
      hooks.onMessage('Locked. The brass key opens this gate.');
    }
  }

  // Pickups: pearls (score + tide time) and the brass key.
  for (const pearl of run.pearls) {
    if (pearl.taken) continue;
    if (Math.hypot(diver.x - (pearl.x + 0.5), diver.y - (pearl.y + 0.5)) < 0.55) {
      pearl.taken = true;
      run.pearlsCollected += 1;
      run.pearlCombo += 1;
      run.budget += PEARL_TIME_BONUS_SECONDS;
      spawnParticleBurst(run, pearl.x + 0.5, pearl.y + 0.5, 16, '#ffe9a3', 1.8);
      spawnFloater(run, pearl.x + 0.5, pearl.y, `PEARL +${PEARL_TIME_BONUS_SECONDS}s`, '#ffe9a3');
      hooks.onPearl(run.pearlCombo);
    }
  }
  if (!run.keyTaken && Math.hypot(diver.x - (maze.keyTile.x + 0.5), diver.y - (maze.keyTile.y + 0.5)) < 0.6) {
    run.keyTaken = true;
    run.hasKey = true;
    spawnParticleBurst(run, maze.keyTile.x + 0.5, maze.keyTile.y + 0.5, 22, '#ffd76a', 2.2);
    spawnFloater(run, maze.keyTile.x + 0.5, maze.keyTile.y, 'BRASS KEY!', '#ffd76a');
    hooks.onKey();
    hooks.onMessage('Brass key! Now find the sluice gate.');
  }

  // Air: flooded corridors drain the tank; an empty tank costs a heart.
  const diverTileX = Math.floor(diver.x), diverTileY = Math.floor(diver.y);
  const flooded = isTileFlooded(maze, diverTileX, diverTileY, run.tideLevel);
  const airBefore = diver.air;
  diver.air = updateAirTank(diver.air, flooded, dt);
  if (flooded && airBefore > 25 && diver.air <= 25) hooks.onAirWarning();
  if (diver.air <= 0 && !run.invulnerable) {
    diver.hearts -= 1;
    diver.air = 55;
    spawnFloater(run, diver.x, diver.y - 0.6, 'OUT OF AIR!', '#ff8a7a');
    hooks.onHurt();
    if (diver.hearts <= 0) return loseRun(state, 'Your air ran out in the flooded dark.');
  }

  // Sentry eels patrol and hunt; a bite costs a heart and knocks the diver back.
  for (const sentry of run.sentries) {
    updateSentryEel(
      { maze, diver, gateOpen: run.gateOpen }, sentry, dt, chartCourse, run.random,
    );
    const gap = Math.hypot(diver.x - sentry.x, diver.y - sentry.y);
    if (gap < 0.55 && state.clock >= diver.invulnerableUntil && !run.invulnerable) {
      diver.hearts -= 1;
      diver.invulnerableUntil = state.clock + 1.6;
      const push = 2.6;
      const angle = Math.atan2(diver.y - sentry.y, diver.x - sentry.x);
      diver.vx = Math.cos(angle) * push;
      diver.vy = Math.sin(angle) * push;
      diver.course = [];
      spawnParticleBurst(run, diver.x, diver.y, 18, '#ff8a7a', 2.4);
      spawnFloater(run, diver.x, diver.y - 0.6, 'SENTRY BITE!', '#ff8a7a');
      hooks.onHurt();
      if (diver.hearts <= 0) return loseRun(state, 'The sentry eels drove you from the maze.');
    }
  }

  // Particles and floaters age out.
  for (const particle of run.particles) {
    particle.age += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy -= dt * 1.4; // bubbles and sparks drift up
  }
  run.particles = run.particles.filter((p) => p.age < p.life);
  for (const floater of run.floaters) floater.age += dt;
  run.floaters = run.floaters.filter((f) => f.age < 1.6);

  // Win: reach the exit beacon chamber. Lose: the tide fills the maze.
  if (diverTileX === maze.exitTile.x && diverTileY === maze.exitTile.y) {
    return winRun(state, hooks);
  }
  if (secondsUntilFullTide(run.elapsed, run.budget) <= 0) {
    return loseRun(state, 'The tide filled the maze. The beacon went dark.');
  }
  return undefined;
}

/** Score a finished run: pearls, speed against par, and how direct the route was. */
export function scoreRun(run) {
  const pearlPoints = run.pearlsCollected * 150;
  const timeLeft = Math.max(0, Math.round(run.budget - run.elapsed));
  const timePoints = timeLeft * 5;
  const heartPoints = run.diver.hearts * 200;
  const total = pearlPoints + timePoints + heartPoints;
  const pearlShare = run.pearls.length === 0 ? 1 : run.pearlsCollected / run.pearls.length;
  let stars = 1;
  if (pearlShare >= 0.5 && run.diver.hearts >= 2) stars = 2;
  if (pearlShare >= 0.8 && run.diver.hearts === 3) stars = 3;
  return { pearlPoints, timePoints, heartPoints, timeLeft, total, stars };
}

function winRun(state, hooks) {
  const run = state.run;
  run.finishedAt = run.elapsed;
  state.screen = SCREEN_WIN;
  const key = run.config.depth;
  if (!state.bestTimes[key] || run.elapsed < state.bestTimes[key]) {
    state.bestTimes[key] = run.elapsed;
  }
  state.totalPearlsBanked += run.pearlsCollected;
  spawnParticleBurst(run, run.maze.exitTile.x + 0.5, run.maze.exitTile.y + 0.5, 60, '#7df9ff', 3.4);
  hooks.onWin();
}

function loseRun(state, reason) {
  state.run.loseReason = reason;
  state.screen = SCREEN_LOSE;
}

/** mm:ss formatting for the HUD clock and result screens. */
export function formatClock(totalSeconds) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

export { TILE_GATE };
