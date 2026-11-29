// Ember Clash — all sound is synthesized with WebAudio, no audio files.
// Every action gets its own voice: a punch is a short low thud, a kick
// a deeper boom, a block a bright metallic ping, a jump a rising sweep,
// a fireball a falling whoosh, and a K.O. a long low boom.

export function createSound() {
  let ctx = null;
  let enabled = true;

  // The context can only start after a user gesture, so the game calls
  // unlock() from its start button and its first key press.
  function unlock() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') void ctx.resume();
    } catch (err) {
      ctx = null;
    }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx || !enabled || ctx.state !== 'running') return;
    try {
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (err) {
      // Silence is always an acceptable fallback.
    }
  }

  function noise(dur, vol, lowFreq) {
    if (!ctx || !enabled || ctx.state !== 'running') return;
    try {
      const t0 = ctx.currentTime;
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowFreq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t0);
    } catch (err) {
      // Silence is always an acceptable fallback.
    }
  }

  return {
    unlock,
    setEnabled(v) {
      enabled = !!v;
    },
    punch() {
      tone(150, 0.09, 'square', 0.22, 70);
      noise(0.06, 0.12, 900);
    },
    kick() {
      tone(85, 0.15, 'sine', 0.34, 42);
      noise(0.1, 0.16, 500);
    },
    block() {
      tone(740, 0.06, 'triangle', 0.2, 660);
      tone(1180, 0.05, 'sine', 0.1);
    },
    jump() {
      tone(280, 0.13, 'sine', 0.14, 580);
    },
    special() {
      tone(880, 0.34, 'sawtooth', 0.12, 170);
      tone(1320, 0.2, 'sine', 0.08, 1980);
    },
    ko() {
      tone(58, 0.5, 'sine', 0.4, 30);
      noise(0.4, 0.22, 300);
    },
  };
}
