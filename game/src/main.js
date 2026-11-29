// Ember Clash — the main loop: owns the screen (title / fight / over),
// steps the simulation on a fixed 1/60 s clock, paints each frame,
// plays sounds on what just happened, and publishes the live state
// the play-test reads as window.__game.

import { makeGame, stepGame } from './sim.js';
import { renderGame } from './render.js';
import { createInput } from './input.js';
import { createSound } from './sound.js';
import { setupShots } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const startBtn = document.getElementById('startBtn');
const rematchBtn = document.getElementById('rematchBtn');

const params = new URLSearchParams(location.search);
const shotMode = params.has('shot');

let game = makeGame();
let screen = 'title';
const input = createInput();
const sound = createSound();

window.__game = null;
window.__shotReady = false;

function snapshot() {
  return {
    screen,
    state: {
      phase: game.phase,
      hp1: Math.round(game.p1.hp),
      hp2: Math.round(game.p2.hp),
      x1: Math.round(game.p1.x),
      x2: Math.round(game.p2.x),
      hitstop: game.hitstop,
      winner: game.winner ? game.winner.name : null,
      timer: Math.max(0, Math.ceil(game.timer)),
      meter1: Math.round(game.p1.meter),
      meter2: Math.round(game.p2.meter),
      tick: game.tick,
    },
  };
}

function publishGame() {
  window.__game = snapshot();
}

function updateButtons() {
  startBtn.style.display = screen === 'title' ? '' : 'none';
  rematchBtn.style.display = screen === 'over' ? '' : 'none';
}

// A fresh bout, from the intro on. Any attack keys pressed before the
// start (on the title screen) are thrown away, so the opening frame
// never fires a strike by itself.
function startFight() {
  game = makeGame();
  screen = 'fight';
  input.clearEdges();
  sound.unlock();
  updateButtons();
  publishGame();
}

function draw() {
  renderGame(ctx, game, screen);
  publishGame();
}

input.setActionHandler((action) => {
  if (action === 'start') {
    if (screen === 'title' || screen === 'over') startFight();
  } else if (action === 'rematch') {
    startFight();
  }
});
input.attach();

startBtn.addEventListener('click', (e) => {
  e.currentTarget.blur();
  sound.unlock();
  if (screen === 'title') startFight();
});
rematchBtn.addEventListener('click', (e) => {
  e.currentTarget.blur();
  sound.unlock();
  if (screen === 'over') startFight();
});

updateButtons();
draw();

// The screenshot driver takes over in shot mode: it steps the sim by
// hand and paints exact frames, so no live loop runs here at all.
if (shotMode) {
  setupShots({
    startFight,
    getGame: () => game,
    setGame: (g) => {
      game = g;
    },
    setScreen: (s) => {
      screen = s;
      updateButtons();
    },
    draw,
  });
} else {
  // Sound cues, from what changed since the previous frame.
  let prevLastHit = null;
  let prevPhase = game.phase;
  let prevP1State = game.p1.state;
  let prevP2State = game.p2.state;

  let last = performance.now();
  let acc = 0;
  const STEP_MS = 1000 / 60;

  function frame(now) {
    const dt = Math.min(100, now - last);
    last = now;
    acc += dt;
    let polled = null;
    let steps = 0;
    while (acc >= STEP_MS && steps < 3) {
      if (!polled) polled = input.poll();
      if (screen === 'fight') stepGame(game, polled.p1, polled.p2);
      acc -= STEP_MS;
      steps++;
    }
    if (acc > STEP_MS * 3) acc = 0;

    if (game.lastHit !== prevLastHit && game.lastHit) {
      prevLastHit = game.lastHit;
      const kind = game.lastHit.kind;
      if (kind === 'punch') sound.punch();
      else if (kind === 'kick') sound.kick();
      else if (kind === 'block') sound.block();
      else if (kind === 'special') sound.special();
    }
    if (game.phase === 'ko' && prevPhase !== 'ko') sound.ko();
    if (game.p1.state === 'jump' && prevP1State !== 'jump') sound.jump();
    if (game.p2.state === 'jump' && prevP2State !== 'jump') sound.jump();
    prevPhase = game.phase;
    prevP1State = game.p1.state;
    prevP2State = game.p2.state;

    if (screen === 'fight' && game.phase === 'over') {
      screen = 'over';
      updateButtons();
    }

    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
