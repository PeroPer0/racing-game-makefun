// track.js — the circuit: a closed Catmull-Rom spline through the control points,
// sampled into a dense polyline, plus every query the cars and AI need:
// nearest point on the centreline, point/tangent at a distance, checkpoints.

import { TRACK } from './config.js';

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

export function buildTrack() {
  const pts = TRACK.controlPoints.map(([x, y]) => ({ x, y }));
  const n = pts.length;
  const samples = [];
  const perSegment = Math.max(4, Math.floor(TRACK.samples / n));
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < perSegment; s++) {
      samples.push(catmullRom(p0, p1, p2, p3, s / perSegment));
    }
  }
  // Cumulative distance along the centreline, for lap and checkpoint maths.
  const cum = new Float64Array(samples.length + 1);
  for (let i = 1; i <= samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i % samples.length];
    cum[i] = cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const length = cum[samples.length];
  const checkpoints = [];
  for (let i = 0; i < TRACK.checkpointCount; i++) {
    checkpoints.push((length * (i + 1)) / TRACK.checkpointCount);
  }
  return { points: samples, cum, length, halfWidth: TRACK.halfWidth, checkpoints };
}

function wrapDistance(track, d) {
  const L = track.length;
  return ((d % L) + L) % L;
}

// Point and heading on the centreline at a distance along it.
export function pointAtDistance(track, d) {
  const L = track.length;
  const w = wrapDistance(track, d);
  const pts = track.points;
  // Binary search the cumulative table.
  let lo = 0;
  let hi = pts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid + 1] < w) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.min(lo, pts.length - 1);
  const a = pts[i];
  const b = pts[(i + 1) % pts.length];
  const segLen = track.cum[i + 1] - track.cum[i] || 1;
  const t = Math.max(0, Math.min(1, (w - track.cum[i]) / segLen));
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: Math.atan2(b.y - a.y, b.x - a.x),
    index: i,
  };
}

// How sharply the track turns between here and `ahead` units further on,
// in radians; positive is a left turn. The AI brakes on this.
export function turnAhead(track, d, ahead) {
  const a0 = pointAtDistance(track, d).angle;
  const a1 = pointAtDistance(track, d + ahead).angle;
  let diff = a1 - a0;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

// Nearest centreline sample to (x, y). `hint` is the caller's last index so the
// search starts nearby; a coarse global pass keeps it honest after a jump.
export function nearestOnTrack(track, x, y, hint = 0) {
  const pts = track.points;
  const n = pts.length;
  let best = hint;
  let bestD = Infinity;
  const coarse = (i) => {
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  };
  for (let i = 0; i < n; i += 8) coarse(i);
  for (let k = -10; k <= 10; k++) coarse((best + k + n) % n);
  const p = pts[best];
  const q = pts[(best + 1) % n];
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const segLen2 = dx * dx + dy * dy || 1;
  const t = Math.max(
    0,
    Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / segLen2),
  );
  const cx = p.x + dx * t;
  const cy = p.y + dy * t;
  const lateral = (x - cx) * -dy + (y - cy) * dx; // >0 means left of the line
  const segLen = Math.sqrt(segLen2);
  return {
    index: best,
    distanceAlong: track.cum[best] + t * segLen,
    lateral: lateral / (segLen || 1),
    dist: Math.hypot(x - cx, y - cy),
    angle: Math.atan2(dy, dx),
  };
}

// Where a car belongs on the starting grid: `slot` 0..4, two columns,
// just behind the start/finish line, facing along the straight.
export function gridSlot(track, slot) {
  const col = slot % 2;
  const row = Math.floor(slot / 2);
  const back = 46 + row * 58;
  const centre = pointAtDistance(track, -back);
  const side = (col === 0 ? -1 : 1) * 30;
  const nx = Math.cos(centre.angle + Math.PI / 2);
  const ny = Math.sin(centre.angle + Math.PI / 2);
  return {
    x: centre.x + nx * side,
    y: centre.y + ny * side,
    angle: centre.angle,
    distanceAlong: wrapDistance(track, -back),
  };
}
