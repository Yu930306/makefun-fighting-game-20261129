// Ember Clash — the game shell: canvas setup, the fixed-step loop, screens,
// and the ?shot= staging hook for screenshots. A complete two-player
// fighting game that plays offline in a desktop browser from static files.
//
// ?seed=N fixes the autopilot's randomness. ?shot=start|fight|ko|win (with
// &seed=N) stages that scene instead of running the loop, paints it and
// sets window.__shotReady for a screenshot.
//
// Controls — P1: A/D move, W jump, S block, F punch, G kick, H special.
// P2: arrows move/jump/block, comma punch, period kick, slash special.
// Space starts, R rematches; the on-screen START and REMATCH buttons are
// clickable too.

import { ARENA, STEP, autopilot, makeGame, resetGame, stepGame } from './sim.js';
import { drawGame, drawOverScreen, drawTitle } from './render.js';
import { BUTTONS, hitButton, makeControls } from './input.js';
import { sfx, unlockSound } from './sound.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seedParam = Number(params.get('seed'));
let seed = Number.isFinite(seedParam) ? seedParam >>> 0 : 20261129;
function seededRandom() {
  // Mulberry32: the staged scenes and the autopilot share one seedable
  // source so a screenshot is reproducible from its URL alone.
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
Math.random = seededRandom;

const game = makeGame();
const controls = makeControls();
let screen = 'title'; // title | fight | over

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(1280 * dpr);
  canvas.height = Math.floor(720 * dpr);
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resize();
window.addEventListener('resize', resize);

function snapshot() {
  return {
    screen,
    phase: game.phase,
    timer: Math.ceil(game.timer),
    hp1: Math.round(game.p1.hp),
    hp2: Math.round(game.p2.hp),
    x1: Math.round(game.p1.x),
    x2: Math.round(game.p2.x),
    meter1: Math.round(game.p1.meter),
    meter2: Math.round(game.p2.meter),
    winner: game.winner ? game.winner.name : null,
    draw: game.draw,
    projectiles: game.projectiles.length,
    hitstop: game.hitstop,
  };
}
window.__game = { screen, state: snapshot() };

function refreshStatus() {
  const s = snapshot();
  window.__game = { screen, state: s };
  const line =
    screen === 'title'
      ? 'Ember Clash title screen. Press Space or click Start Fight.'
      : screen === 'over'
        ? `${s.winner ? `${s.winner} wins` : 'Draw'}. Press R or click Rematch.`
        : `Fighting. Ember ${s.hp1} health, Tide ${s.hp2} health, ${s.timer} seconds left.`;
  if (statusEl.textContent !== line) statusEl.textContent = line;
}

function playSfxFor(prevPhase, prevProj) {
  if (game.phase !== prevPhase) {
    if (game.phase === 'ko') sfx.ko();
    else if (game.phase === 'over' && game.winner) sfx.win();
  }
  // A new fireball leaving a hand gets the special sound.
  if (game.projectiles.length > prevProj) sfx.special();
  if (game.lastJump) {
    sfx.jump();
    game.lastJump = false;
  }
  // The sim records what the last hit was, so each hit sounds like itself:
  // a blocked hit clinks, a kick thuds, anything else is a punch.
  if (game.lastHit) {
    const hit = game.lastHit;
    game.lastHit = null;
    if (hit.kind === 'block') sfx.block();
    else if (hit.kind === 'kick') sfx.kick();
    else sfx.punch();
  }
}

function startFight() {
  unlockSound();
  controls.clear();
  resetGame(game);
  screen = 'fight';
  refreshStatus();
}

function backToTitle() {
  resetGame(game);
  screen = 'title';
  refreshStatus();
}

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  unlockSound();
  if (e.repeat) return;
  if (screen === 'title' && (e.code === 'Space' || e.code === 'Enter')) {
    startFight();
    return;
  }
  if (screen === 'over' && (e.code === 'KeyR' || e.code === 'Space' || e.code === 'Enter')) {
    startFight();
    return;
  }
  if (screen === 'fight' && e.code === 'Escape') {
    backToTitle();
    return;
  }
  controls.keyDown(e.code);
});

window.addEventListener('keyup', (e) => {
  controls.keyUp(e.code);
});

canvas.addEventListener('click', (e) => {
  unlockSound();
  const rect = canvas.getBoundingClientRect();
  const px = ((e.clientX - rect.left) / rect.width) * ARENA.width;
  const py = ((e.clientY - rect.top) / rect.height) * ARENA.height;
  if (screen === 'title') {
    if (hitButton(BUTTONS.title, px, py) === 'start') startFight();
  } else if (screen === 'over') {
    if (hitButton(BUTTONS.over, px, py) === 'rematch') startFight();
  }
});

const shot = params.get('shot');
if (shot) {
  // Staged screenshot: paint the scene, then signal readiness.
  const staged = stageShot(shot, game);
  screen = staged === 'title' ? 'title' : staged === 'over' ? 'over' : 'fight';
  const t = 1.234;
  for (let i = 0; i < 3; i += 1) {
    if (screen === 'title') drawTitle(ctx, game, t);
    else if (screen === 'over') drawOverScreen(ctx, game, t);
    else drawGame(ctx, game, t);
  }
  refreshStatus();
  window.__shotReady = true;
} else {
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    if (screen === 'fight') {
      const prevPhase = game.phase;
      const prevProj = game.projectiles.length;
      if (game.hitstop > 0) {
        // Hitstop: freeze the simulation for a few frames so a landed hit
        // reads on screen, while the picture keeps drawing. The round
        // timer freezes with it, as in a real fighting game.
        game.hitstop -= 1;
        acc = 0;
      } else {
        acc += dt;
        while (acc >= STEP) {
          stepGame(game, controls.p1, controls.p2);
          acc -= STEP;
        }
      }
      controls.consume();
      playSfxFor(prevPhase, prevProj);
      if (game.phase === 'over') screen = 'over';
      drawGame(ctx, game, t);
    } else if (screen === 'title') {
      drawTitle(ctx, game, t);
    } else {
      drawOverScreen(ctx, game, t);
    }
    refreshStatus();
    requestAnimationFrame(frame);
  }
  refreshStatus();
  requestAnimationFrame(frame);
}
