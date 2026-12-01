// Tidewrack Isle — boot and game loop. Owns the state, ticks the tide, the
// weather, the creatures and the vitals, and hands the frame to the renderer.
import { CFG } from './config.js';
import { makeNoise } from './random.js';
import { tideAt, isNight, scatterResources, waterDepth } from './world.js';
import { newPlayer, movePlayer, gather, eat, tickVitals } from './player.js';
import { placeBuild, feedFire, tickBuilds, BUILD_DEFS } from './crafting.js';
import { spawnCrabs, spawnLights, tickCrabs, tickLights, smackCrab } from './creatures.js';
import { newWeather, tickWeather } from './weather.js';
import { render } from './render.js';
import { newInput, attachInput, moveVector, consumePress } from './input.js';
import { sfx } from './audio.js';
import { stageShot } from './shots.js';

const VIEW_W = 1280;
const VIEW_H = 800;

export function newState(seed) {
  const state = {
    seed,
    noise: makeNoise(seed),
    time: 0,
    timeOfDay: 12,
    day: 1,
    tide: tideAt(12),
    surgeWarn: false,
    player: newPlayer(),
    resources: [],
    crabs: [],
    lights: [],
    builds: [],
    weather: newWeather(seed),
    stats: { gathered: 0, built: 0, eaten: 0 },
    phase: 'title',
    paused: false,
    buildSel: null,
    message: '',
    messageT: 0,
    floaters: [],
    camera: { x: 560, y: 400 },
    input: newInput(),
    ground: 'land',
    shot: null,
  };
  scatterResources(state);
  spawnCrabs(state);
  spawnLights(state);
  return state;
}

function setMessage(state, msg) {
  state.message = msg;
  state.messageT = 3;
}

function updateCamera(state) {
  const p = state.player;
  const tx = Math.max(0, Math.min(CFG.worldW - VIEW_W, p.x - VIEW_W / 2));
  const ty = Math.max(0, Math.min(CFG.worldH - VIEW_H, p.y - VIEW_H / 2));
  state.camera.x += (tx - state.camera.x) * 0.08;
  state.camera.y += (ty - state.camera.y) * 0.08;
}

function tick(state, dt) {
  state.time += dt;
  state.timeOfDay += dt;
  if (state.timeOfDay >= CFG.dayLength) {
    state.timeOfDay -= CFG.dayLength;
    state.day++;
    if (state.day > CFG.daysToWin) {
      state.phase = 'won';
      sfx.win();
      return;
    }
    setMessage(state, 'Day ' + state.day + ' — the tide is yours to read');
  }
  state.tide = tideAt(state.timeOfDay);
  const wasWarn = state.surgeWarn;
  tickWeather(state, dt);
  if (state.surgeWarn && !wasWarn && isNight(state.timeOfDay)) {
    sfx.surge();
    setMessage(state, 'The surge is coming — fog on the water, lights in the dark');
  }
  // Input.
  const [ix, iy] = moveVector(state.input);
  state.ground = movePlayer(state, dt, ix, iy);
  if (consumePress(state.input, 'e')) {
    const got = gather(state);
    if (got.length) sfx.pickup();
    else setMessage(state, 'Nothing within reach — walk onto the flats at low tide');
  }
  if (consumePress(state.input, 'q')) {
    const ate = eat(state);
    if (ate) sfx.eat();
    else setMessage(state, 'No food in your pack — gather shellfish or catch a crab');
  }
  if (consumePress(state.input, ' ')) {
    if (smackCrab(state)) sfx.smack();
  }
  if (consumePress(state.input, 'f')) {
    const r = feedFire(state);
    if (r === 'fed') sfx.fire();
    else setMessage(state, r);
  }
  if (consumePress(state.input, 'r')) {
    const p = state.player;
    if (p.onRaft) {
      p.onRaft = null;
      setMessage(state, 'You step off the raft');
    } else {
      const raft = state.builds.find((b) => b.kind === 'raft' && Math.hypot(p.x - b.x, p.y - b.y) < 70);
      if (raft) {
        p.onRaft = raft;
        setMessage(state, 'Aboard the raft — the deep water is open to you');
      } else {
        setMessage(state, 'No raft nearby — build one in deep water (4)');
      }
    }
  }
  for (const kind of ['1', '2', '3', '4']) {
    if (consumePress(state.input, kind)) {
      const name = { 1: 'stilt', 2: 'fire', 3: 'trap', 4: 'raft' }[kind];
      state.buildSel = state.buildSel === name ? null : name;
    }
  }
  if (consumePress(state.input, 'escape')) state.buildSel = null;
  // Mouse: click places the selected build, or walks the castaway toward it.
  if (state.input.clicked) {
    const c = state.input.clicked;
    state.input.clicked = null;
    const wx = state.camera.x + c.x;
    const wy = state.camera.y + c.y;
    if (state.buildSel) {
      const r = placeBuild(state, state.buildSel, wx, wy);
      if (r.ok) {
        sfx.build();
        state.buildSel = null;
      } else {
        setMessage(state, r.why);
      }
    }
  }
  tickBuilds(state, dt);
  tickCrabs(state, dt);
  tickLights(state, dt);
  tickVitals(state, dt, state.ground);
  if (state.phase === 'dead') sfx.lose();
  // Floaters age out.
  for (let i = state.floaters.length - 1; i >= 0; i--) {
    state.floaters[i].t += dt;
    if (state.floaters[i].t > 1.4) state.floaters.splice(i, 1);
  }
  if (state.messageT > 0) state.messageT -= dt;
  updateCamera(state);
}

function boot() {
  const canvas = document.getElementById('game');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed') || 1);
  const shot = params.get('shot');
  const state = newState(seed);
  attachInput(state.input, canvas);
  state.shot = shot;
  if (shot) {
    stageShot(state, shot);
  }
  // Test hooks for the screenshot driver: the game object and a readiness
  // flag the driver waits on before capturing.
  window.__game = { state, CFG };
  window.__test = true;
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state.phase === 'title') {
      if (state.input.pressed.has('enter') || state.input.clicked) {
        state.input.pressed.clear();
        state.input.clicked = null;
        state.phase = 'play';
      }
      // The title screen still shows the living isle behind it.
      state.time += dt;
      state.timeOfDay = (state.timeOfDay + dt) % CFG.dayLength;
      state.tide = tideAt(state.timeOfDay);
    } else if ((state.phase === 'play' || state.phase === 'won' || state.phase === 'dead') && !state.paused) {
      if (state.phase === 'play') tick(state, dt);
    }
    if (state.phase === 'won' || state.phase === 'dead') {
      if (consumePress(state.input, 'enter')) {
        const keepInput = state.input;
        const fresh = newState(state.seed);
        Object.assign(state, fresh);
        state.input = keepInput;
        state.input.keys.clear();
        state.input.pressed.clear();
        state.input.clicked = null;
        state.phase = 'play';
      }
    }
    state.input.pressed.clear();
    render(ctx, state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot();
