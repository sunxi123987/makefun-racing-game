// game.js — the race itself: phases (title → countdown → racing → finished),
// lap counting, positions, timing, drift style points, and the deterministic
// screenshot scenes (?shot=cover|race|drift|finish).

import { CAR_DEFS, AI_DRIVERS, RACE, TRACK } from './config.js';
import { Track } from './track.js';
import { makeCar, placeOnGrid, stepCar, separateCars } from './car.js';
import { driveAI, assignRaceLines } from './ai.js';
import { Renderer } from './render.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { mulberry32 } from './rng.js';

export class Game {
  constructor(canvas, seed = 20261202) {
    this.canvas = canvas;
    this.rng = mulberry32(seed);
    this.track = new Track();
    this.renderer = new Renderer(canvas, this.track);
    this.sound = new SoundBank();
    this.input = new Input();
    this.carChoices = CAR_DEFS;
    this.selectedCar = 0;
    this.phase = 'title'; // title | countdown | racing | finished
    this.paused = false;
    this.cars = [];
    this.player = null;
    this.position = 6;
    this.raceTime = 0;
    this.bestLap = 0;
    this.stylePoints = 0;
    this.styleFloat = 0;
    this.countdown = RACE.countdownSeconds;
    this.countdownClock = 0;
    this.goFlash = 0;
    this.lastBeep = -1;
    this.buildGrid();
  }

  buildGrid() {
    const def = CAR_DEFS[this.selectedCar];
    this.cars = [];
    this.player = makeCar(def, def.color, 'YOU', true);
    this.cars.push(this.player);
    AI_DRIVERS.forEach((d) => {
      const cdef = CAR_DEFS.find((c) => c.id === d.car);
      const car = makeCar(cdef, d.color, d.name, false);
      car.skill = d.skill;
      this.cars.push(car);
    });
    // Player starts last on the grid: the comeback is the fun.
    const order = [this.cars[1], this.cars[2], this.cars[3], this.cars[4], this.cars[5], this.player];
    order.forEach((car, i) => placeOnGrid(car, this.track, i, order.length));
    assignRaceLines(this.cars);
    this.cars.forEach((car) => {
      car.lap = 1;
      car.totalProgress = car.progressIndex >= 0 ? this.track.dist[car.progressIndex] - this.track.length : 0;
      car.prevDist = this.track.dist[car.progressIndex];
      car.finished = false;
      car.lapTimes = [];
      car.lapStartTime = 0;
    });
    this.raceTime = 0;
    this.bestLap = 0;
    this.stylePoints = 0;
    this.styleFloat = 0;
    this.position = this.cars.length;
  }

  startCountdown() {
    this.phase = 'countdown';
    this.countdown = RACE.countdownSeconds;
    this.countdownClock = 0;
    this.goFlash = 0;
    this.lastBeep = -1;
    this.sound.ensure();
  }

  startRace() {
    this.phase = 'racing';
    this.raceTime = 0;
    this.cars.forEach((car) => {
      car.lapStartTime = 0;
    });
    this.sound.countdownTick(true);
    this.goFlash = 1.2;
  }

  // Rank by laps completed, then distance along the current lap.
  updatePositions() {
    const ranked = [...this.cars].sort((a, b) => b.totalProgress - a.totalProgress);
    this.position = ranked.indexOf(this.player) + 1;
  }

  // A lap counts when the car wraps past the start line having first
  // passed the halfway mark — cutting the course cannot fake a lap.
  // Progress is accumulated from frame-to-frame deltas, so a car placed
  // behind the line on the grid (dist already past halfway) can never
  // fake a lap by crossing the line once, and a nearest-point snap can
  // never jump the count.
  checkLap(car) {
    const idx = car.progressIndex;
    const dist = this.track.dist[idx];
    if (car.prevDist === undefined) car.prevDist = dist;
    let delta = dist - car.prevDist;
    if (delta < -this.track.length * 0.5) delta += this.track.length;
    else if (delta > this.track.length * 0.5) delta -= this.track.length;
    car.prevDist = dist;
    car.totalProgress += delta;
    const lap = Math.floor(car.totalProgress / this.track.length) + 1;
    if (lap > car.lap) {
      const lapTime = this.raceTime - car.lapStartTime;
      car.lapTimes.push(lapTime);
      car.lapStartTime = this.raceTime;
      if (car.isPlayer) {
        if (!this.bestLap || lapTime < this.bestLap) this.bestLap = lapTime;
        this.sound.lapChime();
        this.renderer.addPopup(car.x, car.y - 10, `LAP ${lap}`, '#ffb02d');
      }
      car.lap = lap;
      if (car.lap > RACE.laps && !car.finished) {
        car.finished = true;
        car.finishTime = this.raceTime;
        if (car.isPlayer) this.finishRace();
      }
    }
  }

