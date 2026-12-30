// Aurora Sheet — match flow. You skip Ember (orange handles) against
// the Frost AI over four ends. The hammer throws last each end; only
// the team lying closest scores, one point per counting stone.

import { SHEET, TEAMS, MATCH, VIEW, worldToScreen } from './config.js';
import {
  makeStone, launchStone, stepStones, anyMoving, applyHogRule,
  scoreEnd, weightToSpeed,
} from './physics.js';
import { planAiShot, suggestPlayerCall } from './ai.js';
import { drawScene } from './render.js';
import { attachInput } from './input.js';
import { ensureAudio, setRumble, clack, brushSwish, endBell, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const SHOT_PRESETS = {
  draw: { weight: 60, label: 'Draw — settle in the house' },
  guard: { weight: 52, label: 'Guard — park in front of the house' },
  takeout: { weight: 89, label: 'Takeout — remove their stone' },
};

const state = {
  phase: 'title',
  time: 0,
  end: 1,
  hammer: 0,               // Ember starts with last stone
  turnTeam: 1,
  stones: [],
  thrown: [0, 0],
  score: [0, 0],
  endScores: [
    Array(MATCH.ends).fill(null),
    Array(MATCH.ends).fill(null),
  ],
  aimAngle: 0,
  weight: SHOT_PRESETS.draw.weight,
  spin: 1,
  shotType: 'draw',
  delivered: null,
  sweep: { active: false, side: 0 },
  aiSweepWhen: null,
  aiTimer: 0,
  callText: '',
  panelTitle: '',
  panelLines: [],
  particles: [],
  turbo: false,
  frozen: false,           // screenshot scenes hold still
  swishTimer: 0,
};

function announce(text) {
  statusEl.textContent = text;
}

function stonesLeft(team) {
  return MATCH.stonesPerEnd - state.thrown[team];
}

function beginEnd() {
  state.stones = [];
  state.thrown = [0, 0];
  state.delivered = null;
  state.turnTeam = 1 - state.hammer; // hammer throws last
  state.phase = 'aim';
  prepareTurn();
}

function prepareTurn() {
  state.sweep = { active: false, side: 0 };
  state.aiSweepWhen = null;
  if (state.turnTeam === 0) {
    state.phase = 'aim';
    state.callText = suggestPlayerCall(
      state.stones, 0, stonesLeft(0), state.hammer === 0);
    announce(`End ${state.end}. Your stone. ${state.callText}`);
  } else {
    state.phase = 'aiWait';
    state.aiTimer = 0.9;
    state.callText = 'Frost skip is reading the house…';
  }
  syncControls();
}

function throwStone() {
  if (state.phase !== 'aim' || state.turnTeam !== 0) return;
  const stone = makeStone(0, SHEET.hackX, 0);
  state.stones.push(stone);
  state.thrown[0]++;
  state.delivered = stone;
  launchStone(stone, state.aimAngle, weightToSpeed(state.weight), state.spin * 0.95);
  state.phase = 'sliding';
  state.callText = 'Hold Space to sweep — A / D bends the line';
  announce('Stone away. Hold Space to sweep.');
  syncControls();
}

function throwAiStone() {
  const plan = planAiShot(state.stones, 1, stonesLeft(1), state.hammer === 1);
  const stone = makeStone(1, SHEET.hackX, 0);
  state.stones.push(stone);
  state.thrown[1]++;
  state.delivered = stone;
  state.aiSweepWhen = plan.sweepWhen;
  launchStone(stone, plan.angle, plan.speed, plan.spin);
  state.phase = 'sliding';
  state.callText = `Frost calls: “${plan.call}”`;
  announce(`Frost throws. ${plan.call}`);
  syncControls();
}

function settleDelivery() {
  const removed = applyHogRule(state.delivered);
  setRumble(0, false);
  if (removed) {
    state.callText = 'Hogged — it never crossed the hog line, stone removed';
  }
  const totalThrown = state.thrown[0] + state.thrown[1];
  if (totalThrown >= MATCH.stonesPerEnd * 2) {
    finishEnd();
    return;
  }
  state.turnTeam = 1 - state.turnTeam;
  prepareTurn();
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  const endIndex = state.end - 1;
  state.endScores[0][endIndex] = result.team === 0 ? result.points : 0;
  state.endScores[1][endIndex] = result.team === 1 ? result.points : 0;
  if (result.team !== null) {
    state.score[result.team] += result.points;
    // Hammer passes to the team that did not score; a blank keeps it.
    state.hammer = 1 - result.team;
  }
  endBell(result.team === 0 ? result.points : 0);
  const scoreLine = `Ember ${state.score[0]} — ${state.score[1]} Frost`;
  if (state.end >= MATCH.ends) {
    state.phase = 'matchEnd';
    const winner = state.score[0] === state.score[1] ? null
      : state.score[0] > state.score[1] ? 0 : 1;
    state.panelTitle = winner === null ? 'A tied match'
      : winner === 0 ? 'Ember wins the Aurora Sheet!' : 'Frost takes the match';
    state.panelLines = [
      `Final score: ${scoreLine}`,
      winner === 0 ? 'The aurora is yours tonight, skip.'
        : winner === 1 ? 'The Frost skip read the ice better. Rematch?'
        : 'Honours even under the lights.',
    ];
    state.callText = '';
    announce(state.panelTitle);
  } else {
    state.phase = 'endScore';
    state.panelTitle = result.team === null
      ? `End ${state.end} blanked`
      : `${TEAMS[result.team].name} scores ${result.points}`;
    state.panelLines = [
      scoreLine,
      `Hammer next end: ${TEAMS[state.hammer].name}`,
    ];
    state.callText = '';
    announce(`${state.panelTitle}. ${scoreLine}`);
  }
  syncControls();
}

function advance() {
  ensureAudio();
  if (state.phase === 'title') {
    state.end = 1;
    state.hammer = 0;
    state.score = [0, 0];
    state.endScores = [Array(MATCH.ends).fill(null), Array(MATCH.ends).fill(null)];
    beginEnd();
  } else if (state.phase === 'endScore') {
    state.end++;
    beginEnd();
  } else if (state.phase === 'matchEnd') {
    state.phase = 'title';
    state.stones = [];
    state.callText = '';
    syncControls();
  }
}

function spawnSpray(x, y, strength) {
  const { px, py } = worldToScreen(x, y);
  for (let i = 0; i < 10 + strength * 16; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 30 + Math.random() * 110 * (0.4 + strength);
    state.particles.push({
      x: px, y: py,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - 26,
      r: 1 + Math.random() * 2.4, life: 0.9,
    });
  }
}

// ---- controls wired from input.js and the page buttons ----

const game = {
  state,
  unlockAudio: ensureAudio,
  advance,
  throwStone,
  setAim(angle) {
    state.aimAngle = Math.max(-0.09, Math.min(0.09, angle));
  },
  nudgeAim(delta) { game.setAim(state.aimAngle + delta); },
  nudgeWeight(delta) {
    state.weight = Math.max(20, Math.min(100, state.weight + delta));
    syncControls();
  },
  setSpin(spin) {
    state.spin = spin;
    syncControls();
  },
  setShotType(type) {
    state.shotType = type;
    state.weight = SHOT_PRESETS[type].weight;
    if (state.phase === 'aim') state.callText = SHOT_PRESETS[type].label;
    syncControls();
  },
  setSweep(active, side) {
    if (state.phase === 'sliding' && state.turnTeam === 0) {
      state.sweep = { active, side };
    } else if (!active) {
      state.sweep = { active: false, side: 0 };
    }
  },
  toggleTurbo() {
    state.turbo = !state.turbo;
    syncControls();
  },
  toggleSound() {
    const muted = toggleMute();
    document.getElementById('soundBtn').textContent = muted ? 'Sound: off' : 'Sound: on';
  },
  restart() {
    state.phase = 'title';
    state.stones = [];
    state.callText = '';
    state.score = [0, 0];
    state.end = 1;
    state.thrown = [0, 0];
    state.endScores = [Array(MATCH.ends).fill(null), Array(MATCH.ends).fill(null)];
    syncControls();
  },
};

const input = attachInput(canvas, game);

const weightSlider = document.getElementById('weight');
weightSlider.addEventListener('input', () => {
  state.weight = Number(weightSlider.value);
  syncControls();
});
document.querySelectorAll('[data-shot]').forEach((btn) => {
  btn.addEventListener('click', () => { ensureAudio(); game.setShotType(btn.dataset.shot); });
});
document.getElementById('spinLeft').addEventListener('click', () => game.setSpin(-1));
document.getElementById('spinRight').addEventListener('click', () => game.setSpin(1));
document.getElementById('throwBtn').addEventListener('click', () => { ensureAudio(); throwStone(); });
document.getElementById('turboBtn').addEventListener('click', () => game.toggleTurbo());
document.getElementById('soundBtn').addEventListener('click', () => { ensureAudio(); game.toggleSound(); });
document.getElementById('restartBtn').addEventListener('click', () => game.restart());

function syncControls() {
  weightSlider.value = String(Math.round(state.weight));
  document.getElementById('weightVal').textContent = String(Math.round(state.weight));
  document.querySelectorAll('[data-shot]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.shot === state.shotType);
  });
  document.getElementById('spinLeft').classList.toggle('active', state.spin < 0);
  document.getElementById('spinRight').classList.toggle('active', state.spin > 0);
  document.getElementById('throwBtn').disabled = state.phase !== 'aim';
  document.getElementById('turboBtn').textContent = state.turbo ? 'Turbo: on' : 'Turbo: off';
  document.getElementById('turnHint').textContent =
    state.phase === 'aim' ? 'Aim: mouse / ←→ · Weight: ↑↓ · Turn: Q/E · Throw: Enter'
    : state.phase === 'sliding' && state.turnTeam === 0
      ? 'Hold Space (or mouse) to sweep · A / D bends the line'
    : state.phase === 'sliding' ? 'Frost stone sliding…'
    : 'Aurora Sheet — four ends, eight stones each, hammer throws last';
}

