// render.js — everything the eye sees: the coast, the neon-edged circuit,
// the cars, skid marks, particles and the minimap. No game logic here.

import { COLORS, WORLD } from './config.js';
import { pointAtDistance } from './track.js';

let specklePattern = null;
function makeSpeckle(ctx) {
  if (specklePattern) return specklePattern;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.02)';
  for (let i = 0; i < 90; i++) {
    g.beginPath();
    g.arc(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 0, Math.PI * 2);
    g.fill();
  }
  specklePattern = ctx.createPattern(c, 'repeat');
  return specklePattern;
}

function trackPath(ctx, track) {
  ctx.beginPath();
  const pts = track.points;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

function drawStartLine(ctx, track) {
  const p = pointAtDistance(track, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const w = track.halfWidth * 2;
  const cols = 8;
  const rows = 2;
  const cw = w / cols;
  const ch = 9;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? COLORS.startWhite : COLORS.startBlack;
      ctx.fillRect(-w / 2 + c * cw, -ch + r * ch, cw, ch);
    }
  }
  ctx.restore();
}

function drawTrackPaint(ctx, track) {
  // Painted name on the main straight, so the circuit is named in the frame.
  const p = pointAtDistance(track, track.length * 0.12);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(245,246,250,0.16)';
  ctx.fillText('NEON COAST GP', 0, 0);
  ctx.restore();
}

export function drawWorld(ctx, view, world) {
  const { track, cars, skidMarks, particles, time } = world;
  const { width, height, camera } = view;
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  // --- the coast: deep ground, sand strip and sea down the east edge ---
  ctx.fillStyle = COLORS.grass;
  ctx.fillRect(camera.x - width / 2 / camera.zoom - 40, camera.y - height / 2 / camera.zoom - 40,
    width / camera.zoom + 80, height / camera.zoom + 80);
  const sea = ctx.createLinearGradient(2244, 0, 2600, 0);
  sea.addColorStop(0, COLORS.seaShallow);
  sea.addColorStop(1, COLORS.seaDeep);
  ctx.fillStyle = sea;
  ctx.fillRect(2244, 0, 356, WORLD.height);
  ctx.fillStyle = COLORS.sand;
  ctx.fillRect(2232, 0, 10, WORLD.height);
  // Speckle texture over the ground.
  ctx.fillStyle = makeSpeckle(ctx);
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  // --- the circuit: neon rim, asphalt, centre dashes ---
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  trackPath(ctx, track);
  ctx.strokeStyle = 'rgba(34,230,255,0.30)';
  ctx.lineWidth = track.halfWidth * 2 + 18;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = COLORS.neonCyan;
  ctx.lineWidth = track.halfWidth * 2 + 5;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = COLORS.asphalt;
  ctx.lineWidth = track.halfWidth * 2;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = 'rgba(245,246,250,0.28)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);
  drawStartLine(ctx, track);
  drawTrackPaint(ctx, track);

  // --- skid marks left by drifting cars ---
  for (const m of skidMarks) {
    ctx.strokeStyle = `rgba(10,10,14,${0.55 * m.life})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
  }

  // --- cars, player last so it sits on top ---
  const ordered = [...cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const car of ordered) drawCar(ctx, car, time);

  // --- particles: smoke, sparks, nitro flame, confetti ---
  for (const pt of particles) {
    const a = Math.max(0, pt.life / pt.maxLife);
    if (pt.type === 'smoke') {
      ctx.fillStyle = `rgba(220,225,235,${0.35 * a})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (1.6 - a * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.type === 'spark') {
      ctx.fillStyle = `rgba(255,214,64,${a})`;
      ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
    } else if (pt.type === 'flame') {
      ctx.fillStyle = `rgba(255,${Math.floor(120 + 100 * a)},40,${a})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * a + 1, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.type === 'confetti') {
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = a;
      ctx.fillRect(pt.x - 3, pt.y - 2, 6, 4);
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();

  // --- speed lines at the screen edge when the player is flat out ---
  const player = cars.find((c) => c.isPlayer);
  if (player && Math.abs(player.speed) > 380) {
    const strength = Math.min(1, (Math.abs(player.speed) - 380) / 220);
    ctx.strokeStyle = `rgba(255,255,255,${0.22 * strength})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
      const y = ((i * 97 + Math.floor(time * 3) * 13) % 720);
      const len = 40 + ((i * 53) % 70);
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(8 + len, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(width - 8, (y + 360) % 720);
      ctx.lineTo(width - 8 - len, (y + 360) % 720);
      ctx.stroke();
    }
  }
}

function drawCar(ctx, car, time) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.roundRect(-22, -10, 48, 26, 8);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#101216';
  const wheels = [[-16, -13], [12, -13], [-16, 11], [12, 11]];
  for (const [wx, wy] of wheels) ctx.fillRect(wx, wy, 10, 5);
  // Body: a long nose, a cockpit, a spoiler — a silhouette per car colour.
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.roundRect(-24, -11, 48, 22, 7);
  ctx.fill();
  ctx.fillStyle = car.accent;
  ctx.fillRect(-24, -11, 8, 22); // rear spoiler bar
  ctx.fillRect(14, -11, 4, 22); // nose stripe
  // Cockpit and windshield.
  ctx.fillStyle = 'rgba(16,20,30,0.9)';
  ctx.beginPath();
  ctx.roundRect(-4, -8, 14, 16, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(180,220,255,0.85)';
  ctx.beginPath();
  ctx.roundRect(6, -7, 5, 14, 2);
  ctx.fill();
  // Headlights.
  ctx.fillStyle = '#fff8c9';
  ctx.fillRect(22, -8, 2, 4);
  ctx.fillRect(22, 4, 2, 4);
  // Player marker: a small white ring so the eye finds your car.
  if (car.isPlayer) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 30 + Math.sin(time * 4) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawMinimap(canvas, track, cars) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(8,12,20,0.72)';
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 10);
  ctx.fill();
  const sx = w / WORLD.width;
  const sy = h / WORLD.height;
  ctx.save();
  ctx.scale(sx, sy);
  ctx.beginPath();
  const pts = track.points;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.strokeStyle = 'rgba(34,230,255,0.9)';
  ctx.lineWidth = 26;
  ctx.stroke();
  ctx.strokeStyle = COLORS.asphalt;
  ctx.lineWidth = 20;
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(car.x, car.y, car.isPlayer ? 34 : 24, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(car.x, car.y, 40, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}
