// Ember Clash — synthesized sound. Every effect is built from oscillators
// and filtered noise in code; there are no audio files and no network.
// Sound starts only after the first user gesture (browser autoplay rules).

let ctx = null;
let muted = false;

function ac() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    return null;
  }
  return ctx;
}

export function unlockSound() {
  const c = ac();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

function tone(freq0, freq1, dur, type, gain) {
  const c = ac();
  if (!c || muted) return;
  try {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq0, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, freq1), c.currentTime + dur);
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + dur);
  } catch { /* sound is decoration; a failure never breaks the game */ }
}

function noise(dur, filterFreq, gain) {
  const c = ac();
  if (!c || muted) return;
  try {
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(c.destination);
    src.start();
  } catch { /* ignore */ }
}

export const sfx = {
  punch() { noise(0.09, 900, 0.5); tone(180, 70, 0.09, 'sine', 0.5); },
  kick() { noise(0.12, 700, 0.55); tone(140, 50, 0.12, 'sine', 0.55); },
  block() { tone(1200, 900, 0.05, 'square', 0.12); },
  jump() { tone(280, 520, 0.12, 'sine', 0.18); },
  special() { tone(300, 1200, 0.25, 'sawtooth', 0.2); noise(0.2, 2400, 0.2); },
  ko() { noise(0.5, 500, 0.8); tone(90, 30, 0.5, 'sine', 0.8); },
  win() { tone(523, 523, 0.14, 'triangle', 0.25); setTimeout(() => tone(659, 659, 0.14, 'triangle', 0.25), 140); setTimeout(() => tone(784, 784, 0.3, 'triangle', 0.25), 280); },
};

export function setMuted(m) { muted = m; }
