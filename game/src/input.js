// Ember Clash — keyboard input for two players on one keyboard.
// Movement and block are level: held down, they stay on. Strikes, the
// fireball and jumps are edge-triggered: one press, one action, holding
// the key never auto-fires. Space starts, R restarts.

const KEYMAP = {
  KeyA: ['p1', 'left'],
  KeyD: ['p1', 'right'],
  KeyW: ['p1', 'jump'],
  KeyS: ['p1', 'block'],
  KeyF: ['p1', 'punch'],
  KeyG: ['p1', 'kick'],
  KeyH: ['p1', 'special'],
  ArrowLeft: ['p2', 'left'],
  ArrowRight: ['p2', 'right'],
  ArrowUp: ['p2', 'jump'],
  ArrowDown: ['p2', 'block'],
  Comma: ['p2', 'punch'],
  Period: ['p2', 'kick'],
  Slash: ['p2', 'special'],
};

// Actions that fire once per press instead of while held.
const EDGE_ACTIONS = new Set(['jump', 'punch', 'kick', 'special']);

function freshInput() {
  return {
    p1: { left: false, right: false, jump: false, block: false, punch: false, kick: false, special: false },
    p2: { left: false, right: false, jump: false, block: false, punch: false, kick: false, special: false },
  };
}

export function createInput() {
  const held = new Set();
  const edges = new Set();
  // Called with 'start' or 'rematch' when Space / R is pressed.
  let onAction = null;

  function keyDown(e) {
    const mapped = KEYMAP[e.code];
    if (mapped) {
      e.preventDefault();
      if (!e.repeat) {
        held.add(e.code);
        if (EDGE_ACTIONS.has(mapped[1])) edges.add(e.code);
      }
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat && onAction) onAction('start');
      return;
    }
    if (e.code === 'KeyR') {
      if (!e.repeat && onAction) onAction('rematch');
    }
  }

  function keyUp(e) {
    held.delete(e.code);
  }

  function blur() {
    held.clear();
    edges.clear();
  }

  // Read the current input and consume this frame's edge presses.
  // Level actions (move, block) read from held keys; edge actions
  // (jump, strikes, fireball) read only from the press queue, so
  // holding a strike key can never auto-fire it again.
  function poll() {
    const out = freshInput();
    for (const code of held) {
      const mapped = KEYMAP[code];
      if (mapped && !EDGE_ACTIONS.has(mapped[1])) out[mapped[0]][mapped[1]] = true;
    }
    for (const code of edges) {
      const mapped = KEYMAP[code];
      if (mapped) out[mapped[0]][mapped[1]] = true;
    }
    edges.clear();
    return out;
  }

  // Drop every queued edge press, e.g. keys mashed on the title screen
  // before a fight starts, so the opening frame stays clean.
  function clearEdges() {
    edges.clear();
  }

  function setActionHandler(fn) {
    onAction = fn;
  }

  function attach() {
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', blur);
  }

  return { poll, clearEdges, setActionHandler, attach };
}
