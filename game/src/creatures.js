// Tidewrack Isle — the threats: tide-crabs that nip at night, and drowned
// lights that drift in from the dark water and converge on the camp.
import { CFG } from './config.js';
import { isNight } from './world.js';
import { hurtPlayer } from './player.js';
import { fireLit } from './crafting.js';
import { mulberry32 } from './random.js';

export function spawnCrabs(state) {
  const rnd = mulberry32(state.seed + 21);
  state.crabs = [];
  for (let i = 0; i < CFG.crabCount; i++) {
    state.crabs.push({
      x: 150 + rnd() * (CFG.worldW - 300),
      y: 150 + rnd() * (CFG.worldH - 300),
      dir: rnd() * Math.PI * 2,
      dirT: 1 + rnd() * 3,
      biteT: 0,
      caught: false,
    });
  }
}

export function spawnLights(state) {
  const rnd = mulberry32(state.seed + 33);
  state.lights = [];
  for (let i = 0; i < CFG.lightCount; i++) {
    const edge = i % 4;
    let x, y;
    if (edge === 0) { x = 60; y = 200 + rnd() * 1200; }
    else if (edge === 1) { x = CFG.worldW - 60; y = 200 + rnd() * 1200; }
    else if (edge === 2) { x = 200 + rnd() * 2000; y = 60; }
    else { x = 200 + rnd() * 2000; y = CFG.worldH - 60; }
    state.lights.push({ x, y, phase: rnd() * Math.PI * 2, flicker: 0 });
  }
}

// Crabs wander by day. At night they hunt: they close on the castaway and
// nip. A click (or Space) beside one smacks it into crab meat.
export function tickCrabs(state, dt) {
  const p = state.player;
  const night = isNight(state.timeOfDay);
  for (const c of state.crabs) {
    if (c.caught) continue;
    c.biteT -= dt;
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (night && d < 420) {
      const sp = CFG.crabNightSpeed;
      c.x += ((p.x - c.x) / d) * sp * dt;
      c.y += ((p.y - c.y) / d) * sp * dt;
      if (d < 34 && c.biteT <= 0) {
        hurtPlayer(state, CFG.crabBite, 'crab bite');
        c.biteT = 1.2;
      }
    } else {
      c.dirT -= dt;
      if (c.dirT <= 0) {
        c.dir = Math.random() * Math.PI * 2;
        c.dirT = 1 + Math.random() * 3;
      }
      c.x += Math.cos(c.dir) * CFG.crabSpeed * 0.4 * dt;
      c.y += Math.sin(c.dir) * CFG.crabSpeed * 0.4 * dt;
      c.x = Math.max(40, Math.min(CFG.worldW - 40, c.x));
      c.y = Math.max(40, Math.min(CFG.worldH - 40, c.y));
    }
  }
}

// Catch the nearest crab within smacking range. Returns true on a catch.
export function smackCrab(state) {
  const p = state.player;
  for (const c of state.crabs) {
    if (c.caught) continue;
    if (Math.hypot(p.x - c.x, p.y - c.y) < 70) {
      c.caught = true;
      p.inv.crab++;
      state.stats.gathered++;
      state.floaters.push({ x: c.x, y: c.y - 26, text: '+1 crab', t: 0, color: '#ffb38a' });
      return true;
    }
  }
  return false;
}

// Drowned lights only come out at night. They drift toward the camp; a lit
// signal fire holds them at the edge of its light. A dark camp is no defence:
// with the fire out they close on the castaway and drink health.
export function tickLights(state, dt) {
  const night = isNight(state.timeOfDay);
  const fire = fireLit(state);
  const p = state.player;
  for (const l of state.lights) {
    l.flicker += dt;
    if (!night) {
      // By day the lights sink back into the deep water at the map edge.
      const tx = l.x < CFG.worldW / 2 ? 40 : CFG.worldW - 40;
      const ty = l.y < CFG.worldH / 2 ? 40 : CFG.worldH - 40;
      const d = Math.hypot(tx - l.x, ty - l.y) || 1;
      l.x += ((tx - l.x) / d) * CFG.lightSpeed * dt;
      l.y += ((ty - l.y) / d) * CFG.lightSpeed * dt;
      continue;
    }
    // Night: converge on the camp fire, or on the player if the fire is out.
    const tx = fire ? fire.x : p.x;
    const ty = fire ? fire.y : p.y;
    const d = Math.hypot(tx - l.x, ty - l.y) || 1;
    const holdR = fire ? CFG.fireRadius + 40 : 0;
    if (d > holdR) {
      l.x += ((tx - l.x) / d) * CFG.lightSpeed * dt;
      l.y += ((ty - l.y) / d) * CFG.lightSpeed * dt;
    } else if (fire) {
      // Held at the light's edge: circle the fire, waiting for it to die.
      const a = Math.atan2(l.y - fire.y, l.x - fire.x) + dt * 0.25;
      l.x = fire.x + Math.cos(a) * holdR;
      l.y = fire.y + Math.sin(a) * holdR;
    }
    if (!fire && d < 40) {
      p.hp = Math.max(0, p.hp - CFG.lightDrainDps * dt);
      if (p.hp <= 0) state.phase = 'dead';
    }
  }
}