// ---- screenshot scenes (?shot=cover|aim|score): real game state, held still ----

function setupShotScene(kind) {
  state.frozen = true;
  state.end = 3;
  state.hammer = 0;
  state.score = [3, 2];
  state.endScores = [[2, 1, null, null], [0, 2, null, null]];
  const place = (team, x, y, angle) => {
    const s = makeStone(team, x, y);
    s.angle = angle;
    state.stones.push(s);
    return s;
  };
  place(1, SHEET.teeX + 0.35, -0.5, 0.6);          // Frost lying shot
  place(0, SHEET.teeX - 0.55, 0.72, 2.1);          // Ember second
  place(1, SHEET.teeX + 1.45, 0.95, 1.2);
  place(0, SHEET.teeX - 3.3, -0.35, 2.8);          // Ember guard
  place(1, SHEET.teeX - 2.6, 1.5, 0.2);
  place(0, SHEET.teeX + 0.9, -1.55, 1.7);
  state.thrown = [5, 6];
  if (kind === 'aim') {
    state.phase = 'aim';
    state.turnTeam = 0;
    state.aimAngle = 0.012;
    state.weight = 63;
    state.spin = 1;
    state.callText = 'They lie shot — hit it or freeze on it';
  } else if (kind === 'score') {
    state.phase = 'endScore';
    state.panelTitle = 'Ember scores 2';
    state.panelLines = ['Ember 5 — 2 Frost', 'Hammer next end: Frost'];
    state.score = [5, 2];
    state.endScores = [[2, 1, 2, null], [0, 2, 0, null]];
    state.thrown = [8, 8];
  } else {
    // Cover: Ember's draw sliding in, sweepers brushing, trail behind.
    state.phase = 'sliding';
    state.turnTeam = 0;
    const stone = place(0, SHEET.teeX - 5.6, 0.55, 0.9);
    stone.moving = true;
    stone.vx = 3.1; stone.vy = -0.12; stone.spin = 0.95;
    for (let x = SHEET.hackX + 6; x < stone.x; x += 0.24) {
      const t = (x - SHEET.hackX) / (stone.x - SHEET.hackX);
      stone.trail.push({ x, y: 1.15 - t * 0.6 + Math.sin(t * 5) * 0.08, side: 0 });
    }
    state.delivered = stone;
    state.sweep = { active: true, side: 0 };
    state.callText = 'Sweep! Bend it around the guard';
  }
  syncControls();
}

