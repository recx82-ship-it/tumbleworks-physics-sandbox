// Synthesized sound effects with plain WebAudio: no audio files, no network.
// Everything is created lazily on the first user gesture; headless runs stay silent.
let ctx = null;
let enabled = true;
let master = null;

export function setSoundEnabled(on) { enabled = on; }

function audio() {
  if (!enabled) return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function noiseBuffer(ac, seconds) {
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * seconds), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function burst(ac, { freq, dur, gain, type = 'lowpass', slideTo = null }) {
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, dur);
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) filter.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), ac.currentTime + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start(); src.stop(ac.currentTime + dur);
}

function tone(ac, { freq, dur, gain, type = 'sine', slideTo = null }) {
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ac.currentTime + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  osc.connect(g); g.connect(master);
  osc.start(); osc.stop(ac.currentTime + dur);
}

export function playThud(strength) {
  const ac = audio();
  if (!ac) return;
  const s = Math.min(1, strength / 900);
  burst(ac, { freq: 320 + s * 300, dur: 0.12, gain: 0.15 + s * 0.5, slideTo: 90 });
}

export function playPop() {
  const ac = audio();
  if (!ac) return;
  tone(ac, { freq: 520, dur: 0.09, gain: 0.25, slideTo: 900 });
}

export function playExplosion() {
  const ac = audio();
  if (!ac) return;
  burst(ac, { freq: 900, dur: 0.7, gain: 0.9, slideTo: 60 });
  tone(ac, { freq: 90, dur: 0.5, gain: 0.5, type: 'sine', slideTo: 32 });
}

export function playClick() {
  const ac = audio();
  if (!ac) return;
  tone(ac, { freq: 880, dur: 0.05, gain: 0.12, type: 'square' });
}

export function playWin() {
  const ac = audio();
  if (!ac) return;
  [523, 659, 784, 1047].forEach((f, i) => {
    setTimeout(() => tone(ac, { freq: f, dur: 0.35, gain: 0.3 }), i * 110);
  });
}

export function playSnap() {
  const ac = audio();
  if (!ac) return;
  burst(ac, { freq: 2400, dur: 0.08, gain: 0.3, type: 'highpass', slideTo: 500 });
}
