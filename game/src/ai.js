// The Frost skip: reads the house and picks a draw, guard or takeout,
// then throws it with human-ish error. It plans with the same physics
// helpers the player uses, so its weight matches the ice.

import { SHEET } from './config.js';
import { shotStone, speedForDistance } from './physics.js';

function gauss(spread) {
  return (Math.random() + Math.random() + Math.random() - 1.5) * spread;
}

// Decide a shot for `team`. Returns { angle, speed, spin, call, sweepPlan }
// where call is the skip's shouted plan, shown on screen.
export function planAiShot(stones, team, stonesLeft, hasHammer) {
  const shot = shotStone(stones);
  const mine = stones.filter((s) => !s.out && s.team === team);
  const theirsInHouse = stones.filter((s) => !s.out && s.team !== team &&
    Math.hypot(s.x - SHEET.teeX, s.y) <= SHEET.houseRadius);
  const lastStone = stonesLeft === 1;

  let targetX = SHEET.teeX, targetY = 0, call = 'Draw to the button';
  let extraSpeed = 0, sweepShare = 0.1;

  if (shot && shot.stone.team !== team && (theirsInHouse.length >= 2 || lastStone || Math.random() < 0.72)) {
    // Takeout: hit the shot stone square and roll a little.
    targetX = shot.stone.x; targetY = shot.stone.y;
    call = lastStone ? 'Takeout for the end!' : 'Hit and roll';
    extraSpeed = 2.6;
    sweepShare = 0.1;
  } else if (shot && shot.stone.team === team && mine.length >= 1 && !lastStone && Math.random() < 0.55) {
    // Guard the shot stone.
    targetX = SHEET.teeX - 3.4; targetY = shot.stone.y * 0.7;
    call = 'Guard the shot stone';
    sweepShare = 0.2;
  } else if (theirsInHouse.length === 1 && Math.random() < 0.5) {
    // Freeze onto their stone.
    targetX = theirsInHouse[0].x - SHEET.stoneRadius * 2.1;
    targetY = theirsInHouse[0].y;
    call = 'Freeze on it';
  } else {
    // Draw, splitting the house a touch to build a second counter.
    targetX = SHEET.teeX + gauss(0.5);
    targetY = (mine.length % 2 === 0 ? -0.55 : 0.55) + gauss(0.35);
    call = hasHammer && lastStone ? 'Draw for two' : 'Draw to the four-foot';
  }

  const dx = targetX - SHEET.hackX;
  const spin = targetY > 0.15 ? -1 : targetY < -0.15 ? 1 : (Math.random() < 0.5 ? -1 : 1);
  // Aim off for the curl: the stone breaks toward its turn late.
  const aimY = targetY - spin * 0.75;
  const angle = Math.atan2(aimY, dx) + gauss(0.0022);
  const distance = Math.hypot(dx, targetY);
  const speed = (speedForDistance(distance, sweepShare) + extraSpeed) *
    (1 + gauss(0.016));

  return {
    angle, speed, spin: spin * 0.9, call,
    // The AI sweeps when its stone looks light, like a real front end.
    sweepWhen: (stone) => stone.x > SHEET.hogX - 6 && Math.hypot(stone.vx, stone.vy) < 3.4,
  };
}

// A short line of skip talk for the player's own shot suggestions.
export function suggestPlayerCall(stones, team, stonesLeft, hasHammer) {
  const shot = shotStone(stones);
  if (!shot) return 'Empty house — draw to the button';
  if (shot.stone.team === team) {
    return stonesLeft === 1 ? 'You lie shot — guard it or draw a second'
      : 'You lie shot — a guard protects it';
  }
  return stonesLeft === 1 && !hasHammer
    ? 'They lie shot — you need the takeout'
    : 'They lie shot — hit it or freeze on it';
}