const shotKind = new URLSearchParams(location.search).get('shot');
if (shotKind) setupShotScene(shotKind);
else syncControls();

// ---- main loop ----

let last = performance.now();
function frame(now) {
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time = now;
  input.poll(rawDt);

  if (!state.frozen) {
    if (state.phase === 'aiWait') {
      state.aiTimer -= rawDt;
      if (state.aiTimer <= 0) throwAiStone();
    }
    if (state.phase === 'sliding') {
      const speedScale = state.turbo ? 2.3 : state.turnTeam === 1 ? 1.45 : 1;
      const dt = rawDt * speedScale;
      let sweep = null;
      if (state.turnTeam === 0 && state.sweep.active) sweep = state.sweep;
      if (state.turnTeam === 1 && state.aiSweepWhen && state.delivered &&
          state.aiSweepWhen(state.delivered)) {
        sweep = { active: true, side: 0 };
        state.sweep = sweep;
      } else if (state.turnTeam === 1) {
        state.sweep = { active: false, side: 0 };
      }
      const events = stepStones(state.stones, state.delivered, dt, sweep);
      for (const e of events) {
        clack(e.strength);
        spawnSpray((e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2, e.strength);
      }
      const d = state.delivered;
      const speed = d ? Math.hypot(d.vx, d.vy) : 0;
      setRumble(anyMoving(state.stones) ? Math.max(speed, 0.6) : 0, Boolean(sweep));
      if (sweep) {
        state.swishTimer -= rawDt;
        if (state.swishTimer <= 0) { brushSwish(); state.swishTimer = 0.34; }
        if (Math.random() < 0.5 && d) spawnSpray(d.x, d.y, 0.12);
      }
      if (!anyMoving(state.stones)) settleDelivery();
    }
    for (const p of state.particles) {
      p.x += p.vx * rawDt;
      p.y += p.vy * rawDt;
      p.vy += 190 * rawDt;
      p.life -= rawDt * 1.5;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
  }

  drawScene(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
