// car.js — one race car: position, velocity, heading, and the arcade
// physics step shared by the player and the AI. Velocity is a vector, so a
// car can slide: grip damps sideways velocity, the handbrake loosens it.

import { TRACK } from './config.js';

export function makeCar(def, color, name, isPlayer) {
  return {
    def,
    color,
    dark: def.dark,
    name,
    isPlayer: !!isPlayer,
    x: 0,
    y: 0,
    angle: 0, // heading, radians; 0 = east
    vx: 0,
    vy: 0,
    speed: 0, // forward speed, px/s
    steer: 0, // -1..1, smoothed
    drifting: false,
    offTrack: false,
    // Race state, maintained by game.js.
    lap: 1,
    progressIndex: 0,
    totalProgress: 0,
    finished: false,
    finishTime: 0,
    lapTimes: [],
    lapStartTime: 0,
    lastLapAt: 0,
    // Visual slide: how far the nose points away from the travel direction.
    slipAngle: 0,
  };
}

export function placeOnGrid(car, track, slot, totalSlots) {
  // Two columns on the grid, just behind the start line (sample 0).
  const col = slot % 2;
  const row = Math.floor(slot / 2);
  const back = 26 + row * 46;
  const idx = track.count - Math.round(back / (track.length / track.count));
  const p = track.pointAt(idx);
  const h = track.headingAt(idx);
  const lat = col === 0 ? -26 : 26;
  car.x = p.x + -Math.sin(h) * lat;
  car.y = p.y + Math.cos(h) * lat;
  car.angle = h;
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.progressIndex = idx;
  car.totalProgress = track.dist[idx] - track.length; // behind the line
}

// One physics step. `ctrl` is { throttle: 0..1, brake: 0..1, steer: -1..1,
// handbrake: bool }. Returns nothing; mutates the car.
//
// The order matters: the nose turns first, then the (unchanged) world
// velocity is split against the new heading. When the nose turns faster
// than the velocity follows, a real sideways slide appears — that is the
// drift you can see. Grip damps the sideways part away; the handbrake
// loosens the grip so the tail steps out.
export function stepCar(car, ctrl, dt, track) {
  const def = car.def;

  const near = track.nearestIndex(car.x, car.y, car.progressIndex);
  car.offTrack = near.dist > TRACK.halfWidth - 8;
  car.progressIndex = near.index;

  // Steering: sharper at low speed, steadier at full speed; the handbrake
  // lets the tail step out.
  const prevFwd = car.speed;
  const speedFactor = Math.min(1, Math.abs(prevFwd) / 240);
  const steerRate = def.steer * (0.55 + 0.45 * speedFactor) * (ctrl.handbrake ? 1.4 : 1);
  car.steer += (ctrl.steer - car.steer) * Math.min(1, dt * 9);
  const dir = prevFwd >= 0 ? 1 : -1;
  car.angle += car.steer * steerRate * Math.min(1, Math.abs(prevFwd) / 160) * dir * dt;

  // Split the world velocity against the new heading.
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let fwd = car.vx * fx + car.vy * fy;
  let lat = -car.vx * fy + car.vy * fx;

  // Throttle / brake / drag.
  const accel = car.offTrack ? def.accel * 0.32 : def.accel;
  if (ctrl.throttle > 0) fwd += accel * ctrl.throttle * dt;
  if (ctrl.brake > 0) fwd -= def.accel * 1.15 * ctrl.brake * dt;
  if (ctrl.throttle <= 0 && ctrl.brake <= 0) fwd -= fwd * 0.35 * dt; // coast
  fwd -= fwd * 0.12 * dt; // rolling drag
  if (car.offTrack) fwd -= fwd * 1.15 * dt; // grass eats speed
  if (ctrl.handbrake) fwd -= fwd * 0.55 * dt;
  const cap = car.offTrack ? 230 : def.topSpeed;
  if (fwd > cap) fwd = cap;
  if (fwd < -140) fwd = -140;

  // Grip: sideways velocity decays fast on tarmac (a few degrees of slip
  // in a corner), slowly while drifting, so the tail steps out visibly.
  const grip = ctrl.handbrake ? def.grip * 0.22 : def.grip;
  lat *= Math.max(0, 1 - (10 + grip * 16) * dt);
  car.drifting = ctrl.handbrake && Math.abs(fwd) > 170 && Math.abs(car.steer) > 0.35;
  car.slipAngle = Math.atan2(lat, Math.max(60, Math.abs(fwd)));

  car.vx = fx * fwd + -fy * lat;
  car.vy = fy * fwd + fx * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = fwd;
}

// Soft bumper-car shove so cars cannot drive through each other.
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 44;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        // A tap scrubs a little speed off both cars.
        a.speed *= 0.985;
        b.speed *= 0.985;
      }
    }
  }
}
