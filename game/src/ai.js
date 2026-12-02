// ai.js — the AI drivers. Each one chases a point on the centreline ahead
// of it, brakes early for sharp corners, and runs a slightly different pace
// so the field stays close for a whole race instead of spreading out.

import { TRACK } from './config.js';

// How far ahead (in samples) the driver aims, scaled by speed — and
// shortened when the road ahead bends hard, so the driver does not aim
// across the grass at a hairpin that folds back on itself.
function lookahead(car, track) {
  const bend = track.maxCurvatureAhead(car.progressIndex, 60);
  const base = 14 + Math.floor(Math.abs(car.speed) / 26);
  return Math.max(6, Math.min(30, Math.round(base - bend * 70)));
}

// Target speed for a corner: sharp curvature ahead means brake early.
function cornerSpeed(car, track, skill) {
  const ahead = track.maxCurvatureAhead(car.progressIndex, 120);
  // curvature ~0.10 is a gentle sweeper, ~0.25 the tightest turn here.
  // The target keeps the turn rate the car is asked for well inside what
  // its steering can do, so it holds its line instead of running wide.
  const cornerFactor = Math.max(0.5, 1 - ahead * 2.0);
  return car.def.topSpeed * cornerFactor * skill;
}

export function driveAI(car, track, playerProgress, dt) {
  const skill = car.skill ?? 0.95;
  // Rubber-banding: fall behind and the car finds a little extra pace,
  // pull ahead and it eases off — the pack never strings out.
  const gap = playerProgress - car.totalProgress;
  const band = Math.max(-0.07, Math.min(0.09, gap * 0.00004));
  const target = cornerSpeed(car, track, skill) * (1 + band);

  // Off the track: forget the racing line, aim at the centreline just ahead
  // and lift off, so a driver that runs wide rejoins instead of cutting.
  const aimIdx = car.progressIndex + (car.offTrack ? 6 : lookahead(car, track));
  const aim = track.pointAt(aimIdx);
  const h = track.headingAt(aimIdx);
  const lat = car.offTrack ? 0 : car.raceLine ?? 0;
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
  if (car.offTrack) ctrl.throttle = 0.45;
  else if (car.speed < target) ctrl.throttle = 1;
  else if (car.speed > target * 1.06) ctrl.brake = 0.85;
  else ctrl.throttle = 0.35;
  // Sliding wide: lift off and let the tyres bite again instead of
  // pouring on power while the tail is out.
  if (Math.abs(car.slipAngle) > 0.12) ctrl.throttle = Math.min(ctrl.throttle, 0.3);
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
