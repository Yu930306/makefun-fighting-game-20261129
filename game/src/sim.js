// Ember Clash — the fight simulation, kept free of any browser API.
// One fixed step (1/60 s) advances the whole bout: walking, jumping,
// blocking, punches, kicks, fireballs, hitstop freezes and the round timer.
// The same file runs in Node for the logic tests and in the browser for
// the live game, so the two can never drift apart.

export const DT = 1 / 60;

export const ARENA = {
  width: 1280,
  height: 720,
  groundY: 600,
  left: 48,
  right: 1232,
  // Fighters never overlap: their bodies keep at least this far apart.
  minGap: 58,
};

// How fast a fighter walks, how high a jump goes, how hard gravity pulls.
const WALK_SPEED = 250;
const JUMP_SPEED = 980;
const GRAVITY = 3000;
const AIR_CONTROL = 0.6;
// Punch lunges forward while its arm is out.
const PUNCH_LUNGE = 260;

// Frame data for the two close-range strikes. Total time is startup +
// active + recover. A strike lands once, the first frame its active
// window opens while the foe is inside its reach.
export const MOVES = {
  punch: { startup: 0.06, active: 0.07, recover: 0.12, range: 82, damage: 7, stun: 0.22, push: 220, meter: 10 },
  kick: { startup: 0.13, active: 0.10, recover: 0.22, range: 118, damage: 8, stun: 0.30, push: 400, meter: 14 },
};

// The fireball: full meter, thrown straight, heavy damage from afar.
export const SPECIAL = { damage: 12, cost: 100, speed: 520, stun: 0.35, push: 300 };

// Hitstop, in frames, frozen by the last landed blow. The value stays on
// the game as a record of the last hit; the freeze itself is counted by
// g.freeze, so the timer and the fighters pause while it runs down.
export const HITSTOP = { punch: 3, kick: 4, block: 2, special: 5, ko: 8 };

const ROUND_SECONDS = 60;
const INTRO_SECONDS = 1.4;
const KO_PAUSE_FRAMES = 110;

export function blankInput() {
  return { left: false, right: false, jump: false, block: false, punch: false, kick: false, special: false };
}

function makeFighter(name, color, x, facing) {
  return {
    name,
    color,
    x,
    y: ARENA.groundY,
    vx: 0,
    vy: 0,
    facing,
    hp: 100,
    meter: 0,
    state: 'idle',
    onGround: true,
    // Current strike: 'punch' | 'kick' | 'special' | null, and its clock.
    attack: null,
    attackT: 0,
    attackHasHit: false,
    // Seconds left being stunned (hit) or locked in blockstun.
    stunT: 0,
    // Knockback slide, decays every step.
    pushV: 0,
  };
}

export function makeGame() {
  const p1 = makeFighter('Ember', '#e8483f', 440, 1);
  const p2 = makeFighter('Tide', '#2fa8c9', 840, -1);
  return {
    p1,
    p2,
    phase: 'intro',
    introT: INTRO_SECONDS,
    timer: ROUND_SECONDS,
    tick: 0,
    koT: 0,
    winner: null,
    draw: false,
    hitstop: 0,
    freeze: 0,
    lastHit: null,
    lastJump: false,
    projectiles: [],
    particles: [],
  };
}

function clampFighter(f) {
  if (f.x < ARENA.left) f.x = ARENA.left;
  if (f.x > ARENA.right) f.x = ARENA.right;
}

function spawnSparks(g, x, y, color) {
  for (let i = 0; i < 10; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 90 + Math.random() * 260;
    g.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      life: 0.22 + Math.random() * 0.16,
      age: 0,
      color,
      size: 5 + Math.random() * 5,
    });
  }
  if (g.particles.length > 80) g.particles.splice(0, g.particles.length - 80);
}

function updateParticles(g) {
  for (let i = g.particles.length - 1; i >= 0; i--) {
    const p = g.particles[i];
    p.age += DT;
    p.x += p.vx * DT;
    p.y += p.vy * DT;
    p.vy += 500 * DT;
    if (p.age >= p.life) g.particles.splice(i, 1);
  }
}

