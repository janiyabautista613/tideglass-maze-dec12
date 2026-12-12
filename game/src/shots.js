// Deterministic screenshot scenes behind ?shot=cover|deep|win|title. Each scene plays the real
// rules forward with an autopilot diver that charts courses to pearls, the brass key, the
// sluice gate and the exit beacon, so every frame is a genuine render of the game mid-run and
// the same seed always stages the same moment.

import {
  SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, exploredFraction, startDepthRun, updateRun,
} from './game-state.js';
import { chartCourse } from './pathfinding.js';

const STEP_SECONDS = 1 / 60;
const SILENT_HOOKS = {
  onPearl() {}, onKey() {}, onGateOpen() {}, onHurt() {},
  onAirWarning() {}, onWin() {}, onMessage() {},
};

/** Advance the simulation one fixed step, keeping the state clock in step with the run. */
function stepSimulation(state) {
  state.clock += STEP_SECONDS;
  updateRun(state, { x: 0, y: 0 }, STEP_SECONDS, SILENT_HOOKS);
}

/** Chart a course to a tile and swim it; stops early when `stopWhen` says the moment is right. */
function swimAutopilotTo(state, tile, maxSeconds, stopWhen = null) {
  const run = state.run;
  const deadline = run.elapsed + maxSeconds;
  while (state.screen === SCREEN_PLAY && run.elapsed < deadline) {
    if (stopWhen && stopWhen(run)) return true;
    if (run.diver.course.length === 0) {
      const fromX = Math.floor(run.diver.x), fromY = Math.floor(run.diver.y);
      if (fromX === tile.x && fromY === tile.y) return true;
      const course = chartCourse(run.maze, fromX, fromY, tile.x, tile.y, run.gateOpen, run.hasKey);
      if (!course || course.length === 0) return false;
      run.diver.course = course;
      run.diver.courseTarget = tile;
    }
    stepSimulation(state);
  }
  return stopWhen ? stopWhen(run) : false;
}

/** Nearest uncollected pearl tile to the diver, by charted swim distance. */
function nearestPearlTile(run) {
  let best = null;
  let bestLength = Infinity;
  for (const pearl of run.pearls) {
    if (pearl.taken) continue;
    const course = chartCourse(
      run.maze, Math.floor(run.diver.x), Math.floor(run.diver.y),
      pearl.x, pearl.y, run.gateOpen, run.hasKey,
    );
    if (course && course.length < bestLength) {
      bestLength = course.length;
      best = pearl;
    }
  }
  return best;
}

/** Collect up to `count` pearls the honest way: swim to each dead end that holds one. */
function collectPearls(state, count, maxSecondsEach = 45) {
  for (let i = 0; i < count; i += 1) {
    const pearl = nearestPearlTile(state.run);
    if (!pearl) return;
    swimAutopilotTo(state, { x: pearl.x, y: pearl.y }, maxSecondsEach);
  }
}

/**
 * Stage the named scene on `state` and return the fixed animation time to render it at,
 * so screenshots are byte-stable for a given seed.
 */
export function stageShotScene(state, name, seed) {
  if (name === 'title') {
    startDepthRun(state, 1, seed);
    state.screen = SCREEN_TITLE;
    return 2.4;
  }
  if (name === 'deep') {
    // Depth 4, the Eel Warrens: pearls first, then the key, then approach the sluice gate
    // with the tide well risen and flooded corridors behind the diver.
    const run = startDepthRun(state, 3, seed);
    run.invulnerable = true;
    collectPearls(state, 3, 60);
    swimAutopilotTo(state, run.maze.keyTile, 90);
    collectPearls(state, 2, 60);
    const gate = run.maze.gateTile;
    swimAutopilotTo(state, gate, 90, (r) => r.hasKey
      && Math.abs(Math.floor(r.diver.x) - gate.x) + Math.abs(Math.floor(r.diver.y) - gate.y) <= 4);
    return 7.9;
  }
  if (name === 'win') {
    // A complete Depth 2 escape: pearls, key, gate, beacon — ending on the score screen.
    const run = startDepthRun(state, 1, seed);
    run.invulnerable = true;
    collectPearls(state, 3, 45);
    swimAutopilotTo(state, run.maze.keyTile, 60);
    swimAutopilotTo(state, run.maze.gateTile, 60, (r) => r.gateOpen);
    swimAutopilotTo(state, run.maze.exitTile, 90);
    if (state.screen !== SCREEN_WIN) {
      // Fallback: swim straight for the beacon whatever remains.
      swimAutopilotTo(state, run.maze.exitTile, 120);
    }
    return 5.3;
  }
  // Cover: Depth 2 mid-run — map partly charted, pearls in the bag, tide climbing,
  // compass arrow pointing at the beacon. Swim until the chart looks well filled.
  const run = startDepthRun(state, 1, seed);
  run.invulnerable = true;
  collectPearls(state, 2, 45);
  swimAutopilotTo(state, run.maze.keyTile, 60);
  const gate = run.maze.gateTile;
  swimAutopilotTo(state, gate, 60, (r) => exploredFraction(r) >= 0.34
    && Math.abs(Math.floor(r.diver.x) - gate.x) + Math.abs(Math.floor(r.diver.y) - gate.y) <= 6);
  if (exploredFraction(run) < 0.3) collectPearls(state, 2, 45);
  return 4.1;
}
