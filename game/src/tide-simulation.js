// The rising tide: every depth is a race against water filling the sunken maze. The tide level
// climbs from 0 to 1 over the depth's time budget; chambers whose seabed elevation sits below
// the waterline flood, slowing the diver and draining air, so low shortcuts stop being safe
// and the route home changes while you swim. Pearls buy back a few seconds of low water.

import { elevationAtTile } from './maze-generator.js';

export const PEARL_TIME_BONUS_SECONDS = 3;
export const FLOODED_SWIM_SPEED_FACTOR = 0.55;
export const AIR_DRAIN_PER_SECOND = 7;
export const AIR_REFILL_PER_SECOND = 30;

/** Tide height 0..1 for a run: elapsed time against the depth budget (pearl bonuses included). */
export function tideLevelAt(elapsedSeconds, budgetSeconds) {
  return Math.max(0, Math.min(1, elapsedSeconds / budgetSeconds));
}

/** Seconds of low water left before the maze is full and the run is lost. */
export function secondsUntilFullTide(elapsedSeconds, budgetSeconds) {
  return Math.max(0, budgetSeconds - elapsedSeconds);
}

/** How deep the water is over one tile: 0 dry, up to ~1 fully drowned. */
export function floodDepthAtTile(maze, tileX, tileY, tideLevel) {
  return Math.max(0, tideLevel - elevationAtTile(maze, tileX, tileY));
}

/** True when a tile is under enough water to slow the diver and drain air. */
export function isTileFlooded(maze, tileX, tileY, tideLevel) {
  return floodDepthAtTile(maze, tileX, tileY, tideLevel) > 0.02;
}

/** Swim-speed multiplier in the water at a tile: dry corridors are fast, drowned ones drag. */
export function swimSpeedFactorAtTile(maze, tileX, tileY, tideLevel) {
  const depth = floodDepthAtTile(maze, tileX, tileY, tideLevel);
  if (depth <= 0.02) return 1;
  return Math.max(FLOODED_SWIM_SPEED_FACTOR, 1 - depth * 0.9);
}

/** Advance the diver's air tank: drains in flooded water, refills in dry air pockets. */
export function updateAirTank(air, flooded, dt) {
  const next = flooded
    ? air - AIR_DRAIN_PER_SECOND * dt
    : air + AIR_REFILL_PER_SECOND * dt;
  return Math.max(0, Math.min(100, next));
}

/** Plain-language tide warning for the HUD, escalating as the water climbs. */
export function tideWarningLabel(tideLevel) {
  if (tideLevel < 0.35) return 'TIDE RISING';
  if (tideLevel < 0.65) return 'LOW CORRIDORS FLOODING';
  if (tideLevel < 0.88) return 'TIDE HIGH — HURRY!';
  return 'MAZE ALMOST FULL!';
}
