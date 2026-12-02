// track.js — the circuit: a closed Catmull-Rom spline through the control
// points, sampled into a dense centreline, with curvature and nearest-point
// lookups the cars, the AI and the lap counter all share.

import { TRACK_CONTROL_POINTS, TRACK } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export class Track {
  constructor() {
    const pts = TRACK_CONTROL_POINTS;
    const n = pts.length;
    const per = TRACK.samplesPerSegment;
    this.points = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let s = 0; s < per; s++) {
        this.points.push(catmullRom(p0, p1, p2, p3, s / per));
      }
    }
    this.count = this.points.length;
    // Cumulative distance along the centreline, and curvature per sample.
    this.dist = new Array(this.count + 1).fill(0);
    for (let i = 0; i < this.count; i++) {
      const a = this.points[i];
      const b = this.points[(i + 1) % this.count];
      this.dist[i + 1] = this.dist[i] + Math.hypot(b.x - a.x, b.y - a.y);
    }
    this.length = this.dist[this.count];
    this.curvature = new Array(this.count).fill(0);
    for (let i = 0; i < this.count; i++) {
      const a = this.points[(i - 6 + this.count) % this.count];
      const b = this.points[i];
      const c = this.points[(i + 6) % this.count];
      const headingIn = Math.atan2(b.y - a.y, b.x - a.x);
      const headingOut = Math.atan2(c.y - b.y, c.x - b.x);
      let d = headingOut - headingIn;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      this.curvature[i] = d;
    }
  }

  pointAt(index) {
    return this.points[((index % this.count) + this.count) % this.count];
  }

  // Heading of the centreline at a sample, in radians.
  headingAt(index) {
    const a = this.pointAt(index - 2);
    const b = this.pointAt(index + 2);
    return Math.atan2(b.y - a.y, b.x - a.x);
  }

  // Sharpest |curvature| in the next `ahead` samples: the AI brakes for it,
  // and the player is rewarded for braking early into it.
  maxCurvatureAhead(index, ahead) {
    let m = 0;
    for (let i = 0; i < ahead; i++) {
      const c = Math.abs(this.curvature[((index + i) % this.count + this.count) % this.count]);
      if (c > m) m = c;
    }
    return m;
  }

  // Nearest centreline sample to (x, y). The track folds back near itself
  // (the S-curve, the hairpin), so a blind scan can snap to the wrong
  // branch and fake a lap or a position. Search a window around the car's
  // last known sample instead — a car moves a few samples a frame — and
  // only fall back to a full scan when the window finds nothing close
  // (right after a teleport, such as the grid or a screenshot scene).
  nearestIndex(x, y, hint = -1) {
    const search = (from, to) => {
      let best = -1;
      let bestD = Infinity;
      for (let i = from; i <= to; i++) {
        const idx = ((i % this.count) + this.count) % this.count;
        const p = this.points[idx];
        const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
        if (d < bestD) {
          bestD = d;
          best = idx;
        }
      }
      return { index: best, dist: Math.sqrt(bestD) };
    };
    if (hint >= 0) {
      const near = search(hint - 16, hint + 16);
      if (near.dist < 200) return near;
    }
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < this.count; i += 4) {
      const p = this.points[i];
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    for (let i = -4; i <= 4; i++) {
      const idx = ((best + i) % this.count + this.count) % this.count;
      const p = this.points[idx];
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestD) {
        bestD = d;
        best = idx;
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  // Signed lateral offset from the centreline: + is left of travel.
  lateralOffset(x, y, index) {
    const p = this.pointAt(index);
    const h = this.headingAt(index);
    const dx = x - p.x;
    const dy = y - p.y;
    return -dx * Math.sin(h) + dy * Math.cos(h);
  }
}
