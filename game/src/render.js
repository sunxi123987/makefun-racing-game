// render.js — everything the eye sees: a pre-rendered static world layer
// (grass, asphalt, kerbs, stands, trees), the cars, skid marks, smoke,
// speed lines, the HUD and the title / countdown / results screens.

import { WORLD, TRACK, PALETTE, RACE } from './config.js';
import { mulberry32 } from './rng.js';

const TAU = Math.PI * 2;

function fmtTime(t) {
  if (!isFinite(t) || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export class Renderer {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = track;
    this.worldLayer = this.paintWorldLayer();
    this.skids = []; // {x1,y1,x2,y2,alpha}
    this.particles = []; // smoke puffs {x,y,r,alpha,life}
    this.popups = []; // floating texts {x,y,text,life,color}
    this.camX = WORLD.width / 2;
    this.camY = WORLD.height / 2;
    this.zoom = 0.5;
  }

  // ---- static world, painted once into an offscreen canvas ----
  paintWorldLayer() {
    const layer = document.createElement('canvas');
    layer.width = WORLD.width;
    layer.height = WORLD.height;
    const g = layer.getContext('2d');
    const rng = mulberry32(20261202);
    // Grass with mow stripes.
    g.fillStyle = PALETTE.grassA;
    g.fillRect(0, 0, WORLD.width, WORLD.height);
    g.fillStyle = PALETTE.grassB;
    for (let x = 0; x < WORLD.width; x += 160) {
      g.fillRect(x, 0, 80, WORLD.height);
    }
    // Scattered trees and tyre stacks outside the track.
    const pts = this.track.points;
    const onTrack = (x, y) => {
      const n = this.track.nearestIndex(x, y);
      return n.dist < TRACK.halfWidth + 90;
    };
    for (let i = 0; i < 90; i++) {
      const x = 60 + rng() * (WORLD.width - 120);
      const y = 60 + rng() * (WORLD.height - 120);
      if (onTrack(x, y)) continue;
      const r = 14 + rng() * 16;
      g.fillStyle = '#2c5c26';
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
      g.fillStyle = '#4c8a3d';
      g.beginPath();
      g.arc(x - r * 0.25, y - r * 0.25, r * 0.7, 0, TAU);
      g.fill();
    }
    // Grandstands along the start straight.
    g.fillStyle = '#5a5148';
    g.fillRect(560, 1400, 700, 46);
    g.fillStyle = '#7a6f62';
    for (let x = 580; x < 1240; x += 46) g.fillRect(x, 1408, 30, 30);
    g.fillStyle = '#3a3230';
    g.font = 'bold 26px sans-serif';
    g.fillText('EMBER CIRCUIT', 640, 1392);
    // Asphalt ribbon: wide dark stroke, then a slightly lighter inner one.
    const path = new Path2D();
    pts.forEach((p, i) => (i === 0 ? path.moveTo(p.x, p.y) : path.lineTo(p.x, p.y)));
    path.closePath();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.strokeStyle = PALETTE.asphaltEdge;
    g.lineWidth = TRACK.halfWidth * 2 + 14;
    g.stroke(path);
    g.strokeStyle = PALETTE.asphalt;
    g.lineWidth = TRACK.halfWidth * 2;
    g.stroke(path);
    // Centre dashed line.
    g.strokeStyle = 'rgba(232,232,232,0.55)';
    g.lineWidth = 4;
    g.setLineDash([26, 34]);
    g.stroke(path);
    g.setLineDash([]);
    // Red/white kerbs on the outside of the sharp corners.
    for (let i = 0; i < this.track.count; i += 2) {
      const c = Math.abs(this.track.curvature[i]);
      if (c < 0.16) continue;
      const p = pts[i];
      const h = this.track.headingAt(i);
      const nx = -Math.sin(h);
      const ny = Math.cos(h);
      const side = this.track.curvature[i] > 0 ? 1 : -1;
      const kx = p.x + nx * side * (TRACK.halfWidth - 2);
      const ky = p.y + ny * side * (TRACK.halfWidth - 2);
      g.fillStyle = Math.floor(i / 6) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      g.save();
      g.translate(kx, ky);
      g.rotate(h);
      g.fillRect(-7, -7, 14, 14);
      g.restore();
    }
    // Start / finish line: a chequered band across the track at sample 0.
    const p0 = pts[0];
    const h0 = this.track.headingAt(0);
    g.save();
    g.translate(p0.x, p0.y);
    g.rotate(h0);
    for (let r = -2; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        g.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
        g.fillRect(r * 7, -TRACK.halfWidth + c * 13, 7, 13);
      }
    }
    g.restore();
    return layer;
  }

  // ---- camera ----
  updateCamera(focusX, focusY, zoom, dt) {
    const k = Math.min(1, dt * 4);
    this.camX += (focusX - this.camX) * k;
    this.camY += (focusY - this.camY) * k;
    this.zoom += (zoom - this.zoom) * Math.min(1, dt * 2.5);
  }

  beginFrame() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.grassA; // outside the world reads as grass, not void
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.setTransform(
      this.zoom, 0, 0, this.zoom,
      w / 2 - this.camX * this.zoom,
      h / 2 - this.camY * this.zoom,
    );
  }

  drawWorld() {
    this.ctx.drawImage(this.worldLayer, 0, 0);
    // Skid marks.
    const ctx = this.ctx;
    for (const s of this.skids) {
      ctx.strokeStyle = `rgba(20,20,22,${s.alpha})`;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    // Smoke puffs.
    for (const p of this.particles) {
      ctx.fillStyle = `rgba(220,220,220,${p.alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fill();
    }
  }

  addSkid(x1, y1, x2, y2) {
    this.skids.push({ x1, y1, x2, y2, alpha: 0.55 });
    if (this.skids.length > 900) this.skids.splice(0, this.skids.length - 900);
  }

  addSmoke(x, y) {
    this.particles.push({ x, y, r: 5 + Math.random() * 6, alpha: 0.5, life: 0.7 });
    if (this.particles.length > 240) this.particles.shift();
  }

  addPopup(x, y, text, color) {
    this.popups.push({ x, y, text, color, life: 1.1 });
  }

  updateEffects(dt) {
    for (const s of this.skids) s.alpha = Math.max(0, s.alpha - dt * 0.02);
    this.skids = this.skids.filter((s) => s.alpha > 0.03);
    for (const p of this.particles) {
      p.life -= dt;
      p.r += dt * 26;
      p.alpha = Math.max(0, p.life * 0.6);
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const p of this.popups) p.life -= dt;
    this.popups = this.popups.filter((p) => p.life > 0);
  }

  // ---- cars: distinct silhouettes per car id ----
  drawCar(car) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 26, 15, car.angle, 0, TAU);
    ctx.fill();
    // The nose follows the travel direction when sliding; the body shows it.
    const bodyAngle = car.angle + car.slipAngle * 0.55;
    ctx.rotate(bodyAngle);
    // Wheels.
    ctx.fillStyle = '#141414';
    const wheelY = 15;
    ctx.fillRect(-16, -wheelY - 5, 14, 9);
    ctx.fillRect(-16, wheelY - 4, 14, 9);
    ctx.fillRect(8, -wheelY - 5, 14, 9);
    ctx.fillRect(8, wheelY - 4, 14, 9);
    // Body by silhouette.
    ctx.fillStyle = car.color;
    ctx.strokeStyle = car.dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (car.def.id === 'dusk') {
      // Long nose, tapered tail.
      ctx.moveTo(30, 0);
      ctx.lineTo(16, -13);
      ctx.lineTo(-14, -13);
      ctx.lineTo(-22, -8);
      ctx.lineTo(-22, 8);
      ctx.lineTo(-14, 13);
      ctx.lineTo(16, 13);
    } else if (car.def.id === 'terra') {
      // Wide hatchback.
      ctx.moveTo(24, -6);
      ctx.lineTo(20, -15);
      ctx.lineTo(-18, -16);
      ctx.lineTo(-24, -10);
      ctx.lineTo(-24, 10);
      ctx.lineTo(-18, 16);
      ctx.lineTo(20, 15);
      ctx.lineTo(24, 6);
    } else {
      // Balanced GT with a rear wing.
      ctx.moveTo(26, 0);
      ctx.lineTo(18, -12);
      ctx.lineTo(-12, -13);
      ctx.lineTo(-20, -9);
      ctx.lineTo(-20, 9);
      ctx.lineTo(-12, 13);
      ctx.lineTo(18, 12);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (car.def.id === 'ember') {
      ctx.fillStyle = car.dark;
      ctx.fillRect(-26, -16, 5, 32); // rear wing
    }
    // Cockpit + stripe.
    ctx.fillStyle = '#101418';
    ctx.beginPath();
    ctx.ellipse(2, 0, 9, 7, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(10, -2, 8, 4);
    ctx.restore();
    // Name tag above the car (small, never over the road for long).
    ctx.save();
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(car.name, car.x + 1, car.y - 33 + 1);
    ctx.fillStyle = '#fff';
    ctx.fillText(car.name, car.x, car.y - 33);
    ctx.restore();
    // Popups (world space).
    for (const p of this.popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y - (1.1 - p.life) * 40);
      ctx.restore();
    }
  }

  // ---- HUD (screen space) ----
  drawHUD(game) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const player = game.player;
    const kmh = Math.round(Math.abs(player.speed) * RACE.kmhPerPxPerSec);
    // Top bar.
    ctx.fillStyle = PALETTE.hudBg;
    ctx.fillRect(0, 0, w, 64);
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.fillRect(0, 64, w, 3);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#9aa0a8';
    ctx.fillText('LAP', 18, 24);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, 18, 54);
    // Speed: the biggest number on screen.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9aa0a8';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('SPEED', w / 2, 24);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(`${kmh}`, w / 2, 56);
    ctx.font = 'bold 14px sans-serif';
    ctx.fillStyle = '#9aa0a8';
    ctx.fillText('km/h', w / 2 + 62, 54);
    // Position, right side but clear of the clock.
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9aa0a8';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('POSITION', w - 200, 24);
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`${game.position} / ${game.cars.length}`, w - 200, 54);
    // Time + best lap, far right.
    ctx.fillStyle = '#9aa0a8';
    ctx.font = '15px sans-serif';
    ctx.fillText(`TIME ${fmtTime(game.raceTime)}`, w - 18, 24);
    ctx.fillText(`BEST ${fmtTime(game.bestLap)}`, w - 18, 46);
    // Style points from drifting.
    if (game.stylePoints > 0) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ff7ad9';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(`STYLE +${game.stylePoints}`, 150, 40);
    }
    if (player.drifting) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd23d';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('DRIFT!', 150, 58);
    }
    if (game.phase === 'racing' && player.lap === RACE.laps && !player.finished) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd23d';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('FINAL LAP', w / 2, 96);
    }
    // Minimap, bottom right.
    this.drawMinimap(game);
    // Speed streaks at full chat: thin lines rushing past the frame edges.
    if (Math.abs(player.speed) > 430 && game.phase === 'racing') {
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const y = ((performance.now() / 7 + i * 130) % (h + 80)) - 40;
        ctx.beginPath();
        ctx.moveTo(6, y);
        ctx.lineTo(54, y);
        ctx.stroke();
      }
    }
  }

  drawMinimap(game) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const mw = 190;
    const mh = 128;
    const mx = w - mw - 16;
    const my = h - mh - 16;
    const sx = mw / WORLD.width;
    const sy = mh / WORLD.height;
    ctx.fillStyle = 'rgba(12,14,18,0.72)';
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = '#8a8f96';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    this.track.points.forEach((p, i) => {
      const x = mx + p.x * sx;
      const y = my + p.y * sy;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of game.cars) {
      ctx.fillStyle = car.isPlayer ? '#fff' : car.color;
      ctx.beginPath();
      ctx.arc(mx + car.x * sx, my + car.y * sy, car.isPlayer ? 5 : 3.5, 0, TAU);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  drawCountdown(n, go) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.textAlign = 'center';
    if (go) {
      ctx.fillStyle = '#37c978';
      ctx.font = 'bold 92px sans-serif';
      ctx.fillText('GO!', w / 2, h / 2 - 40);
      return;
    }
    // Three lights, lighting up one per second.
    const cy = h / 2 - 60;
    for (let i = 0; i < 3; i++) {
      const lit = i < 3 - n;
      ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(w / 2 - 90 + i * 90, cy, 34, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(`${n}`, w / 2, cy + 110);
  }

  drawTitle(game) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(8,10,12,0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb02d';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('EMBER CIRCUIT', w / 2, 150);
    ctx.fillStyle = '#fff';
    ctx.font = '24px sans-serif';
    ctx.fillText('Three laps. Five rivals. Brake early or eat grass.', w / 2, 192);
    // Car picker.
    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = '#9aa0a8';
    ctx.fillText('CHOOSE YOUR CAR  —  press 1 / 2 / 3, then ENTER', w / 2, 250);
    game.carChoices.forEach((def, i) => {
      const cw = 300;
      const ch = 108;
      const x = w / 2 - ((game.carChoices.length * (cw + 20)) / 2) + i * (cw + 20);
      const y = 280;
      const sel = i === game.selectedCar;
      ctx.fillStyle = sel ? 'rgba(255,176,45,0.25)' : 'rgba(12,14,18,0.8)';
      ctx.fillRect(x, y, cw, ch);
      ctx.strokeStyle = sel ? '#ffb02d' : '#555';
      ctx.lineWidth = sel ? 3 : 1;
      ctx.strokeRect(x, y, cw, ch);
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.ellipse(x + cw / 2, y + 34, 52, 15, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(`${i + 1} · ${def.name}`, x + cw / 2, y + 68);
      ctx.fillStyle = '#c8cdd2';
      ctx.font = '13px sans-serif';
      ctx.fillText(def.blurb, x + cw / 2, y + 92);
    });
    ctx.fillStyle = '#fff';
    ctx.font = '18px sans-serif';
    ctx.fillText('↑ accelerate · ↓ brake · ← → steer · SPACE handbrake drift · P pause · M mute', w / 2, 440);
    ctx.fillStyle = '#9aa0a8';
    ctx.font = '15px sans-serif';
    ctx.fillText('Brake early for the left-hander — the corner pays you back on the straight.', w / 2, 470);
    ctx.fillStyle = '#ffb02d';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Press ENTER to race', w / 2, 530);
  }

  drawResults(game) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(8,10,12,0.62)';
    ctx.fillRect(0, 0, w, h);
    const bw = 560;
    const bh = 380;
    const bx = w / 2 - bw / 2;
    const by = h / 2 - bh / 2;
    ctx.fillStyle = '#12151a';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#ffb02d';
    ctx.lineWidth = 3;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb02d';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText('🏁  RACE COMPLETE', w / 2, by + 62);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`You finished ${game.position}${['st', 'nd', 'rd'][game.position - 1] || 'th'} of ${game.cars.length}`, w / 2, by + 116);
    ctx.font = '22px sans-serif';
    ctx.fillStyle = '#c8cdd2';
    ctx.fillText(`Total time   ${fmtTime(game.player.finishTime)}`, w / 2, by + 162);
    ctx.fillText(`Best lap   ${fmtTime(game.bestLap)}`, w / 2, by + 196);
    ctx.fillText(`Style points   ${game.stylePoints}`, w / 2, by + 230);
    // Standings.
    ctx.font = '18px sans-serif';
    ctx.textAlign = 'left';
    const order = [...game.cars].sort((a, b) => b.totalProgress - a.totalProgress);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9aa0a8';
    ctx.font = '16px sans-serif';
    ctx.fillText(order.map((c, i) => `${i + 1}. ${c.name}`).join('   '), w / 2, by + 272);
    ctx.fillStyle = '#ffb02d';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Press R to race again', w / 2, by + 330);
  }

  drawPaused() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(8,10,12,0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText('PAUSED', w / 2, h / 2);
    ctx.font = '20px sans-serif';
    ctx.fillText('Press P to resume', w / 2, h / 2 + 44);
  }
}