  finishRace() {
    this.phase = 'finished';
    this.sound.finishFanfare();
    this.updatePositions();
  }

  update(dt) {
    const input = this.input;
    if (input.wasPressed('m')) this.sound.setMuted(!this.sound.muted);
    if (input.wasPressed('p') && (this.phase === 'racing' || this.phase === 'countdown')) {
      this.paused = !this.paused;
    }
    if (this.paused) {
      input.endFrame();
      return;
    }
    if (this.phase === 'title') {
      if (input.wasPressed('1')) this.selectedCar = 0;
      if (input.wasPressed('2')) this.selectedCar = 1;
      if (input.wasPressed('3')) this.selectedCar = 2;
      if (input.wasPressed('Enter')) {
        this.buildGrid();
        this.startCountdown();
      }
      this.renderer.updateCamera(this.track.points[0].x + 400, 800, 0.5, dt);
    } else if (this.phase === 'countdown') {
      this.countdownClock += dt;
      const n = RACE.countdownSeconds - Math.floor(this.countdownClock);
      if (n !== this.lastBeep && n > 0) {
        this.lastBeep = n;
        this.sound.countdownTick(false);
      }
      if (this.countdownClock >= RACE.countdownSeconds) this.startRace();
      this.renderer.updateCamera(this.player.x, this.player.y, 0.72, dt);
    } else if (this.phase === 'racing' || this.phase === 'finished') {
      if (this.phase === 'racing') this.raceTime += dt;
      if (this.goFlash > 0) this.goFlash -= dt;
      // Player.
      const ctrl = this.phase === 'racing' ? input.driveControls() : { throttle: 0, brake: 0.4, steer: 0, handbrake: false };
      stepCar(this.player, ctrl, dt, this.track);
      // AI.
      for (const car of this.cars) {
        if (car.isPlayer) continue;
        const actrl = this.phase === 'racing' ? driveAI(car, this.track, this.player.totalProgress, dt) : { throttle: 0, brake: 0.5, steer: 0, handbrake: false };
        stepCar(car, actrl, dt, this.track);
      }
      separateCars(this.cars);
      for (const car of this.cars) this.checkLap(car);
      this.updatePositions();
      // Drift feel: skid marks, smoke, style points.
      const p = this.player;
      if (p.drifting) {
        const bx = p.x - Math.cos(p.angle) * 20;
        const by = p.y - Math.sin(p.angle) * 20;
        this.renderer.addSkid(bx, by - 12, bx - p.vx * dt, by - 12 - p.vy * dt);
        this.renderer.addSkid(bx, by + 12, bx - p.vx * dt, by + 12 - p.vy * dt);
        this.renderer.addSmoke(bx, by);
        this.styleFloat += dt * 22;
        this.stylePoints = Math.floor(this.styleFloat);
      }
      if (p.offTrack && Math.abs(p.speed) > 120 && Math.random() < 0.5) {
        this.renderer.addSmoke(p.x, p.y);
      }
      this.sound.update(
        Math.abs(p.speed) / p.def.topSpeed,
        p.drifting,
        p.offTrack,
        this.phase === 'racing',
      );
      this.renderer.updateCamera(p.x + p.vx * 0.35, p.y + p.vy * 0.35, 0.72, dt);
    }
    if (this.phase === 'finished' && input.wasPressed('r')) {
      this.buildGrid();
      this.startCountdown();
    }
    this.renderer.updateEffects(dt);
    input.endFrame();
  }

  render() {
    const r = this.renderer;
    r.beginFrame();
    r.drawWorld();
    for (const car of this.cars) r.drawCar(car);
    if (this.phase === 'title') {
      r.drawTitle(this);
    } else {
      r.drawHUD(this);
      if (this.phase === 'countdown') {
        const n = RACE.countdownSeconds - Math.floor(this.countdownClock);
        r.drawCountdown(Math.max(1, n), false);
      } else if (this.goFlash > 0 && this.phase === 'racing') {
        r.drawCountdown(0, true);
      }
      if (this.phase === 'finished') r.drawResults(this);
      if (this.paused) r.drawPaused();
    }
  }

