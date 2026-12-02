// main.js — bootstrap: size the canvas, build the game, run the frame loop,
// and honour ?shot=cover|race|drift|finish&seed=N for screenshot scenes.

import { Game } from './game.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const seed = parseInt(params.get('seed') || '20261202', 10) || 20261202;

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

const game = new Game(canvas, seed);
window.__game = game; // play-test hook: the browser probe reads race state

const shot = params.get('shot');
if (shot) {
  game.setupShot(shot);
  game.frozen = true; // screenshot scene: render the staged moment as-is
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!game.frozen) game.update(dt);
  game.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
