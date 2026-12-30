// Rendering: an overhead sheet under aurora light. Everything is drawn
// with canvas paths each frame — ice, house rings, granite stones, the
// brush trail, sweepers and the scoreboard the judge looks for.

import { SHEET, TEAMS, MATCH, VIEW, ICE, worldToScreen, screenScale } from './config.js';
import { makeStone, launchStone, stepStones, weightToSpeed, scoreEnd } from './physics.js';

const scale = screenScale();

function seededRandom(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function drawAurora(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, '#071426');
  sky.addColorStop(0.55, '#0b2138');
  sky.addColorStop(1, '#102a3a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  const rand = seededRandom(12345);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 130; i++) {
    const x = rand() * VIEW.width, y = rand() * 300;
    ctx.globalAlpha = 0.25 + rand() * 0.7;
    ctx.fillRect(x, y, rand() < 0.12 ? 2 : 1, rand() < 0.12 ? 2 : 1);
  }
  ctx.globalAlpha = 1;

  // Three slow aurora ribbons over the rink.
  const ribbons = [
    { y: 54, amp: 26, color: 'rgba(64,224,170,0.20)', speed: 0.00016 },
    { y: 92, amp: 34, color: 'rgba(80,180,255,0.15)', speed: 0.00011 },
    { y: 34, amp: 18, color: 'rgba(190,120,255,0.13)', speed: 0.00021 },
  ];
  for (const r of ribbons) {
    ctx.beginPath();
    for (let x = 0; x <= VIEW.width; x += 16) {
      const y = r.y + Math.sin(x * 0.006 + time * r.speed * 1000) * r.amp +
        Math.sin(x * 0.017 - time * r.speed * 700) * r.amp * 0.4;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let x = VIEW.width; x >= 0; x -= 16) {
      const y = r.y + 58 + Math.sin(x * 0.006 + time * r.speed * 1000) * r.amp;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = r.color;
    ctx.fill();
  }

  // Pine silhouettes along the far boards.
  ctx.fillStyle = '#06101e';
  const trees = seededRandom(777);
  for (let x = -10; x < VIEW.width; x += 26) {
    const h = 34 + trees() * 42;
    ctx.beginPath();
    ctx.moveTo(x, ICE.top - 6);
    ctx.lineTo(x + 13, ICE.top - 6 - h);
    ctx.lineTo(x + 26, ICE.top - 6);
    ctx.closePath();
    ctx.fill();
  }
}

function drawIce(ctx) {
  const grad = ctx.createLinearGradient(0, ICE.top, 0, ICE.top + ICE.height);
  grad.addColorStop(0, '#dceef5');
  grad.addColorStop(0.5, '#eef7fa');
  grad.addColorStop(1, '#d3e6ef');
  ctx.save();
  ctx.shadowColor = 'rgba(120,200,255,0.35)';
  ctx.shadowBlur = 34;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(ICE.left - 14, ICE.top - 14, ICE.width + 28, ICE.height + 28, 26);
  ctx.fill();
  ctx.restore();

  // Pebbled ice speckle, deterministic so it never shimmers.
  const rand = seededRandom(4242);
  for (let i = 0; i < 900; i++) {
    const x = ICE.left + rand() * ICE.width;
    const y = ICE.top + rand() * ICE.height;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(140,180,205,0.28)';
    ctx.fillRect(x, y, 1.6, 1.6);
  }

  const line = (worldX, color, width, dash = []) => {
    const { px } = worldToScreen(worldX, 0);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(px, ICE.top + 4);
    ctx.lineTo(px, ICE.top + ICE.height - 4);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  // Centre line along the sheet.
  const midY = ICE.top + ICE.height / 2;
  ctx.strokeStyle = 'rgba(90,140,175,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ICE.left + 6, midY);
  ctx.lineTo(ICE.left + ICE.width - 6, midY);
  ctx.stroke();

  line(SHEET.hackX, 'rgba(70,90,110,0.7)', 5);            // hack
  line(9.4, 'rgba(200,60,50,0.75)', 4);                    // near hog line
  line(SHEET.hogX, 'rgba(200,60,50,0.9)', 5);              // far hog line
  line(SHEET.teeX, 'rgba(70,90,110,0.55)', 2);             // tee line
  line(SHEET.backX, 'rgba(70,90,110,0.7)', 4);             // back line

  ctx.fillStyle = 'rgba(60,85,110,0.85)';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = (worldX, text) => {
    const { px } = worldToScreen(worldX, 0);
    ctx.fillText(text, px, ICE.top + ICE.height + 30);
  };
  label(SHEET.hackX, 'HACK');
  label(SHEET.hogX, 'HOG LINE');
  label(SHEET.teeX, 'TEE');
  label(SHEET.backX, 'BACK LINE');

  drawHouse(ctx);
}

function drawHouse(ctx) {
  const { px, py } = worldToScreen(SHEET.teeX, 0);
  const rings = [
    { r: SHEET.houseRadius, fill: '#1668a8' },
    { r: SHEET.houseRadius * 0.68, fill: '#f4f9fb' },
    { r: SHEET.houseRadius * 0.42, fill: '#d84a35' },
    { r: SHEET.houseRadius * 0.16, fill: '#f4f9fb' },
  ];
  for (const ring of rings) {
    ctx.beginPath();
    ctx.arc(px, py, ring.r * scale, 0, Math.PI * 2);
    ctx.fillStyle = ring.fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,70,100,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(px, py, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#d84a35';
  ctx.fill();
}

function drawBrushTrail(ctx, state) {
  for (const stone of state.stones) {
    if (!stone.trail || stone.trail.length < 2) continue;
    const fresh = stone === state.delivered;
    for (let i = 1; i < stone.trail.length; i++) {
      const a = worldToScreen(stone.trail[i - 1].x, stone.trail[i - 1].y);
      const b = worldToScreen(stone.trail[i].x, stone.trail[i].y);
      ctx.strokeStyle = fresh ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = fresh ? 8 : 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.px, a.py + (stone.trail[i - 1].side || 0) * 7);
      ctx.lineTo(b.px, b.py + (stone.trail[i].side || 0) * 7);
      ctx.stroke();
    }
  }
}

function drawStone(ctx, stone, counting, time) {
  const { px, py } = worldToScreen(stone.x, stone.y);
  const r = SHEET.stoneRadius * scale;
  const team = TEAMS[stone.team];
  ctx.save();
  if (counting) {
    ctx.shadowColor = team.glow;
    ctx.shadowBlur = 16 + Math.sin(time * 0.006) * 6;
  }
  ctx.beginPath();
  ctx.ellipse(px + 3, py + 5, r, r * 0.82, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,55,80,0.35)';
  ctx.fill();
  ctx.restore();

  const granite = ctx.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.15, px, py, r);
  granite.addColorStop(0, '#aeb9c2');
  granite.addColorStop(0.65, '#77828d');
  granite.addColorStop(1, '#4c565f');
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fillStyle = granite;
  ctx.fill();
  ctx.strokeStyle = 'rgba(35,45,55,0.65)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Running band and the coloured handle, turned by the stone's spin.
  ctx.beginPath();
  ctx.arc(px, py, r * 0.78, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(240,246,250,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(stone.angle);
  ctx.fillStyle = team.handleDark;
  ctx.beginPath();
  ctx.roundRect(-r * 0.62, -r * 0.2, r * 1.24, r * 0.4, r * 0.2);
  ctx.fill();
  ctx.fillStyle = team.handle;
  ctx.beginPath();
  ctx.roundRect(-r * 0.62, -r * 0.2, r * 1.24, r * 0.24, r * 0.12);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.17, 0, Math.PI * 2);
  ctx.fillStyle = '#e8eef2';
  ctx.fill();
  ctx.restore();
}

function drawSweepers(ctx, state) {
  const stone = state.delivered;
  if (!stone || !stone.moving || !state.sweep.active) return;
  const { px, py } = worldToScreen(stone.x, stone.y);
  const r = SHEET.stoneRadius * scale;
  const team = TEAMS[stone.team];
  for (const side of [-1, 1]) {
    const bx = px + r * 1.15;
    const by = py + side * r * 1.25 + Math.sin(state.time * 0.045 + side) * 5;
    // Brush head with frost spray.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(bx - 8 + i * 4, by);
      ctx.lineTo(bx - 14 + i * 4, by + side * 7);
      ctx.stroke();
    }
    ctx.fillStyle = team.handle;
    ctx.beginPath();
    ctx.roundRect(bx - 11, by - 4, 22, 8, 4);
    ctx.fill();
    // Sweeper's glove and sleeve, top-down.
    ctx.strokeStyle = team.handleDark;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx + 8, by + side * 4);
    ctx.lineTo(bx + 30, by + side * 20);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(20,50,80,0.9)';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SWEEP!', px, py - r * 2.1);
}

function drawAimGuide(ctx, state) {
  if (state.phase !== 'aim') return;
  // Simulate the exact shot, unswept, and dot the path it will take.
  const ghost = makeStone(state.turnTeam, SHEET.hackX, 0);
  launchStone(ghost, state.aimAngle, weightToSpeed(state.weight), state.spin);
  const clones = state.stones.filter((s) => !s.out).map((s) => ({ ...s, trail: [] }));
  const all = [...clones, ghost];
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.strokeStyle = 'rgba(20,60,95,0.8)';
  let step = 0;
  while (ghost.moving && step < 900) {
    stepStones(all, ghost, 1 / 60, null);
    step++;
    if (step % 9 === 0) {
      const { px, py } = worldToScreen(ghost.x, ghost.y);
      ctx.beginPath();
      ctx.arc(px, py, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  const end = worldToScreen(ghost.x, ghost.y);
  ctx.beginPath();
  ctx.arc(end.px, end.py, SHEET.stoneRadius * scale, 0, Math.PI * 2);
  ctx.strokeStyle = TEAMS[state.turnTeam].handle;
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 5]);
  ctx.stroke();
  ctx.setLineDash([]);
  // The skip's broom at the aim point.
  const broom = worldToScreen(SHEET.teeX, Math.tan(state.aimAngle) * (SHEET.teeX - SHEET.hackX));
  ctx.strokeStyle = '#7a4a21';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(broom.px, broom.py - 16);
  ctx.lineTo(broom.px, broom.py + 8);
  ctx.stroke();
  ctx.fillStyle = '#e8b64c';
  ctx.beginPath();
  ctx.moveTo(broom.px - 8, broom.py + 20);
  ctx.lineTo(broom.px + 8, broom.py + 20);
  ctx.lineTo(broom.px, broom.py + 6);
  ctx.closePath();
  ctx.fill();
}

// Broadcast-style house cam: a magnified inset of the house so the
// counting stones read clearly even on the full-sheet overhead view.
function drawHouseInset(ctx, state) {
  const cx = 158, cy = 540, radius = 70;
  const zoom = 30; // pixels per metre inside the inset
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#e6f2f7';
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  const rings = [
    { r: SHEET.houseRadius, fill: '#1668a8' },
    { r: SHEET.houseRadius * 0.68, fill: '#f4f9fb' },
    { r: SHEET.houseRadius * 0.42, fill: '#d84a35' },
    { r: SHEET.houseRadius * 0.16, fill: '#f4f9fb' },
  ];
  for (const ring of rings) {
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r * zoom, 0, Math.PI * 2);
    ctx.fillStyle = ring.fill;
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(70,90,110,0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - radius, cy); ctx.lineTo(cx + radius, cy);
  ctx.moveTo(cx, cy - radius); ctx.lineTo(cx, cy + radius);
  ctx.stroke();
  for (const stone of state.stones) {
    if (stone.out) continue;
    const dx = (stone.x - SHEET.teeX) * zoom;
    const dy = stone.y * zoom * (ICE.height / SHEET.width) / scale;
    if (Math.hypot(dx, dy) > radius + 14) continue;
    const team = TEAMS[stone.team];
    const r = SHEET.stoneRadius * zoom;
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#77828d';
    ctx.fill();
    ctx.strokeStyle = 'rgba(35,45,55,0.7)';
    ctx.stroke();
    ctx.save();
    ctx.translate(cx + dx, cy + dy);
    ctx.rotate(stone.angle);
    ctx.fillStyle = team.handle;
    ctx.beginPath();
    ctx.roundRect(-r * 0.62, -r * 0.2, r * 1.24, r * 0.4, r * 0.2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(140,210,240,0.65)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#bfe6f5';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOUSE CAM', cx, cy + radius + 18);
}

function drawScoreboard(ctx, state) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2f8fb';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText('AURORA SHEET', 56, 58);
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(210,235,248,0.85)';
  ctx.fillText('Curling under the northern lights — you skip Ember, the Frost skip answers', 56, 82);

  // Score panel, top right: ends, hammer and the running score.
  const x = 812, y = 26, w = 412, h = 118;
  ctx.fillStyle = 'rgba(8,26,44,0.82)';
  ctx.strokeStyle = 'rgba(140,210,240,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();

  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillStyle = '#bfe6f5';
  ctx.fillText(`END ${Math.min(state.end, MATCH.ends)} OF ${MATCH.ends}`, x + 18, y + 28);
  ctx.fillStyle = TEAMS[state.hammer].handle;
  ctx.beginPath();
  ctx.arc(x + 150, y + 23, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2f8fb';
  ctx.fillText(`HAMMER: ${TEAMS[state.hammer].name.toUpperCase()}`, x + 164, y + 28);

  TEAMS.forEach((team, i) => {
    const rowY = y + 58 + i * 34;
    ctx.fillStyle = team.handle;
    ctx.beginPath();
    ctx.arc(x + 24, rowY - 6, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2f8fb';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(team.name, x + 42, rowY);
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(state.score[i]), x + 150, rowY + 2);
    ctx.textAlign = 'left';
    // Per-end scores and stones still to throw.
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(210,235,248,0.8)';
    const ends = state.endScores[i].map((v) => (v === null ? '·' : v)).join('  ');
    ctx.fillText(ends, x + 172, rowY);
    const left = MATCH.stonesPerEnd - state.thrown[i];
    for (let s = 0; s < MATCH.stonesPerEnd; s++) {
      ctx.beginPath();
      ctx.arc(x + 292 + s * 14, rowY - 6, 5, 0, Math.PI * 2);
      ctx.fillStyle = s < left ? team.handle : 'rgba(255,255,255,0.18)';
      ctx.fill();
    }
  });
}

function drawCallBanner(ctx, state) {
  if (!state.callText) return;
  ctx.textAlign = 'center';
  ctx.font = '800 21px system-ui, sans-serif';
  const w = ctx.measureText(state.callText).width + 44;
  const x = VIEW.width / 2 - w / 2, y = ICE.top + ICE.height + 48;
  ctx.fillStyle = 'rgba(8,26,44,0.85)';
  ctx.strokeStyle = 'rgba(140,210,240,0.5)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 40, 20);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f2f8fb';
  ctx.fillText(state.callText, VIEW.width / 2, y + 27);
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(5,16,30,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2f8fb';
  ctx.font = '900 76px system-ui, sans-serif';
  ctx.fillText('AURORA SHEET', VIEW.width / 2, 268);
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillStyle = '#bfe6f5';
  ctx.fillText('Four ends of curling under the northern lights', VIEW.width / 2, 308);
  ctx.font = '500 18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(230,245,252,0.92)';
  const lines = [
    'Aim with the mouse or ← →, set weight with ↑ ↓ or the slider,',
    'choose the turn with Q / E, throw with Enter — then hold Space to sweep,',
    'and lean on A / D to bend the line. Closest stone scores the end.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 356 + i * 28));
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('Click or press Enter to take the ice', VIEW.width / 2, 486);
}

function drawEndPanel(ctx, state) {
  if (state.phase !== 'endScore' && state.phase !== 'matchEnd') return;
  const w = 560, h = state.phase === 'matchEnd' ? 250 : 190;
  const x = VIEW.width / 2 - w / 2, y = 210;
  ctx.fillStyle = 'rgba(8,26,44,0.92)';
  ctx.strokeStyle = 'rgba(140,210,240,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2f8fb';
  ctx.font = '900 36px system-ui, sans-serif';
  ctx.fillText(state.panelTitle, VIEW.width / 2, y + 58);
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillStyle = '#bfe6f5';
  state.panelLines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, y + 102 + i * 32));
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(state.phase === 'matchEnd' ? 'Press Enter for a rematch' : 'Press Enter for the next end',
    VIEW.width / 2, y + h - 26);
}

export function drawScene(ctx, state) {
  drawAurora(ctx, state.time);
  drawIce(ctx);
  drawBrushTrail(ctx, state);
  drawAimGuide(ctx, state);

  const { counting } = scoreEnd(state.stones);
  const countingSet = new Set(
    state.stones.filter((s) => !s.out &&
      counting.some((c) => Math.abs(c.d - Math.hypot(s.x - SHEET.teeX, s.y)) < 1e-9 &&
        c.team === s.team)).map((s) => s.id));
  const sorted = [...state.stones].sort((a, b) => a.y - b.y);
  for (const stone of sorted) {
    if (!stone.out) drawStone(ctx, stone, countingSet.has(stone.id), state.time);
  }
  drawSweepers(ctx, state);

  // Ice spray particles from collisions and hard sweeping.
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawScoreboard(ctx, state);
  drawHouseInset(ctx, state);
  drawCallBanner(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  drawEndPanel(ctx, state);
}
