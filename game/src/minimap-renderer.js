// The chart that fills as you swim: explored corridors in bright teal, explored walls in
// sandstone, flooded chambers in deep blue, and markers for the diver, pearls, brass key,
// sluice gate and the pulsing exit beacon. Unexplored water stays dark parchment.

import { TILE_GATE, TILE_WALL, tileAt } from './maze-generator.js';
import { floodDepthAtTile } from './tide-simulation.js';

/** Geometry of the minimap inside the side panel for a given maze size. */
export function minimapGeometry(maze, panelX) {
  const boxX = panelX + 22, boxY = 334, boxW = 364, boxH = 236;
  const scale = Math.min(boxW / maze.tileW, boxH / maze.tileH);
  const width = maze.tileW * scale, height = maze.tileH * scale;
  return {
    boxX, boxY, boxW, boxH, scale,
    x: boxX + (boxW - width) / 2,
    y: boxY + (boxH - height) / 2,
    width, height,
  };
}

/** Draw the filling map with its frame, title and explored percentage. */
export function drawMinimap(ctx, state, panelX, time) {
  const run = state.run;
  const maze = run.maze;
  const geo = minimapGeometry(maze, panelX);

  ctx.font = '800 16px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#bfe9f2';
  ctx.fillText('MAP — FILLS AS YOU SWIM', geo.boxX, geo.boxY - 12);

  // Parchment-dark frame.
  ctx.fillStyle = '#072733';
  ctx.beginPath();
  ctx.roundRect(geo.boxX - 6, geo.boxY - 6, geo.boxW + 12, geo.boxH + 12, 12);
  ctx.fill();
  ctx.strokeStyle = '#2a6b7a';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Faint silhouette of the whole labyrinth, so uncharted water still has a shape.
  ctx.fillStyle = '#0a2e3a';
  ctx.fillRect(geo.x, geo.y, geo.width, geo.height);
  ctx.strokeStyle = 'rgba(127,217,232,0.28)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(geo.x, geo.y, geo.width, geo.height);

  const cell = geo.scale;
  for (let ty = 0; ty < maze.tileH; ty += 1) {
    for (let tx = 0; tx < maze.tileW; tx += 1) {
      if (!run.explored[ty * maze.tileW + tx]) continue;
      const tile = tileAt(maze, tx, ty);
      const px = geo.x + tx * cell, py = geo.y + ty * cell;
      if (tile === TILE_WALL) {
        ctx.fillStyle = '#a87f45';
      } else if (tile === TILE_GATE) {
        ctx.fillStyle = '#ffd76a';
      } else if (floodDepthAtTile(maze, tx, ty, run.tideLevel) > 0.02) {
        ctx.fillStyle = '#1d6fb8';
      } else {
        ctx.fillStyle = '#2b93a5';
      }
      ctx.fillRect(px, py, cell + 0.6, cell + 0.6);
    }
  }

  const marker = (tileX, tileY) => ({
    x: geo.x + (tileX + 0.5) * cell,
    y: geo.y + (tileY + 0.5) * cell,
  });

  // Pearls and key show once their chamber has been explored.
  for (const pearl of run.pearls) {
    if (pearl.taken || !run.explored[pearl.y * maze.tileW + pearl.x]) continue;
    const at = marker(pearl.x, pearl.y);
    ctx.fillStyle = '#ffe9a3';
    ctx.beginPath();
    ctx.arc(at.x, at.y, Math.max(2.4, cell * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  if (!run.keyTaken && run.explored[maze.keyTile.y * maze.tileW + maze.keyTile.x]) {
    const at = marker(maze.keyTile.x, maze.keyTile.y);
    ctx.fillStyle = '#ffd76a';
    ctx.font = '800 12px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KEY', at.x, at.y - 5);
  }
  if (!run.gateOpen) {
    const at = marker(maze.gateTile.x, maze.gateTile.y);
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 2;
    ctx.strokeRect(at.x - cell * 0.55, at.y - cell * 0.55, cell * 1.1, cell * 1.1);
  }

  // The exit beacon always pings on the chart — the way out is worth finding, not hiding.
  const exitAt = marker(maze.exitTile.x, maze.exitTile.y);
  const pulse = 0.5 + 0.5 * Math.sin(time * 4);
  ctx.save();
  ctx.shadowColor = '#54f2ff';
  ctx.shadowBlur = 12 + pulse * 8;
  ctx.fillStyle = '#54f2ff';
  ctx.beginPath();
  const starR = 7 + pulse * 2.5;
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? starR : starR * 0.45;
    const sx = exitAt.x + Math.cos(angle) * radius;
    const sy = exitAt.y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.font = '800 12px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d9fbff';
  ctx.fillText('EXIT', exitAt.x, exitAt.y - 13);

  // Sentries show as red dots when their corridor is charted — danger you have seen.
  for (const sentry of run.sentries) {
    const tx = Math.floor(sentry.x), ty = Math.floor(sentry.y);
    if (!run.explored[ty * maze.tileW + tx]) continue;
    ctx.fillStyle = '#ff5040';
    ctx.beginPath();
    ctx.arc(geo.x + sentry.x * cell, geo.y + sentry.y * cell, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // The diver: white dot with a direction tick.
  const diverX = geo.x + run.diver.x * cell;
  const diverY = geo.y + run.diver.y * cell;
  ctx.save();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 9;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(diverX, diverY, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(diverX, diverY);
  ctx.lineTo(diverX + Math.cos(run.diver.facing) * 10, diverY + Math.sin(run.diver.facing) * 10);
  ctx.stroke();
}
