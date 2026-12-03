// The race: car physics, three rivals on the racing line, lap counting and timing.
// A car only gains progress by driving the loop (the track lookup is windowed, so cutting
// across the infield stalls its progress instead of rewarding it).

import { CAR, PLAYER, RACE_LAPS, RIVALS, STEP, TRACK } from './config.js';
import {
  distanceFromStart,
  nearestOnTrack,
  startIndex,
  trackCurve,
  trackHeading,
  trackLength,
  trackPoint,
} from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;

const HALF_WIDTH = TRACK.width / 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Where a car sits on the grid: `back` samples behind the line, `side` px across the track. */
function gridPose(back, side) {
  const i = startIndex() - back;
  const p = trackPoint(i);
  const h = trackHeading(i);
  const nx = -Math.sin(h);
  const ny = Math.cos(h);
  return { x: p[0] + nx * side, y: p[1] + ny * side, angle: h };
}

/** The line-following driver: steer at a lookahead point, lift for corners. Used by the
 * rivals, and by the screenshot autopilot for the player's car. */
function driveLine(car, topSpeed) {
  const look = 18 + Math.round(Math.abs(car.speed) / 26);
  const target = trackPoint(car.sample + look);
  const wanted = Math.atan2(target[1] - car.y, target[0] - car.x);
  const steer = clamp(angleDiff(wanted, car.angle) * 2.4, -1, 1);
  let curve = 0;
  for (let k = 0; k < 20; k += 1) curve = Math.max(curve, trackCurve(car.sample + k));
  const targetSpeed = topSpeed * (1 - 0.55 * curve);
  return {
    steer,
    throttle: car.speed < targetSpeed ? 1 : 0,
    brake: car.speed > targetSpeed * 1.18 ? 1 : 0,
  };
}

export function createWorld(random) {
  const length = trackLength();
  const state = {
    phase: 'title',
    countdown: 0,
    raceTime: 0,
    lapTimes: [],
    bestLap: null,
    totalTime: null,
    lapStart: 0,
    cars: [],
  };

  function makeCar(def, isPlayer, back, side) {
    const pose = gridPose(back, side);
    const near = nearestOnTrack(pose.x, pose.y);
    // Unwrapped distance from the line: grid slots behind it count negative.
    let dist = distanceFromStart(near.index);
    if (dist > length / 2) dist -= length;
    return {
      ...def,
      isPlayer,
      number: isPlayer ? 1 : RIVALS.findIndex((r) => r.name === def.name) + 2,
      x: pose.x,
      y: pose.y,
      angle: pose.angle,
      speed: 0,
      sample: near.index,
      dist,
      lap: 1,
      offTrack: false,
      /** Small per-car pace wobble so rivals do not run in lockstep. */
      wobble: 0.94 + random() * 0.1,
    };
  }

  function reset() {
    state.phase = 'title';
    state.countdown = 0;
    state.raceTime = 0;
    state.lapTimes = [];
    state.bestLap = null;
    state.totalTime = null;
    state.lapStart = 0;
    // Grid: rivals ahead, the player last — a race to win, and a busy start screenshot.
    state.cars = [
      makeCar(RIVALS[0], false, 4, -26),
      makeCar(RIVALS[1], false, 4, 26),
      makeCar(RIVALS[2], false, 14, -26),
      makeCar(PLAYER, true, 14, 26),
    ];
    // Lateral offsets nudge the nearest-sample lookup by a sample or two; pin the player
    // strictly last on the grid so the opening position reads P4.
    const player = state.cars.find((c) => c.isPlayer);
    player.dist = Math.min(...state.cars.filter((c) => !c.isPlayer).map((c) => c.dist)) - 5;
  }

  function startCountdown() {
    state.phase = 'countdown';
    state.countdown = 3.0;
    state.raceTime = 0;
    state.lapStart = 0;
    state.lapTimes = [];
    state.bestLap = null;
    state.totalTime = null;
    for (const car of state.cars) {
      car.speed = 0;
      car.lap = 1;
    }
  }

  function stepCar(car, input, dt) {
    const near = nearestOnTrack(car.x, car.y, car.sample);
    car.sample = near.index;
    car.offTrack = near.dist > HALF_WIDTH - 4;
    // Progress: unwrapped distance from the start line, following the loop.
    const here = distanceFromStart(near.index);
    const prev = distanceFromStart(car._prevSample ?? near.index);
    let delta = here - prev;
    if (delta > length / 2) delta -= length;
    if (delta < -length / 2) delta += length;
    car.dist += delta;
    car._prevSample = near.index;

    const top = car.offTrack ? CAR.grassMaxSpeed : CAR.maxSpeed;
    if (input.throttle) car.speed += CAR.accel * dt;
    if (input.brake) car.speed -= CAR.brake * dt;
    if (!input.throttle && !input.brake) car.speed -= Math.sign(car.speed) * 70 * dt;
    car.speed -= car.speed * (car.offTrack ? 1.7 : 0.28) * dt;
    car.speed = clamp(car.speed, -CAR.maxReverse, top);

    const steerAuthority = clamp(Math.abs(car.speed) / CAR.turnFullAt, 0, 1);
    car.angle += input.steer * CAR.turnRate * steerAuthority * dt * Math.sign(car.speed || 1);

    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;
  }

  function step(dt, playerInput) {
    let events = 0;
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = 'race';
        state.countdown = 0;
      }
      return events;
    }
    if (state.phase !== 'race') return events;
    state.raceTime += dt;

    // Rivals drive the line; the player takes the input (or the autopilot in screenshots).
    for (const car of state.cars) {
      if (car.isPlayer) continue;
      const def = RIVALS.find((r) => r.name === car.name);
      const input = driveLine(car, (def?.speed ?? 440) * car.wobble);
      // Gentle separation: lift when tucked right behind another car.
      for (const other of state.cars) {
        if (other === car) continue;
        if (Math.hypot(other.x - car.x, other.y - car.y) < 46 && other.dist > car.dist) input.throttle = 0;
      }
      stepCar(car, input, dt);
    }
    const player = state.cars.find((c) => c.isPlayer);
    stepCar(player, playerInput, dt);

    // Lap counting for the player.
    const lapsDone = Math.floor(player.dist / length);
    if (lapsDone >= player.lap) {
      const lapTime = state.raceTime - state.lapStart;
      state.lapTimes.push(lapTime);
      if (state.bestLap === null || lapTime < state.bestLap) state.bestLap = lapTime;
      state.lapStart = state.raceTime;
      player.lap = lapsDone + 1;
      if (player.lap > RACE_LAPS) {
        state.phase = 'finished';
        state.totalTime = state.raceTime;
        events |= EVENT_FINISH;
      } else {
        events |= EVENT_LAP;
      }
    }
    return events;
  }

  /** Total progress of a car, for positions. */
  function progress(car) {
    return car.dist;
  }

  /** 1-based position of a car among the four. */
  function position(car) {
    let place = 1;
    for (const other of state.cars) {
      if (other !== car && progress(other) > progress(car)) place += 1;
    }
    return place;
  }

  reset();
  return { state, reset, startCountdown, step, driveLine, position, progress };
}

/** Step length, exported for the loop. */
export { STEP };
