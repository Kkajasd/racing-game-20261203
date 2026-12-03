// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, countdown, play, paused and finished.
//
// ?seed=N fixes the rival pace wobble and the decorations. ?shot=start|chase|play|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, RACE_LAPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FINISH, EVENT_LAP } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, seed);

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    const player = world.state.cars.find((c) => c.isPlayer);
    renderer.draw(world.state, scene.screen, scene.best, world.position(player));
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each lap.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    world.reset();
    world.startCountdown();
    screen = SCREEN_COUNTDOWN;
    announce('Countdown. Get ready.');
  }

  function finishRace() {
    screen = SCREEN_FINISHED;
    if (world.state.totalTime && (best === 0 || world.state.totalTime < best)) {
      best = world.state.totalTime;
      saveBest(best);
    }
    announce(`Finished. Total time ${world.state.totalTime.toFixed(2)} seconds.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_FINISHED)) startRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    const playerInput = {
      steer: input.steer(),
      throttle: input.throttle(),
      brake: input.brake(),
    };
    const events = world.step(STEP, playerInput);
    if (events & EVENT_FINISH) finishRace();
    else if (events & EVENT_LAP) {
      const player = world.state.cars.find((c) => c.isPlayer);
      announce(`Lap ${Math.min(player.lap, RACE_LAPS)} of ${RACE_LAPS}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
      if (world.state.phase === 'race' && screen === SCREEN_COUNTDOWN) screen = SCREEN_PLAY;
    } else {
      accumulator = 0;
    }
    const player = world.state.cars.find((c) => c.isPlayer);
    renderer.draw(world.state, screen, best, world.position(player));
  }

  // Leaving the tab pauses a running race rather than letting rivals drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Circuit. Press Space or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
