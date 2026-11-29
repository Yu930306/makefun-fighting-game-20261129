// Ember Clash — keyboard and mouse input. P1 uses WASD + F/G/H, P2 uses the
// arrow keys + comma/period/slash. Attack keys are edge-triggered (one press
// is one move, holding does nothing), movement keys are held. Mouse clicks
// hit the on-screen START and REMATCH buttons.

export function makeInput() {
  return {
    left: false, right: false, jump: false, block: false,
    punch: false, kick: false, special: false,
  };
}

const P1_KEYS = {
  KeyA: 'left', KeyD: 'right', KeyW: 'jump', KeyS: 'block',
  KeyF: 'punch', KeyG: 'kick', KeyH: 'special',
};
const P2_KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'jump', ArrowDown: 'block',
  Comma: 'punch', Period: 'kick', Slash: 'special',
};

export function makeControls() {
  const p1 = makeInput();
  const p2 = makeInput();
  const pressed = { p1: new Set(), p2: new Set() };

  function down(code, target, set) {
    const field = (target === 1 ? P1_KEYS : P2_KEYS)[code];
    if (!field) return false;
    const state = target === 1 ? p1 : p2;
    if (field === 'punch' || field === 'kick' || field === 'special' || field === 'jump') {
      if (!set.has(code)) {
        state[field] = true;
        set.add(code);
      }
    } else {
      state[field] = true;
    }
    return true;
  }

  function up(code, target, set) {
    const field = (target === 1 ? P1_KEYS : P2_KEYS)[code];
    if (!field) return false;
    const state = target === 1 ? p1 : p2;
    state[field] = false;
    set.delete(code);
    return true;
  }

  return {
    p1, p2,
    keyDown(code) {
      if (down(code, 1, pressed.p1)) return true;
      if (down(code, 2, pressed.p2)) return true;
      return false;
    },
    keyUp(code) {
      if (up(code, 1, pressed.p1)) return true;
      if (up(code, 2, pressed.p2)) return true;
      return false;
    },
    /** One-shot presses are consumed exactly once per frame. The pressed sets
     *  are NOT cleared here: a held key must not re-fire until it is released
     *  (keyup) and pressed again. */
    consume() {
      for (const f of ['punch', 'kick', 'special', 'jump']) {
        p1[f] = false;
        p2[f] = false;
      }
    },
    /** Drop every pending one-shot press and held-key record, so an attack
     *  key pressed on the title or winner screen cannot leak into the next
     *  round's first frame. Called when a fight starts. */
    clear() {
      for (const f of ['punch', 'kick', 'special', 'jump']) {
        p1[f] = false;
        p2[f] = false;
      }
      pressed.p1.clear();
      pressed.p2.clear();
    },
  };
}

/** Button hit areas in canvas pixels: {x, y, w, h, action}. */
export const BUTTONS = {
  title: [{ x: 520, y: 400, w: 240, h: 56, action: 'start' }],
  over: [{ x: 520, y: 330, w: 240, h: 56, action: 'rematch' }],
};

export function hitButton(list, px, py) {
  for (const b of list) {
    if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b.action;
  }
  return null;
}
