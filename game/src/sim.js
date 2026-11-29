// Ember Clash — the fight simulation. Pure data and math, no DOM, no canvas:
// the same file runs in the browser and in Node, so a match can be played
// headlessly by feeding it inputs. Two fighters share one screen; a round
// ends when one fighter's health hits zero or the 60-second timer runs out.
//
// Fighters: EMBER (crimson, left) and TIDE (teal, right). Each has a punch
// (short reach, fast, safe up close), a kick (longer reach, harder, but a
// long recovery a whiffed kick pays for), a block that cuts a hit to 1 chip
// damage, a jump, and a special projectile that costs a full meter. Landing
// a hit freezes the action for a few frames (hitstop) so the blow reads.

export const ARENA = {
  width: 1280,
  height: 720,
  groundY: 618,
  leftWall: 70,
  rightWall: 1210,
};

export const ROUND_SECONDS = 60;
export const STEP = 1 / 60;

const GRAVITY = 2300;
const WALK_SPEED = 330;
const JUMP_SPEED = -860;
const FIGHTER_W = 62;
const FIGHTER_H = 138;

// Balance, tuned so neither move dominates: the punch is quick (0.25 s
// total), steps in as it comes out, and chains pressure up close; the kick
// reaches further and hits harder but takes 0.49 s, so a whiffed kick is
// punished by a punch.
const MOVES = {
  punch: { startup: 0.06, active: 0.09, recover: 0.10, range: 82, damage: 7, stun: 0.22, push: 250, meter: 12 },
  kick: { startup: 0.13, active: 0.10, recover: 0.22, range: 118, damage: 8, stun: 0.30, push: 400, meter: 14 },
};

const SPECIAL = { speed: 640, damage: 12, radius: 14, cost: 100 };

// Hitstop in frames at 60 fps: punch 3, kick 4, special 5, knockout 8,
// a blocked hit 2. The shell loop counts these down instead of stepping.
const HITSTOP = { punch: 3, kick: 4, special: 5, ko: 8, block: 2 };

export function makeFighter(id, name, x, facing) {
  return {
    id,
    name,
    x,
    y: ARENA.groundY, // feet
    vx: 0,
    vy: 0,
    w: FIGHTER_W,
    h: FIGHTER_H,
    facing, // 1 = faces right, -1 = faces left
    hp: 100,
    meter: 0,
    state: 'idle', // idle | walk | jump | punch | kick | block | hit | ko | win
    stateT: 0,
    attackHasHit: false,
    attackKind: null,
    onGround: true,
    blocking: false,
    wins: 0,
  };
}

export function makeGame() {
  return {
    time: 0,
    timer: ROUND_SECONDS,
    phase: 'intro', // intro | fight | ko | over
    phaseT: 0,
    p1: makeFighter(1, 'EMBER', 380, 1),
    p2: makeFighter(2, 'TIDE', 900, -1),
    projectiles: [],
    particles: [],
    winner: null,
    draw: false,
    introText: 'ROUND 1',
    hitstop: 0,
    lastHit: null, // { kind: 'punch' | 'kick' | 'block' | 'special', projectile: bool }
    lastJump: false,
  };
}

function spawnParticles(game, x, y, kind, n) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = kind === 'spark' ? 260 + Math.random() * 320 : 40 + Math.random() * 120;
    game.particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 60,
      life: kind === 'spark' ? 0.28 + Math.random() * 0.2 : 0.5 + Math.random() * 0.4,
      maxLife: 0.48,
      size: kind === 'spark' ? 2 + Math.random() * 3 : 3 + Math.random() * 5,
      kind,
    });
  }
  if (game.particles.length > 220) game.particles.splice(0, game.particles.length - 220);
}

function bodyBox(f) {
  return { x: f.x - f.w / 2, y: f.y - f.h, w: f.w, h: f.h };
}

function attackBox(f, move) {
  const m = MOVES[move];
  const reach = m.range;
  return {
    x: f.facing === 1 ? f.x + f.w / 2 - 6 : f.x - f.w / 2 + 6 - reach,
    y: f.y - f.h + 18,
    w: reach,
    h: 62,
  };
}

function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function startAttack(f, kind) {
  f.state = kind;
  f.stateT = 0;
  f.attackKind = kind;
  f.attackHasHit = false;
  f.vx = 0;
}

