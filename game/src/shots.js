// Ember Clash — the screenshot scenes behind ?shot=start|fight|ko|win.
// Each one plays the real rules forward from a fresh match for a fixed
// time, steered by the autopilot, so the frame is what a real game looks
// like and the same seed always gives the same frame. The 'ko' scene
// starts one fighter at low health so the knockout lands on cue. The
// 'fight' scene keeps playing until the frozen frame shows a limb out, a
// fireball in flight or hit sparks in the air.

import { autopilot, makeGame, resetGame, stepGame, STEP } from './sim.js';

const FIGHT_SECONDS = 6;
const LIMIT_SECONDS = 70;

/** True when the frame would show a strike: a fist or foot extended, a
 *  fireball flying, or a burst of hit sparks. */
function frameShowsAction(game) {
  const midStrike = (f) =>
    (f.state === 'punch' && f.stateT >= 0.06 && f.stateT <= 0.25) ||
    (f.state === 'kick' && f.stateT >= 0.13 && f.stateT <= 0.45);
  return midStrike(game.p1) || midStrike(game.p2) || game.projectiles.length > 0 || game.particles.length > 10;
}

/** Stage `name` on `game` and return the screen to draw over it. */
export function stageShot(name, game) {
  resetGame(game);
  if (name === 'fight') {
    // Skip the intro, then let both autopilots brawl: the frame shows two
    // fighters mid-exchange with health already chipped away.
    game.phase = 'fight';
    game.phaseT = 0;
    for (let i = 0; i < FIGHT_SECONDS / STEP; i += 1) {
      stepGame(game, autopilot(game, game.p1, game.p2), autopilot(game, game.p2, game.p1));
      if (game.phase !== 'fight') break;
    }
    // Keep playing (up to 4 more seconds) until the frozen frame shows an
    // attack landing, so the screenshot proves the moves have reach.
    for (let i = 0; i < 4 / STEP; i += 1) {
      if (game.phase !== 'fight' || frameShowsAction(game)) break;
      stepGame(game, autopilot(game, game.p1, game.p2), autopilot(game, game.p2, game.p1));
    }
    return game.phase === 'fight' ? 'fight' : 'over';
  }
  if (name === 'ko') {
    // Tide starts at 8 health so Ember's next clean hit ends the round.
    game.phase = 'fight';
    game.phaseT = 0;
    game.p2.hp = 8;
    for (let i = 0; i < LIMIT_SECONDS / STEP; i += 1) {
      stepGame(game, autopilot(game, game.p1, game.p2), autopilot(game, game.p2, game.p1));
      if (game.phase === 'ko') break;
    }
    if (game.phase === 'ko') {
      // Let the knockout settle: the winner raises a fist, the loser lies
      // flat, the sparks fade to a readable frame.
      for (let i = 0; i < 40; i += 1) stepGame(game, autopilot(game, game.p1, game.p2), autopilot(game, game.p2, game.p1));
    }
    return game.phase === 'ko' ? 'ko' : 'fight';
  }
  if (name === 'win') {
    // Play a full autopilot match to its end: the frame is the winner screen.
    game.phase = 'fight';
    game.phaseT = 0;
    for (let i = 0; i < LIMIT_SECONDS / STEP; i += 1) {
      stepGame(game, autopilot(game, game.p1, game.p2), autopilot(game, game.p2, game.p1));
      if (game.phase === 'over') break;
    }
    return 'over';
  }
  // start (and anything unknown): the title screen, settled for a moment.
  game.phase = 'title';
  return 'title';
}
