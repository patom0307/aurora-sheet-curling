// Aurora Sheet: sheet geometry, teams and tuning in one place.
// World units are metres. The sheet runs left (hack) to right (house),
// seen from above, the way a broadcast overhead camera frames it.

export const SHEET = {
  length: 42,          // hack end to back boards
  width: 7.6,          // side to side, exaggerated so stones read clearly
  hackX: 3.2,          // where every delivery starts
  hogX: 30.4,          // far hog line: a stone must fully cross it to stay
  teeX: 36.4,          // centre of the house (the button)
  backX: 38.9,         // back line: past it, a stone is out
  houseRadius: 2.35,   // outer ring of the house
  stoneRadius: 0.4,   // granite, drawn generously for the overhead view
};

export const TEAMS = [
  { id: 'ember', name: 'Ember', handle: '#e4572e', handleDark: '#9c3418', glow: 'rgba(228,87,46,0.55)' },
  { id: 'frost', name: 'Frost', handle: '#1b9aaa', handleDark: '#0f6270', glow: 'rgba(27,154,170,0.55)' },
];

export const MATCH = {
  ends: 4,
  stonesPerEnd: 8,     // per team, alternating, hammer throws last
  friction: 1.2,      // m/s^2 of ice drag on an unswept stone
  sweepFrictionCut: 0.3, // sweeping cuts drag by this share
  curl: 0.07,         // lateral acceleration from spin, m/s^2 at full turn
  restitution: 0.92,   // stone-on-stone bounciness
};

export const VIEW = { width: 1280, height: 640 };

// The sheet strip on screen: x maps hack->boards, y maps across the ice.
export const ICE = { left: 56, top: 186, width: 1168, height: 276 };

export function worldToScreen(x, y) {
  return {
    px: ICE.left + (x / SHEET.length) * ICE.width,
    py: ICE.top + ICE.height / 2 + (y / SHEET.width) * ICE.height,
  };
}

export function screenScale() {
  return ICE.width / SHEET.length; // pixels per metre along the sheet
}
