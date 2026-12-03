// The screenshot scenes behind ?shot=start|chase|play|end. Each one plays the real rules
// forward from a fresh grid for a fixed amount of race time, the player's car steered by the
// same line-following driver the rivals use, so the frame is what a real race looks like and
// the same seed always gives the same frame.

import { CAR, STEP } from './config.js';
import { EVENT_FINISH } from './world.js';
import { SCREEN_FINISHED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Race seconds the chase scene runs: lap 1, the pack still bunched. */
const CHASE_SECONDS = 8;
/** Race seconds the play scene runs: lap 2, mid-race at speed. */
const PLAY_SECONDS = 14;
/** Longest the end scene simulates before giving up on a finish. */
const END_LIMIT_SECONDS = 240;
const SAMPLE = STEP;

/** Run the race forward `seconds` with the autopilot driving the player's car. */
function simulate(world, seconds) {
  const player = world.state.cars.find((c) => c.isPlayer);
  let events = 0;
  for (let t = 0; t < seconds; t += SAMPLE) {
    const input = world.driveLine(player, CAR.maxSpeed);
    events |= world.step(SAMPLE, input);
    if (events & EVENT_FINISH) break;
  }
  return events;
}

/**
 * Set `world` to the named scene (start, chase, play or end; any other name is start) and
 * return the screen to draw over it and the best time to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'chase' && name !== 'play' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  // Straight into the race: no countdown in a staged scene.
  world.state.phase = 'race';
  if (name === 'chase') {
    simulate(world, CHASE_SECONDS);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'play') {
    simulate(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  const events = simulate(world, END_LIMIT_SECONDS);
  const finished = (events & EVENT_FINISH) !== 0 || world.state.phase === 'finished';
  return { screen: finished ? SCREEN_FINISHED : SCREEN_PLAY, best: world.state.totalTime };
}
