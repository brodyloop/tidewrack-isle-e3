// Tidewrack Isle — the castaway: movement across sand and water, gathering
// by hand, eating, and taking damage from hunger, deep water and bites.
import { CFG } from './config.js';
import { waterDepth, isOnStilt, isDeepWater } from './world.js';

export function newPlayer() {
  return {
    x: CFG.campX,
    y: CFG.campY + 150,
    vx: 0,
    vy: 0,
    face: 1, // 1 right, -1 left
    hp: 100,
    hunger: 82,
    inv: { shellfish: 2, wood: 3, crab: 0, stone: 1 },
    onRaft: null, // raft build the player is riding, or null
    moving: false,
    hurtT: 0,
    eatT: 0,
  };
}

function clampToWorld(p) {
  p.x = Math.max(30, Math.min(CFG.worldW - 30, p.x));
  p.y = Math.max(30, Math.min(CFG.worldH - 30, p.y));
}

// One movement step. Returns 'land' | 'wade' | 'deep' for the tile stood on.
export function movePlayer(state, dt, ix, iy) {
  const p = state.player;
  const depth = waterDepth(state, p.x, p.y);
  const onStilt = isOnStilt(state, p.x, p.y);
  let speed = CFG.walkSpeed;
  let ground = 'land';
  if (!onStilt) {
    if (depth > 0.18) {
      speed = p.onRaft ? CFG.raftSpeed : CFG.swimSpeed;
      ground = 'deep';
    } else if (depth > 0) {
      speed = p.onRaft ? CFG.raftSpeed : CFG.wadeSpeed;
      ground = 'wade';
    }
  }
  if (p.onRaft) {
    // A raft only floats: it will not drag across dry sand.
    if (depth <= 0 && !onStilt) speed = CFG.walkSpeed * 0.4;
    ground = depth > 0 ? 'deep' : 'land';
  }
  const len = Math.hypot(ix, iy);
  p.moving = len > 0.01;
  if (p.moving) {
    p.x += (ix / len) * speed * dt;
    p.y += (iy / len) * speed * dt;
    if (Math.abs(ix) > 0.05) p.face = ix > 0 ? 1 : -1;
  }
  clampToWorld(p);
  return ground;
}

// Pick up whatever lies within reach. Returns a list of what was gathered.
export function gather(state) {
  const p = state.player;
  const got = [];
  for (let i = state.resources.length - 1; i >= 0; i--) {
    const r = state.resources[i];
    if (Math.hypot(r.x - p.x, r.y - p.y) < CFG.gatherRadius) {
      if (r.type === 'shellfish') p.inv.shellfish++;
      if (r.type === 'driftwood') p.inv.wood++;
      if (r.type === 'stone') p.inv.stone++;
      state.stats.gathered++;
      state.floaters.push({ x: r.x, y: r.y, text: '+1 ' + r.type, t: 0, color: '#ffe9a8' });
      state.resources.splice(i, 1);
      got.push(r.type);
    }
  }
  return got;
}

// Eat the best food on hand. Shellfish sate a little, crab meat a lot.
export function eat(state) {
  const p = state.player;
  if (p.inv.crab > 0) {
    p.inv.crab--;
    p.hunger = Math.min(100, p.hunger + CFG.crabFood);
    p.eatT = 0.4;
    state.stats.eaten++;
    state.floaters.push({ x: p.x, y: p.y - 30, text: 'ate crab +' + CFG.crabFood, t: 0, color: '#ffb38a' });
    return 'crab';
  }
  if (p.inv.shellfish > 0) {
    p.inv.shellfish--;
    p.hunger = Math.min(100, p.hunger + CFG.shellfishFood);
    p.eatT = 0.4;
    state.stats.eaten++;
    state.floaters.push({ x: p.x, y: p.y - 30, text: 'ate shellfish +' + CFG.shellfishFood, t: 0, color: '#ffe9a8' });
    return 'shellfish';
  }
  return null;
}

export function hurtPlayer(state, amount, why) {
  const p = state.player;
  if (p.hurtT > 0.25) return; // brief mercy window so one bite is one bite
  p.hp = Math.max(0, p.hp - amount);
  p.hurtT = 0.5;
  state.floaters.push({ x: p.x, y: p.y - 34, text: '-' + amount + ' ' + why, t: 0, color: '#ff7a6b' });
}

// Hunger, drowning and starvation, ticked every frame.
export function tickVitals(state, dt, ground) {
  const p = state.player;
  p.hunger = Math.max(0, p.hunger - CFG.hungerDrain * dt);
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.eatT > 0) p.eatT -= dt;
  const dry = isOnStilt(state, p.x, p.y);
  if (ground === 'deep' && !dry && !p.onRaft) {
    p.hp = Math.max(0, p.hp - CFG.deepWaterDps * dt);
  }
  if (p.hunger <= 0) {
    p.hp = Math.max(0, p.hp - CFG.starveDps * dt);
  }
  if (p.hp <= 0) state.phase = 'dead';
}
