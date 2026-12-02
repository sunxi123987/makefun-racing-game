// ai.js — the AI drivers. Each one chases a point on the centreline ahead
// of it, brakes early for sharp corners, and runs a slightly different pace
// so the field stays close for a whole race instead of spreading out.

import { TRACK } from './config.js';

// How far ahead (in samples) the driver aims, scaled by speed.
function lookahead(car) {
  return 14 + Math.floor(Math.abs(car.speed) / 26);
}

// Target speed for a corner: sharp curvature ahead means brake early.
function cornerSpeed(car, track, skill) {
  const ahead = track.maxCurvatureAhead(car.progressIndex, 90);
  // curvature ~0.10 is a gentle sweeper, ~0.30 a hairpin.
  const cornerFactor = Math.max(0.42, 1 - ahead * 2.1);
  return car.def.topSpeed * cornerFactor * skill;
}

export function driveAI(car, track, playerProgress, dt) {
  const skill = car.skill ?? 0.95;
  // Rubber-banding: fall behind and the car finds a little extra pace,
  // pull ahead and it eases off — the pack never strings out.
  const gap = playerProgress - car.totalProgress;
  const band = Math.max(-0.07, Math.min(0.09, gap * 0.00004));
  const target = cornerSpeed(car, track, skill) * (1 + band);

  const aimIdx = car.progressIndex + lookahead(car);
  const aim = track.pointAt(aimIdx);
  // Each driver holds its own line through the corner.
  const h = track.headingAt(aimIdx);
  const lat = car.raceLine ?? 0;
  const tx = aim.x + -Math.sin(h) * lat;
  const ty = aim.y + Math.cos(h) * lat;

  const dx = tx - car.x;
  const dy = ty - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  const ctrl = { throttle: 0, brake: 0, steer, handbrake: false };
  if (car.speed < target) ctrl.throttle = 1;
  else if (car.speed > target * 1.06) ctrl.brake = 0.85;
  else ctrl.throttle = 0.35;
  // Do not crawl: if nearly stopped and pointed the wrong way, creep.
  if (Math.abs(car.speed) < 30 && Math.abs(diff) > 1.2) ctrl.throttle = 0.4;
  return ctrl;
}

// Assign each AI a fixed lateral line so they do not all pile onto the
// centreline. Called once at race setup.
export function assignRaceLines(cars) {
  const lines = [-30, 0, 30, -14, 14];
  cars.forEach((car, i) => {
    car.raceLine = lines[i % lines.length];
  });
}
