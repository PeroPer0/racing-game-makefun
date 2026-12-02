// ai.js — the AI drivers: chase a point ahead on the racing line, brake for
// corners they can see coming, and rubber-band gently so the field stays close.

import { pointAtDistance, turnAhead } from './track.js';

const DIFFICULTY = {
  rookie: { speed: 0.88, brake: 1.25 },
  pro: { speed: 0.96, brake: 1.0 },
  ace: { speed: 1.03, brake: 0.85 },
};

export function difficultySettings(name) {
  return DIFFICULTY[name] || DIFFICULTY.pro;
}

// Returns the same input shape RaceCar.update takes.
export function aiDrive(car, track, difficulty, playerProgress) {
  const d = difficultySettings(difficulty);
  const speed = Math.abs(car.speed);
  const lookahead = 130 + speed * 0.42;
  const target = pointAtDistance(track, car.distanceAlong + lookahead);
  // Each driver holds their own line across the track width.
  const nx = Math.cos(target.angle + Math.PI / 2);
  const ny = Math.sin(target.angle + Math.PI / 2);
  const tx = target.x + nx * car.laneOffset;
  const ty = target.y + ny * car.laneOffset;

  let steerAngle = Math.atan2(ty - car.y, tx - car.x) - car.angle;
  while (steerAngle > Math.PI) steerAngle -= Math.PI * 2;
  while (steerAngle < -Math.PI) steerAngle += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, steerAngle * 2.2));

  // Brake when the corner ahead is sharper than the speed allows.
  const turn = turnAhead(track, car.distanceAlong, 260);
  const sharpness = Math.abs(turn);
  const cornerSpeed = 620 - sharpness * 1500;
  const wantSpeed = Math.min(car.topSpeed * car.skill * d.speed, Math.max(150, cornerSpeed));
  // Gentle rubber-banding: a driver far behind the player gains a little,
  // one far ahead gives a little back, so the race never spreads out.
  const gap = playerProgress - car.progress;
  const band = Math.max(-0.04, Math.min(0.05, gap / 9000));
  const targetSpeed = wantSpeed * (1 + band);

  let throttle = 0;
  let brake = 0;
  if (speed < targetSpeed) throttle = 1;
  else if (speed > targetSpeed + 40) brake = Math.min(1, d.brake);
  // Hard brake for a hairpin the driver is about to enter too fast.
  if (sharpness > 0.55 && speed > 300) {
    throttle = 0;
    brake = 1;
  }
  return { throttle, brake, steer, handbrake: false, nitro: false };
}

// Give each AI its own lane offset and skill multiplier from its driver card.
export function tuneAiCar(car, driver) {
  car.skill = driver.topSpeed;
  car.laneOffset = driver.offset;
  car.topSpeed = car.topSpeed * driver.topSpeed;
  car.accel = car.accel * driver.accel;
}
