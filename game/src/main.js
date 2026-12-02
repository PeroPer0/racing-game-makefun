// main.js — the race itself: menu, countdown, racing, pause, results.
// Owns the cars, the lap/checkpoint rules, the HUD, the camera, particles
// and skid marks, and the screenshot mode (?shot=...) used for the entry's
// screenshots. No network, no files: everything runs from this folder.

import { PLAYER_CARS, AI_DRIVERS, RACE, WORLD } from './config.js';
import { buildTrack, gridSlot, pointAtDistance } from './track.js';
import { RaceCar } from './car.js';
import { aiDrive, tuneAiCar } from './ai.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import { drawWorld, drawMinimap } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const hud = {
  lap: $('hud-lap'),
  pos: $('hud-pos'),
  speed: $('hud-speed'),
  nitro: $('hud-nitro-fill'),
  time: $('hud-time'),
  best: $('hud-best'),
  msg: $('hud-msg'),
  minimap: $('minimap'),
  menu: $('menu'),
  results: $('results'),
  pause: $('pause'),
};

const input = new Input();
const sound = new SoundEngine();
const track = buildTrack();

export const race = {
  state: 'menu', // menu | countdown | racing | paused | finished
  cars: [],
  player: null,
  difficulty: 'pro',
  carChoice: PLAYER_CARS[0],
  raceTime: 0,
  countdownT: 0,
  lastCount: 4,
  lapStart: 0,
  bestLap: 0,
  banner: '',
  bannerT: 0,
  frozen: false,
  camera: { x: WORLD.width / 2, y: WORLD.height / 2, zoom: 0.42 },
  particles: [],
  skidMarks: [],
  results: [],
};

