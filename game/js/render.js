// Emberwood — rendering: draws the forest, the survivor, the wolves, firelight
// and the day/night sky on canvas, and keeps the DOM HUD in sync with state.
import { WORLD_WIDTH, WORLD_HEIGHT, GATHER_RADIUS } from './world.js';
import { phaseOf, isNight, RECIPES, ITEM_LABELS, canCraft } from './state.js';
import { distanceBetween, clampNumber } from './rng.js';

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 800;

export function cameraFor(state) {
  const p = state.player;
  return {
    x: clampNumber(p.x - VIEW_WIDTH / 2, 0, WORLD_WIDTH - VIEW_WIDTH),
    y: clampNumber(p.y - VIEW_HEIGHT / 2, 0, WORLD_HEIGHT - VIEW_HEIGHT),
  };
}

export function drawWorld(ctx, state, world, timeMs) {
  const cam = cameraFor(state);
  const phase = phaseOf(state.clock);
  const t = timeMs / 1000;

  drawGround(ctx, cam, world, t);
  drawPond(ctx, cam, world, t);
  drawDecor(ctx, cam, world);
  drawNodes(ctx, cam, world, state, t);
  drawShelter(ctx, cam, state, t);
  drawCampfire(ctx, cam, state, t);
  drawWolves(ctx, cam, state, t);
  drawPlayer(ctx, cam, state, t);
  drawParticles(ctx, cam, state);
  drawFloaters(ctx, cam, state);
  drawNightOverlay(ctx, cam, state, phase, t);
  drawVignette(ctx);
}

function drawGround(ctx, cam, world, t) {
  ctx.fillStyle = '#3d6b35';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  // Mown clearing around the camp, plus mottled grass patches.
  ctx.fillStyle = '#4a7a3c';
  ctx.beginPath();
  ctx.ellipse(world.clearing.x - cam.x, world.clearing.y - cam.y, 260, 190, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.05)';
  for (let i = 0; i < 40; i++) {
    const gx = ((i * 317) % WORLD_WIDTH) - cam.x;
    const gy = ((i * 211) % WORLD_HEIGHT) - cam.y;
    ctx.beginPath();
    ctx.ellipse(gx, gy, 60 + (i % 5) * 14, 34 + (i % 3) * 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grass blades shimmering near the camera.
  ctx.strokeStyle = 'rgba(140,190,90,0.5)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 60; i++) {
    const bx = ((i * 173 + 40) % WORLD_WIDTH) - cam.x;
    const by = ((i * 251 + 80) % WORLD_HEIGHT) - cam.y;
    const sway = Math.sin(t * 1.4 + i) * 2;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + sway, by - 9);
    ctx.stroke();
  }
}

