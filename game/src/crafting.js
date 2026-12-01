// Tidewrack Isle — building: stilt platforms that keep the camp dry in a
// surge, the signal fire that holds the drowned lights off, crab traps, and
// the raft. Every build spends driftwood — the same wood that feeds the fire.
import { CFG } from './config.js';
import { isDeepWater } from './world.js';

export const BUILD_DEFS = {
  stilt: { name: 'Stilt platform', cost: CFG.cost.stilt, key: '1', desc: 'Dry ground in the surge' },
  fire: { name: 'Signal fire', cost: CFG.cost.fire, key: '2', desc: 'Light holds off drowned lights' },
  trap: { name: 'Crab trap', cost: CFG.cost.trap, key: '3', desc: 'Baits a crab while you work' },
  raft: { name: 'Raft', cost: CFG.cost.raft, key: '4', desc: 'Cross deep water to the far beds' },
};

export function canAfford(state, kind) {
  const def = BUILD_DEFS[kind];
  if (state.player.inv.wood < def.cost) return false;
  if (kind === 'trap' && state.player.inv.shellfish < CFG.trapBait) return false;
  return true;
}

// Place a build at (x, y). Returns the build or null with a reason.
export function placeBuild(state, kind, x, y) {
  const def = BUILD_DEFS[kind];
  if (!canAfford(state, kind)) return { ok: false, why: 'need ' + def.cost + ' driftwood' };
  if (kind === 'stilt') {
    if (Math.hypot(x - CFG.campX, y - CFG.campY) > 420) {
      return { ok: false, why: 'stilts go by the camp' };
    }
  }
  if (kind === 'raft' && !isDeepWater(state, x, y)) {
    return { ok: false, why: 'launch the raft in deep water' };
  }
  if (kind === 'fire') {
    if (state.builds.some((b) => b.kind === 'fire')) {
      return { ok: false, why: 'one signal fire is enough' };
    }
  }
  state.player.inv.wood -= def.cost;
  if (kind === 'trap') state.player.inv.shellfish -= CFG.trapBait;
  const build = { kind, x, y, fuel: kind === 'fire' ? CFG.fireBurnSeconds : 0, catch: 0, catchT: 0, bob: 0 };
  state.builds.push(build);
  state.stats.built++;
  state.floaters.push({ x, y: y - 40, text: 'built ' + def.name, t: 0, color: '#bfe8ff' });
  return { ok: true, build };
}

// The signal fire burns one driftwood per fireBurnSeconds. Feed it (F) near
// the fire to keep the light — and the safety — alive.
export function feedFire(state) {
  const p = state.player;
  const fire = state.builds.find((b) => b.kind === 'fire');
  if (!fire) return 'no fire built yet';
  if (Math.hypot(p.x - fire.x, p.y - fire.y) > 130) return 'stand by the fire to feed it';
  if (p.inv.wood < 1) return 'no driftwood to burn';
  p.inv.wood--;
  fire.fuel += CFG.fireBurnSeconds;
  state.floaters.push({ x: fire.x, y: fire.y - 50, text: '+fire', t: 0, color: '#ffb347' });
  return 'fed';
}

export function fireLit(state) {
  const fire = state.builds.find((b) => b.kind === 'fire');
  return fire && fire.fuel > 0 ? fire : null;
}

// Tick builds: burn the fire down, let traps catch crabs.
export function tickBuilds(state, dt) {
  for (const b of state.builds) {
    if (b.kind === 'fire' && b.fuel > 0) b.fuel -= dt;
    if (b.kind === 'trap') {
      b.catchT += dt;
      if (b.catchT >= CFG.trapCatchSeconds && b.catch < CFG.trapCapacity) {
        b.catch++;
        b.catchT = 0;
        state.floaters.push({ x: b.x, y: b.y - 30, text: 'trap caught a crab', t: 0, color: '#ffb38a' });
      }
    }
  }
  // Collect trap catches by walking over the trap.
  const p = state.player;
  for (const b of state.builds) {
    if (b.kind === 'trap' && b.catch > 0 && Math.hypot(p.x - b.x, p.y - b.y) < 60) {
      p.inv.crab += b.catch;
      state.stats.gathered += b.catch;
      state.floaters.push({ x: b.x, y: b.y - 30, text: '+' + b.catch + ' crab', t: 0, color: '#ffb38a' });
      b.catch = 0;
    }
  }
}