function formatTime(t) {
  if (!t || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t * 1000) % 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function buildRace() {
  const cars = [];
  const playerDef = race.carChoice;
  const player = new RaceCar({
    name: 'You',
    color: playerDef.color,
    accent: playerDef.accent,
    topSpeed: playerDef.topSpeed,
    accel: playerDef.accel,
    grip: playerDef.grip,
    isPlayer: true,
  });
  cars.push(player);
  AI_DRIVERS.forEach((d) => {
    const ai = new RaceCar({
      name: d.name,
      color: d.color,
      accent: '#ffffff',
      topSpeed: 500,
      accel: 420,
      grip: 1,
    });
    tuneAiCar(ai, d);
    cars.push(ai);
  });
  // Grid: player at the back of the five so the race is a fight forward.
  const order = [cars[1], cars[2], cars[3], cars[4], cars[0]];
  order.forEach((car, slot) => {
    const g = gridSlot(track, slot);
    car.placeAt(g.x, g.y, g.angle, g.distanceAlong);
    car.nextCheckpoint = 0;
    car.lap = 1;
    // The grid sits just behind the line, so continuous progress starts
    // negative: crossing the line at the start is lap 1 beginning, not ending.
    car.progress = g.distanceAlong - track.length;
    car.crossedStartLine = false;
  });
  race.cars = cars;
  race.player = player;
  race.raceTime = 0;
  race.lapStart = 0;
  race.bestLap = 0;
  race.particles = [];
  race.skidMarks = [];
  race.results = [];
  race.banner = '';
  race.bannerT = 0;
  race.frozen = false;
  const start = pointAtDistance(track, 0);
  race.camera.x = start.x;
  race.camera.y = start.y;
  race.camera.zoom = 0.9;
}

function startCountdown() {
  buildRace();
  race.state = 'countdown';
  race.countdownT = RACE.countdownMs / 1000;
  race.lastCount = 4;
  hud.menu.classList.add('hidden');
  hud.results.classList.add('hidden');
  hud.msg.classList.remove('hidden');
  sound.ensure();
}

function finishRace() {
  race.state = 'finished';
  race.player.finished = true;
  race.player.finishTime = race.raceTime;
  const ranked = [...race.cars].sort((a, b) => b.progress - a.progress);
  race.results = ranked.map((c, i) => ({
    pos: i + 1,
    name: c.name,
    color: c.color,
    time: c.isPlayer ? race.raceTime : null,
    gap: c.isPlayer ? '' : `+${((ranked[0].progress - c.progress) / 100).toFixed(1)}m`,
  }));
  const myPos = ranked.indexOf(race.player) + 1;
  race.banner = myPos === 1 ? '🏆 YOU WIN — P1!' : `FINISH — P${myPos}/5`;
  race.bannerT = 3;
  hud.msg.textContent = race.banner;
  hud.msg.classList.remove('hidden');
  sound.finishFanfare();
  spawnConfetti();
  showResults();
}

function showResults() {
  const rows = race.results
    .map(
      (r) =>
        `<div class="result-row${r.name === 'You' ? ' me' : ''}"><span class="result-pos">P${r.pos}</span>` +
        `<span class="result-dot" style="background:${r.color}"></span><span>${r.name}</span>` +
        `<span class="result-time">${r.time ? formatTime(r.time) : r.gap}</span></div>`,
    )
    .join('');
  $('results-body').innerHTML =
    rows +
    `<div class="result-meta">Total ${formatTime(race.raceTime)} · Best lap ${formatTime(race.bestLap)}</div>`;
  hud.results.classList.remove('hidden');
}

function spawnConfetti() {
  const p = race.player;
  const colors = ['#ffd21f', '#22e6ff', '#ff2ea6', '#2ee66b', '#ff3b5c'];
  for (let i = 0; i < 90; i++) {
    race.particles.push({
      type: 'confetti',
      x: p.x + (Math.random() - 0.5) * 500,
      y: p.y + (Math.random() - 0.5) * 300,
      vx: (Math.random() - 0.5) * 60,
      vy: 40 + Math.random() * 80,
      life: 2.5,
      maxLife: 2.5,
      size: 5,
      color: colors[i % colors.length],
    });
  }
}

function addSkidMark(car) {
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
  if (race.skidMarks.length > 500) race.skidMarks.splice(0, race.skidMarks.length - 500);
}

function stepRace(dt) {
  const player = race.player;
  const drive = input.driveInput();
  for (const car of race.cars) {
    const ctl = car.isPlayer ? drive : aiDrive(car, track, race.difficulty, player.progress);
    const prevAlong = car.distanceAlong;
    car.update(dt, ctl, track);
    // Lap rules: pass the 7 checkpoint gates in order (each needs the car
    // physically near the gate, so cutting the infield cannot bank a lap),
    // then cross the start/finish line. A line crossing without all gates
    // counts for nothing and resets the gates.
    const L = track.length;
    if (car.nextCheckpoint < 7) {
      const gate = pointAtDistance(track, track.checkpoints[car.nextCheckpoint]);
      if (Math.hypot(car.x - gate.x, car.y - gate.y) < 110) car.nextCheckpoint++;
    }
    if (prevAlong > L * 0.75 && car.distanceAlong < L * 0.25) {
      if (car.nextCheckpoint >= 7) {
        car.lap++;
        if (car.isPlayer && car.crossedStartLine) {
          const lapTime = race.raceTime - race.lapStart;
          race.lapStart = race.raceTime;
          if (lapTime > 1 && (race.bestLap === 0 || lapTime < race.bestLap)) race.bestLap = lapTime;
        }
      }
      car.nextCheckpoint = 0;
      if (car.isPlayer && !car.crossedStartLine) {
        car.crossedStartLine = true;
        race.lapStart = race.raceTime;
      }
    }
    // Effects: smoke and marks while drifting, sparks on the wall.
    if (car.drifting && Math.abs(car.speed) > 150) {
      addSkidMark(car);
      if (Math.random() < 0.6) {
        race.particles.push({
          type: 'smoke',
          x: car.x - Math.cos(car.angle) * 20 + (Math.random() - 0.5) * 10,
          y: car.y - Math.sin(car.angle) * 20 + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 30,
          vy: (Math.random() - 0.5) * 30,
          life: 0.7,
          maxLife: 0.7,
          size: 9,
        });
      }
    }
    if (car.spark) {
      for (let i = 0; i < 6; i++) {
        race.particles.push({
          type: 'spark',
          x: car.x + (Math.random() - 0.5) * 30,
          y: car.y + (Math.random() - 0.5) * 30,
          vx: (Math.random() - 0.5) * 200,
          vy: (Math.random() - 0.5) * 200,
          life: 0.35,
          maxLife: 0.35,
          size: 3,
        });
      }
    }
    if (car.nitroOn) {
      race.particles.push({
        type: 'flame',
        x: car.x - Math.cos(car.angle) * 26,
        y: car.y - Math.sin(car.angle) * 26,
        vx: -Math.cos(car.angle) * 120,
        vy: -Math.sin(car.angle) * 120,
        life: 0.25,
        maxLife: 0.25,
        size: 7,
      });
    }
  }
  // Particles and skid marks age out.
  for (const pt of race.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
  }
  race.particles = race.particles.filter((p) => p.life > 0);
  for (const m of race.skidMarks) m.life -= dt * 0.12;
  race.skidMarks = race.skidMarks.filter((m) => m.life > 0);

  // The player finishing ends the race.
  if (player.lap > RACE.laps && race.state === 'racing') finishRace();
}

function updateCamera(dt) {
  const p = race.player;
  if (!p) return;
  const look = 0.28;
  const tx = p.x + Math.cos(p.angle) * Math.abs(p.speed) * look;
  const ty = p.y + Math.sin(p.angle) * Math.abs(p.speed) * look;
  const k = Math.min(1, dt * 4);
  race.camera.x += (tx - race.camera.x) * k;
  race.camera.y += (ty - race.camera.y) * k;
}

function updateHud() {
  const p = race.player;
  if (!p) return;
  const ranked = [...race.cars].sort((a, b) => b.progress - a.progress);
  const pos = ranked.indexOf(p) + 1;
  hud.lap.textContent = `LAP ${Math.min(p.lap, RACE.laps)}/${RACE.laps}`;
  hud.pos.textContent = `P${pos}/5`;
  hud.pos.style.color = pos === 1 ? '#ffd21f' : '#f5f6fa';
  hud.speed.textContent = Math.round(Math.abs(p.speed) * 0.55);
  hud.nitro.style.width = `${Math.round(p.nitro)}%`;
  hud.nitro.style.background = p.nitroOn ? '#ff7a1a' : '#22e6ff';
  hud.time.textContent = formatTime(race.raceTime - race.lapStart);
  hud.best.textContent = formatTime(race.bestLap);
  drawMinimap(hud.minimap, track, race.cars);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;

  if (input.readPressed('mute')) {
    const muted = sound.toggleMute();
    $('mute-btn').textContent = muted ? '🔇 Muted' : '🔊 Sound';
  }
  if (input.readPressed('restart') && race.state !== 'menu') startCountdown();
  if (input.readPressed('pause') && (race.state === 'racing' || race.state === 'paused')) {
    race.state = race.state === 'racing' ? 'paused' : 'racing';
    hud.pause.classList.toggle('hidden', race.state !== 'paused');
  }

  if (race.state === 'countdown' && !race.frozen) {
    race.countdownT -= dt;
    const count = Math.ceil(race.countdownT);
    if (count !== race.lastCount && count > 0) {
      race.lastCount = count;
      hud.msg.textContent = String(count);
      sound.countdownTick(false);
    }
    if (race.countdownT <= 0) {
      race.state = 'racing';
      race.raceTime = 0;
      race.lapStart = 0;
      race.banner = 'GO!';
      race.bannerT = 0.8;
      hud.msg.textContent = 'GO!';
      sound.countdownTick(true);
    }
  }
  if (race.state === 'racing' && !race.frozen) {
    race.raceTime += dt;
    stepRace(dt);
  }
  if ((race.state === 'racing' || race.state === 'countdown' || race.state === 'finished') && !race.frozen) {
    updateCamera(dt);
    updateHud();
  }
  if (race.bannerT > 0) {
    race.bannerT -= dt;
    if (race.bannerT <= 0 && race.state === 'racing') hud.msg.classList.add('hidden');
  }
  sound.setEngine(race.player ? Math.abs(race.player.speed) / 600 : 0, race.state === 'racing');
  sound.setSkid(!!(race.player && race.player.drifting && race.state === 'racing'));

  const time = now / 1000;
  drawWorld(ctx, { width: canvas.width, height: canvas.height, camera: race.camera }, {
    track,
    cars: race.cars,
    skidMarks: race.skidMarks,
    particles: race.particles,
    time,
  });
}

// ---- menu wiring ----
function buildMenu() {
  const carRow = $('car-row');
  carRow.innerHTML = '';
  PLAYER_CARS.forEach((c, i) => {
    const el = document.createElement('button');
    el.className = 'car-card' + (i === 0 ? ' selected' : '');
    el.innerHTML =
      `<span class="car-swatch" style="background:${c.color}"></span>` +
      `<span class="car-name">${c.name}</span>` +
      `<span class="car-tag">${c.tag}</span>` +
      `<span class="car-stats">${c.desc}</span>`;
    el.addEventListener('click', () => {
      race.carChoice = c;
      carRow.querySelectorAll('.car-card').forEach((n) => n.classList.remove('selected'));
      el.classList.add('selected');
      sound.ensure();
    });
    carRow.appendChild(el);
  });
  document.querySelectorAll('[data-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      race.difficulty = btn.dataset.diff;
      document.querySelectorAll('[data-diff]').forEach((n) => n.classList.remove('selected'));
      btn.classList.add('selected');
    });
  });
  $('start-btn').addEventListener('click', startCountdown);
  $('again-btn').addEventListener('click', startCountdown);
  $('menu-btn').addEventListener('click', () => {
    race.state = 'menu';
    hud.results.classList.add('hidden');
    hud.menu.classList.remove('hidden');
    race.camera.x = WORLD.width / 2;
    race.camera.y = WORLD.height / 2;
    race.camera.zoom = 0.42;
  });
  $('mute-btn').addEventListener('click', () => {
    sound.ensure();
    const muted = sound.toggleMute();
    $('mute-btn').textContent = muted ? '🔇 Muted' : '🔊 Sound';
  });
  $('resume-btn').addEventListener('click', () => {
    race.state = 'racing';
    hud.pause.classList.add('hidden');
  });
}

// ---- boot ----
buildMenu();
buildRace(); // park the cars on the grid behind the menu
race.state = 'menu';
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  // Deterministic screenshot mode: no menu, no countdown, frozen frame.
  hud.menu.classList.add('hidden');
  applyShot(race, shot, { track });
  race.frozen = true;
  hud.msg.classList.remove('hidden');
  updateHud();
}
requestAnimationFrame(frame);
