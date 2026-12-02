// shots.js — deterministic screenshot mode (?shot=start|corner|battle|finish).
// Each shot parks the cars in a real race state by running the same physics
// the game uses, then the frame freezes so the screenshot is stable.
// Nothing here is a mock: the cars, skid marks and HUD are the live game.

import { RACE } from './config.js';
import { pointAtDistance, turnAhead } from './track.js';
import { aiDrive } from './ai.js';

const DT = 1 / 60;

function placeCarOnTrack(car, track, distanceAlong, lateral, speed, lap) {
  const p = pointAtDistance(track, distanceAlong);
  const nx = Math.cos(p.angle + Math.PI / 2);
  const ny = Math.sin(p.angle + Math.PI / 2);
  car.placeAt(p.x + nx * lateral, p.y + ny * lateral, p.angle, distanceAlong);
  car.speed = speed;
  car.progress = (lap - 1) * track.length + distanceAlong;
  car.prevAlong = distanceAlong;
  car.lap = lap;
  car.nextCheckpoint = track.checkpoints.length; // checkpoints already cleared
}

function stepWorld(race, track, playerInput) {
  for (const car of race.cars) {
    const ctl = car.isPlayer
      ? playerInput
      : aiDrive(car, track, race.difficulty, race.player.progress);
    car.update(DT, ctl, track);
    if (car.drifting && Math.abs(car.speed) > 150) {
      const bx = car.x - Math.cos(car.angle) * 18;
      const by = car.y - Math.sin(car.angle) * 18;
      const px = Math.cos(car.angle + Math.PI / 2);
      const py = Math.sin(car.angle + Math.PI / 2);
      for (const side of [-9, 9]) {
        race.skidMarks.push({
          x1: bx + px * side,
          y1: by + py * side,
          x2: bx + px * side - car.slideX * 0.03,
          y2: by + py * side - car.slideY * 0.03,
          life: 1,
        });
      }
      race.particles.push({
        type: 'smoke',
        x: car.x - Math.cos(car.angle) * 20,
        y: car.y - Math.sin(car.angle) * 20,
        vx: (Math.random() - 0.5) * 30,
        vy: (Math.random() - 0.5) * 30,
        life: 0.7,
        maxLife: 0.7,
        size: 9,
      });
    }
  }
  for (const pt of race.particles) {
    pt.x += pt.vx * DT;
    pt.y += pt.vy * DT;
    pt.life -= DT;
  }
  race.particles = race.particles.filter((p) => p.life > 0);
}

function focusCamera(race, zoom) {
  const p = race.player;
  race.camera.x = p.x + Math.cos(p.angle) * 120;
  race.camera.y = p.y + Math.sin(p.angle) * 120;
  race.camera.zoom = zoom;
}

// Steer a car toward a point ahead on the racing line, like a driver would.
function followLine(car, track, ahead, lateral) {
  const p = pointAtDistance(track, car.distanceAlong + ahead);
  const nx = Math.cos(p.angle + Math.PI / 2);
  const ny = Math.sin(p.angle + Math.PI / 2);
  const tx = p.x + nx * lateral;
  const ty = p.y + ny * lateral;
  let diff = Math.atan2(ty - car.y, tx - car.x) - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.max(-1, Math.min(1, diff * 2.2));
}

function showBanner(race, text) {
  const msg = document.getElementById('hud-msg');
  msg.textContent = text;
  msg.classList.remove('hidden');
  race.banner = text;
  race.bannerT = 999;
}