  // ---- deterministic screenshot scenes (real renders of the game) ----
  setupShot(shot) {
    if (shot === 'cover') {
      this.phase = 'title';
      this.selectedCar = 0;
      this.renderer.updateCamera(this.track.points[0].x + 400, 800, 0.5, 1);
      return;
    }
    this.buildGrid();
    if (shot === 'race') {
      // Lap 2, mid-pack through the top kink, at speed.
      this.phase = 'racing';
      this.raceTime = 74.2;
      this.bestLap = 36.4;
      this.cars.forEach((car, i) => {
        const frac = 0.34 + i * 0.012;
        const idx = Math.floor(frac * this.track.count);
        const p = this.track.pointAt(idx);
        const h = this.track.headingAt(idx);
        const lat = (i % 3 - 1) * 22;
        car.x = p.x + -Math.sin(h) * lat;
        car.y = p.y + Math.cos(h) * lat;
        car.angle = h;
        car.speed = 380 + (5 - i) * 14;
        car.vx = Math.cos(h) * car.speed;
        car.vy = Math.sin(h) * car.speed;
        car.progressIndex = idx;
        car.lap = 2;
        car.lapStartTime = 38;
        car.prevDist = this.track.dist[idx];
        car.totalProgress = this.track.length + this.track.dist[idx];
      });
      this.updatePositions();
      this.renderer.updateCamera(this.player.x, this.player.y, 0.72, 1);
    } else if (shot === 'drift') {
      // Player sideways through the left-hander, skid marks already laid down.
      this.phase = 'racing';
      this.raceTime = 52.8;
      this.bestLap = 35.9;
      const idx = Math.floor(0.62 * this.track.count);
      this.cars.forEach((car, i) => {
        const cIdx = idx - i * 26;
        const p = this.track.pointAt(cIdx);
        const h = this.track.headingAt(cIdx);
        const lat = (i % 2 === 0 ? -1 : 1) * 18;
        car.x = p.x + -Math.sin(h) * lat;
        car.y = p.y + Math.cos(h) * lat;
        car.angle = h + (car.isPlayer ? 0 : (i % 2 === 0 ? -0.12 : 0.1));
        car.speed = 300 - i * 12;
        car.vx = Math.cos(car.angle) * car.speed;
        car.vy = Math.sin(car.angle) * car.speed;
        car.progressIndex = cIdx;
        car.lap = 2;
        car.lapStartTime = 20;
        car.prevDist = this.track.dist[cIdx];
        car.totalProgress = this.track.length + this.track.dist[cIdx];
      });
      const p = this.player;
      p.drifting = true;
      p.slipAngle = 0.42;
      p.angle = this.track.headingAt(idx) + 0.35;
      for (let i = 0; i < 26; i++) {
        const t = i / 26;
        const bx = p.x - Math.cos(p.angle) * (20 + t * 150);
        const by = p.y - Math.sin(p.angle) * (20 + t * 150);
        this.renderer.addSkid(bx, by - 12, bx - 8, by - 12);
        this.renderer.addSkid(bx, by + 12, bx - 8, by + 12);
      }
      for (let i = 0; i < 10; i++) {
        this.renderer.addSmoke(p.x - Math.cos(p.angle) * (30 + i * 14), p.y - Math.sin(p.angle) * (30 + i * 14) + (i % 2 ? 12 : -12));
      }
      this.stylePoints = 486;
      this.renderer.addPopup(p.x, p.y - 40, 'DRIFT +486', '#ffd23d');
      this.updatePositions();
      this.renderer.updateCamera(p.x, p.y, 0.72, 1);
    } else if (shot === 'finish') {
      // Player takes the chequered flag: results panel over the finish line.
      this.phase = 'finished';
      this.raceTime = 112.483;
      this.bestLap = 35.912;
      this.stylePoints = 912;
      this.cars.forEach((car, i) => {
        // The player took the flag first, the field right behind.
        const ahead = car.isPlayer ? 26 : 16 - i * 9;
        const idx = Math.floor(0.01 * this.track.count) + ahead;
        const p = this.track.pointAt(idx);
        const h = this.track.headingAt(idx);
        const lat = (i % 3 - 1) * 24;
        car.x = p.x + -Math.sin(h) * lat;
        car.y = p.y + Math.cos(h) * lat;
        car.angle = h;
        car.speed = 60;
        car.vx = Math.cos(h) * 60;
        car.vy = Math.sin(h) * 60;
        car.progressIndex = idx;
        car.lap = 4;
        car.finished = true;
        car.finishTime = car.isPlayer ? 112.483 : 113.4 + i * 1.2;
        car.prevDist = this.track.dist[idx];
        car.totalProgress = 3 * this.track.length + this.track.dist[idx];
      });
      this.player.finishTime = 112.483;
      this.player.lap = 4;
      this.updatePositions();
      this.renderer.updateCamera(this.player.x, this.player.y, 0.72, 1);
    }
  }
}
