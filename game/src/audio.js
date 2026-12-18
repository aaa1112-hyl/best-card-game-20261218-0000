// Tiny WebAudio synth: every sound is a few oscillators, no audio files.
// The context is created lazily on the first user gesture (browser policy)
// and a mute toggle silences the whole bus.

let ctx = null;
let muted = false;

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export const isMuted = () => muted;
export function toggleMute() { muted = !muted; return muted; }

// One enveloped note. `slideTo` glides the pitch for whooshes and zaps.
function tone(freq, { at = 0, dur = 0.16, type = 'sine', gain = 0.12, slideTo = null } = {}) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t0 = ac.currentTime + at;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export const sfx = {
  select()  { tone(660, { dur: 0.07, type: 'triangle', gain: 0.05 }); },
  play()    { tone(392, { type: 'triangle' }); tone(587, { at: 0.07, type: 'triangle' }); },
  spell()   { tone(880, { dur: 0.28, slideTo: 220, type: 'sawtooth', gain: 0.05 }); tone(1320, { at: 0.05, dur: 0.2, gain: 0.04 }); },
  attack()  { tone(180, { dur: 0.18, slideTo: 60, type: 'square', gain: 0.07 }); },
  hurt()    { tone(140, { dur: 0.2, slideTo: 70, type: 'sawtooth', gain: 0.08 }); },
  shield()  { tone(1046, { dur: 0.22, type: 'triangle', gain: 0.07 }); tone(1568, { at: 0.06, dur: 0.18, gain: 0.04 }); },
  heal()    { tone(523, { type: 'triangle' }); tone(784, { at: 0.09, type: 'triangle' }); },
  draw()    { tone(740, { dur: 0.08, slideTo: 980, gain: 0.035 }); },
  turn()    { tone(440, { dur: 0.12, type: 'triangle', gain: 0.06 }); tone(440, { at: 0.14, dur: 0.12, type: 'triangle', gain: 0.06 }); },
  error()   { tone(196, { dur: 0.16, type: 'square', gain: 0.05 }); },
  win()     { [523, 659, 784, 1046].forEach((f, i) => tone(f, { at: i * 0.13, dur: 0.34, type: 'triangle', gain: 0.1 })); },
  lose()    { [392, 330, 262, 196].forEach((f, i) => tone(f, { at: i * 0.16, dur: 0.36, type: 'triangle', gain: 0.09 })); },
};
