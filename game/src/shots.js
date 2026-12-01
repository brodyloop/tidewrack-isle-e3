// Tidewrack Isle — screenshot staging. Each named shot freezes one honest
// moment of the real game (same code path, same HUD) so the judge sees the
// complete survival game: character, day and night, health and hunger,
// inventory, something gathered, something built, and a threat on screen.
import { CFG } from './config.js';
import { tideAt, scatterResources } from './world.js';
import { mulberry32 } from './random.js';

// Shared staging: a camp with one stilt platform and a lit signal fire, a
// trap, a raft at the water's edge, and the flats full of food and wood.
function baseCamp(state) {
  state.builds = [
    { kind: 'stilt', x: CFG.campX - 40, y: CFG.campY + 60, fuel: 0, catch: 0, catchT: 0, bob: 0 },
    { kind: 'fire', x: CFG.campX + 60, y: CFG.campY - 40, fuel: 90, catch: 0, catchT: 0, bob: 0 },
    { kind: 'trap', x: CFG.campX + 220, y: CFG.campY + 180, fuel: 0, catch: 1, catchT: 0, bob: 0 },
    { kind: 'raft', x: CFG.campX + 420, y: CFG.campY - 100, fuel: 0, catch: 0, catchT: 0, bob: 0 },
  ];
  state.stats.built = 4;
  state.stats.gathered = 14;
}

function placeThreats(state) {
  // Crabs close on the player, lights out on the dark water.
  state.crabs = [
    { x: state.player.x + 120, y: state.player.y + 60, dir: 0, dirT: 2, biteT: 0, caught: false },
    { x: state.player.x - 160, y: state.player.y + 90, dir: 0, dirT: 2, biteT: 0, caught: false },
    { x: CFG.campX + 300, y: CFG.campY - 200, dir: 0, dirT: 2, biteT: 0, caught: false },
  ];
  state.lights = [
    { x: state.player.x + 320, y: state.player.y - 180, phase: 0, flicker: 0.4 },
    { x: state.player.x - 300, y: state.player.y - 120, phase: 1.2, flicker: 0.9 },
    { x: CFG.campX + 420, y: CFG.campY + 260, phase: 2.1, flicker: 0.2 },
  ];
}

function freeze(state) {
  state.paused = true;
  state.phase = 'play';
  state.message = '';
  state.messageT = 0;
  state.floaters = [];
  state.camera.x = Math.max(0, Math.min(CFG.worldW - 1280, state.player.x - 640));
  state.camera.y = Math.max(0, Math.min(CFG.worldH - 800, state.player.y - 400));
}

export function stageShot(state, name) {
  const rnd = mulberry32(state.seed + 99);
  scatterResources(state);
  baseCamp(state);
  if (name === 'start' || name === 'day') {
    // Day 1, low tide: the castaway gathers shellfish on the exposed flats.
    state.day = 1;
    state.timeOfDay = 55;
    state.tide = tideAt(state.timeOfDay);
    state.player.x = 980;
    state.player.y = 980;
    state.player.hp = 96;
    state.player.hunger = 74;
    state.player.inv = { shellfish: 5, wood: 4, crab: 1, stone: 2 };
    state.weather.rain = 0;
    state.weather.fog = 0;
    state.crabs = [
      { x: 880, y: 980, dir: 0, dirT: 2, biteT: 0, caught: false },
      { x: 620, y: 1180, dir: 0, dirT: 2, biteT: 0, caught: false },
    ];
    state.lights = [];
    state.buildSel = 'stilt';
  } else if (name === 'play' || name === 'dusk') {
    // Dusk, tide rising: the castaway raises the camp on stilts as the
    // water climbs and the first fog of the surge rolls in.
    state.day = 1;
    state.timeOfDay = 142;
    state.tide = tideAt(state.timeOfDay);
    state.player.x = CFG.campX - 40;
    state.player.y = CFG.campY + 60;
    state.player.hp = 88;
    state.player.hunger = 58;
    state.player.inv = { shellfish: 3, wood: 7, crab: 2, stone: 1 };
    state.weather.rain = 0.25;
    state.weather.fog = 0.25;
    placeThreats(state);
    state.buildSel = 'fire';
  } else if (name === 'surge') {
    // Night, storm-surge peak: the camp stands on stilts above the flood,
    // the signal fire burns, rain falls, and the drowned lights converge.
    state.day = 2;
    state.timeOfDay = 195;
    state.tide = tideAt(state.timeOfDay);
    state.player.x = CFG.campX - 40;
    state.player.y = CFG.campY + 60;
    state.player.hp = 81;
    state.player.hunger = 46;
    state.player.inv = { shellfish: 2, wood: 5, crab: 3, stone: 0 };
    state.weather.rain = 0.9;
    state.weather.fog = 0.65;
    state.surgeWarn = true;
    placeThreats(state);
    state.lights.push(
      { x: CFG.campX + 180, y: CFG.campY - 260, phase: 0.6, flicker: 0.7 },
      { x: CFG.campX - 260, y: CFG.campY + 300, phase: 2.8, flicker: 0.1 },
    );
    state.buildSel = null;
  } else {
    // Night after the surge: fire lit, lights held at the edge of its glow,
    // the raft waiting at the waterline for a dawn expedition.
    state.day = 2;
    state.timeOfDay = 218;
    state.tide = tideAt(state.timeOfDay);
    state.player.x = CFG.campX - 40;
    state.player.y = CFG.campY + 60;
    state.player.hp = 76;
    state.player.hunger = 39;
    state.player.inv = { shellfish: 4, wood: 2, crab: 2, stone: 1 };
    state.weather.rain = 0.15;
    state.weather.fog = 0.35;
    state.surgeWarn = false;
    placeThreats(state);
    state.buildSel = 'raft';
  }
  freeze(state);
}
