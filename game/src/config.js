// Tumbleworks — a physics sandbox. Shared constants: the world, the tools, the look.
// Everything here is plain data so the other modules stay small and single-purpose.
export const STEP = 1 / 60;
export const WORLD = {
  width: 1600,
  height: 900,
  groundY: 800,
  gravity: 980, // px / s^2, straight down at slider 1.0
  maxBodies: 260,
  maxSand: 420,
  maxSprings: 120,
};

export const MATERIALS = {
  wood:   { color: '#b07a3f', edge: '#7d5426', density: 1.0, restitution: 0.25, friction: 0.55 },
  metal:  { color: '#8fa3b8', edge: '#5d7086', density: 2.4, restitution: 0.15, friction: 0.35 },
  rubber: { color: '#e4572e', edge: '#a83a1c', density: 0.8, restitution: 0.72, friction: 1.0 },
  stone:  { color: '#9a9aa5', edge: '#6d6d78', density: 2.0, restitution: 0.1,  friction: 0.7 },
  glass:  { color: '#9fd8e8', edge: '#5fa8bd', density: 0.7, restitution: 0.35, friction: 0.2 },
  gold:   { color: '#f2c14e', edge: '#b98a1d', density: 1.0, restitution: 0.3,  friction: 0.4 },
};

// Tools in toolbar order. `key` is the keyboard shortcut, `cursor` the canvas cursor.
export const TOOLS = [
  { id: 'grab',   name: 'Grab',    key: '1', hint: 'Drag bodies around. Scroll to spin a held body.' },
  { id: 'ball',   name: 'Ball',    key: '2', hint: 'Click to drop a bouncy ball. Drag for a bigger one.' },
  { id: 'box',    name: 'Box',     key: '3', hint: 'Click to drop a crate. Drag to size it.' },
  { id: 'plank',  name: 'Plank',   key: '4', hint: 'Drag from one end to the other to lay a beam.' },
  { id: 'wheel',  name: 'Wheel',   key: '5', hint: 'Click to drop a motor wheel — it spins on its own.' },
  { id: 'spring', name: 'Spring',  key: '6', hint: 'Click one body, then another, to link them with a spring.' },
  { id: 'pin',    name: 'Pin',     key: '7', hint: 'Click a body to pin it to the world. Click a pin to free it.' },
  { id: 'bomb',   name: 'Bomb',    key: '8', hint: 'Click anywhere to set off an explosion.' },
  { id: 'sand',   name: 'Sand',    key: '9', hint: 'Hold and sweep to pour sand.' },
  { id: 'erase',  name: 'Eraser',  key: '0', hint: 'Click a body, spring or pin to remove it.' },
];

export const CHALLENGES = [
  {
    id: 'bridge',
    name: 'Bridge the Gap',
    blurb: 'Span the gap with planks and roll the golden ball into the green zone.',
    par: 6, // par parts for 3 stars
    timePar: 75, // seconds for the time star
  },
  {
    id: 'tower',
    name: 'Topple the Tower',
    blurb: 'Three bombs only. Knock at least 8 of the 10 tower blocks off the platform.',
    par: 3,
    timePar: 60,
  },
  {
    id: 'rover',
    name: 'Launch the Rover',
    blurb: 'Build a rover from planks and motor wheels and drive it to the flag.',
    par: 5,
    timePar: 90,
  },
];

export const SCENES = [
  { id: 'tower',   name: 'Block Tower' },
  { id: 'domino',  name: 'Domino Run' },
  { id: 'bridge',  name: 'Plank Bridge' },
  { id: 'car',     name: 'Car Ramp' },
  { id: 'pyramid', name: 'Pyramid' },
  { id: 'chain',   name: 'Chain Swing' },
  { id: 'chaos',   name: 'Chaos Drop' },
  { id: 'empty',   name: 'Empty Lot' },
];
