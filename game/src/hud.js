// The brass-and-teal side panel and every screen around the maze: big TIME / STEPS / PEARLS /
// DEPTH counters, hearts, tide and air gauges, the objective line, legend and controls, plus
// the title, pause, win and lose overlays with their clickable buttons.

import {
  CANVAS_HEIGHT, CANVAS_WIDTH, DEPTHS, PANEL_WIDTH, PANEL_X, SCREEN_LOSE, SCREEN_PAUSED,
  SCREEN_TITLE, SCREEN_WIN, currentObjective, exploredFraction, formatClock, scoreRun,
} from './game-state.js';
import { secondsUntilFullTide, tideWarningLabel } from './tide-simulation.js';
import { drawMinimap } from './minimap-renderer.js';
import { isAudioMuted } from './audio-synth.js';

const FONT = '"Trebuchet MS", Verdana, sans-serif';

/** Buttons visible on the current screen: {id, x, y, w, h, label}. Main.js handles clicks. */
export function visibleButtons(state) {
  const buttons = [];
  if (state.screen === SCREEN_TITLE) {
    DEPTHS.forEach((config, i) => {
      buttons.push({
        id: `depth-${i}`, x: 340 + i * 128, y: 468, w: 112, h: 64,
        label: `${config.depth}`, sub: config.name,
        selected: i === state.depthIndex,
      });
    });
    buttons.push({ id: 'start', x: 490, y: 556, w: 300, h: 62, label: '▶  START DIVE', primary: true });
  } else if (state.screen === SCREEN_WIN) {
    const isLast = state.depthIndex >= DEPTHS.length - 1;
    buttons.push({
      id: isLast ? 'title' : 'next', x: 350, y: 556, w: 280, h: 58,
      label: isLast ? 'BACK TO TITLE' : 'NEXT DEPTH  ▶', primary: true,
    });
    buttons.push({ id: 'restart', x: 650, y: 556, w: 280, h: 58, label: 'REPLAY DEPTH' });
  } else if (state.screen === SCREEN_LOSE) {
    buttons.push({ id: 'restart', x: 350, y: 556, w: 280, h: 58, label: '↻  TRY AGAIN', primary: true });
    buttons.push({ id: 'title', x: 650, y: 556, w: 280, h: 58, label: 'TITLE' });
  } else if (state.screen === SCREEN_PAUSED) {
    buttons.push({ id: 'resume', x: 490, y: 380, w: 300, h: 58, label: '▶  RESUME', primary: true });
    buttons.push({ id: 'restart', x: 490, y: 452, w: 300, h: 58, label: 'RESTART DEPTH' });
    buttons.push({ id: 'title', x: 490, y: 524, w: 300, h: 58, label: 'TITLE' });
  }
  buttons.push({ id: 'mute', x: CANVAS_WIDTH - 58, y: 14, w: 44, h: 40, label: isAudioMuted() ? '🔇' : '🔊', small: true });
  return buttons;
}

/** One rounded brass button with hover brightening. */
function drawButton(ctx, button, mouse) {
  const hovered = mouse && mouse.x >= button.x && mouse.x < button.x + button.w
    && mouse.y >= button.y && mouse.y < button.y + button.h;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = hovered ? 16 : 8;
  ctx.shadowOffsetY = 3;
  const gradient = ctx.createLinearGradient(button.x, button.y, button.x, button.y + button.h);
  if (button.primary) {
    gradient.addColorStop(0, hovered ? '#ffe9a3' : '#ffd76a');
    gradient.addColorStop(1, hovered ? '#e8b64e' : '#c99635');
  } else if (button.selected) {
    gradient.addColorStop(0, '#2b93a5');
    gradient.addColorStop(1, '#17616f');
  } else {
    gradient.addColorStop(0, hovered ? '#1d5a69' : '#14424f');
    gradient.addColorStop(1, '#0c303c');
  }
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.roundRect(button.x, button.y, button.w, button.h, 12);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = button.selected ? '#7df9ff' : 'rgba(255,215,106,0.75)';
  ctx.lineWidth = button.selected ? 3 : 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  if (button.sub) {
    ctx.fillStyle = '#eafcff';
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText(button.label, button.x + button.w / 2, button.y + 30);
    ctx.font = `700 ${button.sub.length > 12 ? 11 : 12.5}px ${FONT}`;
    ctx.fillStyle = '#bfe9f2';
    ctx.fillText(button.sub, button.x + button.w / 2, button.y + 50);
  } else {
    ctx.fillStyle = button.primary ? '#3a2a08' : '#eafcff';
    ctx.font = `800 ${button.small ? 19 : 22}px ${FONT}`;
    ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + (button.small ? 7 : 8));
  }
  ctx.restore();
}

