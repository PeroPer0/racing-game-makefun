// car.js — one race car: arcade physics with drift and nitro.
// The car keeps a forward speed along its heading; lateral velocity is the
// drift. Steering, grip and the wall/off-track rules all live here.

import { PHYSICS } from './config.js';
import { nearestOnTrack } from './track.js';

export class RaceCar {
  constructor(opts) {
    this.name = opts.name;
    this.color = opts.color;
    this.accent = opts.accent || '#ffffff';
    this.topSpeed = opts.topSpeed;
    this.accel = opts.accel;
    this.grip = opts.grip || 1;
    this.isPlayer = !!opts.isPlayer;
    this.laneOffset = 0; // AI racing-line offset; the player steers instead
    this.skill = 1; // AI top-speed factor; 1 for the player
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.speed = 0; // forward speed along the heading
    this.slideX = 0; // lateral drift velocity, world space
    this.slideY = 0;
    this.nitro = 60; // 0..100
    this.nitroOn = false;
    this.drifting = false;
    this.offTrack = false;
    this.spark = false; // hit the wall this frame
    this.nearestIndex = 0;
    this.distanceAlong = 0;
    this.lateral = 0;
    this.progress = 0; // continuous distance travelled along the track
    this.prevAlong = 0;
    this.lap = 1;
    this.finished = false;
    this.finishTime = 0;
  }

  placeAt(x, y, angle, distanceAlong) {
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.speed = 0;
    this.slideX = 0;
    this.slideY = 0;
    this.distanceAlong = distanceAlong;
    this.prevAlong = distanceAlong;
    this.progress = distanceAlong;
    this.lap = 1;
    this.finished = false;
  }

  // input: { throttle: 0..1, brake: 0..1, steer: -1..1, handbrake, nitro }
  update(dt, input, track) {
    const P = PHYSICS;
    const prevSpeed = this.speed;

    // --- longitudinal ---
    let top = this.topSpeed;
    this.nitroOn = false;
    if (input.nitro && this.nitro > 0 && this.speed > 60) {
      this.nitroOn = true;
      top += P.nitroBoost;
      this.speed += P.nitroAccel * dt;
      this.nitro = Math.max(0, this.nitro - P.nitroDrain * dt);
    }
    if (input.throttle > 0) this.speed += this.accel * input.throttle * dt;
    if (input.brake > 0) {
      this.speed -= (this.speed > 20 ? P.brake : P.accel * 0.9) * input.brake * dt;
      if (this.speed < -P.reverseTop) this.speed = -P.reverseTop;
    }
    // Rolling drag, stronger when coasting.
    this.speed -= this.speed * (input.throttle > 0 ? 0.12 : 0.45) * dt;
    if (this.speed > top) this.speed = Math.max(top, this.speed - 500 * dt);
    if (Math.abs(this.speed) < 4 && input.throttle === 0 && input.brake === 0) this.speed = 0;

    // --- steering: authority fades with speed, drift adds yaw ---
    const speedFactor = 1 - (1 - P.steerAtSpeed) * Math.min(1, Math.abs(this.speed) / this.topSpeed);
    const steerAuthority = P.steerRate * speedFactor * this.grip;
    const dir = this.speed >= 0 ? 1 : -1;
    this.drifting = !!input.handbrake && Math.abs(this.speed) > 120;
    const yawGain = this.drifting ? 1.55 : 1;
    this.angle += input.steer * steerAuthority * yawGain * dir * dt;

    // --- velocity: heading plus a lateral slide that grip bleeds away ---
    const gripNow = (this.drifting ? P.driftGrip : P.normalGrip) * this.grip;
    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    let vx = fx * this.speed + this.slideX;
    let vy = fy * this.speed + this.slideY;
    // Split velocity into forward/lateral relative to the heading, then bleed lateral.
    const fwd = vx * fx + vy * fy;
    let lx = vx - fx * fwd;
    let ly = vy - fy * fwd;
    const keep = Math.max(0, 1 - gripNow * 8 * dt);
    lx *= keep;
    ly *= keep;
    vx = fx * fwd + lx;
    vy = fy * fwd + ly;
    this.slideX = lx;
    this.slideY = ly;
    this.x += vx * dt;
    this.y += vy * dt;

    // Drift builds nitro; the slide itself is what the player feels.
    if (this.drifting && Math.abs(this.speed) > 150) {
      this.nitro = Math.min(100, this.nitro + P.driftNitroGain * dt);
    }

    // --- track: off-track drag, wall clamp, progress ---
    const near = nearestOnTrack(track, this.x, this.y, this.nearestIndex);
    this.nearestIndex = near.index;
    this.distanceAlong = near.distanceAlong;
    this.lateral = near.lateral;
    this.offTrack = near.dist > track.halfWidth;
    this.spark = false;
    if (this.offTrack) {
      this.speed -= this.speed * P.offTrackDrag * dt;
      if (this.speed > P.offTrackTop) this.speed = P.offTrackTop;
    }
    if (near.dist > track.halfWidth + 24) {
      // Push the car back onto the asphalt and bleed speed, with sparks.
      const push = near.dist - track.halfWidth - 8;
      const nx = -Math.sin(near.angle);
      const ny = Math.cos(near.angle);
      const side = this.lateral >= 0 ? 1 : -1;
      this.x -= nx * side * push;
      this.y -= ny * side * push;
      this.speed *= P.wallBounce;
      this.slideX *= 0.4;
      this.slideY *= 0.4;
      this.spark = true;
    }
    // Continuous progress along the track, clamped so a jump in the nearest
    // sample (a cut corner, a teleport) can never bank a whole lap.
    let delta = this.distanceAlong - this.prevAlong;
    const L = track.length;
    if (delta < -L / 2) delta += L;
    if (delta > L / 2) delta -= L;
    const maxStep = Math.abs(prevSpeed) * dt + 60;
    delta = Math.max(-maxStep, Math.min(maxStep, delta));
    this.progress += delta;
    this.prevAlong = this.distanceAlong;
  }
}
