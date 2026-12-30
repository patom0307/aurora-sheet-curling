// Stone physics: ice drag, spin curl, sweeping and stone-on-stone hits.
// Pure functions over plain stone objects so the AI can simulate shots
// with exactly the same rules the player slides under.

import { SHEET, MATCH } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team, x, y,
    vx: 0, vy: 0,
    spin: 0,            // -1..1, sign is the turn direction
    angle: Math.random() * Math.PI * 2,
    moving: false,
    out: false,         // removed from play (side, back line, hog line)
    touched: false,     // has struck another stone this delivery
    trail: [],          // brush trail points left on the ice
  };
}

export function launchStone(stone, angle, speed, spin) {
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.moving = true;
  stone.touched = false;
  stone.trail = [];
}

// Weight (0..100 on the player's dial) to launch speed in m/s.
// A draw to the button sits near 62; a firm takeout near 88.
export function weightToSpeed(weight) {
  const w = weight / 100;
  return 6.9 + w * w * 5.3;
}

export function speedForDistance(distance, sweepShare = 0) {
  const drag = MATCH.friction * (1 - MATCH.sweepFrictionCut * sweepShare);
  return Math.sqrt(2 * drag * Math.max(distance, 0.1));
}

// Advance every moving stone by dt seconds. `sweep` is null or
// { side: -1|0|1 } while the player (or AI) brushes the delivered stone.
// Returns collision events [{a, b, strength}] for sound and sparks.
export function stepStones(stones, delivered, dt, sweep) {
  const events = [];
  const sub = Math.max(1, Math.ceil(dt / 0.004));
  const h = dt / sub;
  for (let s = 0; s < sub; s++) {
    for (const stone of stones) {
      if (!stone.moving || stone.out) continue;
      const speed = Math.hypot(stone.vx, stone.vy);
      if (speed < 0.02) { stone.moving = false; stone.vx = stone.vy = 0; continue; }

      const swept = sweep && stone === delivered;
      const drag = MATCH.friction * (swept ? 1 - MATCH.sweepFrictionCut : 1);
      // Curl grows as the stone slows: the classic late break.
      const curlAccel = MATCH.curl * stone.spin * (swept ? 0.45 : 1) *
        Math.min(2.2, 3.2 / Math.max(speed, 0.6));
      const px = -stone.vy / speed, py = stone.vx / speed; // left of travel
      stone.vx += (px * curlAccel - (stone.vx / speed) * drag) * h;
      stone.vy += (py * curlAccel - (stone.vy / speed) * drag) * h;
      if (swept && sweep.side !== 0) {
        // Brushing one side of the path visibly bends the line that way.
        stone.vy += sweep.side * 0.55 * h;
      }
      stone.x += stone.vx * h;
      stone.y += stone.vy * h;
      stone.angle += stone.spin * speed * h * 0.55;

      if (Math.abs(stone.y) > SHEET.width / 2 + SHEET.stoneRadius ||
          stone.x > SHEET.backX + SHEET.stoneRadius || stone.x < 0) {
        stone.out = true;
        stone.moving = false;
      }
    }
    // Equal-mass elastic collisions, resolved pairwise.
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) {
        const a = stones[i], b = stones[j];
        if (a.out || b.out) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = SHEET.stoneRadius * 2;
        if (dist === 0 || dist >= minDist) continue;
        const nx = dx / dist, ny = dy / dist;
        const overlap = (minDist - dist) / 2;
        a.x -= nx * overlap; a.y -= ny * overlap;
        b.x += nx * overlap; b.y += ny * overlap;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        const impulse = rel * (1 + MATCH.restitution) / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.moving = b.moving = true;
        a.spin *= 0.4; b.spin = a.spin;
        if (a === delivered || b === delivered) delivered.touched = true;
        events.push({ a, b, strength: Math.min(1, rel / 4) });
      }
    }
  }
  // Brush trail: remember where the delivered stone has been brushed over.
  if (delivered && delivered.moving && sweep) {
    const last = delivered.trail[delivered.trail.length - 1];
    if (!last || Math.hypot(delivered.x - last.x, delivered.y - last.y) > 0.22) {
      delivered.trail.push({ x: delivered.x, y: delivered.y, side: sweep.side });
      if (delivered.trail.length > 220) delivered.trail.shift();
    }
  }
  return events;
}

export function anyMoving(stones) {
  return stones.some((s) => s.moving && !s.out);
}

// After a delivery settles: hog-line rule. A stone that never crossed
// the far hog line and touched nothing is removed.
export function applyHogRule(delivered) {
  if (delivered && !delivered.out && !delivered.touched &&
      delivered.x - SHEET.stoneRadius < SHEET.hogX) {
    delivered.out = true;
    return true;
  }
  return false;
}

// Curling scoring: only the team with the closest stone scores, one
// point per stone closer than the opponent's best.
export function scoreEnd(stones) {
  const inHouse = stones
    .filter((s) => !s.out)
    .map((s) => ({ team: s.team, d: Math.hypot(s.x - SHEET.teeX, s.y) }))
    .filter((s) => s.d <= SHEET.houseRadius + SHEET.stoneRadius)
    .sort((a, b) => a.d - b.d);
  if (inHouse.length === 0) return { team: null, points: 0, counting: [] };
  const winner = inHouse[0].team;
  const counting = [];
  for (const s of inHouse) {
    if (s.team !== winner) break;
    counting.push(s);
  }
  return { team: winner, points: counting.length, counting };
}

export function shotStone(stones) {
  let best = null;
  for (const s of stones) {
    if (s.out) continue;
    const d = Math.hypot(s.x - SHEET.teeX, s.y);
    if (d <= SHEET.houseRadius + SHEET.stoneRadius && (!best || d < best.d)) {
      best = { stone: s, d };
    }
  }
  return best;
}