function applyHit(game, attacker, defender, move, isProjectile) {
  const m = move ? MOVES[move] : SPECIAL;
  let damage = m.damage;
  let blocked = false;
  if (defender.blocking && defender.onGround && defender.state !== 'hit' && defender.state !== 'ko') {
    blocked = true;
    damage = 1; // chip damage only
  }
  defender.hp = Math.max(0, defender.hp - damage);
  attacker.meter = Math.min(100, attacker.meter + (move ? m.meter : 6));
  defender.meter = Math.min(100, defender.meter + 6);
  const dir = attacker.facing;
  const hx = defender.x - (dir * defender.w) / 2;
  const hy = defender.y - defender.h / 2;
  // The shell consumes lastHit for the right sound and hitstop for the
  // freeze; a knockout always gets the longest stop.
  game.lastHit = { kind: blocked ? 'block' : (move ?? 'special'), projectile: isProjectile };
  if (blocked) {
    defender.vx = dir * 140;
    spawnParticles(game, hx, hy, 'spark', 5);
    game.hitstop = HITSTOP.block;
  } else {
    defender.state = 'hit';
    defender.stateT = 0;
    defender.hitStun = move ? m.stun : 0.3;
    defender.vx = dir * m.push;
    spawnParticles(game, hx, hy, 'spark', 12);
    if (isProjectile) spawnParticles(game, hx, hy, 'ember', 6);
    game.hitstop = isProjectile ? HITSTOP.special : HITSTOP[move];
  }
  if (defender.hp <= 0) {
    defender.state = 'ko';
    defender.stateT = 0;
    defender.vx = dir * 320;
    game.phase = 'ko';
    game.phaseT = 0;
    game.winner = attacker;
    attacker.wins += 1;
    game.hitstop = HITSTOP.ko;
    spawnParticles(game, defender.x, defender.y - 70, 'spark', 26);
    spawnParticles(game, defender.x, defender.y - 40, 'ember', 18);
  }
}

function stepFighter(game, f, foe, input, dt) {
  f.stateT += dt;
  // Gravity always applies, even mid-attack or mid-hit: a fighter that
  // leaves the ground must come back down instead of hanging in the air
  // with an attack box floating above the opponent's head.
  if (!f.onGround) {
    f.vy += GRAVITY * dt;
    f.y += f.vy * dt;
    if (f.y >= ARENA.groundY) {
      f.y = ARENA.groundY;
      f.vy = 0;
      f.onGround = true;
      if (f.state === 'jump') f.state = 'idle';
      spawnParticles(game, f.x, f.y, 'dust', 6);
    }
  }
  const busy = f.state === 'punch' || f.state === 'kick' || f.state === 'hit' || f.state === 'ko' || f.state === 'win';
  f.blocking = false;

  if (f.state === 'ko') {
    // Slide to a stop on the ground, then lie still.
    f.x += f.vx * dt;
    f.vx *= Math.pow(0.02, dt);
    if (Math.abs(f.vx) < 4) f.vx = 0;
    return;
  }
  if (f.state === 'win') return;

  // --- attacks ---
  if ((f.state === 'punch' || f.state === 'kick') && f.attackKind) {
    const m = MOVES[f.attackKind];
    const t = f.stateT;
    // The punch steps in as it comes out: a short lunge that lets the
    // puncher contest the kick's reach instead of walking into it.
    if (f.attackKind === 'punch' && t < m.startup + m.active) {
      f.x += f.facing * 260 * dt;
      f.x = Math.max(ARENA.leftWall + f.w / 2, Math.min(ARENA.rightWall - f.w / 2, f.x));
    }
    if (t >= m.startup && t <= m.startup + m.active && !f.attackHasHit) {
      const box = attackBox(f, f.attackKind);
      if (foe.state !== 'ko' && boxesOverlap(box, bodyBox(foe))) {
        f.attackHasHit = true;
        applyHit(game, f, foe, f.attackKind, false);
      }
    }
    if (t >= m.startup + m.active + m.recover) {
      f.state = 'idle';
      f.stateT = 0;
      f.attackKind = null;
    }
    return;
  }

  if (f.state === 'hit') {
    f.x += f.vx * dt;
    f.vx *= Math.pow(0.001, dt);
    if (Math.abs(f.vx) < 6) f.vx = 0;
    if (f.stateT >= (f.hitStun ?? 0.22)) {
      f.state = 'idle';
      f.stateT = 0;
    }
    return;
  }

  // --- fresh input ---
  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (input.block && f.onGround) {
    f.state = 'block';
    f.blocking = true;
    f.vx = 0;
  } else {
    // Releasing block must leave the block state: without this reset a
    // fighter that blocked once would stand guarding forever.
    if (f.state === 'block') {
      f.state = 'idle';
      f.stateT = 0;
    }
    if (input.punch && f.onGround) {
      startAttack(f, 'punch');
      return;
    } else if (input.kick && f.onGround) {
      startAttack(f, 'kick');
      return;
    } else if (input.special && f.onGround && f.meter >= SPECIAL.cost) {
      f.meter = 0;
      f.stateT = 0;
      game.projectiles.push({
        x: f.x + f.facing * (f.w / 2 + 16),
        y: f.y - f.h + 44,
        vx: f.facing * SPECIAL.speed,
        owner: f,
        radius: SPECIAL.radius,
        dead: false,
      });
      spawnParticles(game, f.x + f.facing * 40, f.y - f.h + 44, 'ember', 8);
    } else if (input.jump && f.onGround) {
      f.vy = JUMP_SPEED;
      f.onGround = false;
      f.state = 'jump';
      game.lastJump = true;
      spawnParticles(game, f.x, f.y, 'dust', 5);
    }
  }

  // --- horizontal movement ---
  if (f.state !== 'block') {
    f.vx = moveDir * WALK_SPEED;
    f.state = !f.onGround ? 'jump' : moveDir !== 0 ? 'walk' : 'idle';
  }
  f.x += f.vx * dt;

  // --- arena bounds and facing ---
  f.x = Math.max(ARENA.leftWall + f.w / 2, Math.min(ARENA.rightWall - f.w / 2, f.x));
  // Fighters always face each other.
  f.facing = foe.x >= f.x ? 1 : -1;
  // Bodies cannot pass through each other.
  const gap = foe.x - f.x;
  const minGap = (f.w + foe.w) / 2 - 4;
  if (Math.abs(gap) < minGap && f.onGround && foe.onGround) {
    const push = (minGap - Math.abs(gap)) / 2;
    if (gap >= 0) { f.x -= push; foe.x += push; } else { f.x += push; foe.x -= push; }
  }
}

