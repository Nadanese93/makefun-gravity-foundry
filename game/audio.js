// audio.js — every sound is synthesized with WebAudio: no audio files,
// no network. The context only starts after a user gesture, so the game
// stays silent until the player interacts.

let ctx = null;
let master = null;
let muted = false;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
  } catch (e) {
    ctx = null;
  }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.16;
  return muted;
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || !master || muted) return;
  const t0 = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol, lowpass) {
  if (!ctx || !master || muted) return;
  const t0 = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = lowpass;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start(t0);
}

export function playClick() { tone(660, 0.05, 'square', 0.25); }
export function playPlace() { tone(220, 0.09, 'triangle', 0.5, 160); noiseBurst(0.05, 0.2, 900); }
export function playBreak() { noiseBurst(0.18, 0.7, 1400); tone(140, 0.16, 'sawtooth', 0.3, 60); }
export function playThunk(strength) {
  const v = Math.min(0.8, 0.25 + strength * 0.5);
  tone(90 + strength * 40, 0.1, 'sine', v, 45);
  noiseBurst(0.06, v * 0.5, 500);
}
export function playLaunch() { tone(180, 0.35, 'sawtooth', 0.35, 720); noiseBurst(0.25, 0.3, 2400); }
export function playWin() {
  [523, 659, 784, 1047].forEach((f, i) => {
    setTimeout(() => tone(f, 0.22, 'triangle', 0.5), i * 110);
  });
}
export function playFail() { tone(220, 0.4, 'sawtooth', 0.3, 110); }