// Resolve one landed blow. Returns true when it connected.
// fromX is where the blow lands from: the attacker's body for a strike,
// the fireball itself for a projectile.
function landBlow(g, attacker, defender, kind, damage, stun, push, fromX) {
  if (defender.state === 'ko') return false;
  const hitX = fromX === undefined ? attacker.x : fromX;
  const dist = Math.abs(defender.x - hitX);
  const range = kind === 'special' ? 46 : MOVES[kind].range;
  const inFront = (defender.x - hitX) * attacker.facing > 0;
  if (dist > range || !inFront) return false;
  const midX = (hitX + defender.x) / 2;
  const midY = defender.y - 95;
  spawnSparks(g, midX, midY, kind === 'special' ? '#ffb347' : '#ffe9a3');
  const blocking =
    defender.onGround &&
    defender.state === 'block' &&
    defender.facing === -attacker.facing;
  if (blocking) {
    defender.hp = Math.max(0, defender.hp - 1);
    defender.state = 'blockstun';
    defender.stunT = 0.15;
    defender.pushV = attacker.facing * 120;
    defender.meter = Math.min(100, defender.meter + 4);
    attacker.meter = Math.min(100, attacker.meter + (kind === 'special' ? 5 : MOVES[kind].meter * 0.5));
    g.lastHit = { kind: 'block', by: attacker.name };
    g.hitstop = HITSTOP.block;
    g.freeze = HITSTOP.block;
    return true;
  }
  defender.hp = Math.max(0, defender.hp - damage);
  if (g.phase === 'ko') {
    // The round was already decided by the sibling blow this frame.
    // Only a return blow that also knocks out changes it: a double KO.
    if (defender.hp <= 0) {
      g.draw = true;
      g.winner = null;
      defender.state = 'ko';
      attacker.state = 'ko';
    }
    return true;
  }
  defender.state = 'hit';
  defender.stunT = stun;
  defender.pushV = attacker.facing * push;
  defender.attack = null;
  attacker.meter = Math.min(100, attacker.meter + (kind === 'special' ? 12 : MOVES[kind].meter));
  defender.meter = Math.min(100, defender.meter + (kind === 'special' ? 6 : MOVES[kind].meter * 0.5));
  g.lastHit = { kind, by: attacker.name };
  if (defender.hp <= 0) {
    defender.state = 'ko';
    attacker.state = 'win';
    g.winner = attacker;
    g.phase = 'ko';
    g.koT = KO_PAUSE_FRAMES;
    g.hitstop = HITSTOP.ko;
    g.freeze = HITSTOP.ko;
  } else {
    g.hitstop = HITSTOP[kind];
    g.freeze = HITSTOP[kind];
  }
  return true;
}

function startStrike(f, kind) {
  f.attack = kind;
  f.attackT = 0;
  f.attackHasHit = false;
  f.state = kind;
}

