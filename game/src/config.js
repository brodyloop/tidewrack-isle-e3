// Tidewrack Isle — tuning constants. One place holds every number so the
// tide, the hunger clock and the build costs stay in balance.
export const CFG = {
  // World
  worldW: 2400,
  worldH: 1600,
  campX: 1200,
  campY: 800,
  // A full day is 240 s: 150 s of daylight, 90 s of night. Every night the
  // tide floods higher than any day tide (the storm surge).
  dayLength: 240,
  daySeconds: 150,
  // Tide: 0 = lowest ebb, 1 = storm-surge peak. Day high tide peaks at 0.62,
  // night surge peaks at 0.95.
  tideLow: 0.28,
  tideDayHigh: 0.62,
  tideSurgeHigh: 0.95,
  surgeWarnSeconds: 20,
  // Player
  walkSpeed: 175,
  wadeSpeed: 95,
  swimSpeed: 48,
  raftSpeed: 210,
  gatherRadius: 46,
  // Survival clocks (seconds)
  hungerDrain: 100 / 150, // full belly empties in ~150 s
  starveDps: 3,
  deepWaterDps: 4,
  crabBite: 4,
  lightDrainDps: 2,
  // Food
  shellfishFood: 16,
  crabFood: 34,
  // Build costs (driftwood is the shared currency: fuel AND shelter)
  cost: { stilt: 6, fire: 3, trap: 2, raft: 8 },
  trapBait: 1, // shellfish spent as bait
  fireBurnSeconds: 25, // one driftwood keeps the signal fire lit this long
  fireRadius: 280,
  trapCatchSeconds: 30,
  trapCapacity: 2,
  // Creatures
  crabCount: 14,
  lightCount: 5,
  lightSpeed: 42,
  crabSpeed: 55,
  crabNightSpeed: 95,
  // Win: survive three full days on the isle.
  daysToWin: 3,
  // Spawn
  shellfishCount: 26,
  driftwoodCount: 18,
  stoneCount: 8,
};
