// Tidewrack Isle — weather and light: rain squalls that wash new shellfish
// ashore, the fog that rolls in ahead of a storm surge, moonlight at night.
import { CFG } from './config.js';
import { isNight, secondsToSurge } from './world.js';
import { washUp } from './world.js';
import { mulberry32 } from './random.js';

export function newWeather(seed) {
  return {
    rain: 0, // 0..1 intensity
    rainT: 8 + mulberry32(seed + 55)() * 20, // seconds to the next squall
    squallT: 0,
    fog: 0, // 0..1, thickens before the surge
    drops: [],
  };
}

// 0 = noon, 1 = deep night. Drives the sky tint and the moon.
export function darkness(timeOfDay) {
  const day = CFG.daySeconds;
  if (timeOfDay < day * 0.85) return 0;
  if (timeOfDay < day) return (timeOfDay - day * 0.85) / (day * 0.15) * 0.55;
  const night = CFG.dayLength - day;
  const u = (timeOfDay - day) / night;
  return 0.55 + 0.45 * Math.sin(u * Math.PI);
}

export function tickWeather(state, dt) {
  const w = state.weather;
  const rnd = Math.random;
  // Squalls: a burst of rain every so often, washing fresh food ashore.
  if (w.squallT > 0) {
    w.squallT -= dt;
    w.rain = Math.min(1, w.rain + dt * 0.8);
    if (w.squallT <= 0) {
      washUp(state, mulberry32(state.seed + Math.floor(state.time)));
      state.floaters.push({
        x: state.player.x, y: state.player.y - 60,
        text: 'the squall washed shellfish ashore', t: 0, color: '#bfe8ff',
      });
    }
  } else {
    w.rain = Math.max(0, w.rain - dt * 0.4);
    w.rainT -= dt;
    if (w.rainT <= 0) {
      w.squallT = 6 + rnd() * 8;
      w.rainT = 25 + rnd() * 35;
    }
  }
  // Fog is the surge's warning: it thickens as the peak approaches, and the
  // tide-clock turns red with it. The danger is telegraphed before it arrives.
  const toSurge = secondsToSurge(state.timeOfDay);
  const warn = isNight(state.timeOfDay)
    ? Math.max(0, 1 - toSurge / CFG.surgeWarnSeconds)
    : Math.max(0, 1 - toSurge / (CFG.surgeWarnSeconds * 3));
  const targetFog = Math.min(1, warn * 0.9 + (w.rain > 0.3 ? 0.25 : 0));
  w.fog += (targetFog - w.fog) * Math.min(1, dt * 0.5);
  // Rain streaks, recycled around the camera.
  const cam = state.camera;
  while (w.drops.length < 90) {
    w.drops.push({ x: cam.x + rnd() * 1280, y: cam.y + rnd() * 800, v: 520 + rnd() * 260 });
  }
  for (const d of w.drops) {
    d.y += d.v * dt;
    d.x -= d.v * 0.22 * dt;
    if (d.y > cam.y + 820) {
      d.y = cam.y - 20;
      d.x = cam.x + rnd() * 1400;
    }
  }
  state.surgeWarn = toSurge <= CFG.surgeWarnSeconds && toSurge > 0;
}
