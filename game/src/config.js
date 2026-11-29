// Tumbleworks — tuning constants and shared tables.
// One place for every number the rest of the game agrees on, so a tweak
// here ripples through scenes, challenges and shots alike.

export const STAGE_W = 1280;
export const STAGE_H = 720;
// The main ground line. Most scenes sit their floor on this y.
export const GROUND_Y = 660;
// Earth-style pull in pixels per second squared.
export const GRAVITY = 980;
// Fixed simulation step; the loop always advances in slices of this.
export const STEP = 1 / 60;
// How many sand grains the pit may hold before new ones stop spawning.
export const SAND_CAP = 700;

// Materials: density drives mass, friction drives grip, bounce drives liveliness.
export const MATERIALS = {
  wood:   { density: 0.6, friction: 0.7, bounce: 0.12, color: '#b07a3e', edge: '#7d5426' },
  metal:  { density: 1.4, friction: 0.45, bounce: 0.15, color: '#8d9aa8', edge: '#5d6a78' },
  rubber: { density: 0.9, friction: 1.0, bounce: 0.78, color: '#d84a4a', edge: '#932c2c' },
  stone:  { density: 1.2, friction: 0.8, bounce: 0.05, color: '#9a9a92', edge: '#6b6b64' },
  gold:   { density: 1.0, friction: 0.6, bounce: 0.35, color: '#f2c230', edge: '#a8841a' },
  sand:   { density: 0.5, friction: 0.9, bounce: 0.0, color: '#e0c078', edge: '#b3944f' },
  glass:  { density: 0.7, friction: 0.3, bounce: 0.25, color: '#a8d8e0', edge: '#6fa8b5' },
};

// The ten tools on the toolbar, in the order they appear.
export const TOOLS = [
  { id: 'grab',   label: 'Grab',   hint: 'Drag bodies around' },
  { id: 'ball',   label: 'Ball',   hint: 'Click to drop a ball' },
  { id: 'box',    label: 'Box',    hint: 'Click to drop a crate' },
  { id: 'plank',  label: 'Plank',  hint: 'Drag to lay a plank' },
  { id: 'wheel',  label: 'Wheel',  hint: 'Click to drop a motor wheel' },
  { id: 'spring', label: 'Spring', hint: 'Click two bodies to link them' },
  { id: 'pin',    label: 'Pin',    hint: 'Click a body to pin it in place' },
  { id: 'bomb',   label: 'Bomb',   hint: 'Click to detonate' },
  { id: 'sand',   label: 'Sand',   hint: 'Drag to pour sand' },
  { id: 'eraser', label: 'Eraser', hint: 'Click a body to remove it' },
];

export const SPEEDS = [0.5, 1, 2];

// Plank bridge geometry (shared by the bridge scene and the gap challenge):
// four 100-long planks whose ends land exactly on the cliff edges at 600/1000.
export const BRIDGE = {
  plankLen: 100,
  plankThick: 12,
  centersX: [650, 750, 850, 950],
  // Plank centres sit this far above the ground line, so plank tops end up
  // flush with the cliff tops.
  drop: 112,
  hingeStiff: 900,
  hingeBreak: 90000,
  cliffStiff: 2000,
  cliffBreak: 300000,
};

// Motor tuning: wheels spin up toward their target at this rate.
export const MOTOR = {
  ramp: 140,   // rad/s^2 of angular acceleration available
  gain: 0.6,   // proportional pull toward the target speed
  carSpeed: 9, // the rover's wheels run at this target
};

// The rover's kicker ramp.
export const KICKER = { angle: -0.22, cx: 780, cy: GROUND_Y - 35 };
export const CRATE = { w: 56, h: 44 };