/** A labelled gauge bar (tide, air) with a danger colour shift. */
function drawGauge(ctx, x, y, w, fraction, label, valueText, color, danger) {
  ctx.font = `800 14px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = danger ? '#ffb3a3' : '#bfe9f2';
  ctx.fillText(label, x, y - 6);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#eafcff';
  ctx.fillText(valueText, x + w, y - 6);
  ctx.fillStyle = 'rgba(6,32,42,0.9)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 16, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127,217,232,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const fillW = Math.max(0, Math.min(1, fraction)) * (w - 4);
  if (fillW > 2) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, fillW, 12, 6);
    ctx.fill();
  }
}

/** Heart icon, filled or spent. */
function drawHeart(ctx, cx, cy, filled) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = filled ? '#ff6b57' : 'rgba(255,255,255,0.16)';
  if (filled) { ctx.shadowColor = '#ff6b57'; ctx.shadowBlur = 8; }
  ctx.beginPath();
  ctx.moveTo(0, 9);
  ctx.bezierCurveTo(-13, -2, -8, -12, 0, -6);
  ctx.bezierCurveTo(8, -12, 13, -2, 0, 9);
  ctx.fill();
  ctx.restore();
}

/** The whole side panel: title, counters, gauges, objective, map, legend, controls. */
export function drawSidePanel(ctx, state, time, mouse) {
  const run = state.run;
  const x = PANEL_X;
  const gradient = ctx.createLinearGradient(x, 0, x + PANEL_WIDTH, CANVAS_HEIGHT);
  gradient.addColorStop(0, '#0b3644');
  gradient.addColorStop(1, '#06222e');
  ctx.fillStyle = gradient;
  ctx.fillRect(x, 0, PANEL_WIDTH, CANVAS_HEIGHT);
  ctx.fillStyle = '#c99635';
  ctx.fillRect(x, 0, 4, CANVAS_HEIGHT);
  ctx.fillStyle = 'rgba(255,215,106,0.35)';
  ctx.fillRect(x + 4, 0, 1.5, CANVAS_HEIGHT);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9a3';
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText('TIDEGLASS', x + 24, 44);
  ctx.fillStyle = '#9fd4e2';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText('THE SUNKEN MAZE', x + 24, 66);

  if (!run) return;
  const config = run.config;

  // Four big counters in a 2x2 grid — the timed, counted run at a glance.
  const counters = [
    { label: 'TIME', value: formatClock(run.elapsed), color: '#eafcff' },
    { label: 'STEPS', value: String(run.steps), color: '#eafcff' },
    { label: 'PEARLS', value: `${run.pearlsCollected} / ${run.pearls.length}`, color: '#ffe9a3' },
    { label: 'DEPTH', value: `${config.depth} · ${config.name}`, color: '#7df9ff', small: true },
  ];
  counters.forEach((counter, i) => {
    const cx = x + 24 + (i % 2) * 188;
    const cy = 92 + Math.floor(i / 2) * 74;
    ctx.fillStyle = 'rgba(6,32,42,0.65)';
    ctx.beginPath();
    ctx.roundRect(cx, cy, 176, 64, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(127,217,232,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#9fd4e2';
    ctx.font = `800 14px ${FONT}`;
    ctx.fillText(counter.label, cx + 14, cy + 22);
    ctx.fillStyle = counter.color;
    ctx.font = `800 ${counter.small ? 21 : 30}px ${FONT}`;
    ctx.fillText(counter.value, cx + 14, cy + 52);
  });

  // Hearts, key status and the objective line.
  for (let i = 0; i < 3; i += 1) drawHeart(ctx, x + 42 + i * 34, 262, i < run.diver.hearts);
  ctx.font = `800 16px ${FONT}`;
  ctx.fillStyle = run.hasKey ? '#ffd76a' : 'rgba(191,233,242,0.55)';
  ctx.fillText(run.hasKey ? '🔑 BRASS KEY ✓' : '🔑 no key yet', x + 150, 268);
  ctx.fillStyle = '#ffe9a3';
  ctx.font = `800 19px ${FONT}`;
  ctx.fillText(`▸ ${currentObjective(run)}`, x + 24, 296);

  drawMinimap(ctx, state, x, time);

  const exploredPct = Math.round(exploredFraction(run) * 100);
  ctx.font = `700 14px ${FONT}`;
  ctx.fillStyle = '#9fd4e2';
  ctx.textAlign = 'right';
  ctx.fillText(`${exploredPct}% charted`, x + PANEL_WIDTH - 24, 322);
  ctx.textAlign = 'left';

  // Tide and air gauges under the map.
  const tideLeft = secondsUntilFullTide(run.elapsed, run.budget);
  drawGauge(ctx, x + 24, 612, 360, run.tideLevel,
    tideWarningLabel(run.tideLevel), `${formatClock(tideLeft)} left`,
    run.tideLevel > 0.75 ? '#ff6b57' : '#2b9fd8', run.tideLevel > 0.75);
  drawGauge(ctx, x + 24, 656, 360, run.diver.air / 100,
    'AIR TANK', `${Math.round(run.diver.air)}%`,
    run.diver.air < 25 ? '#ff6b57' : '#7de8c3', run.diver.air < 25);

  ctx.font = `700 14px ${FONT}`;
  ctx.fillStyle = '#9fd4e2';
  ctx.textAlign = 'left';
  ctx.fillText('WASD / arrows swim · click = chart course', x + 24, 694);
  ctx.fillText('P pause · R restart · M mute', x + 24, 713);
  void mouse;
}

/** Dim backdrop shared by the title / pause / win / lose overlays. */
function drawOverlayBackdrop(ctx, alpha = 0.72) {
  ctx.fillStyle = `rgba(3,20,28,${alpha})`;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
}

/** Title screen: name, story, how to play, depth select and start button. */
export function drawTitleScreen(ctx, state, time, mouse) {
  drawOverlayBackdrop(ctx, 0.62);
  ctx.textAlign = 'center';
  ctx.save();
  ctx.shadowColor = 'rgba(84,242,255,0.8)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#eafcff';
  ctx.font = `800 92px ${FONT}`;
  ctx.fillText('TIDEGLASS', CANVAS_WIDTH / 2, 138);
  ctx.restore();
  ctx.fillStyle = '#ffe9a3';
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText('— THE SUNKEN MAZE —', CANVAS_WIDTH / 2, 182);
  ctx.fillStyle = '#d7f3fa';
  ctx.font = `600 21px ${FONT}`;
  const lines = [
    'A drowned labyrinth, one brass key, and a tide that will not wait.',
    'Swim the maze, chart the map as you go, gather tide-pearls (+3s each),',
    'open the sluice gate and reach the glowing EXIT beacon before the water fills every corridor.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, CANVAS_WIDTH / 2, 232 + i * 30));

  // How-to cards.
  const cards = [
    { icon: '🏊', title: 'SWIM', body: 'WASD or arrow keys' },
    { icon: '🧭', title: 'CHART', body: 'Click to auto-swim there' },
    { icon: '🔑', title: 'UNLOCK', body: 'Key opens the sluice gate' },
    { icon: '🌊', title: 'BEAT THE TIDE', body: 'Low halls flood — air drains' },
  ];
  cards.forEach((card, i) => {
    const cx = 220 + i * 220;
    ctx.fillStyle = 'rgba(9,48,62,0.88)';
    ctx.beginPath();
    ctx.roundRect(cx, 340, 200, 96, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,106,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = '30px sans-serif';
    ctx.fillText(card.icon, cx + 100, 378);
    ctx.fillStyle = '#ffe9a3';
    ctx.font = `800 18px ${FONT}`;
    ctx.fillText(card.title, cx + 100, 404);
    ctx.fillStyle = '#bfe9f2';
    ctx.font = `600 14.5px ${FONT}`;
    ctx.fillText(card.body, cx + 100, 426);
  });

  ctx.fillStyle = '#9fd4e2';
  ctx.font = `800 17px ${FONT}`;
  ctx.fillText('CHOOSE YOUR DEPTH — bigger maze, more sentry eels, faster tide', CANVAS_WIDTH / 2, 460 - 8);
  for (const button of visibleButtons(state)) drawButton(ctx, button, mouse);
  ctx.fillStyle = 'rgba(191,233,242,0.8)';
  ctx.font = `600 16px ${FONT}`;
  ctx.fillText('Enter starts · pearls hide in dead ends · sentry eels bite · bubbles mark where you have been',
    CANVAS_WIDTH / 2, 656);
  void time;
}

/** Win screen: stars, the timed and counted score breakdown, next depth. */
export function drawWinScreen(ctx, state, time, mouse) {
  drawOverlayBackdrop(ctx, 0.66);
  const run = state.run;
  const score = scoreRun(run);
  ctx.textAlign = 'center';
  ctx.save();
  ctx.shadowColor = 'rgba(84,242,255,0.9)';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#eafcff';
  ctx.font = `800 64px ${FONT}`;
  ctx.fillText('YOU REACHED THE BEACON!', CANVAS_WIDTH / 2, 130);
  ctx.restore();
  ctx.fillStyle = '#ffe9a3';
  ctx.font = `800 26px ${FONT}`;
  ctx.fillText(`Depth ${run.config.depth} · ${run.config.name} — escaped with ${formatClock(score.timeLeft)} of low water to spare`,
    CANVAS_WIDTH / 2, 172);

  // Stars.
  for (let i = 0; i < 3; i += 1) {
    const cx = CANVAS_WIDTH / 2 + (i - 1) * 92;
    const cy = 232;
    const earned = i < score.stars;
    ctx.save();
    if (earned) { ctx.shadowColor = '#ffd76a'; ctx.shadowBlur = 20; }
    ctx.fillStyle = earned ? '#ffd76a' : 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    for (let p = 0; p < 10; p += 1) {
      const angle = -Math.PI / 2 + (p * Math.PI) / 5;
      const radius = p % 2 === 0 ? 38 : 17;
      const sx = cx + Math.cos(angle) * radius;
      const sy = cy + Math.sin(angle) * radius;
      if (p === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const rows = [
    ['TIME', formatClock(run.elapsed)],
    ['STEPS', String(run.steps)],
    ['PEARLS', `${run.pearlsCollected} / ${run.pearls.length}  (+${score.pearlPoints})`],
    ['HEARTS LEFT', `${run.diver.hearts}  (+${score.heartPoints})`],
    ['LOW WATER TO SPARE', `${formatClock(score.timeLeft)}  (+${score.timePoints})`],
    ['MAP CHARTED', `${Math.round(exploredFraction(run) * 100)}%`],
  ];
  rows.forEach(([label, value], i) => {
    const y = 316 + i * 34;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9fd4e2';
    ctx.font = `800 19px ${FONT}`;
    ctx.fillText(label, CANVAS_WIDTH / 2 - 24, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#eafcff';
    ctx.fillText(value, CANVAS_WIDTH / 2 + 24, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a3';
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText(`SCORE  ${score.total}`, CANVAS_WIDTH / 2, 316 + rows.length * 34 + 14);
  for (const button of visibleButtons(state)) drawButton(ctx, button, mouse);
  void time;
}

/** Lose screen: what the tide (or the eels) did, run stats, retry. */
export function drawLoseScreen(ctx, state, time, mouse) {
  drawOverlayBackdrop(ctx, 0.7);
  const run = state.run;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb3a3';
  ctx.font = `800 64px ${FONT}`;
  ctx.fillText('THE TIDE WINS… THIS TIME', CANVAS_WIDTH / 2, 170);
  ctx.fillStyle = '#d7f3fa';
  ctx.font = `600 23px ${FONT}`;
  ctx.fillText(run.loseReason, CANVAS_WIDTH / 2, 222);
  ctx.font = `700 21px ${FONT}`;
  ctx.fillStyle = '#bfe9f2';
  ctx.fillText(`Depth ${run.config.depth} · ${run.config.name}   —   TIME ${formatClock(run.elapsed)}   ·   STEPS ${run.steps}   ·   PEARLS ${run.pearlsCollected}/${run.pearls.length}   ·   MAP ${Math.round(exploredFraction(run) * 100)}% charted`,
    CANVAS_WIDTH / 2, 290);
  ctx.fillStyle = '#ffe9a3';
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText('Tip: pearls buy +3s of low water, and the chart remembers every corridor you have seen.',
    CANVAS_WIDTH / 2, 340);
  for (const button of visibleButtons(state)) drawButton(ctx, button, mouse);
  void time;
}

/** Pause overlay. */
export function drawPauseScreen(ctx, state, time, mouse) {
  drawOverlayBackdrop(ctx, 0.62);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eafcff';
  ctx.font = `800 58px ${FONT}`;
  ctx.fillText('PAUSED', CANVAS_WIDTH / 2, 300);
  ctx.fillStyle = '#bfe9f2';
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText('The tide holds its breath…', CANVAS_WIDTH / 2, 340);
  for (const button of visibleButtons(state)) drawButton(ctx, button, mouse);
  void time;
}

/** Transient message banner over the maze (key found, gate locked, …). */
export function drawMessageBanner(ctx, state) {
  if (!state.message || state.clock > state.messageUntil) return;
  ctx.save();
  ctx.font = `800 21px ${FONT}`;
  const width = ctx.measureText(state.message).width + 44;
  const x = (872 - width) / 2;
  ctx.fillStyle = 'rgba(4,38,50,0.88)';
  ctx.beginPath();
  ctx.roundRect(x, 22, width, 42, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,106,0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a3';
  ctx.fillText(state.message, x + width / 2, 50);
  ctx.restore();
}

/** Draw whichever overlay the current screen needs, plus buttons and the message banner. */
export function drawScreenOverlay(ctx, state, time, mouse) {
  if (state.screen === SCREEN_TITLE) drawTitleScreen(ctx, state, time, mouse);
  else if (state.screen === SCREEN_WIN) drawWinScreen(ctx, state, time, mouse);
  else if (state.screen === SCREEN_LOSE) drawLoseScreen(ctx, state, time, mouse);
  else if (state.screen === SCREEN_PAUSED) drawPauseScreen(ctx, state, time, mouse);
  else {
    // In play only the mute button floats over the panel.
    for (const button of visibleButtons(state)) drawButton(ctx, button, mouse);
    drawMessageBanner(ctx, state);
  }
}
