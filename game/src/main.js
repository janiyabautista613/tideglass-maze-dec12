// Tideglass boot and glue: canvas scaling, keyboard and mouse input (click a corridor to
// chart a course), screen/button handling, sound hooks, and the animation loop. The rules
// live in game-state.js, drawing in maze-renderer.js / minimap-renderer.js / hud.js.

import {
  CANVAS_HEIGHT, CANVAS_WIDTH, DEPTHS, SCREEN_LOSE, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
  SCREEN_WIN, TILE_PIXELS, VIEW_HEIGHT, VIEW_WIDTH, createGameState, startDepthRun, updateRun,
} from './game-state.js';
import { drawMazeView } from './maze-renderer.js';
import { drawScreenOverlay, drawSidePanel, visibleButtons } from './hud.js';
import { chartCourse, nearestSwimmableTile } from './pathfinding.js';
import { stageShotScene } from './shots.js';
import {
  ensureAudioStarted, playAirWarningSound, playBubbleSound, playButtonClickSound,
  playGateOpenSound, playKeyPickupSound, playLoseSound, playPearlChime, playSentryBiteSound,
  playWinFanfare, toggleAudioMuted,
} from './audio-synth.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const state = createGameState();
const mouse = { x: -100, y: -100 };
const heldKeys = new Set();
let lastCamera = { x: 0, y: 0 };
let bubbleTimer = 2;
let previousScreen = state.screen;

/** Fit the 1280x720 stage into the window, preserving aspect. */
function fitCanvasToWindow() {
  const scale = Math.min(window.innerWidth / CANVAS_WIDTH, window.innerHeight / CANVAS_HEIGHT);
  canvas.style.width = `${Math.floor(CANVAS_WIDTH * scale)}px`;
  canvas.style.height = `${Math.floor(CANVAS_HEIGHT * scale)}px`;
}
window.addEventListener('resize', fitCanvasToWindow);
fitCanvasToWindow();

/** Show a transient banner message over the maze and announce it to screen readers. */
function showMessage(text) {
  state.message = text;
  state.messageUntil = state.clock + 3.2;
  statusLine.textContent = text;
}

const soundHooks = {
  onPearl: (combo) => playPearlChime(combo),
  onKey: () => playKeyPickupSound(),
  onGateOpen: () => playGateOpenSound(),
  onHurt: () => playSentryBiteSound(),
  onAirWarning: () => playAirWarningSound(),
  onWin: () => playWinFanfare(),
  onMessage: (text) => showMessage(text),
};

/** Begin the selected depth with a fresh maze seed (or the fixed shot seed). */
function beginSelectedDepth(seedOverride = null) {
  const seed = seedOverride ?? ((Date.now() % 2147483647) ^ Math.floor(Math.random() * 1e9));
  startDepthRun(state, state.depthIndex, seed);
  showMessage(`Depth ${DEPTHS[state.depthIndex].depth} — ${DEPTHS[state.depthIndex].name}. Find the brass key!`);
}

/** Handle a clicked button id from hud.visibleButtons. */
function activateButton(id) {
  ensureAudioStarted();
  playButtonClickSound();
  if (id.startsWith('depth-')) {
    state.depthIndex = Number(id.slice('depth-'.length));
    startDepthRun(state, state.depthIndex, state.seed);
    state.screen = SCREEN_TITLE;
  } else if (id === 'start' || id === 'restart') {
    beginSelectedDepth();
  } else if (id === 'next') {
    state.depthIndex = Math.min(DEPTHS.length - 1, state.depthIndex + 1);
    beginSelectedDepth();
  } else if (id === 'resume') {
    state.screen = SCREEN_PLAY;
  } else if (id === 'title') {
    startDepthRun(state, state.depthIndex, state.seed);
    state.screen = SCREEN_TITLE;
  } else if (id === 'mute') {
    toggleAudioMuted();
  }
}

/** Convert a mouse event to stage coordinates. */
function stagePoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (CANVAS_WIDTH / rect.width),
    y: (event.clientY - rect.top) * (CANVAS_HEIGHT / rect.height),
  };
}

canvas.addEventListener('mousemove', (event) => {
  const point = stagePoint(event);
  mouse.x = point.x;
  mouse.y = point.y;
});