export function applyShot(race, name, { track }) {
  const L = track.length;
  const player = race.player;
  const ais = race.cars.filter((c) => !c.isPlayer);

  if (name === 'start') {
    // The grid at GO: five cars abreast on the line, whole circuit behind them.
    race.state = 'racing';
    race.raceTime = 0;
    race.lapStart = 0;
    showBanner(race, 'GO!');
    // Frame the grid: camera on the start straight, cars large in frame.
    race.camera.x = 1420;
    race.camera.y = 1300;
    race.camera.zoom = 0.95;
    return;
  }

  if (name === 'corner') {
    // A fast right-hander on lap 2: find the first sweeping corner, drift in.
    let d = L * 0.2;
    for (let scan = L * 0.1; scan < L * 0.6; scan += 20) {
      const t = turnAhead(track, scan, 260);
      if (t > 0.3 && t < 0.65) {
        d = scan;
        break;
      }
    }
    placeCarOnTrack(player, track, d, 22, 470, 2); // inside line of a left-hander
    placeCarOnTrack(ais[0], track, d + 260, 20, 450, 2); // one rival ahead: P2
    placeCarOnTrack(ais[1], track, d - 120, -20, 430, 2);
    placeCarOnTrack(ais[2], track, d - 320, 10, 420, 2);
    placeCarOnTrack(ais[3], track, d - 520, -10, 410, 2);
    race.state = 'racing';
    race.raceTime = 47.3;
    race.lapStart = 31.2;
    race.bestLap = 15.8;
    // A short drift on the inside line: handbrake briefly, then hold the line.
    for (let i = 0; i < 42; i++) {
      stepWorld(race, track, {
        throttle: 1,
        brake: 0,
        steer: followLine(player, track, 150, 22),
        handbrake: i < 14,
        nitro: false,
      });
    }
    showBanner(race, '');
    document.getElementById('hud-msg').classList.add('hidden');
    focusCamera(race, 0.9);
    return;
  }

  if (name === 'battle') {
    // Side by side down the main straight on lap 2, fighting for P1.
    const d = L * 0.02;
    placeCarOnTrack(player, track, d, -26, 520, 2);
    placeCarOnTrack(ais[0], track, d + 150, 26, 525, 2); // Nova just ahead: P2
    placeCarOnTrack(ais[1], track, d - 260, -24, 500, 2);
    placeCarOnTrack(ais[2], track, d - 480, 16, 495, 2);
    placeCarOnTrack(ais[3], track, d - 700, -12, 490, 2);
    race.state = 'racing';
    race.raceTime = 52.6;
    race.lapStart = 36.9;
    race.bestLap = 15.8;
    for (let i = 0; i < 15; i++) {
      stepWorld(race, track, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: i > 10 });
    }
    showBanner(race, '');
    document.getElementById('hud-msg').classList.add('hidden');
    focusCamera(race, 0.9);
    return;
  }

  if (name === 'finish') {
    // Across the chequered line on lap 3, P1, confetti in the air.
    const d = L - 25;
    placeCarOnTrack(player, track, d, 0, 545, 3);
    placeCarOnTrack(ais[0], track, d - 420, 18, 500, 3);
    placeCarOnTrack(ais[1], track, d - 900, -20, 495, 3);
    placeCarOnTrack(ais[2], track, d - 1400, 12, 490, 3);
    placeCarOnTrack(ais[3], track, d - 1900, -14, 485, 3);
    race.state = 'racing';
    race.raceTime = 49.1;
    race.lapStart = 33.4;
    race.bestLap = 15.4;
    // Drive the last metres onto the line, steering with the track.
    for (let i = 0; i < 6; i++) {
      stepWorld(race, track, {
        throttle: 1,
        brake: 0,
        steer: followLine(player, track, 150, 0),
        handbrake: false,
        nitro: false,
      });
    }
    // Crossed the line: finish the race for the shot, without the results panel.
    player.lap = RACE.laps + 1;
    player.progress = RACE.laps * L + 12;
    race.state = 'finished';
    race.raceTime = 49.42;
    showBanner(race, '🏆 YOU WIN — P1!');
    const colors = ['#ffd21f', '#22e6ff', '#ff2ea6', '#2ee66b', '#ff3b5c'];
    for (let i = 0; i < 90; i++) {
      race.particles.push({
        type: 'confetti',
        x: player.x + (Math.random() - 0.5) * 500,
        y: player.y + (Math.random() - 0.5) * 300,
        vx: (Math.random() - 0.5) * 60,
        vy: 40 + Math.random() * 80,
        life: 2.5,
        maxLife: 2.5,
        size: 5,
        color: colors[i % colors.length],
      });
    }
    focusCamera(race, 0.85);
    return;
  }

  // Unknown shot name: fall back to the start.
  race.state = 'racing';
  showBanner(race, 'GO!');
  focusCamera(race, 0.55);
}
