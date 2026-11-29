// Ember Clash — the screenshot driver. For ?shot=<name> it stages one
// exact frame by hand (title, a kick landing with sparks, the K.O.
// banner, the winner screen), paints it once, and raises
// window.__shotReady. The random stream is seeded from the URL, so the
// same shot always paints the same bytes.

import { makeGame, stepGame, blankInput } from './sim.js';

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function faceOff(g, x1, x2) {
  g.phase = 'fight';
  g.p1.x = x1;
  g.p2.x = x2;
  g.p1.y = 600;
  g.p2.y = 600;
  g.p1.facing = 1;
  g.p2.facing = -1;
  g.p1.state = 'idle';
  g.p2.state = 'idle';
  g.p1.onGround = true;
  g.p2.onGround = true;
}

export function setupShots(api) {
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot') || 'start';
  const seed = Number(params.get('seed') || 1);
  Math.random = mulberry32(seed);

  if (shot === 'fight') {
    // Ember's kick landing on Tide, sparks fresh in the air.
    api.startFight();
    const g = api.getGame();
    faceOff(g, 570, 670);
    const kick = blankInput();
    kick.kick = true;
    for (let i = 0; i < 40; i++) {
      stepGame(g, i === 0 ? kick : blankInput(), blankInput());
      if (g.lastHit && g.particles.length > 0) break;
    }
  } else if (shot === 'ko') {
    // One punch from full health ends it: the K.O. banner up.
    api.startFight();
    const g = api.getGame();
    faceOff(g, 600, 650);
    g.p2.hp = 5;
    const punch = blankInput();
    punch.punch = true;
    for (let i = 0; i < 40; i++) {
      stepGame(g, i === 0 ? punch : blankInput(), blankInput());
      if (g.phase === 'ko') break;
    }
    for (let i = 0; i < 3; i++) stepGame(g, blankInput(), blankInput());
  } else if (shot === 'win') {
    // The same K.O., played out to the winner screen.
    api.startFight();
    const g = api.getGame();
    faceOff(g, 600, 650);
    g.p2.hp = 5;
    const punch = blankInput();
    punch.punch = true;
    for (let i = 0; i < 40; i++) {
      stepGame(g, i === 0 ? punch : blankInput(), blankInput());
      if (g.phase === 'ko') break;
    }
    for (let i = 0; i < 200; i++) {
      stepGame(g, blankInput(), blankInput());
      if (g.phase === 'over') break;
    }
    api.setScreen('over');
  } else {
    // Title screen: the arena, the fighters at rest, the name.
    // The fighters stand wide apart so the title text owns the middle.
    api.setGame(makeGame());
    const g = api.getGame();
    g.p1.x = 300;
    g.p2.x = 980;
    api.setScreen('title');
  }

  api.draw();
  window.__shotReady = true;
}