function updateFighter(g, f, foe, input) {
  // Stun and blockstun lock the fighter out; knockback still slides them.
  if (f.state === 'hit' || f.state === 'blockstun') {
    f.stunT -= DT;
    f.x += f.pushV * DT;
    f.pushV *= 0.82;
    clampFighter(f);
    if (f.stunT <= 0) {
      f.state = input.block && f.onGround ? 'block' : 'idle';
    }
    return;
  }
  if (f.state === 'ko' || f.state === 'win') return;

  // A strike in progress runs its clock, lunges, and lands once.
  // Gravity still applies mid-air, so an air strike never hangs.
  if (f.attack) {
    const move = MOVES[f.attack];
    const total = move.startup + move.active + move.recover;
    f.attackT += DT;
    if (!f.onGround) {
      f.vy += GRAVITY * DT;
      f.y += f.vy * DT;
      if (f.y >= ARENA.groundY) {
        f.y = ARENA.groundY;
        f.vy = 0;
        f.onGround = true;
        f.attack = null;
        f.state = 'idle';
        return;
      }
    }
    f.x += f.pushV * DT;
    f.pushV *= 0.82;
    clampFighter(f);
    if (f.attack === 'punch' && f.onGround && f.attackT < move.startup + move.active) {
      f.x += f.facing * PUNCH_LUNGE * DT;
      clampFighter(f);
    }
    if (!f.attackHasHit && f.attackT >= move.startup && f.attackT <= move.startup + move.active + DT) {
      if (landBlow(g, f, foe, f.attack, move.damage, move.stun, move.push)) {
        f.attackHasHit = true;
      } else if (f.attackT > move.startup + move.active) {
        f.attackHasHit = true; // active window passed without connecting
      }
    }
    if (f.attackT >= total) {
      f.attack = null;
      f.state = f.onGround ? 'idle' : 'jump';
    }
    return;
  }
  if (f.state === 'special') {
    f.stunT -= DT;
    if (f.stunT <= 0) f.state = 'idle';
    return;
  }

  // Airborne: gravity, a little steering, and air strikes are allowed.
  if (!f.onGround) {
    f.vy += GRAVITY * DT;
    f.y += f.vy * DT;
    if (input.left) f.x -= WALK_SPEED * AIR_CONTROL * DT;
    if (input.right) f.x += WALK_SPEED * AIR_CONTROL * DT;
    if (input.punch) startStrike(f, 'punch');
    else if (input.kick) startStrike(f, 'kick');
    if (f.y >= ARENA.groundY) {
      f.y = ARENA.groundY;
      f.vy = 0;
      f.onGround = true;
      f.attack = null;
      f.state = 'idle';
    }
    f.x += f.pushV * DT;
    f.pushV *= 0.82;
    clampFighter(f);
    return;
  }

  // Grounded: jump, block, strikes, fireball, walk.
  if (input.jump) {
    f.vy = -JUMP_SPEED;
    f.onGround = false;
    f.state = 'jump';
    g.lastJump = true;
    return;
  }
  if (input.block) {
    f.state = 'block';
    return;
  }
  if (input.punch) {
    startStrike(f, 'punch');
    return;
  }
  if (input.kick) {
    startStrike(f, 'kick');
    return;
  }
  if (input.special && f.meter >= SPECIAL.cost) {
    f.meter = 0;
    f.state = 'special';
    f.stunT = 0.35;
    g.projectiles.push({
      x: f.x + f.facing * 44,
      y: f.y - 95,
      vx: f.facing * SPECIAL.speed,
      owner: f,
      damage: SPECIAL.damage,
    });
    return;
  }
  let moved = false;
  if (input.left) {
    f.x -= WALK_SPEED * DT;
    moved = true;
  }
  if (input.right) {
    f.x += WALK_SPEED * DT;
    moved = true;
  }
  f.x += f.pushV * DT;
  f.pushV *= 0.82;
  clampFighter(f);
  f.state = moved ? 'walk' : 'idle';
  // Face the foe whenever free to turn.
  f.facing = foe.x >= f.x ? 1 : -1;
}

function updateProjectiles(g) {
  for (let i = g.projectiles.length - 1; i >= 0; i--) {
    const p = g.projectiles[i];
    p.x += p.vx * DT;
    const foe = p.owner === g.p1 ? g.p2 : g.p1;
    let done = p.x < -40 || p.x > ARENA.width + 40;
    if (!done) {
      const verticalHit = p.y > foe.y - 155 && p.y < foe.y - 5;
      if (Math.abs(p.x - foe.x) < 46 && verticalHit && foe.state !== 'ko') {
        landBlow(g, p.owner, foe, 'special', SPECIAL.damage, SPECIAL.stun, SPECIAL.push, p.x);
        done = true;
      }
    }
    if (done) g.projectiles.splice(i, 1);
  }
}

function finishByTimer(g) {
  if (g.p1.hp === g.p2.hp) {
    g.draw = true;
    g.winner = null;
  } else {
    g.winner = g.p1.hp > g.p2.hp ? g.p1 : g.p2;
    g.winner.state = 'win';
    (g.winner === g.p1 ? g.p2 : g.p1).state = 'ko';
  }
  g.phase = 'over';
}

