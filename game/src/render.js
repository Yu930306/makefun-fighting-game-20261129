// Ember Clash — canvas rendering. Every pixel comes from the game state
// and the game tick, never from the wall clock or Math.random, so the
// same state always paints the same frame (the screenshots depend on it).

const W = 1280;
const H = 720;
const SUN = { x: 1020, y: 430, r: 52 };

const COLORS = {
  Ember: { main: '#e8483f', dark: '#a52a26', trim: '#ffb347', pants: '#3a2430', skin: '#f2c9a0' },
  Tide: { main: '#2fa8c9', dark: '#1d6f8c', trim: '#a8e6f0', pants: '#1d2e38', skin: '#e8c39a' },
};

function limb(ctx, x1, y1, x2, y2, w, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function textOutlined(ctx, text, x, y, size, fill, weight) {
  ctx.font = `${weight || 800} ${size}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 12);
  ctx.strokeStyle = 'rgba(20, 8, 32, 0.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function drawArena(ctx, tick) {
  // Dusk sky: deep purple up high, warming only near the horizon, so
  // the middle of the stage stays a clean purple behind the fighters.
  const sky = ctx.createLinearGradient(0, 0, 0, 600);
  sky.addColorStop(0, '#1d1038');
  sky.addColorStop(0.45, '#43235c');
  sky.addColorStop(0.75, '#6e3558');
  sky.addColorStop(1, '#a85a44');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, 600);

  // Low sun, right of centre, with a soft halo.
  const glow = ctx.createRadialGradient(SUN.x, SUN.y, 10, SUN.x, SUN.y, 150);
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
  glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(SUN.x - 150, SUN.y - 150, 300, 300);
  const disc = ctx.createRadialGradient(SUN.x - 12, SUN.y - 14, 6, SUN.x, SUN.y, SUN.r);
  disc.addColorStop(0, '#ffe9a8');
  disc.addColorStop(0.6, '#ffb347');
  disc.addColorStop(1, '#ff7a2e');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(SUN.x, SUN.y, SUN.r, 0, Math.PI * 2);
  ctx.fill();

  // Rooftop silhouettes, kept low and to the sides so the centre of
  // the stage stays open sky behind the fighters' heads.
  ctx.fillStyle = '#241534';
  const roofs = [
    [0, 540, 90, 60], [80, 520, 70, 80], [150, 548, 110, 52],
    [1030, 528, 80, 72], [1100, 546, 90, 54], [1180, 530, 100, 70],
  ];
  for (const [x, y, w, h] of roofs) ctx.fillRect(x, y, w, h);
  ctx.fillRect(0, 578, W, 22);
  // A few lit windows on the side towers.
  ctx.fillStyle = 'rgba(255, 200, 110, 0.85)';
  const windows = [[100, 540], [120, 560], [170, 566], [1050, 548], [1130, 560], [1210, 548]];
  for (const [x, y] of windows) ctx.fillRect(x, y, 7, 9);

  // Stone floor and the painted ring.
  const floor = ctx.createLinearGradient(0, 600, 0, H);
  floor.addColorStop(0, '#2c2138');
  floor.addColorStop(1, '#150e1d');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 600, W, 120);
  ctx.strokeStyle = 'rgba(255, 180, 90, 0.4)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(640, 648, 430, 44, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 180, 90, 0.16)';
  ctx.beginPath();
  ctx.ellipse(640, 648, 300, 30, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Braziers burning at either end of the ring.
  for (const bx of [92, 1188]) {
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(bx - 16, 566, 32, 34);
    const flick = Math.sin(tick * 0.22 + bx) * 4;
    const flame = ctx.createRadialGradient(bx, 556 + flick, 2, bx, 556 + flick, 22);
    flame.addColorStop(0, '#ffe9a8');
    flame.addColorStop(0.6, '#ff9a3d');
    flame.addColorStop(1, 'rgba(255, 90, 30, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.arc(bx, 556 + flick, 22, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFighter(ctx, f, tick) {
  const c = COLORS[f.name];
  const heightAbove = 600 - f.y;
  // Ground shadow, shrinking as the fighter rises.
  const shadowScale = Math.max(0.35, 1 - heightAbove / 320);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(f.x, 604, 46 * shadowScale, 9 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(f.facing, 1);

  if (f.state === 'ko') {
    // Lying flat on the stones, head to the right.
    ctx.fillStyle = c.pants;
    ctx.fillRect(-72, -22, 96, 22);
    ctx.fillStyle = c.main;
    ctx.fillRect(-30, -26, 62, 26);
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(40, -12, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const bob = f.state === 'idle' ? Math.sin(tick * 0.09) * 2 : 0;
  const walkSwing = f.state === 'walk' ? Math.sin(tick * 0.28) * 11 : 0;
  const lean = f.state === 'hit' ? -0.22 : f.state === 'punch' ? 0.1 : f.state === 'kick' ? -0.08 : 0;
  ctx.rotate(lean);
  ctx.translate(0, bob);

  // Legs.
  if (f.state === 'kick') {
    limb(ctx, 0, -78, -12, 0, 13, c.pants);
    limb(ctx, 0, -78, 54, -88, 13, c.pants);
    limb(ctx, 54, -88, 66, -88, 9, c.skin);
  } else if (!f.onGround) {
    limb(ctx, 0, -78, -16, -34, 13, c.pants);
    limb(ctx, 0, -78, 14, -30, 13, c.pants);
  } else {
    limb(ctx, 0, -78, -13 - walkSwing, 0, 13, c.pants);
    limb(ctx, 0, -78, 13 + walkSwing, 0, 13, c.pants);
  }

  // Torso.
  ctx.fillStyle = c.main;
  ctx.beginPath();
  ctx.moveTo(-19, -78);
  ctx.lineTo(-21, -124);
  ctx.lineTo(21, -124);
  ctx.lineTo(19, -78);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = c.dark;
  ctx.fillRect(-21, -84, 42, 8);
  // Belt / sash in the trim colour.
  ctx.fillStyle = c.trim;
  ctx.fillRect(-21, -92, 42, 5);

  // Head with a headband in the trim colour.
  ctx.fillStyle = c.skin;
  ctx.beginPath();
  ctx.arc(5, -140, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c.main;
  ctx.beginPath();
  ctx.arc(3, -146, 16, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c.trim;
  ctx.fillRect(-11, -146, 32, 5);
  ctx.fillStyle = '#241a20';
  ctx.fillRect(14, -142, 4, 3);

  // Arms, by pose.
  if (f.state === 'punch') {
    limb(ctx, 0, -116, 50, -114, 12, c.main);
    limb(ctx, 50, -114, 58, -114, 10, c.skin);
    limb(ctx, 0, -112, -8, -96, 11, c.main);
  } else if (f.state === 'kick') {
    limb(ctx, 0, -116, 18, -100, 11, c.main);
    limb(ctx, 0, -116, -10, -98, 11, c.main);
  } else if (f.state === 'block') {
    limb(ctx, 0, -116, 20, -104, 11, c.main);
    limb(ctx, 20, -104, 20, -128, 9, c.skin);
    limb(ctx, 0, -110, 16, -100, 11, c.dark);
    limb(ctx, 16, -100, 16, -124, 9, c.skin);
  } else if (f.state === 'special') {
    limb(ctx, 0, -116, 34, -116, 11, c.main);
    limb(ctx, 34, -116, 42, -116, 9, c.skin);
    limb(ctx, 0, -110, 30, -104, 11, c.main);
    limb(ctx, 30, -104, 38, -104, 9, c.skin);
  } else if (f.state === 'win') {
    limb(ctx, 0, -116, 12, -164, 11, c.main);
    limb(ctx, 12, -164, 14, -172, 9, c.skin);
    limb(ctx, 0, -110, 18, -96, 11, c.main);
  } else if (!f.onGround) {
    limb(ctx, 0, -116, 16, -134, 11, c.main);
    limb(ctx, 0, -110, -12, -96, 11, c.main);
  } else {
    // Guard: fists up near the chest.
    limb(ctx, 0, -116, 18, -104, 11, c.main);
    limb(ctx, 18, -104, 24, -120, 9, c.skin);
    limb(ctx, 0, -110, 14, -98, 11, c.dark);
    limb(ctx, 14, -98, 20, -112, 9, c.skin);
  }

  // A landed blow flashes the fighter white for a beat.
  if (f.state === 'hit') {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-19, -78);
    ctx.lineTo(-21, -124);
    ctx.lineTo(21, -124);
    ctx.lineTo(19, -78);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(5, -140, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawFireballs(ctx, game) {
  for (const p of game.projectiles) {
    const trail = 5;
    for (let i = trail; i >= 1; i--) {
      const tx = p.x - Math.sign(p.vx) * i * 12;
      ctx.fillStyle = `rgba(255, ${140 + i * 8}, 40, ${0.28 - i * 0.04})`;
      ctx.beginPath();
      ctx.arc(tx, p.y, 15 - i * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 26);
    glow.addColorStop(0, '#fff3c4');
    glow.addColorStop(0.5, '#ffb347');
    glow.addColorStop(1, 'rgba(255, 90, 30, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ctx, game) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of game.particles) {
    const a = Math.max(0, 1 - p.age / p.life);
    ctx.globalAlpha = a;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 2.5;
    const s = p.size;
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y);
    ctx.lineTo(p.x + s, p.y);
    ctx.moveTo(p.x, p.y - s);
    ctx.lineTo(p.x, p.y + s);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBar(ctx, x, y, w, h, frac, fill, flip) {
  ctx.fillStyle = 'rgba(10, 6, 20, 0.8)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (flip) ctx.fillRect(x + w - fw, y, fw, h);
  else ctx.fillRect(x, y, fw, h);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
}

function drawHud(ctx, game) {
  const { p1, p2 } = game;
  // Health.
  drawBar(ctx, 40, 26, 520, 26, p1.hp / 100, '#e8483f', false);
  drawBar(ctx, 720, 26, 520, 26, p2.hp / 100, '#2fa8c9', true);
  ctx.font = '800 20px Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.fillText('P1 · EMBER', 40, 66);
  ctx.textAlign = 'right';
  ctx.fillText('TIDE · P2', 1240, 66);
  // Meter.
  drawBar(ctx, 40, 76, 520, 10, p1.meter / 100, '#ffb347', false);
  drawBar(ctx, 720, 76, 520, 10, p2.meter / 100, '#7fd4e8', true);
  // Timer.
  ctx.fillStyle = 'rgba(10, 6, 20, 0.85)';
  ctx.beginPath();
  ctx.arc(640, 44, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  textOutlined(ctx, String(Math.max(0, Math.ceil(game.timer))), 640, 46, 34, '#ffffff');

  // Round intro.
  if (game.phase === 'intro') {
    const label = game.introT > 0.7 ? 'ROUND 1' : 'FIGHT!';
    textOutlined(ctx, label, 640, 330, 84, '#ffe9a8');
  }
  // K.O. banner.
  if (game.phase === 'ko') {
    const pop = 1 + Math.sin(game.tick * 0.15) * 0.03;
    ctx.save();
    ctx.translate(640, 320);
    ctx.scale(pop, pop);
    textOutlined(ctx, 'K.O.!', 0, 0, 130, '#ff5a3c');
    ctx.restore();
  }
  // Controls reminder, kept small and quiet.
  ctx.font = '400 14px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.textAlign = 'center';
  ctx.fillText(
    'P1: A/D move · W jump · S block · F punch · G kick · H fireball      P2: ←/→ move · ↑ jump · ↓ block · , punch · . kick · / fireball',
    640,
    700,
  );
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(16, 8, 32, 0.45)';
  ctx.fillRect(0, 0, W, H);
  textOutlined(ctx, 'EMBER CLASH', 640, 210, 96, '#ffe9a8');
  textOutlined(ctx, 'ember against tide — one round decides it', 640, 286, 26, '#ffffff', 600);
  ctx.font = '400 20px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText('P1  Ember  —  A / D move · W jump · S block · F punch · G kick · H fireball', 640, 380);
  ctx.fillText('P2  Tide  —  ← / → move · ↑ jump · ↓ block · , punch · . kick · / fireball', 640, 414);
  textOutlined(ctx, 'Press SPACE or click START', 640, 480, 28, '#ffb347');
}

function drawOver(ctx, game) {
  ctx.fillStyle = 'rgba(16, 8, 32, 0.6)';
  ctx.fillRect(0, 0, W, H);
  const line = game.draw
    ? 'DRAW'
    : game.winner
      ? `${game.winner.name.toUpperCase()} WINS`
      : 'DRAW';
  textOutlined(ctx, line, 640, 300, 88, '#ffe9a8');
  textOutlined(ctx, 'Press R or click REMATCH', 640, 390, 28, '#ffffff', 600);
}

export function renderGame(ctx, game, screen) {
  ctx.clearRect(0, 0, W, H);
  drawArena(ctx, game.tick);
  drawFighter(ctx, game.p1, game.tick);
  drawFighter(ctx, game.p2, game.tick);
  drawFireballs(ctx, game);
  drawParticles(ctx, game);
  if (screen === 'title') {
    drawTitle(ctx, game);
  } else if (screen === 'over') {
    drawHud(ctx, game);
    drawOver(ctx, game);
  } else {
    drawHud(ctx, game);
  }
}
