// Tidewrack Isle — small synthesized sounds (WebAudio, no assets): a pluck
// for a pickup, a thud for a build, a hiss for a bite, a low swell for the
// surge. Silent until the first input, so headless play stays quiet.
let ctx = null;

function audio() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo) {
  const c = audio();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
  g.gain.setValueAtTime(gain, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
  o.connect(g).connect(c.destination);
  o.start();
  o.stop(c.currentTime + dur);
}

export const sfx = {
  pickup() { tone(660, 0.12, 'sine', 0.12, 990); },
  eat() { tone(320, 0.15, 'triangle', 0.12, 240); },
  build() { tone(140, 0.25, 'square', 0.10, 90); tone(280, 0.2, 'triangle', 0.08, 180); },
  bite() { tone(220, 0.18, 'sawtooth', 0.12, 90); },
  smack() { tone(180, 0.1, 'square', 0.14, 60); },
  surge() { tone(70, 1.4, 'sine', 0.14, 45); },
  fire() { tone(520, 0.2, 'sine', 0.07, 700); },
  win() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.12), i * 140)); },
  lose() { tone(220, 0.9, 'sine', 0.12, 55); },
};