function keepApart(g) {
  const gap = g.p2.x - g.p1.x;
  if (Math.abs(gap) < ARENA.minGap) {
    const push = (ARENA.minGap - Math.abs(gap)) / 2;
    const dir = gap >= 0 ? 1 : -1;
    g.p1.x -= dir * push;
    g.p2.x += dir * push;
    clampFighter(g.p1);
    clampFighter(g.p2);
  }
}

export function stepGame(g, in1, in2) {
  const a = in1 || blankInput();
  const b = in2 || blankInput();
  g.tick++;
  if (g.phase === 'intro') {
    g.introT -= DT;
    if (g.introT <= 0) g.phase = 'fight';
    return;
  }
  if (g.phase !== 'fight' && g.phase !== 'ko') return;
  if (g.phase === 'ko') {
    if (g.freeze > 0) {
      g.freeze--;
      return;
    }
    g.koT--;
    if (g.koT <= 0) g.phase = 'over';
    return;
  }
  // Hitstop freezes the whole bout, timer included.
  if (g.freeze > 0) {
    g.freeze--;
    return;
  }
  g.timer -= DT;
  if (g.timer <= 0) {
    g.timer = 0;
    finishByTimer(g);
    return;
  }
  updateProjectiles(g);
  if (g.phase !== 'fight') return; // a fireball may have ended the round
  // Who updates first is drawn fresh every step. Whoever moves first
  // lands first when both strikes connect on the same frame, and a
  // fixed order would hand that edge to one side for whole matches:
  // the exchange rhythm locks to one parity. A fresh draw each step
  // keeps the edge a coin flip, so mirrors stay even.
  const p1First = Math.random() < 0.5;
  if (p1First) {
    updateFighter(g, g.p1, g.p2, a);
    updateFighter(g, g.p2, g.p1, b);
  } else {
    updateFighter(g, g.p2, g.p1, b);
    updateFighter(g, g.p1, g.p2, a);
  }
  keepApart(g);
  updateParticles(g);
}

// A hands-off opponent for demos, attract mode and the balance probes:
// walks in, trades blows at range, blocks sometimes, and spends a full
// meter on a fireball from afar. Both sides run the same brain, so a
// mirror match stays even; each call draws exactly two random numbers,
// which keeps the call order from favouring either side.
export function autopilot(g, me, foe) {
  const pick = Math.random();
  const act = Math.random();
  const inp = blankInput();
  if (!g || g.phase !== 'fight') return inp;
  if (me.state === 'hit' || me.state === 'blockstun' || me.state === 'ko' || me.state === 'win') return inp;
  if (me.attack || me.state === 'special') return inp;
  const dist = Math.abs(foe.x - me.x);
  const toward = foe.x > me.x ? 'right' : 'left';
  const away = foe.x > me.x ? 'left' : 'right';

  // A fireball on its way in: hop it, or step out of its path.
  for (const p of g.projectiles) {
    if (p.owner !== me && Math.abs(p.x - me.x) < 230 && Math.sign(p.vx) === Math.sign(me.x - p.x)) {
      if (act < 0.55 && me.onGround) inp.jump = true;
      else inp[away] = true;
      return inp;
    }
  }
  // Full meter and room to breathe: throw a fireball.
  if (me.meter >= SPECIAL.cost && dist > 170 && act < 0.6) {
    inp.special = true;
    return inp;
  }
  // The foe is mid-swing and close: sometimes hold a block.
  if (foe.attack && dist < 190 && act < 0.35) {
    inp.block = true;
    return inp;
  }
  if (dist > MOVES.kick.range) {
    inp[toward] = true;
    if (dist > 330 && act < 0.12 && me.onGround) inp.jump = true;
    return inp;
  }
  // In range: trade. Kick reaches further, punch comes out faster.
  if (act > 0.92) {
    inp.block = true;
  } else if (dist <= MOVES.punch.range) {
    if (pick < 0.5) inp.punch = true;
    else inp.kick = true;
  } else if (pick < 0.6) {
    inp.kick = true;
  } else {
    inp.punch = true;
  }
  return inp;
}