function stepProjectiles(game, dt) {
  for (const p of game.projectiles) {
    if (p.dead) continue;
    p.x += p.vx * dt;
    if (Math.random() < 0.6) {
      game.particles.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, life: 0.3, maxLife: 0.3, size: 3 + Math.random() * 3, kind: 'ember' });
    }
    const foe = p.owner === game.p1 ? game.p2 : game.p1;
    if (foe.state !== 'ko') {
      const b = bodyBox(foe);
      if (p.x > b.x - p.radius && p.x < b.x + b.w + p.radius && p.y > b.y && p.y < b.y + b.h) {
        p.dead = true;
        applyHit(game, p.owner, foe, null, true);
        continue;
      }
    }
    if (p.x < 20 || p.x > ARENA.width - 20) {
      p.dead = true;
      spawnParticles(game, p.x, p.y, 'ember', 8);
    }
  }
  game.projectiles = game.projectiles.filter((p) => !p.dead);
}

function stepParticles(game, dt) {
  for (const p of game.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'spark') p.vy += 500 * dt;
    else p.vy -= 40 * dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

/** Advance the match one fixed step. `in1`/`in2` are edge-triggered inputs. */
export function stepGame(game, in1, in2, dt = STEP) {
  game.time += dt;
  if (game.phase === 'intro') {
    game.phaseT += dt;
    game.introText = game.phaseT < 0.9 ? 'ROUND 1' : 'FIGHT!';
    if (game.phaseT >= 1.4) {
      game.phase = 'fight';
      game.phaseT = 0;
    }
    return;
  }
  if (game.phase === 'ko') {
    game.phaseT += dt;
    // Winner celebrates, loser stays down.
    if (game.winner) {
      game.winner.state = 'win';
      game.winner.stateT += dt;
    }
    stepParticles(game, dt);
    if (game.phaseT >= 1.8) {
      game.phase = 'over';
      game.phaseT = 0;
    }
    return;
  }
  if (game.phase === 'over') {
    game.phaseT += dt;
    stepParticles(game, dt);
    return;
  }

  // fight
  game.timer = Math.max(0, game.timer - dt);
  // Alternate who steps first each frame: if p1 always went first, p1
  // would win every simultaneous trade and p2 could never land a hit.
  game.stepCount = (game.stepCount ?? 0) + 1;
  if (game.stepCount % 2 === 0) {
    stepFighter(game, game.p1, game.p2, in1, dt);
    stepFighter(game, game.p2, game.p1, in2, dt);
  } else {
    stepFighter(game, game.p2, game.p1, in2, dt);
    stepFighter(game, game.p1, game.p2, in1, dt);
  }
  stepProjectiles(game, dt);
  stepParticles(game, dt);
  // Slow meter trickle so a cautious round still reaches a special.
  game.p1.meter = Math.min(100, game.p1.meter + dt * 1.5);
  game.p2.meter = Math.min(100, game.p2.meter + dt * 1.5);

  if (game.phase === 'fight' && game.timer <= 0) {
    // Time up: more health wins; equal health is a draw.
    if (game.p1.hp === game.p2.hp) {
      game.draw = true;
    } else {
      game.winner = game.p1.hp > game.p2.hp ? game.p1 : game.p2;
      game.winner.wins += 1;
      game.winner.state = 'win';
    }
    game.phase = 'over';
    game.phaseT = 0;
  }
}

export function resetGame(game) {
  const fresh = makeGame();
  for (const k of Object.keys(fresh)) game[k] = fresh[k];
}

/** A simple autopilot: walk into range, then attack; block sometimes. Used by
 *  the screenshot scenes and the headless play-test, never by a human player. */
export function autopilot(game, me, foe) {
  const dist = Math.abs(foe.x - me.x);
  const input = { left: false, right: false, jump: false, block: false, punch: false, kick: false, special: false };
  if (me.state === 'hit' || me.state === 'ko' || me.state === 'win') return input;
  const toward = foe.x > me.x ? 'right' : 'left';
  if (dist > 120) {
    input[toward] = true;
  } else if (dist > 84) {
    input.kick = true;
  } else {
    input.punch = true;
  }
  if (me.meter >= 100 && dist > 300 && Math.random() < 0.3) input.special = true;
  if (foe.state === 'punch' || foe.state === 'kick') {
    if (Math.random() < 0.25) { input.block = true; input.punch = false; input.kick = false; }
  }
  if (Math.random() < 0.01) input.jump = true;
  return input;
}
