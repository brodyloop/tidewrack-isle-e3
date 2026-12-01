// Tidewrack Isle — everything the eye sees: sand, tide water, the camp, the
// creatures, the firelight, the weather, and the HUD drawn in tidal art
// (a tide-clock dial, shell-and-wave bars, a driftwood inventory rail).
import { CFG } from './config.js';
import { groundHeight, waterDepth, isNight, secondsToSurge, isOnStilt } from './world.js';
import { darkness } from './weather.js';
import { BUILD_DEFS, fireLit } from './crafting.js';

const VIEW_W = 1280;
const VIEW_H = 800;

// ---- helpers ---------------------------------------------------------------
function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

// ---- world -----------------------------------------------------------------
function drawSand(ctx, state) {
  const cam = state.camera;
  const S = 40;
  const x0 = Math.max(0, Math.floor(cam.x / S) * S);
  const y0 = Math.max(0, Math.floor(cam.y / S) * S);
  const x1 = Math.min(CFG.worldW, cam.x + VIEW_W + S);
  const y1 = Math.min(CFG.worldH, cam.y + VIEW_H + S);
  for (let ty = y0; ty < y1; ty += S) {
    for (let tx = x0; tx < x1; tx += S) {
      const h = groundHeight(state.noise, tx + S / 2, ty + S / 2);
      // Dry sand pales; low ground darkens wet before the water covers it.
      const wet = Math.max(0, Math.min(1, (state.tide - h + 0.12) * 3));
      const r = Math.round(216 - wet * 34);
      const g = Math.round(192 - wet * 28);
      const b = Math.round(138 - wet * 18);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(tx, ty, S, S);
      // Speckles so the flats read as sand, not flat colour.
      const n = ((tx * 7 + ty * 13) % 3 + 3) % 3;
      ctx.fillStyle = 'rgba(120,95,50,0.22)';
      for (let i = 0; i < n; i++) {
        const sx = tx + ((i * 37 + ty) % (S - 4)) + 2;
        const sy = ty + ((i * 53 + tx) % (S - 4)) + 2;
        ctx.fillRect(sx, sy, 2, 2);
      }
    }
  }
}

function drawWater(ctx, state) {
  const cam = state.camera;
  const S = 40;
  const x0 = Math.max(0, Math.floor(cam.x / S) * S);
  const y0 = Math.max(0, Math.floor(cam.y / S) * S);
  const x1 = Math.min(CFG.worldW, cam.x + VIEW_W + S);
  const y1 = Math.min(CFG.worldH, cam.y + VIEW_H + S);
  const t = state.time;
  for (let ty = y0; ty < y1; ty += S) {
    for (let tx = x0; tx < x1; tx += S) {
      const d = waterDepth(state, tx + S / 2, ty + S / 2);
      if (d <= 0) continue;
      const deep = Math.min(1, d / 0.5);
      const a = 0.30 + deep * 0.40;
      ctx.fillStyle = `rgba(38,110,140,${a.toFixed(2)})`;
      ctx.fillRect(tx, ty, S, S);
      if (deep > 0.25) {
        // Slow wave lines on deep water.
        ctx.strokeStyle = 'rgba(190,235,245,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 2; i++) {
          const wy = ty + 12 + i * 20 + Math.sin(t * 1.2 + tx * 0.02 + i) * 3;
          ctx.moveTo(tx + 4, wy);
          ctx.quadraticCurveTo(tx + 20, wy - 4, tx + 36, wy);
        }
        ctx.stroke();
      }
    }
  }
}

function drawCamp(ctx, state) {
  // The camp mound: a ring of stones and the old fire pit at its heart.
  ctx.fillStyle = '#c9a26b';
  circle(ctx, CFG.campX, CFG.campY, 120);
  ctx.strokeStyle = '#8a6f3f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(CFG.campX, CFG.campY, 120, 0, Math.PI * 2);
  ctx.stroke();
  // Stone ring.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.fillStyle = '#9a9a92';
    circle(ctx, CFG.campX + Math.cos(a) * 96, CFG.campY + Math.sin(a) * 96, 7);
  }
  // A weathered signpost: the isle's name, carved, not a commercial one.
  ctx.fillStyle = '#6b4a26';
  ctx.fillRect(CFG.campX - 70, CFG.campY - 150, 8, 44);
  ctx.fillStyle = '#8a5f30';
  ctx.fillRect(CFG.campX - 96, CFG.campY - 152, 60, 22);
  ctx.fillStyle = '#f4e3c0';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TIDEWRACK', CFG.campX - 66, CFG.campY - 137);
}

