// Drawing the sunken maze itself: sandstone wall blocks with bevelled tops and moss, teal
// chamber floors with drifting caustic light, animated flood water over low corridors, the
// brass key and sluice gate, glowing tide-pearls, the cyan exit beacon with its light pillar,
// the glass-helmet diver, hunting sentry eels, bubble breadcrumbs and the charted course line.

import { TILE_GATE, TILE_WALL, tileAt, tileDecorationHash } from './maze-generator.js';
import { floodDepthAtTile } from './tide-simulation.js';
import { TILE_PIXELS, VIEW_HEIGHT, VIEW_WIDTH } from './game-state.js';

export const PALETTE = {
  deepWater: '#06222e',
  floorA: '#14505c',
  floorB: '#175a66',
  floorEdge: '#0d3d47',
  wallFace: '#8a6b42',
  wallTop: '#c9a35f',
  wallTopLight: '#e3c07c',
  wallShadow: '#5d4729',
  moss: '#3f7d5a',
  pearl: '#ffe9a3',
  brass: '#ffd76a',
  beacon: '#54f2ff',
  danger: '#ff6b57',
};

/** Camera origin in pixels: follows the diver, clamped so the maze fills the view. */
export function cameraForRun(run) {
  const mazePixelW = run.maze.tileW * TILE_PIXELS;
  const mazePixelH = run.maze.tileH * TILE_PIXELS;
  const clampAxis = (focus, view, total) => {
    if (total <= view) return (total - view) / 2;
    return Math.max(0, Math.min(total - view, focus - view / 2));
  };
  return {
    x: clampAxis(run.diver.x * TILE_PIXELS, VIEW_WIDTH, mazePixelW),
    y: clampAxis(run.diver.y * TILE_PIXELS, VIEW_HEIGHT, mazePixelH),
  };
}

