// Ember Clash — canvas rendering. Every pixel is drawn in code: a dusk
// arena, two stylized fighters, health and meter bars, banners and
// particles. No images, no fonts from the network (system fonts only).

import { ARENA, ROUND_SECONDS } from './sim.js';

const P1_COLORS = { main: '#e8442e', dark: '#8f1f12', light: '#ffb199', trim: '#ffd166', skin: '#f2c29b' };
const P2_COLORS = { main: '#1f9db4', dark: '#0d5566', light: '#a8ecf5', trim: '#7ef0c1', skin: '#e8c39a' };

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawArena(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, ARENA.height);
  g.addColorStop(0, '#1b1740');
  g.addColorStop(0.45, '#4a2560');
  g.addColorStop(0.72, '#a34a2e');
  g.addColorStop(1, '#2a1608');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ARENA.width, ARENA.height);

  // Low sun, off to the right: the centre of the arena, where the two
  // fighters meet, stays clean purple sky so their heads read clearly.
  const sun = ctx.createRadialGradient(1020, 430, 10, 1020, 430, 190);
  sun.addColorStop(0, 'rgba(255, 214, 130, 0.95)');
  sun.addColorStop(0.35, 'rgba(255, 150, 70, 0.55)');
  sun.addColorStop(1, 'rgba(255, 120, 50, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(760, 200, 520, 460);
  ctx.fillStyle = '#ffd682';
  ctx.beginPath();
  ctx.arc(1020, 430, 52, 0, Math.PI * 2);
  ctx.fill();

  // Rooftop skyline.
  ctx.fillStyle = '#241a33';
  const roofs = [[0, 430, 120, 90], [110, 400, 90, 120], [200, 445, 150, 75], [900, 420, 130, 100], [1020, 445, 140, 75], [1150, 405, 130, 115]];
  for (const [x, y, w, h] of roofs) ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#ffd682';
  for (const [x, y, w] of [[40, 460, 90], [240, 470, 110], [950, 450, 100]]) {
    for (let i = 0; i < 4; i += 1) ctx.fillRect(x + 12 + i * 20, y + 12, 8, 10);
  }

  // Torches on the arena walls.
  for (const tx of [120, 1160]) {
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(tx - 4, 480, 8, 60);
    const flick = Math.sin(t * 9 + tx) * 4;
    const fl = ctx.createRadialGradient(tx, 468 + flick, 2, tx, 468 + flick, 34);
    fl.addColorStop(0, 'rgba(255, 220, 120, 0.9)');
    fl.addColorStop(1, 'rgba(255, 110, 30, 0)');
    ctx.fillStyle = fl;
    ctx.beginPath();
    ctx.arc(tx, 468 + flick, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffcf5e';
    ctx.beginPath();
    ctx.ellipse(tx, 466 + flick, 7, 12 + flick * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Floor: stone slabs with a warm centre strip.
  ctx.fillStyle = '#33241c';
  ctx.fillRect(0, ARENA.groundY, ARENA.width, ARENA.height - ARENA.groundY);
  ctx.fillStyle = '#43301f';
  ctx.fillRect(0, ARENA.groundY, ARENA.width, 6);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  for (let x = 0; x < ARENA.width; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, ARENA.groundY + 6);
    ctx.lineTo(x - 30, ARENA.height);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 190, 90, 0.10)';
  ctx.fillRect(440, ARENA.groundY, 400, ARENA.height - ARENA.groundY);
}

function drawLimb(ctx, x1, y1, x2, y2, w, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawFighter(ctx, f, t) {
  const c = f.id === 1 ? P1_COLORS : P2_COLORS;
  const dir = f.facing;
  const cx = f.x;
  const feet = f.y;
  const flash = f.state === 'hit' && Math.floor(t * 24) % 2 === 0;
  const main = flash ? '#ffffff' : c.main;
  const dark = flash ? '#eeeeee' : c.dark;

  ctx.save();
  if (f.state === 'ko') {
    // Lying flat, head toward the side they were facing away from.
    ctx.translate(cx, feet - 14);
    ctx.rotate(dir * 0.04);
    ctx.fillStyle = dark;
    rr(ctx, -58, -22, 116, 26, 12);
    ctx.fill();
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.arc(-dir * 62, -10, 17, 0, Math.PI * 2);
    ctx.fill();
    // Dizzy stars.
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 3; i += 1) {
      const a = t * 2 + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(-dir * 62 + Math.cos(a) * 26, -34 + Math.sin(a) * 8, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  const bob = f.state === 'walk' ? Math.sin(t * 14) * 3 : Math.sin(t * 3) * 1.5;
  const hipY = feet - 78 + bob;
  const shoulderY = feet - 116 + bob;
  const headY = feet - 138 + bob;

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, feet + 6, 42, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs.
  const step = f.state === 'walk' ? Math.sin(t * 14) * 16 : 0;
  const crouch = f.state === 'block' ? 10 : 0;
  drawLimb(ctx, cx - 8, hipY + 8 + crouch, cx - 16 + step, feet, 13, dark);
  drawLimb(ctx, cx + 8, hipY + 8 + crouch, cx + 16 - step, feet, 13, dark);

  // Torso.
  ctx.fillStyle = main;
  rr(ctx, cx - 26, shoulderY, 52, hipY - shoulderY + 16, 12);
  ctx.fill();
  ctx.fillStyle = c.trim;
  ctx.fillRect(cx - 26, shoulderY + 26, 52, 5);

  // Belt.
  ctx.fillStyle = dark;
  ctx.fillRect(cx - 26, hipY + 2, 52, 9);

  // Head + headband.
  ctx.fillStyle = c.skin;
  ctx.beginPath();
  ctx.arc(cx + dir * 4, headY, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = main;
  ctx.fillRect(cx - 20, headY - 14, 40, 8);
  // Headband tails.
  const wave = Math.sin(t * 6 + f.id) * 5;
  ctx.strokeStyle = main;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - dir * 16, headY - 10);
  ctx.quadraticCurveTo(cx - dir * 34, headY - 6 + wave, cx - dir * 46, headY + 2 + wave);
  ctx.stroke();

  // Arms by state.
  const hx = cx + dir * 20; // hand home x
  const hy = shoulderY + 16;
  if (f.state === 'punch') {
    const ext = Math.min(1, f.stateT / 0.06);
    drawLimb(ctx, cx + dir * 10, hy, cx + dir * (22 + 56 * ext), hy + 2, 12, c.skin);
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.arc(cx + dir * (22 + 56 * ext), hy + 2, 9, 0, Math.PI * 2);
    ctx.fill();
    drawLimb(ctx, cx - dir * 8, hy + 6, cx - dir * 4, hy + 26, 11, c.skin);
  } else if (f.state === 'kick') {
    const ext = Math.min(1, f.stateT / 0.13);
    drawLimb(ctx, cx, hipY + 10, cx + dir * (30 + 78 * ext), hipY + 26, 13, dark);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(cx + dir * (30 + 78 * ext), hipY + 26, 9, 0, Math.PI * 2);
    ctx.fill();
    drawLimb(ctx, cx + dir * 8, hy, cx + dir * 20, hy + 18, 11, c.skin);
    drawLimb(ctx, cx - dir * 8, hy, cx - dir * 18, hy + 16, 11, c.skin);
  } else if (f.state === 'block') {
    drawLimb(ctx, cx + dir * 8, hy, cx + dir * 26, hy - 6, 12, c.skin);
    drawLimb(ctx, cx + dir * 8, hy + 10, cx + dir * 26, hy + 16, 12, c.skin);
  } else if (f.state === 'hit') {
    drawLimb(ctx, cx + dir * 8, hy, cx + dir * 2, hy - 18, 11, c.skin);
    drawLimb(ctx, cx - dir * 8, hy + 8, cx - dir * 22, hy - 8, 11, c.skin);
  } else if (f.state === 'win') {
    const pump = Math.sin(t * 5) * 6;
    drawLimb(ctx, cx + dir * 8, hy, cx + dir * 14, hy - 34 + pump, 11, c.skin);
    drawLimb(ctx, cx - dir * 8, hy, cx - dir * 16, hy - 28 - pump, 11, c.skin);
  } else {
    const swing = f.state === 'walk' ? Math.sin(t * 14) * 8 : Math.sin(t * 3) * 3;
    drawLimb(ctx, cx + dir * 10, hy, hx + swing, hy + 24, 11, c.skin);
    drawLimb(ctx, cx - dir * 10, hy + 4, cx - dir * 20 - swing, hy + 24, 11, c.skin);
  }

  // Win pose glow.
  if (f.state === 'win') {
    ctx.fillStyle = 'rgba(255, 209, 102, 0.25)';
    ctx.beginPath();
    ctx.arc(cx, headY - 10, 46 + Math.sin(t * 5) * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawProjectiles(ctx, game) {
  for (const p of game.projectiles) {
    const owner = p.owner;
    const col = owner.id === 1 ? '#ff7a2e' : '#39d0e8';
    const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 26);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.4, col);
    g.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ctx, game) {
  for (const p of game.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'spark') {
      ctx.strokeStyle = `rgba(255, 220, 110, ${a})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      ctx.stroke();
    } else if (p.kind === 'ember') {
      ctx.fillStyle = `rgba(255, ${120 + Math.floor(80 * a)}, 40, ${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a + 1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(190, 170, 140, ${a * 0.5})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function bar(ctx, x, y, w, h, frac, fill, back, flip) {
  ctx.fillStyle = back;
  rr(ctx, x, y, w, h, 5);
  ctx.fill();
  const fw = Math.max(0, Math.min(1, frac)) * w;
  ctx.fillStyle = fill;
  if (flip) rr(ctx, x + w - fw, y, fw, h, 5);
  else rr(ctx, x, y, fw, h, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 5);
  ctx.stroke();
}

function drawHud(ctx, game) {
  const { p1, p2 } = game;
  ctx.textBaseline = 'middle';
  // Names.
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.textAlign = 'left';
  ctx.fillText('EMBER  ·  P1', 40, 34);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#7ef0c1';
  ctx.fillText('P2  ·  TIDE', 1240, 34);
  // Health bars.
  bar(ctx, 40, 52, 480, 24, p1.hp / 100, p1.hp > 30 ? '#e8442e' : '#ffcf3f', 'rgba(0,0,0,0.55)', false);
  bar(ctx, 760, 52, 480, 24, p2.hp / 100, p2.hp > 30 ? '#1f9db4' : '#ffcf3f', 'rgba(0,0,0,0.55)', true);
  // Meter bars.
  bar(ctx, 40, 84, 220, 10, p1.meter / 100, '#ffd166', 'rgba(0,0,0,0.55)', false);
  bar(ctx, 1020, 84, 220, 10, p2.meter / 100, '#7ef0c1', 'rgba(0,0,0,0.55)', true);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.textAlign = 'left';
  ctx.fillText(p1.meter >= 100 ? 'SPECIAL READY — H' : 'meter', 40, 106);
  ctx.textAlign = 'right';
  ctx.fillText(p2.meter >= 100 ? 'SPECIAL READY — /' : 'meter', 1240, 106);
  // Timer.
  ctx.fillStyle = '#1b1740';
  ctx.beginPath();
  ctx.arc(640, 62, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.ceil(game.timer)), 640, 64);
}

function banner(ctx, text, sub, color) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 92px system-ui, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  ctx.strokeText(text, 640, 300);
  ctx.fillStyle = color;
  ctx.fillText(text, 640, 300);
  if (sub) {
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(sub, 640, 372);
    ctx.fillStyle = '#fff';
    ctx.fillText(sub, 640, 372);
  }
}

export function drawGame(ctx, game, t) {
  drawArena(ctx, t);
  drawProjectiles(ctx, game);
  drawFighter(ctx, game.p1, t);
  drawFighter(ctx, game.p2, t);
  drawParticles(ctx, game);
  drawHud(ctx, game);

  if (game.phase === 'intro') {
    banner(ctx, game.introText, game.phaseT < 0.9 ? 'first to zero health loses' : '', '#ffd166');
  } else if (game.phase === 'ko') {
    banner(ctx, 'K.O.', '', '#ff5340');
  } else if (game.phase === 'over') {
    const text = game.draw ? 'DRAW' : `${game.winner.name} WINS`;
    banner(ctx, text, 'press R or click REMATCH to fight again', game.draw ? '#fff' : '#ffd166');
  }
}

export function drawTitle(ctx, game, t) {
  drawArena(ctx, t);
  // The two fighters facing off on the title screen.
  const ghost1 = { ...game.p1, x: 470, state: 'idle' };
  const ghost2 = { ...game.p2, x: 810, state: 'idle' };
  drawFighter(ctx, ghost1, t);
  drawFighter(ctx, ghost2, t);
  drawParticles(ctx, game);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  rr(ctx, 290, 96, 700, 150, 18);
  ctx.fill();
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.strokeText('EMBER CLASH', 640, 152);
  const grad = ctx.createLinearGradient(380, 110, 900, 190);
  grad.addColorStop(0, '#ff6a3d');
  grad.addColorStop(1, '#39d0e8');
  ctx.fillStyle = grad;
  ctx.fillText('EMBER CLASH', 640, 152);
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('a two-player fire-and-water brawl', 640, 208);

  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText('P1  A / D move · W jump · S block · F punch · G kick · H special', 640, 300);
  ctx.fillText('P2  ← / → move · ↑ jump · ↓ block · , punch · . kick · / special', 640, 330);
  ctx.fillText('One round. First to zero health loses. Full meter unlocks a special.', 640, 360);

  const pulse = 0.75 + Math.sin(t * 4) * 0.25;
  ctx.fillStyle = `rgba(255, 209, 102, ${pulse})`;
  rr(ctx, 520, 400, 240, 56, 12);
  ctx.fill();
  ctx.fillStyle = '#241505';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('▶  START FIGHT', 640, 429);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('or press Space — click also works', 640, 480);
}

export function drawOverScreen(ctx, game, t) {
  drawArena(ctx, t);
  const winner = game.winner;
  if (winner) {
    const ghost = { ...winner, x: 640, y: ARENA.groundY, state: 'win' };
    drawFighter(ctx, ghost, t);
  }
  drawParticles(ctx, game);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const text = game.draw ? 'DRAW' : `${winner ? winner.name : ''} WINS`;
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.strokeText(text, 640, 210);
  ctx.fillStyle = '#ffd166';
  ctx.fillText(text, 640, 210);
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  const hpLine = winner ? `${winner.name} stands with ${Math.max(0, Math.round(winner.hp))} health left` : 'nobody fell — fight it out again';
  ctx.fillText(hpLine, 640, 280);
  const pulse = 0.75 + Math.sin(t * 4) * 0.25;
  ctx.fillStyle = `rgba(255, 209, 102, ${pulse})`;
  rr(ctx, 520, 330, 240, 56, 12);
  ctx.fill();
  ctx.fillStyle = '#241505';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('↻  REMATCH', 640, 359);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('or press R', 640, 410);
}