function drawResources(ctx, state) {
  for (const r of state.resources) {
    const bob = Math.sin(state.time * 2 + r.bob) * 2;
    if (r.type === 'shellfish') {
      ctx.fillStyle = '#f2e3c8';
      ctx.beginPath();
      ctx.arc(r.x, r.y + bob, 9, 0, Math.PI, true);
      ctx.fill();
      ctx.strokeStyle = '#c98a7a';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#e8b7a5';
      circle(ctx, r.x - 3, r.y + bob - 2, 2);
      circle(ctx, r.x + 3, r.y + bob - 2, 2);
    } else if (r.type === 'driftwood') {
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r.x - 16, r.y + bob + 4);
      ctx.quadraticCurveTo(r.x, r.y + bob - 8, r.x + 16, r.y + bob + 2);
      ctx.stroke();
      ctx.strokeStyle = '#a67c4d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(r.x - 10, r.y + bob);
      ctx.lineTo(r.x + 8, r.y + bob - 3);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#8d8d84';
      circle(ctx, r.x, r.y + bob, 8);
      ctx.fillStyle = '#b5b5aa';
      circle(ctx, r.x - 2, r.y + bob - 2, 4);
    }
  }
}

function drawBuilds(ctx, state) {
  for (const b of state.builds) {
    if (b.kind === 'stilt') {
      // A platform on four legs, standing clear of the flood.
      ctx.fillStyle = '#5d4126';
      for (const [dx, dy] of [[-80, -55], [80, -55], [-80, 55], [80, 55]]) {
        ctx.fillRect(b.x + dx - 5, b.y + dy - 8, 10, 46);
      }
      ctx.fillStyle = '#a67c4d';
      ctx.fillRect(b.x - 95, b.y - 62, 190, 16);
      ctx.fillStyle = '#8a5f30';
      for (let i = -2; i <= 2; i++) ctx.fillRect(b.x + i * 36 - 2, b.y - 62, 4, 16);
      ctx.fillStyle = '#c9a26b';
      ctx.fillRect(b.x - 95, b.y - 66, 190, 6);
    } else if (b.kind === 'fire') {
      const lit = b.fuel > 0;
      ctx.fillStyle = '#6d6d66';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        circle(ctx, b.x + Math.cos(a) * 22, b.y + Math.sin(a) * 16, 6);
      }
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(b.x - 18, b.y - 4, 36, 7);
      if (lit) {
        const fl = 1 + Math.sin(state.time * 9) * 0.18;
        ctx.fillStyle = '#ff9a2a';
        ctx.beginPath();
        ctx.moveTo(b.x, b.y - 34 * fl);
        ctx.quadraticCurveTo(b.x + 14, b.y - 8, b.x, b.y + 2);
        ctx.quadraticCurveTo(b.x - 14, b.y - 8, b.x, b.y - 34 * fl);
        ctx.fill();
        ctx.fillStyle = '#ffd23e';
        ctx.beginPath();
        ctx.moveTo(b.x, b.y - 22 * fl);
        ctx.quadraticCurveTo(b.x + 8, b.y - 4, b.x, b.y + 2);
        ctx.quadraticCurveTo(b.x - 8, b.y - 4, b.x, b.y - 22 * fl);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(60,50,40,0.8)';
        circle(ctx, b.x, b.y - 6, 8);
      }
    } else if (b.kind === 'trap') {
      // A woven basket trap, slats and all; a caught crab shows inside.
      ctx.fillStyle = '#a67c4d';
      rr(ctx, b.x - 24, b.y - 18, 48, 36, 8);
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(b.x + i * 14, b.y - 18);
        ctx.lineTo(b.x + i * 14, b.y + 18);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(b.x - 24, b.y);
      ctx.lineTo(b.x + 24, b.y);
      ctx.stroke();
      if (b.catch > 0) {
        ctx.fillStyle = '#e2703a';
        circle(ctx, b.x, b.y - 2, 8);
        ctx.fillStyle = '#8a2f1a';
        circle(ctx, b.x - 3, b.y - 4, 2);
        circle(ctx, b.x + 3, b.y - 4, 2);
      }
    } else if (b.kind === 'raft') {
      ctx.fillStyle = '#8a5f30';
      for (let i = -2; i <= 2; i++) {
        rr(ctx, b.x - 42, b.y + i * 14 - 6, 84, 12, 5);
      }
      ctx.fillStyle = '#5d4126';
      ctx.fillRect(b.x - 8, b.y - 34, 6, 68);
      ctx.fillStyle = '#f4e3c0';
      ctx.beginPath();
      ctx.moveTo(b.x - 5, b.y - 32);
      ctx.lineTo(b.x + 26, b.y - 8);
      ctx.lineTo(b.x - 5, b.y - 8);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawCrabs(ctx, state) {
  for (const c of state.crabs) {
    if (c.caught) continue;
    const night = isNight(state.timeOfDay);
    ctx.fillStyle = night ? '#c94f2e' : '#d96b3f';
    circle(ctx, c.x, c.y, 11);
    ctx.fillStyle = '#8a2f1a';
    circle(ctx, c.x - 4, c.y - 3, 2);
    circle(ctx, c.x + 4, c.y - 3, 2);
    // Claws out when hunting.
    ctx.strokeStyle = '#e2703a';
    ctx.lineWidth = 3;
    const reach = night ? 12 : 7;
    ctx.beginPath();
    ctx.moveTo(c.x - 10, c.y + 4);
    ctx.lineTo(c.x - 10 - reach, c.y - 2);
    ctx.moveTo(c.x + 10, c.y + 4);
    ctx.lineTo(c.x + 10 + reach, c.y - 2);
    ctx.stroke();
    // Legs.
    ctx.strokeStyle = '#a34a28';
    ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(c.x - 8 * s, c.y + 6);
      ctx.lineTo(c.x - 16 * s, c.y + 12);
      ctx.stroke();
    }
  }
}

function drawLights(ctx, state) {
  for (const l of state.lights) {
    const night = isNight(state.timeOfDay);
    if (!night) continue;
    const fl = 0.6 + 0.4 * Math.sin(l.flicker * 3 + l.phase);
    const g = ctx.createRadialGradient(l.x, l.y, 2, l.x, l.y, 46);
    g.addColorStop(0, `rgba(170,240,255,${0.85 * fl})`);
    g.addColorStop(0.4, `rgba(120,210,240,${0.35 * fl})`);
    g.addColorStop(1, 'rgba(120,210,240,0)');
    ctx.fillStyle = g;
    circle(ctx, l.x, l.y, 46);
    ctx.fillStyle = `rgba(230,250,255,${fl})`;
    circle(ctx, l.x, l.y - 4, 6);
    // A wisp tail trailing behind the light.
    ctx.strokeStyle = `rgba(170,240,255,${0.5 * fl})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y + 2);
    ctx.quadraticCurveTo(l.x + Math.sin(l.flicker * 2) * 10, l.y + 16, l.x, l.y + 26);
    ctx.stroke();
  }
}

function drawPlayer(ctx, state) {
  const p = state.player;
  const bob = p.moving ? Math.sin(state.time * 12) * 2 : Math.sin(state.time * 2) * 1;
  const hurt = p.hurtT > 0.25;
  const deep = waterDepth(state, p.x, p.y) > 0.18 && !isOnStilt(state, p.x, p.y) && !p.onRaft;
  const ctx2 = ctx;
  // Shadow.
  ctx2.fillStyle = 'rgba(0,0,0,0.25)';
  ctx2.beginPath();
  ctx2.ellipse(p.x, p.y + 16, 16, 6, 0, 0, Math.PI * 2);
  ctx2.fill();
  // Legs (hidden when swimming deep).
  if (!deep) {
    ctx2.strokeStyle = '#3a2c1c';
    ctx2.lineWidth = 5;
    ctx2.lineCap = 'round';
    const step = p.moving ? Math.sin(state.time * 12) * 6 : 0;
    ctx2.beginPath();
    ctx2.moveTo(p.x - 4, p.y + 4);
    ctx2.lineTo(p.x - 4 + step, p.y + 16);
    ctx2.moveTo(p.x + 4, p.y + 4);
    ctx2.lineTo(p.x + 4 - step, p.y + 16);
    ctx2.stroke();
  }
  // Body: a weathered teal coat.
  ctx2.fillStyle = hurt ? '#c0392b' : '#2e7d6b';
  rr(ctx2, p.x - 11, p.y - 12 + bob, 22, 20, 8);
  // Head + straw hat.
  ctx2.fillStyle = '#e8b88a';
  circle(ctx2, p.x, p.y - 20 + bob, 9);
  ctx2.fillStyle = '#d9b96a';
  ctx2.beginPath();
  ctx2.ellipse(p.x, p.y - 26 + bob, 14, 4, 0, 0, Math.PI * 2);
  ctx2.fill();
  ctx2.fillStyle = '#b8943f';
  ctx2.fillRect(p.x - 7, p.y - 34 + bob, 14, 8);
  // Arm reaching toward the facing side.
  ctx2.strokeStyle = '#2e7d6b';
  ctx2.lineWidth = 5;
  ctx2.beginPath();
  ctx2.moveTo(p.x, p.y - 4 + bob);
  ctx2.lineTo(p.x + p.face * 14, p.y + 2 + bob);
  ctx2.stroke();
  // A small lantern glow at night so the character reads in the dark.
  if (isNight(state.timeOfDay)) {
    const g = ctx2.createRadialGradient(p.x, p.y - 10, 4, p.x, p.y - 10, 60);
    g.addColorStop(0, 'rgba(255,220,140,0.35)');
    g.addColorStop(1, 'rgba(255,220,140,0)');
    ctx2.fillStyle = g;
    circle(ctx2, p.x, p.y - 10, 60);
  }
}

function drawFloaters(ctx, state) {
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    const a = Math.max(0, 1 - f.t / 1.4);
    ctx.globalAlpha = a;
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - f.t * 34);
  }
  ctx.globalAlpha = 1;
}

// ---- weather & light ---------------------------------------------------------
function drawNightAndWeather(ctx, state) {
  const dark = darkness(state.timeOfDay);
  const cam = state.camera;
  if (dark > 0.01) {
    // Night blue, but the moon and the fire keep the camp readable.
    ctx.fillStyle = `rgba(8,16,48,${(dark * 0.48).toFixed(2)})`;
    ctx.fillRect(cam.x, cam.y, VIEW_W, VIEW_H);
    // Moon, kept clear of the tide-clock dial.
    const mx = cam.x + VIEW_W - 420;
    const my = cam.y + 70;
    const mg = ctx.createRadialGradient(mx, my, 4, mx, my, 90);
    mg.addColorStop(0, 'rgba(235,240,255,0.9)');
    mg.addColorStop(0.25, 'rgba(200,215,255,0.35)');
    mg.addColorStop(1, 'rgba(200,215,255,0)');
    ctx.fillStyle = mg;
    circle(ctx, mx, my, 90);
    ctx.fillStyle = '#eef2ff';
    circle(ctx, mx, my, 22);
    ctx.fillStyle = '#c9d4ee';
    circle(ctx, mx - 6, my - 4, 4);
    circle(ctx, mx + 7, my + 6, 3);
  }
  // Firelight: a warm pool around a lit signal fire.
  const fire = fireLit(state);
  if (fire) {
    const g = ctx.createRadialGradient(fire.x, fire.y, 20, fire.x, fire.y, CFG.fireRadius);
    g.addColorStop(0, 'rgba(255,170,60,0.20)');
    g.addColorStop(0.6, 'rgba(255,140,40,0.08)');
    g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g;
    circle(ctx, fire.x, fire.y, CFG.fireRadius);
  }
  // Rain streaks.
  if (state.weather.rain > 0.05) {
    ctx.strokeStyle = `rgba(180,210,230,${(state.weather.rain * 0.5).toFixed(2)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const d of state.weather.drops) {
      if (d.x < cam.x - 20 || d.x > cam.x + VIEW_W + 20 || d.y < cam.y - 20 || d.y > cam.y + VIEW_H + 20) continue;
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 6, d.y + 16);
    }
    ctx.stroke();
  }
  // Fog: pale sheets drifting in ahead of the surge.
  if (state.weather.fog > 0.03) {
    ctx.fillStyle = `rgba(200,215,225,${(state.weather.fog * 0.18).toFixed(2)})`;
    for (let i = 0; i < 4; i++) {
      const fx = cam.x + ((i * 337 + state.time * 12) % (VIEW_W + 300)) - 150;
      const fy = cam.y + 150 + i * 140;
      ctx.beginPath();
      ctx.ellipse(fx, fy, 200, 34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ---- HUD ---------------------------------------------------------------------
function bar(ctx, x, y, w, h, frac, fill, label, value) {
  ctx.fillStyle = 'rgba(20,26,34,0.72)';
  rr(ctx, x - 4, y - 4, w + 8, h + 8, 8);
  ctx.fillStyle = '#2c3644';
  rr(ctx, x, y, w, h, 5);
  ctx.fillStyle = fill;
  rr(ctx, x, y, Math.max(0, w * Math.max(0, Math.min(1, frac))), h, 5);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + h / 2 + 4);
  ctx.textAlign = 'right';
  ctx.fillText(String(value), x + w - 6, y + h / 2 + 4);
  ctx.textAlign = 'left';
}

function drawTideClock(ctx, state) {
  const cam = state.camera;
  const cx = cam.x + VIEW_W - 92;
  const cy = cam.y + 112;
  const R = 62;
  // Dial.
  ctx.fillStyle = 'rgba(20,26,34,0.78)';
  circle(ctx, cx, cy, R + 12);
  ctx.strokeStyle = '#c9a26b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, R + 12, 0, Math.PI * 2);
  ctx.stroke();
  // Water fill: the dial floods as the tide rises.
  const tide = state.tide;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#1d3a4a';
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  const wy = cy + R - tide * R * 2;
  ctx.fillStyle = tide > 0.8 ? '#3f8fb5' : '#2f7ea6';
  ctx.fillRect(cx - R, wy, R * 2, R * 2 - (wy - (cy - R)));
  ctx.fillStyle = 'rgba(190,235,245,0.5)';
  ctx.fillRect(cx - R, wy - 2, R * 2, 3);
  ctx.restore();
  // Sun / moon marker around the dial.
  const dayFrac = state.timeOfDay / CFG.dayLength;
  const a = -Math.PI / 2 + dayFrac * Math.PI * 2;
  const mx = cx + Math.cos(a) * (R + 12);
  const my = cy + Math.sin(a) * (R + 12);
  const night = isNight(state.timeOfDay);
  ctx.fillStyle = night ? '#eef2ff' : '#ffd23e';
  circle(ctx, mx, my, 9);
  ctx.strokeStyle = night ? '#c9d4ee' : '#e8a91c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, R + 12, 0, Math.PI * 2);
  ctx.stroke();
  // Labels.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(night ? 'NIGHT' : 'DAY', cx, cy - R - 22);
  ctx.font = 'bold 11px sans-serif';
  ctx.fillStyle = state.surgeWarn ? '#ff7a6b' : '#bfe8ff';
  ctx.fillText(state.surgeWarn ? 'SURGE!' : 'TIDE ' + Math.round(tide * 100) + '%', cx, cy + R + 30);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('DAY ' + state.day + ' / ' + CFG.daysToWin, cx, cy + R + 46);
  ctx.textAlign = 'left';
}

function drawInventory(ctx, state) {
  const cam = state.camera;
  const p = state.player;
  ctx.textAlign = 'left';
  const items = [
    ['🐚', 'Shellfish', p.inv.shellfish],
    ['🪵', 'Driftwood', p.inv.wood],
    ['🦀', 'Crab', p.inv.crab],
    ['🪨', 'Stone', p.inv.stone],
  ];
  const x = cam.x + 16;
  const y = cam.y + VIEW_H - 64;
  ctx.fillStyle = 'rgba(20,26,34,0.72)';
  rr(ctx, x - 6, y - 8, 300, 48, 10);
  ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = '#c9a26b';
  ctx.fillText('PACK', x + 6, y + 8);
  ctx.font = '15px sans-serif';
  let ix = x + 56;
  for (const [icon, name, count] of items) {
    ctx.fillStyle = '#fff';
    ctx.fillText(icon, ix, y + 20);
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('×' + count, ix + 22, y + 20);
    ctx.font = '15px sans-serif';
    ix += 62;
  }
}

function drawBuildMenu(ctx, state) {
  const cam = state.camera;
  const x = cam.x + VIEW_W - 330;
  const y = cam.y + VIEW_H - 172;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(20,26,34,0.72)';
  rr(ctx, x - 8, y - 8, 322, 132, 10);
  ctx.fillStyle = '#c9a26b';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('BUILD  (click to place)', x + 4, y + 10);
  let by = y + 32;
  for (const kind of ['stilt', 'fire', 'trap', 'raft']) {
    const def = BUILD_DEFS[kind];
    const afford = state.player.inv.wood >= def.cost && (kind !== 'trap' || state.player.inv.shellfish >= CFG.trapBait);
    const sel = state.buildSel === kind;
    ctx.fillStyle = sel ? '#3f6d5e' : afford ? '#2c3644' : '#232a33';
    rr(ctx, x, by - 13, 306, 18, 5);
    ctx.fillStyle = sel ? '#ffe9a8' : afford ? '#fff' : '#8a94a0';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`${def.key}  ${def.name} — ${def.cost}🪵${kind === 'trap' ? ' +1🐚' : ''}`, x + 6, by);
    by += 21;
  }
  // The build menu's last line carries the trade-off in plain sight.
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('Wood burns in the fire OR becomes shelter — choose.', x + 4, by + 2);
}

function drawBanners(ctx, state) {
  const cam = state.camera;
  const cx = cam.x + VIEW_W / 2;
  // Objective.
  ctx.fillStyle = 'rgba(20,26,34,0.72)';
  const obj = state.day === 1
    ? 'Survive 3 days — gather at low tide, raise the camp before the surge'
    : 'Day ' + state.day + ' of ' + CFG.daysToWin + ' — keep the fire lit, stay dry in the surge';
  ctx.font = 'bold 14px sans-serif';
  const w = ctx.measureText(obj).width + 28;
  rr(ctx, cx - w / 2, cam.y + 12, w, 28, 9);
  ctx.fillStyle = '#ffe9a8';
  ctx.textAlign = 'center';
  ctx.fillText(obj, cx, cam.y + 31);
  ctx.textAlign = 'left';
  // Surge warning.
  if (state.surgeWarn) {
    const pulse = 0.6 + 0.4 * Math.sin(state.time * 6);
    ctx.fillStyle = `rgba(140,30,20,${(0.75 * pulse + 0.2).toFixed(2)})`;
    const msg = '⚠ THE SURGE IS COMING — get to high ground or the stilts!';
    ctx.font = 'bold 15px sans-serif';
    const mw = ctx.measureText(msg).width + 28;
    rr(ctx, cx - mw / 2, cam.y + 48, mw, 30, 9);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(msg, cx, cam.y + 68);
    ctx.textAlign = 'left';
  }
  // Transient message line, under the objective and the surge warning.
  if (state.messageT > 0) {
    ctx.globalAlpha = Math.min(1, state.messageT);
    ctx.fillStyle = 'rgba(20,26,34,0.8)';
    ctx.font = 'bold 13px sans-serif';
    const mw = ctx.measureText(state.message).width + 24;
    rr(ctx, cx - mw / 2, cam.y + 86, mw, 26, 8);
    ctx.fillStyle = '#bfe8ff';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, cx, cam.y + 104);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
  // Context hint.
  const p = state.player;
  let hint = 'WASD move · E gather · Q eat · Space catch crab · F feed fire · R raft';
  const fire = fireLit(state);
  if (fire && Math.hypot(p.x - fire.x, p.y - fire.y) < 130 && fire.fuel < 12) {
    hint = 'F — feed the signal fire before it dies!';
  }
  ctx.fillStyle = 'rgba(20,26,34,0.6)';
  ctx.font = '12px sans-serif';
  const hw = ctx.measureText(hint).width + 20;
  rr(ctx, cam.x + VIEW_W / 2 - hw / 2, cam.y + VIEW_H - 30, hw, 22, 7);
  ctx.fillStyle = '#d7dee8';
  ctx.textAlign = 'center';
  ctx.fillText(hint, cam.x + VIEW_W / 2, cam.y + VIEW_H - 15);
  ctx.textAlign = 'left';
}

function drawPlacementGhost(ctx, state) {
  if (!state.buildSel) return;
  const cam = state.camera;
  const wx = cam.x + state.input.mouseX;
  const wy = cam.y + state.input.mouseY;
  const def = BUILD_DEFS[state.buildSel];
  const afford = state.player.inv.wood >= def.cost;
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = afford ? '#7fd6a0' : '#ff7a6b';
  if (state.buildSel === 'stilt') ctx.fillRect(wx - 95, wy - 62, 190, 78);
  else if (state.buildSel === 'raft') ctx.fillRect(wx - 42, wy - 34, 84, 68);
  else circle(ctx, wx, wy, 26);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(def.name + ' — ' + def.cost + '🪵', wx, wy - 70);
  ctx.textAlign = 'left';
}

function drawOverlay(ctx, state, title, lines, accent) {
  const cam = state.camera;
  ctx.fillStyle = 'rgba(8,14,24,0.72)';
  ctx.fillRect(cam.x, cam.y, VIEW_W, VIEW_H);
  ctx.fillStyle = accent;
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, cam.x + VIEW_W / 2, cam.y + 300);
  ctx.fillStyle = '#fff';
  ctx.font = '18px sans-serif';
  let y = cam.y + 350;
  for (const line of lines) {
    ctx.fillText(line, cam.x + VIEW_W / 2, y);
    y += 30;
  }
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('Press Enter to play again', cam.x + VIEW_W / 2, y + 20);
  ctx.textAlign = 'left';
}

// ---- main entry ---------------------------------------------------------------
export function render(ctx, state) {
  const cam = state.camera;
  ctx.save();
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  // World space.
  ctx.translate(-cam.x, -cam.y);
  drawSand(ctx, state);
  drawCamp(ctx, state);
  drawResources(ctx, state);
  drawBuilds(ctx, state);
  drawCrabs(ctx, state);
  drawLights(ctx, state);
  drawPlayer(ctx, state);
  drawFloaters(ctx, state);
  drawWater(ctx, state);
  drawNightAndWeather(ctx, state);
  drawPlacementGhost(ctx, state);
  ctx.restore();
  // Screen space HUD (drawn without the camera transform).
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  const p = state.player;
  bar(ctx, cam.x + 16, cam.y + 16, 220, 18, p.hp / 100, '#d94f3d', '♥ HEALTH', Math.round(p.hp));
  bar(ctx, cam.x + 16, cam.y + 44, 220, 18, p.hunger / 100, '#e8a91c', '🍖 HUNGER', Math.round(p.hunger));
  drawTideClock(ctx, state);
  drawInventory(ctx, state);
  drawBuildMenu(ctx, state);
  drawBanners(ctx, state);
  if (state.phase === 'title') {
    drawOverlay(ctx, state, 'TIDEWRACK ISLE', [
      'A castaway on the tidal flats. Low tide feeds you; high tide floods you.',
      'Every night the surge floods higher — and the drowned lights come in.',
      'Burn driftwood to keep the signal fire lit, or save it to raise the camp on stilts.',
      'Gather, build, survive 3 days.',
    ], '#bfe8ff');
  } else if (state.phase === 'dead') {
    drawOverlay(ctx, state, 'THE TIDE TOOK YOU', [
      `You survived ${state.day - 1} day${state.day - 1 === 1 ? '' : 's'} · gathered ${state.stats.gathered} · built ${state.stats.built}`,
      'The isle keeps what the sea brings it.',
    ], '#ff7a6b');
  } else if (state.phase === 'won') {
    drawOverlay(ctx, state, 'YOU SURVIVED THE ISLE', [
      `3 days · gathered ${state.stats.gathered} · built ${state.stats.built} · ate ${state.stats.eaten}`,
      'The tide clock is yours now, castaway.',
    ], '#7fd6a0');
  }
  ctx.restore();
}