/** One sandstone wall block: shadowed face, bright bevelled top, cracks and moss by hash. */
function drawWallBlock(ctx, maze, tileX, tileY, px, py, time) {
  const s = TILE_PIXELS;
  const hash = tileDecorationHash(maze.seed, tileX, tileY);
  const hash2 = tileDecorationHash(maze.seed, tileX, tileY, 7);
  // Face
  ctx.fillStyle = PALETTE.wallFace;
  ctx.fillRect(px, py, s, s);
  // Bevelled top slab, slightly inset, lighter where it catches the light from above.
  const inset = 3;
  const topGradient = ctx.createLinearGradient(px, py, px, py + s);
  topGradient.addColorStop(0, PALETTE.wallTopLight);
  topGradient.addColorStop(0.55, PALETTE.wallTop);
  topGradient.addColorStop(1, '#a87f45');
  ctx.fillStyle = topGradient;
  ctx.fillRect(px + inset, py + inset, s - inset * 2, s - inset * 2);
  // Chisel lines
  ctx.strokeStyle = 'rgba(93,71,41,0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px + inset + 0.5, py + inset + 0.5, s - inset * 2 - 1, s - inset * 2 - 1);
  if (hash > 0.62) {
    // A short, wandering hairline crack — varied by hash so blocks don't repeat a motif.
    ctx.beginPath();
    let crackX = px + 7 + hash2 * 30, crackY = py + 6 + hash * 10;
    ctx.moveTo(crackX, crackY);
    for (let segment = 0; segment < 3; segment += 1) {
      crackX += (tileDecorationHash(maze.seed, tileX, tileY, 20 + segment) - 0.5) * 14;
      crackY += 7 + hash2 * 5;
      ctx.lineTo(crackX, crackY);
    }
    ctx.strokeStyle = 'rgba(70,52,30,0.38)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  // Moss creeping over some blocks: soft clustered patches, greener near the water.
  if (hash2 > 0.58) {
    const mx = px + 8 + hash * (s - 20), my = py + 7 + hash2 * 14;
    ctx.fillStyle = 'rgba(63,125,90,0.5)';
    for (let blob = 0; blob < 3; blob += 1) {
      const bx = mx + (tileDecorationHash(maze.seed, tileX, tileY, 30 + blob) - 0.5) * 14;
      const by = my + (tileDecorationHash(maze.seed, tileX, tileY, 40 + blob) - 0.5) * 8;
      ctx.beginPath();
      ctx.ellipse(bx, by, 5 + hash * 5, 3.5 + hash2 * 3, hash * 3 + blob, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(94,168,116,0.45)';
    ctx.beginPath();
    ctx.ellipse(mx + 3, my - 2, 4, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Wet sheen line along the bottom edge when the tide is near.
  ctx.fillStyle = 'rgba(20,80,92,0.35)';
  ctx.fillRect(px, py + s - 5, s, 5);
  void time;
}

/** One chamber floor: alternating teal stone, caustic shimmer, pebbles and shell flecks. */
function drawFloorTile(ctx, maze, tileX, tileY, px, py, time) {
  const s = TILE_PIXELS;
  const checker = (tileX + tileY) % 2 === 0;
  ctx.fillStyle = checker ? PALETTE.floorA : PALETTE.floorB;
  ctx.fillRect(px, py, s, s);
  ctx.strokeStyle = PALETTE.floorEdge;
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
  // Caustic light ripples drifting across the stone.
  const hash = tileDecorationHash(maze.seed, tileX, tileY, 3);
  const shimmer = 0.05 + 0.045 * Math.sin(time * 1.7 + hash * 12 + tileX * 0.6 - tileY * 0.4);
  ctx.fillStyle = `rgba(150,240,255,${shimmer.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(px + s * (0.3 + hash * 0.4), py + s * 0.5, s * 0.34, s * 0.16, hash * 2, 0, Math.PI * 2);
  ctx.fill();
  if (hash > 0.6) {
    ctx.fillStyle = 'rgba(230,220,190,0.5)';
    ctx.beginPath();
    ctx.arc(px + 10 + hash * 26, py + 12 + hash * 22, 2.2, 0, Math.PI * 2);
    ctx.arc(px + 30 - hash * 12, py + 34 - hash * 10, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Animated flood water over a drowned tile: translucent blue with a bright surface line. */
function drawFloodWater(ctx, px, py, depth, time, tileX, tileY) {
  const s = TILE_PIXELS;
  const alpha = Math.min(0.62, 0.28 + depth * 0.55);
  ctx.fillStyle = `rgba(24,110,170,${alpha.toFixed(3)})`;
  ctx.fillRect(px, py, s, s);
  const wave = Math.sin(time * 3 + tileX * 1.3 + tileY * 2.1) * 2;
  ctx.strokeStyle = 'rgba(170,235,255,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + 3, py + 7 + wave);
  ctx.quadraticCurveTo(px + s / 2, py + 3 - wave, px + s - 3, py + 7 + wave);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(170,235,255,0.35)';
  ctx.beginPath();
  ctx.moveTo(px + 6, py + s - 9 - wave);
  ctx.quadraticCurveTo(px + s / 2, py + s - 13 + wave, px + s - 6, py + s - 9 - wave);
  ctx.stroke();
}

/** The sluice gate: brass bars in a stone frame, with a keyhole medallion. */
function drawSluiceGate(ctx, px, py, time) {
  const s = TILE_PIXELS;
  ctx.fillStyle = '#6d5433';
  ctx.fillRect(px, py, s, s);
  ctx.fillStyle = '#123c46';
  ctx.fillRect(px + 5, py + 4, s - 10, s - 8);
  for (let i = 0; i < 5; i += 1) {
    const bx = px + 9 + i * 8;
    const gradient = ctx.createLinearGradient(bx, py, bx + 5, py);
    gradient.addColorStop(0, '#9a742f');
    gradient.addColorStop(0.5, PALETTE.brass);
    gradient.addColorStop(1, '#8a6527');
    ctx.fillStyle = gradient;
    ctx.fillRect(bx, py + 3, 5, s - 6);
  }
  ctx.fillStyle = '#7a5c26';
  ctx.fillRect(px + 4, py + s / 2 - 4, s - 8, 8);
  // Keyhole medallion, gently glowing so the locked route reads at a glance.
  const glow = 0.65 + 0.35 * Math.sin(time * 3);
  ctx.save();
  ctx.shadowColor = PALETTE.brass;
  ctx.shadowBlur = 12 * glow;
  ctx.fillStyle = '#3a2c12';
  ctx.beginPath();
  ctx.arc(px + s / 2, py + s / 2, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = PALETTE.brass;
  ctx.beginPath();
  ctx.arc(px + s / 2, py + s / 2 - 2, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(px + s / 2 - 1.4, py + s / 2, 2.8, 5);
}

/** A glowing tide-pearl resting in its shell cup. */
function drawTidePearl(ctx, cx, cy, time, index) {
  const bob = Math.sin(time * 2.4 + index * 1.7) * 2.5;
  ctx.save();
  ctx.shadowColor = PALETTE.pearl;
  ctx.shadowBlur = 16;
  const gradient = ctx.createRadialGradient(cx - 3, cy + bob - 4, 1, cx, cy + bob, 10);
  gradient.addColorStop(0, '#fffdf2');
  gradient.addColorStop(0.55, PALETTE.pearl);
  gradient.addColorStop(1, '#d9a94e');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(cx, cy + bob, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(cx - 3, cy + bob - 3.5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // Shell cup beneath.
  ctx.strokeStyle = 'rgba(240,220,200,0.8)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy + 7, 11, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
}

/** The brass key, big and unmistakable, slowly turning in a shaft of light. */
function drawBrassKey(ctx, cx, cy, time) {
  const bob = Math.sin(time * 2) * 3;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.rotate(Math.sin(time * 1.4) * 0.35 - 0.5);
  ctx.shadowColor = PALETTE.brass;
  ctx.shadowBlur = 18;
  ctx.strokeStyle = PALETTE.brass;
  ctx.fillStyle = PALETTE.brass;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(-11, 0, 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillRect(-4, -2.5, 24, 5);
  ctx.fillRect(13, 2, 4.5, 9);
  ctx.fillRect(20, 2, 4.5, 7);
  ctx.restore();
}

/** The exit beacon: crystal on a stone plinth, light pillar, expanding rings, EXIT label. */
function drawExitBeacon(ctx, cx, cy, time) {
  const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
  // Light pillar rising out of the water.
  const pillar = ctx.createLinearGradient(cx, cy - 190, cx, cy);
  pillar.addColorStop(0, 'rgba(84,242,255,0)');
  pillar.addColorStop(1, `rgba(84,242,255,${0.34 + pulse * 0.2})`);
  ctx.fillStyle = pillar;
  ctx.beginPath();
  ctx.moveTo(cx - 7, cy);
  ctx.lineTo(cx - 20, cy - 190);
  ctx.lineTo(cx + 20, cy - 190);
  ctx.lineTo(cx + 7, cy);
  ctx.closePath();
  ctx.fill();
  // Expanding rings on the floor.
  for (let i = 0; i < 3; i += 1) {
    const phase = ((time * 0.55 + i / 3) % 1);
    ctx.strokeStyle = `rgba(84,242,255,${(1 - phase) * 0.65})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 12, 12 + phase * 34, 6 + phase * 16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Plinth and crystal.
  ctx.fillStyle = '#7d6238';
  ctx.beginPath();
  ctx.moveTo(cx - 18, cy + 16);
  ctx.lineTo(cx + 18, cy + 16);
  ctx.lineTo(cx + 12, cy + 4);
  ctx.lineTo(cx - 12, cy + 4);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.shadowColor = PALETTE.beacon;
  ctx.shadowBlur = 26 + pulse * 16;
  const crystal = ctx.createLinearGradient(cx, cy - 34, cx, cy + 6);
  crystal.addColorStop(0, '#eaffff');
  crystal.addColorStop(0.5, PALETTE.beacon);
  crystal.addColorStop(1, '#0e7d99');
  ctx.fillStyle = crystal;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 36 - pulse * 3);
  ctx.lineTo(cx + 13, cy - 12);
  ctx.lineTo(cx + 7, cy + 6);
  ctx.lineTo(cx - 7, cy + 6);
  ctx.lineTo(cx - 13, cy - 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 34 - pulse * 3);
  ctx.lineTo(cx + 5, cy - 14);
  ctx.lineTo(cx - 2, cy - 14);
  ctx.closePath();
  ctx.fill();
  // Label so the way out is named, not just glowing.
  ctx.font = '800 17px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(3,32,42,0.75)';
  const labelW = 64;
  ctx.beginPath();
  ctx.roundRect(cx - labelW / 2, cy - 74, labelW, 24, 7);
  ctx.fill();
  ctx.strokeStyle = PALETTE.beacon;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#d9fbff';
  ctx.fillText('EXIT', cx, cy - 57);
}

/** The diver: brass-and-glass helmet, teal suit, kicking fins, headlamp glow. */
function drawDiver(ctx, diver, px, py, time, invulnerableFlash) {
  const kick = Math.sin(diver.swimPhase * 3.2) * 0.55;
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(1.18, 1.18);
  ctx.rotate(diver.facing);
  if (invulnerableFlash) ctx.globalAlpha = 0.45 + 0.3 * Math.sin(time * 26);
  // Fins
  ctx.fillStyle = '#ffb347';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(-13, side * 6);
    ctx.rotate(side * (0.5 + kick * side));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-15, side * 5);
    ctx.lineTo(-16, side * -2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Body
  const bodyGradient = ctx.createLinearGradient(-14, 0, 12, 0);
  bodyGradient.addColorStop(0, '#0f6d7a');
  bodyGradient.addColorStop(1, '#19a3b4');
  ctx.fillStyle = bodyGradient;
  ctx.beginPath();
  ctx.ellipse(-2, 0, 15, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Air tank
  ctx.fillStyle = '#c8d6da';
  ctx.beginPath();
  ctx.ellipse(-6, 0, 8, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8fa8ae';
  ctx.fillRect(-12, -1.5, 12, 3);
  // Arms reaching forward
  ctx.strokeStyle = '#12808f';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(6, side * 7);
    ctx.quadraticCurveTo(14, side * 11, 19, side * (6 + Math.sin(diver.swimPhase * 3.2 + side) * 3));
    ctx.stroke();
  }
  // Glass helmet with brass rim and a face inside.
  ctx.save();
  ctx.shadowColor = 'rgba(160,240,255,0.9)';
  ctx.shadowBlur = 14;
  const glass = ctx.createRadialGradient(9, -4, 2, 12, 0, 13);
  glass.addColorStop(0, 'rgba(235,255,255,0.95)');
  glass.addColorStop(0.6, 'rgba(160,225,240,0.75)');
  glass.addColorStop(1, 'rgba(90,170,200,0.85)');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.arc(12, 0, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath();
  ctx.arc(13, 0, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#26303a';
  ctx.beginPath();
  ctx.arc(16.5, -2.6, 1.5, 0, Math.PI * 2);
  ctx.arc(16.5, 2.6, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b98a3e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(12, 0, 11.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** A sentry eel: dark sinuous body, fin crest, glowing eyes (redder when hunting). */
function drawSentryEel(ctx, sentry, px, py, time) {
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(sentry.heading);
  const segments = 7;
  for (let i = segments - 1; i >= 0; i -= 1) {
    const back = i * 7;
    const sway = Math.sin(sentry.wigglePhase - i * 0.85) * (2 + i * 1.1);
    const radius = 8.5 - i * 0.85;
    ctx.fillStyle = i % 2 === 0 ? '#274b3a' : '#2f5c46';
    ctx.beginPath();
    ctx.arc(-back, sway, radius, 0, Math.PI * 2);
    ctx.fill();
    if (i > 0 && i < segments - 1) {
      ctx.fillStyle = 'rgba(94,168,116,0.55)';
      ctx.beginPath();
      ctx.ellipse(-back, sway - radius - 2, 4.5, 3, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Head, jaw and eyes.
  ctx.fillStyle = '#33543f';
  ctx.beginPath();
  ctx.ellipse(4, 0, 11, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8f2e4';
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    const tx = 8 + i * 3.4;
    ctx.moveTo(tx, 3.6);
    ctx.lineTo(tx + 1.6, 7.4);
    ctx.lineTo(tx + 3.2, 3.6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.save();
  ctx.shadowColor = sentry.hunting ? PALETTE.danger : '#ffd76a';
  ctx.shadowBlur = 10;
  ctx.fillStyle = sentry.hunting ? '#ff5040' : '#ffd76a';
  ctx.beginPath();
  ctx.arc(7, -4.6, 2.7, 0, Math.PI * 2);
  ctx.arc(7, 4.6, 2.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  void time;
  ctx.restore();
}

/** Dotted charted-course line from the diver to the clicked destination. */
function drawChartedCourse(ctx, run, camera, time) {
  const course = run.diver.course;
  if (course.length === 0) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,233,163,0.85)';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([2, 11]);
  ctx.lineCap = 'round';
  ctx.lineDashOffset = -time * 26;
  ctx.beginPath();
  ctx.moveTo(run.diver.x * TILE_PIXELS - camera.x, run.diver.y * TILE_PIXELS - camera.y);
  for (const waypoint of course) {
    ctx.lineTo((waypoint.x + 0.5) * TILE_PIXELS - camera.x, (waypoint.y + 0.5) * TILE_PIXELS - camera.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  const target = course[course.length - 1];
  const tx = (target.x + 0.5) * TILE_PIXELS - camera.x;
  const ty = (target.y + 0.5) * TILE_PIXELS - camera.y;
  ctx.strokeStyle = PALETTE.pearl;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(tx, ty, 9 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Edge arrow pointing toward the exit beacon with its distance, when it is off-screen. */
function drawBeaconCompass(ctx, run, camera, time) {
  const exitPx = (run.maze.exitTile.x + 0.5) * TILE_PIXELS - camera.x;
  const exitPy = (run.maze.exitTile.y + 0.5) * TILE_PIXELS - camera.y;
  if (exitPx > 30 && exitPx < VIEW_WIDTH - 30 && exitPy > 30 && exitPy < VIEW_HEIGHT - 30) return;
  const diverPx = run.diver.x * TILE_PIXELS - camera.x;
  const diverPy = run.diver.y * TILE_PIXELS - camera.y;
  const angle = Math.atan2(exitPy - diverPy, exitPx - diverPx);
  const margin = 46;
  const ax = Math.max(margin, Math.min(VIEW_WIDTH - margin, diverPx + Math.cos(angle) * 330));
  const ay = Math.max(margin, Math.min(VIEW_HEIGHT - margin, diverPy + Math.sin(angle) * 300));
  const distance = Math.round(Math.hypot(
    run.maze.exitTile.x - run.diver.x, run.maze.exitTile.y - run.diver.y,
  ) / 2);
  ctx.save();
  ctx.translate(ax, ay);
  const bob = Math.sin(time * 4) * 3;
  ctx.translate(Math.cos(angle) * bob, Math.sin(angle) * bob);
  ctx.shadowColor = PALETTE.beacon;
  ctx.shadowBlur = 14;
  ctx.fillStyle = 'rgba(4,44,58,0.88)';
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.beacon;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.rotate(angle);
  ctx.fillStyle = PALETTE.beacon;
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(-6, -9);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-6, 9);
  ctx.closePath();
  ctx.fill();
  ctx.rotate(-angle);
  ctx.shadowBlur = 0;
  ctx.font = '800 13px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d9fbff';
  ctx.fillText(`${distance}m`, 0, 42);
  ctx.restore();
}

/**
 * Draw the whole maze view for one frame: floors, walls (with drop shadows onto corridors),
 * flood water, items, creatures, effects, compass and a soft diver-centred light.
 */
export function drawMazeView(ctx, state, time) {
  const run = state.run;
  const maze = run.maze;
  const camera = cameraForRun(run);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.clip();
  ctx.fillStyle = PALETTE.deepWater;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  const startTileX = Math.max(0, Math.floor(camera.x / TILE_PIXELS) - 1);
  const startTileY = Math.max(0, Math.floor(camera.y / TILE_PIXELS) - 1);
  const endTileX = Math.min(maze.tileW - 1, Math.ceil((camera.x + VIEW_WIDTH) / TILE_PIXELS) + 1);
  const endTileY = Math.min(maze.tileH - 1, Math.ceil((camera.y + VIEW_HEIGHT) / TILE_PIXELS) + 1);

  // Floors first, then flood water, then walls so their shadows fall on the corridors.
  for (let ty = startTileY; ty <= endTileY; ty += 1) {
    for (let tx = startTileX; tx <= endTileX; tx += 1) {
      if (tileAt(maze, tx, ty) === TILE_WALL) continue;
      const px = tx * TILE_PIXELS - camera.x, py = ty * TILE_PIXELS - camera.y;
      drawFloorTile(ctx, maze, tx, ty, px, py, time);
      const depth = floodDepthAtTile(maze, tx, ty, run.tideLevel);
      if (depth > 0.02) drawFloodWater(ctx, px, py, depth, time, tx, ty);
    }
  }
  // Entrance marker: where the dive began.
  const startPx = (maze.startTile.x + 0.5) * TILE_PIXELS - camera.x;
  const startPy = (maze.startTile.y + 0.5) * TILE_PIXELS - camera.y;
  ctx.strokeStyle = 'rgba(190,240,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(startPx, startPy, 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = '700 11px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(200,245,255,0.75)';
  ctx.fillText('START', startPx, startPy - 20);

  for (let ty = startTileY; ty <= endTileY; ty += 1) {
    for (let tx = startTileX; tx <= endTileX; tx += 1) {
      const tile = tileAt(maze, tx, ty);
      const px = tx * TILE_PIXELS - camera.x, py = ty * TILE_PIXELS - camera.y;
      if (tile === TILE_WALL) {
        // Drop shadow onto the corridor below/right, so walls read as raised stone.
        ctx.fillStyle = 'rgba(2,18,24,0.42)';
        ctx.fillRect(px + 4, py + TILE_PIXELS - 2, TILE_PIXELS, 7);
        ctx.fillRect(px + TILE_PIXELS - 2, py + 4, 7, TILE_PIXELS);
        drawWallBlock(ctx, maze, tx, ty, px, py, time);
      } else if (tile === TILE_GATE) {
        drawSluiceGate(ctx, px, py, time);
      }
    }
  }
  // Gate label drawn after every wall, so neighbouring blocks never overpaint it.
  if (!run.gateOpen) {
    const gatePx = maze.gateTile.x * TILE_PIXELS - camera.x;
    const gatePy = maze.gateTile.y * TILE_PIXELS - camera.y;
    if (gatePx > -90 && gatePx < VIEW_WIDTH + 40 && gatePy > -40 && gatePy < VIEW_HEIGHT + 40) {
      ctx.font = '800 13px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(3,32,42,0.85)';
      ctx.beginPath();
      ctx.roundRect(gatePx - 14, gatePy - 26, 84, 20, 6);
      ctx.fill();
      ctx.strokeStyle = PALETTE.brass;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#ffe9a3';
      ctx.fillText('SLUICE GATE', gatePx + 28, gatePy - 12);
    }
  }

  drawChartedCourse(ctx, run, camera, time);

  // Bubble breadcrumbs fading behind the diver.
  for (const crumb of run.diver.breadcrumbs) {
    const fade = 1 - crumb.age / 14;
    ctx.strokeStyle = `rgba(190,240,255,${(fade * 0.55).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(crumb.x * TILE_PIXELS - camera.x, crumb.y * TILE_PIXELS - camera.y - crumb.age * 3,
      2.5 + crumb.age * 0.35, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Items, beacon, creatures.
  run.pearls.forEach((pearl, index) => {
    if (pearl.taken) return;
    drawTidePearl(ctx, (pearl.x + 0.5) * TILE_PIXELS - camera.x,
      (pearl.y + 0.5) * TILE_PIXELS - camera.y, time, index);
  });
  if (!run.keyTaken) {
    drawBrassKey(ctx, (maze.keyTile.x + 0.5) * TILE_PIXELS - camera.x,
      (maze.keyTile.y + 0.5) * TILE_PIXELS - camera.y, time);
    const keyPx = (maze.keyTile.x + 0.5) * TILE_PIXELS - camera.x;
    const keyPy = (maze.keyTile.y + 0.5) * TILE_PIXELS - camera.y;
    ctx.font = '800 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(3,32,42,0.78)';
    ctx.beginPath();
    ctx.roundRect(keyPx - 30, keyPy - 44, 60, 20, 6);
    ctx.fill();
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffe9a3';
    ctx.fillText('KEY', keyPx, keyPy - 30);
  }
  drawExitBeacon(ctx, (maze.exitTile.x + 0.5) * TILE_PIXELS - camera.x,
    (maze.exitTile.y + 0.5) * TILE_PIXELS - camera.y, time);

  for (const sentry of run.sentries) {
    drawSentryEel(ctx, sentry, sentry.x * TILE_PIXELS - camera.x,
      sentry.y * TILE_PIXELS - camera.y, time);
  }
  const flashing = state.clock < run.diver.invulnerableUntil;
  drawDiver(ctx, run.diver, run.diver.x * TILE_PIXELS - camera.x,
    run.diver.y * TILE_PIXELS - camera.y, time, flashing);

  // Particles and floating labels.
  for (const particle of run.particles) {
    const fade = 1 - particle.age / particle.life;
    ctx.globalAlpha = Math.max(0, fade);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x * TILE_PIXELS - camera.x, particle.y * TILE_PIXELS - camera.y,
      particle.size * fade + 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const floater of run.floaters) {
    const rise = floater.age * 34;
    const fade = 1 - floater.age / 1.6;
    ctx.globalAlpha = Math.max(0, fade);
    ctx.font = '800 19px "Trebuchet MS", Verdana, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(3,32,42,0.85)';
    const fx = floater.x * TILE_PIXELS - camera.x;
    const fy = floater.y * TILE_PIXELS - camera.y - rise;
    ctx.strokeText(floater.text, fx, fy);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, fx, fy);
  }
  ctx.globalAlpha = 1;

  // Soft light around the diver and a gentle vignette; the maze stays fully readable.
  const diverPx = run.diver.x * TILE_PIXELS - camera.x;
  const diverPy = run.diver.y * TILE_PIXELS - camera.y;
  const light = ctx.createRadialGradient(diverPx, diverPy, 90, diverPx, diverPy, 560);
  light.addColorStop(0, 'rgba(190,245,255,0.10)');
  light.addColorStop(0.55, 'rgba(4,26,36,0)');
  light.addColorStop(1, 'rgba(2,16,24,0.38)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  drawBeaconCompass(ctx, run, camera, time);
  ctx.restore();
  return camera;
}