canvas.addEventListener('click', (event) => {
  ensureAudioStarted();
  const point = stagePoint(event);
  for (const button of visibleButtons(state)) {
    if (point.x >= button.x && point.x < button.x + button.w
        && point.y >= button.y && point.y < button.y + button.h) {
      activateButton(button.id);
      return;
    }
  }
  // Clicking the maze charts a course: the diver auto-swims the shortest route there.
  if (state.screen !== SCREEN_PLAY || !state.run) return;
  if (point.x >= VIEW_WIDTH || point.y >= VIEW_HEIGHT) return;
  const run = state.run;
  const clickedTileX = Math.floor((point.x + lastCamera.x) / TILE_PIXELS);
  const clickedTileY = Math.floor((point.y + lastCamera.y) / TILE_PIXELS);
  const target = nearestSwimmableTile(run.maze, clickedTileX, clickedTileY, run.gateOpen, run.hasKey);
  if (!target) return;
  const course = chartCourse(
    run.maze, Math.floor(run.diver.x), Math.floor(run.diver.y),
    target.x, target.y, run.gateOpen, run.hasKey,
  );
  if (course && course.length > 0) {
    run.diver.course = course;
    run.diver.courseTarget = target;
    playBubbleSound();
  } else if (!run.gateOpen && !run.hasKey) {
    showMessage('No route there yet — the sluice gate blocks it. Find the brass key.');
  }
});

const SWIM_KEYS = {
  arrowup: [0, -1], w: [0, -1],
  arrowdown: [0, 1], s: [0, 1],
  arrowleft: [-1, 0], a: [-1, 0],
  arrowright: [1, 0], d: [1, 0],
};

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (SWIM_KEYS[key] || key === ' ') event.preventDefault();
  ensureAudioStarted();
  if (key === 'm') { toggleAudioMuted(); return; }
  if ((key === 'p' || key === 'escape')) {
    if (state.screen === SCREEN_PLAY) state.screen = SCREEN_PAUSED;
    else if (state.screen === SCREEN_PAUSED) state.screen = SCREEN_PLAY;
    return;
  }
  if (key === 'r' && state.screen !== SCREEN_TITLE) { beginSelectedDepth(); return; }
  if (key === 'enter') {
    if (state.screen === SCREEN_TITLE) beginSelectedDepth();
    else if (state.screen === SCREEN_WIN) activateButton(state.depthIndex >= DEPTHS.length - 1 ? 'title' : 'next');
    else if (state.screen === SCREEN_LOSE) beginSelectedDepth();
    return;
  }
  heldKeys.add(key);
});
window.addEventListener('keyup', (event) => heldKeys.delete(event.key.toLowerCase()));

/** Current keyboard swim vector, -1..1 on each axis. */
function keyboardSwimVector() {
  let x = 0, y = 0;
  for (const key of heldKeys) {
    const dir = SWIM_KEYS[key];
    if (dir) { x += dir[0]; y += dir[1]; }
  }
  return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) };
}

/** Draw one full frame: maze, side panel, overlay. */
function renderFrame(time) {
  ctx.fillStyle = '#04141c';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  if (state.run) lastCamera = drawMazeView(ctx, state, time);
  drawSidePanel(ctx, state, time, mouse);
  drawScreenOverlay(ctx, state, time, mouse);
}

// Screenshot scenes: ?shot=cover|deep|win|title&seed=N stages a deterministic moment and
// freezes it, so captures are real renders of the game's own code.
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
if (shotName) {
  const seed = Number(params.get('seed')) || 20261212;
  const frozenTime = stageShotScene(state, shotName, seed);
  const renderFrozen = () => {
    renderFrame(frozenTime);
    requestAnimationFrame(renderFrozen);
  };
  requestAnimationFrame(renderFrozen);
} else {
  startDepthRun(state, state.depthIndex, state.seed);
  state.screen = SCREEN_TITLE;
  let lastTimestamp = performance.now();
  const frame = (timestamp) => {
    const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;
    state.clock += dt;
    if (state.screen === SCREEN_PLAY) {
      updateRun(state, keyboardSwimVector(), dt, soundHooks);
      bubbleTimer -= dt;
      if (bubbleTimer <= 0) {
        bubbleTimer = 1.6 + Math.random() * 2.4;
        playBubbleSound();
      }
    }
    if (state.screen === SCREEN_LOSE && previousScreen !== SCREEN_LOSE) playLoseSound();
    previousScreen = state.screen;
    renderFrame(state.clock);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
