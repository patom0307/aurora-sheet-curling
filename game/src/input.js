// Keyboard and mouse: aim with the mouse or arrow keys, set the weight,
// pick the turn, throw, then sweep and lean to bend the sliding stone.

import { SHEET, ICE } from './config.js';

export function attachInput(canvas, game) {
  const keys = new Set();

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (canvas.width / rect.width);
    const py = (event.clientY - rect.top) * (canvas.height / rect.height);
    if (game.state.phase === 'aim' && px > ICE.left) {
      // The mouse points where the skip's broom stands at the house.
      const aimY = ((py - (ICE.top + ICE.height / 2)) / ICE.height) * SHEET.width;
      const clamped = Math.max(-3.4, Math.min(3.4, aimY));
      game.setAim(Math.atan2(clamped, SHEET.teeX - SHEET.hackX));
    }
  });

  canvas.addEventListener('mousedown', () => {
    game.unlockAudio();
    if (game.state.phase === 'title' || game.state.phase === 'endScore' ||
        game.state.phase === 'matchEnd') {
      game.advance();
    } else if (game.state.phase === 'sliding') {
      game.setSweep(true, keys.has('a') ? -1 : keys.has('d') ? 1 : 0);
    }
  });
  window.addEventListener('mouseup', () => {
    if (!keys.has(' ')) game.setSweep(false, 0);
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      event.preventDefault();
    }
    if (keys.has(key)) return;
    keys.add(key);
    game.unlockAudio();
    const phase = game.state.phase;
    if (key === 'enter') {
      if (phase === 'aim') game.throwStone();
      else game.advance();
    } else if (key === 'q') game.setSpin(-1);
    else if (key === 'e') game.setSpin(1);
    else if (key === '1') game.setShotType('draw');
    else if (key === '2') game.setShotType('guard');
    else if (key === '3') game.setShotType('takeout');
    else if (key === 't') game.toggleTurbo();
    else if (key === 'm') game.toggleSound();
    else if (key === 'r') game.restart();
    else if (key === ' ') {
      if (phase === 'sliding') game.setSweep(true, keys.has('a') ? -1 : keys.has('d') ? 1 : 0);
      else if (phase === 'title' || phase === 'endScore' || phase === 'matchEnd') game.advance();
    } else if ((key === 'a' || key === 'd') && phase === 'sliding' && game.state.sweep.active) {
      game.setSweep(true, key === 'a' ? -1 : 1);
    }
  });

  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    keys.delete(key);
    if (key === ' ') game.setSweep(false, 0);
    if ((key === 'a' || key === 'd') && game.state.sweep.active) {
      game.setSweep(true, keys.has('a') ? -1 : keys.has('d') ? 1 : 0);
    }
  });

  // Held arrow keys nudge aim and weight smoothly, checked each frame.
  return {
    poll(dt) {
      if (game.state.phase !== 'aim') return;
      if (keys.has('arrowleft')) game.nudgeAim(-0.0016 * dt * 60);
      if (keys.has('arrowright')) game.nudgeAim(0.0016 * dt * 60);
      if (keys.has('arrowup')) game.nudgeWeight(26 * dt);
      if (keys.has('arrowdown')) game.nudgeWeight(-26 * dt);
    },
  };
}