function drawPond(ctx, cam, world, t) {
  const pond = world.pond;
  ctx.fillStyle = '#3a7ca8';
  ctx.beginPath();
  ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const ry = pond.y - cam.y - 40 + i * 34 + Math.sin(t + i * 2) * 4;
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x, ry, 90 - i * 22, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawDecor(ctx, cam, world) {
  for (const d of world.decor) {
    const x = d.x - cam.x;
    const y = d.y - cam.y;
    if (x < -20 || x > VIEW_WIDTH + 20 || y < -20 || y > VIEW_HEIGHT + 20) continue;
    if (d.kind === 'flower') {
      const colors = ['#ff8ab0', '#ffd23e', '#c9a7ff', '#ff9a5e', '#ffffff', '#ff6b6b'];
      ctx.fillStyle = colors[d.hue];
      ctx.beginPath();
      ctx.arc(x, y, d.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(x, y, d.size * 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'mushroom') {
      ctx.fillStyle = '#e8dcc0';
      ctx.fillRect(x - 2, y - 2, 4, 7);
      ctx.fillStyle = '#d94f3d';
      ctx.beginPath();
      ctx.arc(x, y - 3, 6, Math.PI, 0);
      ctx.fill();
    } else {
      ctx.fillStyle = '#8a8a7a';
      ctx.beginPath();
      ctx.arc(x, y, d.size * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawNodes(ctx, cam, world, state, t) {
  for (const node of world.nodes) {
    const x = node.x - cam.x;
    const y = node.y - cam.y;
    if (x < -90 || x > VIEW_WIDTH + 90 || y < -90 || y > VIEW_HEIGHT + 90) continue;
    const depleted = node.amount <= 0;
    const wobble = Math.sin(t * 2 + node.wobble) * (depleted ? 0 : 1.5);
    if (node.kind === 'tree') {
      ctx.fillStyle = '#5d3a1a';
      ctx.fillRect(x - 6, y - 8, 12, 34);
      ctx.fillStyle = depleted ? '#2c4a26' : '#2f7a2e';
      ctx.beginPath();
      ctx.moveTo(x + wobble, y - 78);
      ctx.lineTo(x - 34, y - 6);
      ctx.lineTo(x + 34, y - 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = depleted ? '#356b30' : '#3f9a3a';
      ctx.beginPath();
      ctx.moveTo(x + wobble, y - 100);
      ctx.lineTo(x - 24, y - 44);
      ctx.lineTo(x + 24, y - 44);
      ctx.closePath();
      ctx.fill();
    } else if (node.kind === 'rock') {
      ctx.fillStyle = depleted ? '#5a5a55' : '#8d8d84';
      ctx.beginPath();
      ctx.moveTo(x - 26, y + 8);
      ctx.lineTo(x - 14, y - 22);
      ctx.lineTo(x + 12, y - 26);
      ctx.lineTo(x + 28, y + 4);
      ctx.lineTo(x + 8, y + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.moveTo(x - 14, y - 22);
      ctx.lineTo(x + 12, y - 26);
      ctx.lineTo(x + 2, y - 8);
      ctx.closePath();
      ctx.fill();
    } else if (node.kind === 'bush') {
      ctx.fillStyle = depleted ? '#3a5a34' : '#2e6b2a';
      ctx.beginPath();
      ctx.arc(x - 12, y, 16, 0, Math.PI * 2);
      ctx.arc(x + 12, y - 4, 17, 0, Math.PI * 2);
      ctx.arc(x, y - 12, 15, 0, Math.PI * 2);
      ctx.fill();
      if (!depleted) {
        ctx.fillStyle = '#e23b3b';
        for (let i = 0; i < 6; i++) {
          const bx = x - 18 + (i % 3) * 16;
          const by = y - 16 + Math.floor(i / 3) * 14;
          ctx.beginPath();
          ctx.arc(bx, by, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      ctx.strokeStyle = depleted ? '#6a7a3a' : '#c9b458';
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * 6, y + 8);
        ctx.quadraticCurveTo(x + i * 6 + wobble, y - 12, x + i * 7 + wobble * 2, y - 20);
        ctx.stroke();
      }
    }
    if (!depleted && node.amount < node.maxAmount) {
      ctx.fillStyle = '#ffe9a8';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${node.amount}/${node.maxAmount}`, x, y - 108 + (node.kind === 'tree' ? 0 : 40));
    }
  }
}

function drawShelter(ctx, cam, state, t) {
  const s = state.built.shelter;
  if (!s) return;
  const x = s.x - cam.x;
  const y = s.y - cam.y;
  ctx.fillStyle = '#7a5a30';
  ctx.beginPath();
  ctx.moveTo(x - 52, y + 22);
  ctx.lineTo(x, y - 46);
  ctx.lineTo(x + 52, y + 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8d6b3a';
  ctx.beginPath();
  ctx.moveTo(x - 30, y + 22);
  ctx.lineTo(x, y - 26);
  ctx.lineTo(x + 30, y + 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2a1c0e';
  ctx.beginPath();
  ctx.moveTo(x - 14, y + 22);
  ctx.lineTo(x, y - 8);
  ctx.lineTo(x + 14, y + 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHELTER', x, y + 40);
}

function drawCampfire(ctx, cam, state, t) {
  const fire = state.built.campfire;
  if (!fire) return;
  const x = fire.x - cam.x;
  const y = fire.y - cam.y;
  const flicker = Math.sin(t * 11) * 3 + Math.sin(t * 23) * 2;
  const glow = ctx.createRadialGradient(x, y - 10, 8, x, y - 10, 130 + flicker * 4);
  glow.addColorStop(0, 'rgba(255,190,80,0.55)');
  glow.addColorStop(1, 'rgba(255,120,20,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y - 10, 130 + flicker * 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b6b60';
  ctx.beginPath();
  ctx.arc(x - 16, y + 6, 9, 0, Math.PI * 2);
  ctx.arc(x + 16, y + 6, 9, 0, Math.PI * 2);
  ctx.arc(x, y + 10, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5d3a1a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 22, y + 4);
  ctx.lineTo(x + 22, y - 4);
  ctx.moveTo(x + 22, y + 4);
  ctx.lineTo(x - 22, y - 4);
  ctx.stroke();
  const flameH = 34 + flicker;
  ctx.fillStyle = '#ff7b1c';
  ctx.beginPath();
  ctx.moveTo(x - 13, y - 2);
  ctx.quadraticCurveTo(x - 10, y - flameH, x, y - flameH - 8);
  ctx.quadraticCurveTo(x + 10, y - flameH, x + 13, y - 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(x - 7, y - 2);
  ctx.quadraticCurveTo(x - 5, y - flameH * 0.55, x, y - flameH * 0.7);
  ctx.quadraticCurveTo(x + 5, y - flameH * 0.55, x + 7, y - 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CAMPFIRE — wolves keep back', x, y + 30);
}

function drawWolves(ctx, cam, state, t) {
  for (const wolf of state.wolves) {
    const x = wolf.x - cam.x;
    const y = wolf.y - cam.y;
    const bob = Math.sin(wolf.wobble) * 2;
    const facing = state.player.x >= wolf.x ? 1 : -1;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6f6f78';
    ctx.beginPath();
    ctx.ellipse(x, y + bob, 30, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 26 * facing, y - 8 + bob, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 20 * facing, y - 18 + bob);
    ctx.lineTo(x + 26 * facing, y - 30 + bob);
    ctx.lineTo(x + 32 * facing, y - 17 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3d3d44';
    ctx.beginPath();
    ctx.moveTo(x + 36 * facing, y - 8 + bob);
    ctx.lineTo(x + 46 * facing, y - 4 + bob);
    ctx.lineTo(x + 36 * facing, y - 1 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = wolf.state === 'repelled' ? '#ffd23e' : '#ff3b30';
    ctx.beginPath();
    ctx.arc(x + 28 * facing, y - 11 + bob, 2.6, 0, Math.PI * 2);
    ctx.fill();
    // Tail.
    ctx.strokeStyle = '#6f6f78';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x - 28, y + bob);
    ctx.quadraticCurveTo(x - 44, y - 6 + bob, x - 40, y - 16 + bob);
    ctx.stroke();
    // Health bar.
    if (wolf.hp < 30) {
      ctx.fillStyle = '#241a10';
      ctx.fillRect(x - 20, y - 38, 40, 5);
      ctx.fillStyle = '#e23b3b';
      ctx.fillRect(x - 20, y - 38, 40 * (wolf.hp / 30), 5);
    }
    ctx.fillStyle = '#ffb3ab';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(wolf.state === 'repelled' ? '🐺 wolf — held back by fire' : '🐺 WOLF!', x, y - 44);
  }
}

function drawPlayer(ctx, cam, state, t) {
  const p = state.player;
  const x = p.x - cam.x;
  const y = p.y - cam.y;
  const walkBob = p.moving ? Math.sin(t * 12) * 2.5 : Math.sin(t * 2) * 1;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 16, 20, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Torch glow when lit.
  if (state.built.torchesLit > 0) {
    const glow = ctx.createRadialGradient(x, y - 10, 6, x, y - 10, 110);
    glow.addColorStop(0, 'rgba(255,190,80,0.4)');
    glow.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y - 10, 110, 0, Math.PI * 2);
    ctx.fill();
  }
  // Legs.
  ctx.fillStyle = '#3a2a18';
  const legSwing = p.moving ? Math.sin(t * 12) * 6 : 0;
  ctx.fillRect(x - 9, y + 4 + legSwing * 0.3, 7, 12);
  ctx.fillRect(x + 2, y + 4 - legSwing * 0.3, 7, 12);
  // Body: green ranger cloak.
  ctx.fillStyle = '#2e7a3a';
  ctx.beginPath();
  ctx.moveTo(x - 13, y + 8);
  ctx.quadraticCurveTo(x - 15, y - 14, x, y - 16);
  ctx.quadraticCurveTo(x + 15, y - 14, x + 13, y + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8a6d3b';
  ctx.fillRect(x - 13, y - 2, 26, 4);
  // Head + hood.
  ctx.fillStyle = '#f0c08a';
  ctx.beginPath();
  ctx.arc(x, y - 22, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2e7a3a';
  ctx.beginPath();
  ctx.arc(x, y - 24, 11, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  ctx.fillStyle = '#1d1d1d';
  ctx.beginPath();
  ctx.arc(x + 4 * p.facing, y - 23, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // Axe, swinging when attacking.
  const swing = p.swingTimer > 0 ? Math.sin((0.28 - p.swingTimer) / 0.28 * Math.PI) * -1.4 : -0.5;
  const axeX = x + 16 * p.facing;
  const axeY = y - 6;
  ctx.save();
  ctx.translate(axeX, axeY);
  ctx.rotate(p.facing * swing);
  ctx.strokeStyle = '#6b4a22';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(10 * p.facing, -14);
  ctx.stroke();
  ctx.fillStyle = '#c9c9c9';
  ctx.beginPath();
  ctx.moveTo(10 * p.facing, -22);
  ctx.lineTo(22 * p.facing, -12);
  ctx.lineTo(10 * p.facing, -8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  if (state.built.torchesLit > 0) {
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(x - 16 * p.facing, y - 18, 4 + Math.sin(t * 9) * 1, 0, Math.PI * 2);
    ctx.fill();
  }
  if (p.hurtFlash > 0) {
    ctx.fillStyle = `rgba(255,40,30,${p.hurtFlash})`;
    ctx.beginPath();
    ctx.arc(x, y - 8, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('YOU — Ryn the Forager', x, y - 44);
}

function drawParticles(ctx, cam, state) {
  for (const pt of state.particles) {
    const x = pt.x - cam.x;
    const y = pt.y - cam.y;
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(x, y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, cam, state) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px sans-serif';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.min(1, f.life);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
  }
  ctx.globalAlpha = 1;
}

let nightCanvas = null;

function drawNightOverlay(ctx, cam, state, phase, t) {
  const darkness = 1 - phase.light;
  if (darkness <= 0.02) return;
  // Stars.
  if (phase.light < 0.3) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 70; i++) {
      const sx = ((i * 197 + 31) % VIEW_WIDTH);
      const sy = ((i * 131 + 17) % 320);
      ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.8 + i));
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
    // Fireflies near the camp.
    ctx.fillStyle = '#d8ff7a';
    for (let i = 0; i < 14; i++) {
      const fx = (state.player.x - cam.x) + Math.sin(t * 0.7 + i * 2.1) * 180;
      const fy = (state.player.y - cam.y) + Math.cos(t * 0.5 + i * 1.7) * 130;
      ctx.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(t * 2 + i));
      ctx.beginPath();
      ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // Moon.
  if (phase.light < 0.3) {
    ctx.fillStyle = '#f4ecd0';
    ctx.beginPath();
    ctx.arc(VIEW_WIDTH - 130, 84, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(200,200,180,0.5)';
    ctx.beginPath();
    ctx.arc(VIEW_WIDTH - 140, 76, 6, 0, Math.PI * 2);
    ctx.arc(VIEW_WIDTH - 122, 92, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Darkness on an offscreen layer, with firelight holes punched out of it.
  if (!nightCanvas) {
    nightCanvas = document.createElement('canvas');
    nightCanvas.width = VIEW_WIDTH;
    nightCanvas.height = VIEW_HEIGHT;
  }
  const nctx = nightCanvas.getContext('2d');
  nctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  nctx.globalCompositeOperation = 'source-over';
  nctx.fillStyle = `rgba(8,12,40,${(darkness * 0.62).toFixed(3)})`;
  nctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const lights = [];
  if (state.built.campfire) lights.push({ x: state.built.campfire.x - cam.x, y: state.built.campfire.y - cam.y, r: 230 });
  if (state.built.torchesLit > 0) lights.push({ x: state.player.x - cam.x, y: state.player.y - cam.y, r: 160 });
  nctx.globalCompositeOperation = 'destination-out';
  for (const light of lights) {
    const hole = nctx.createRadialGradient(light.x, light.y, 10, light.x, light.y, light.r);
    hole.addColorStop(0, 'rgba(0,0,0,1)');
    hole.addColorStop(1, 'rgba(0,0,0,0)');
    nctx.fillStyle = hole;
    nctx.beginPath();
    nctx.arc(light.x, light.y, light.r, 0, Math.PI * 2);
    nctx.fill();
  }
  nctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(nightCanvas, 0, 0);
}

function drawVignette(ctx) {
  const g = ctx.createRadialGradient(640, 400, 380, 640, 400, 760);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
}

// ---- HUD (DOM) ----

export function updateHud(state) {
  const p = state.player;
  const set = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };
  const fill = (id, pct) => {
    const el = document.getElementById(id);
    if (el) el.style.width = `${Math.max(0, Math.min(100, pct)).toFixed(0)}%`;
  };
  fill('hp-fill', p.hp);
  fill('hunger-fill', p.hunger);
  fill('stamina-fill', p.stamina);
  set('hp-num', Math.ceil(p.hp));
  set('hunger-num', Math.ceil(p.hunger));
  set('stamina-num', Math.ceil(p.stamina));
  for (const item of Object.keys(state.inventory)) {
    set(`count-${item}`, state.inventory[item]);
  }
  const phase = phaseOf(state.clock);
  set('day-label', `Day ${state.day} of ${5 + 1}`);
  set('phase-label', `${phase.name}${isNight(state.clock) ? ' — wolves hunt' : ''}`);
  const clockFill = document.getElementById('clock-fill');
  if (clockFill) clockFill.style.width = `${(state.clock * 100).toFixed(1)}%`;
  const marker = document.getElementById('clock-marker');
  if (marker) {
    marker.style.left = `${(state.clock * 100).toFixed(1)}%`;
    marker.textContent = isNight(state.clock) ? '☾' : '☀';
  }
  set('objective', state.status === 'won'
    ? 'You survived all 5 nights!'
    : `Survive ${5 - state.nightsSurvived} more night${5 - state.nightsSurvived === 1 ? '' : 's'} — dawn of Day 6`);
  for (const key of Object.keys(RECIPES)) {
    const btn = document.getElementById(`craft-${key}`);
    if (btn) btn.disabled = !canCraft(state, key);
  }
  const warn = document.getElementById('wolf-warning');
  if (warn) warn.classList.toggle('hidden', !(isNight(state.clock) && state.wolves.length > 0));
  const toast = document.getElementById('toast');
  if (toast && state.messages.length > 0) {
    toast.textContent = state.messages[state.messages.length - 1];
    toast.style.opacity = '1';
  }
}

export function gatherPrompt(state, world) {
  const p = state.player;
  let best = null;
  let bestDist = GATHER_RADIUS;
  for (const node of world.nodes) {
    if (node.amount <= 0) continue;
    const d = distanceBetween(p.x, p.y, node.x, node.y);
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

export function showGatherHint(node) {
  const hint = document.getElementById('hint-bar');
  if (!hint) return;
  if (node) {
    hint.textContent = `Press E — gather ${node.label} (+${node.yieldCount} ${ITEM_LABELS[node.yieldItem]})`;
  } else {
    hint.textContent = 'WASD / arrows — move · E — gather · Space / click — swing axe · Q — eat berry · R — eat meal · Shift — sprint';
  }
}
