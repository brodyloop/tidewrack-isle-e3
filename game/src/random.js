// Tidewrack Isle — seeded random numbers. Every screenshot and every play
// session with the same seed lays out the same isle.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Cheap deterministic 2D value noise in [-1, 1], built from sines so the
// terrain needs no texture asset.
export function makeNoise(seed) {
  const rnd = mulberry32(seed);
  const waves = [];
  for (let i = 0; i < 5; i++) {
    waves.push({
      fx: 0.0016 + rnd() * 0.0028,
      fy: 0.0016 + rnd() * 0.0028,
      px: rnd() * Math.PI * 2,
      py: rnd() * Math.PI * 2,
      amp: 0.55 + rnd() * 0.45,
    });
  }
  return function noise(x, y) {
    let v = 0;
    let total = 0;
    for (const w of waves) {
      v += w.amp * Math.sin(x * w.fx + w.px) * Math.cos(y * w.fy + w.py);
      total += w.amp;
    }
    return v / total;
  };
}
