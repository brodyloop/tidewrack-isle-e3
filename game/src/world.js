// Tidewrack Isle — the isle itself: terrain height, the tide clock, water
// depth, and where shellfish, driftwood and stone wash up.
import { CFG } from './config.js';
import { makeNoise, mulberry32 } from './random.js';

// Ground height at (x, y), 0 (deep channel) to 1 (camp mound). The camp sits
// on the only high ground; everything else floods when the surge comes.
export function groundHeight(noise, x, y) {
  const n = noise(x, y);
  let h = 0.52 + n * 0.22;
  // Camp mound: the one patch of ground that stays dry in a day tide.
  const dc = Math.hypot(x - CFG.campX, y - CFG.campY);
  h += 0.34 * Math.exp(-(dc * dc) / (2 * 260 * 260));
  // Deep channels along the north and east edges: the sea's front door.
  const dn = Math.min(y, CFG.worldW - x);
  h -= 0.22 * Math.exp(-(dn * dn) / (2 * 190 * 190));
  // A low shellfish bed to the south-west, exposed only at low tide.
  const db = Math.hypot(x - 420, y - 1250);
  h += 0.10 * Math.exp(-(db * db) / (2 * 300 * 300));
  return Math.max(0.02, Math.min(1, h));
}

// Tide height (0..1) for a time-of-day in seconds. Low at midday, a modest
// high tide at dusk, and a storm surge that peaks in the middle of the night.
export function tideAt(timeOfDay) {
  const day = CFG.daySeconds;
  const night = CFG.dayLength - day;
  if (timeOfDay < day) {
    // Day: ebb at noon, rising toward dusk.
    const u = timeOfDay / day; // 0 dawn -> 1 dusk
    return CFG.tideLow + (CFG.tideDayHigh - CFG.tideLow) * (0.5 - 0.5 * Math.cos(u * Math.PI));
  }
  // Night: surge climbs fast, peaks mid-night, falls toward dawn.
  const u = (timeOfDay - day) / night;
  const surge = Math.sin(u * Math.PI);
  return CFG.tideDayHigh + (CFG.tideSurgeHigh - CFG.tideDayHigh) * surge;
}

export function isNight(timeOfDay) {
  return timeOfDay >= CFG.daySeconds;
}

// Seconds until the next surge peak (0 while the surge is running).
export function secondsToSurge(timeOfDay) {
  const day = CFG.daySeconds;
  const night = CFG.dayLength - day;
  if (timeOfDay < day) return day - timeOfDay + night / 2;
  const u = (timeOfDay - day) / night;
  if (u < 0.5) return (0.5 - u) * night;
  return 0;
}

// Depth of water at a point: <= 0 is dry sand, < 0.18 is a wade, more is a swim.
export function waterDepth(state, x, y) {
  return state.tide - groundHeight(state.noise, x, y);
}

export function isDeepWater(state, x, y) {
  return waterDepth(state, x, y) > 0.18;
}

export function isOnStilt(state, x, y) {
  for (const b of state.builds) {
    if (b.kind === 'stilt' && Math.abs(x - b.x) < 95 && Math.abs(y - b.y) < 70) return true;
  }
  return false;
}

// Scatter the isle's resources for a fresh run. Shellfish and driftwood sit
// on the low flats and the tide line, so low tide is gathering time.
export function scatterResources(state) {
  const rnd = mulberry32(state.seed + 7);
  state.resources = [];
  const place = (type, count, minH, maxH) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard++ < 4000) {
      const x = 90 + rnd() * (CFG.worldW - 180);
      const y = 90 + rnd() * (CFG.worldH - 180);
      const h = groundHeight(state.noise, x, y);
      if (h < minH || h > maxH) continue;
      if (Math.hypot(x - CFG.campX, y - CFG.campY) < 130) continue;
      state.resources.push({ type, x, y, bob: rnd() * Math.PI * 2 });
      placed++;
    }
  };
  place('shellfish', CFG.shellfishCount, 0.30, 0.62);
  place('driftwood', CFG.driftwoodCount, 0.30, 0.66);
  place('stone', CFG.stoneCount, 0.45, 0.85);
}

// A few more shellfish and a driftwood wash up with every rain squall.
export function washUp(state, rnd) {
  for (let i = 0; i < 4; i++) {
    const x = 90 + rnd() * (CFG.worldW - 180);
    const y = 90 + rnd() * (CFG.worldH - 180);
    const h = groundHeight(state.noise, x, y);
    if (h < 0.30 || h > 0.62) continue;
    state.resources.push({ type: i < 3 ? 'shellfish' : 'driftwood', x, y, bob: 0 });
  }
}
