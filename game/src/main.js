// Tumbleworks — boot and main loop.
// Builds the toolbar, wires the tools, scenes and challenges, runs the
// fixed-step simulation and renders every frame. Also exposes the debug
// handle window.__tumbleworks and the shot flag window.__shotReady.

import { SPEEDS, STEP, TOOLS } from './config.js';
import { createWorld, clearDynamic, pushUndo, step, undo } from './world.js';
import { SCENES, loadScene } from './scenes.js';
import { CHALLENGES, loadChallenge } from './challenges.js';
import { createInput } from './input.js';
import { render } from './render.js';
import { SoundBank } from './audio.js';
import { runShot } from './shots.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const world = createWorld();
const sounds = new SoundBank();

const view = {
  scene: SCENES[0],
  challenge: null,
  challengeStatus: null,
  springArmed: false,
  paused: false,
  speed: 1,
  soundOn: true,
};

let currentSceneId = 'tower';
let challengeWon = false;

// ---------------------------------------------------------------- toolbar

const toolsBar = document.getElementById('tools');
const scenesBar = document.getElementById('scenes');
const challengesBar = document.getElementById('challenges');

function makeButton(label, title, onClick) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = label;
  if (title) btn.title = title;
  btn.addEventListener('click', () => {
    sounds.ensure();
    sounds.click();
    onClick(btn);
  });
  return btn;
}

let toolButtons = {};
for (const tool of TOOLS) {
  const btn = makeButton(tool.label, tool.hint, () => selectTool(tool.id));
  btn.dataset.tool = tool.id;
  toolButtons[tool.id] = btn;
  toolsBar.appendChild(btn);
}

function selectTool(id) {
  input.setTool(id);
  for (const [tid, btn] of Object.entries(toolButtons)) {
    btn.classList.toggle('active', tid === id);
  }
  document.getElementById('tool-hint').textContent =
    TOOLS.find((t) => t.id === id).hint;
}

for (const scene of SCENES) {
  const btn = makeButton(scene.name, `Load the ${scene.name} scene`, () => {
    view.challenge = null;
    challengeWon = false;
    currentSceneId = scene.id;
    view.scene = loadScene(world, scene.id);
    refreshChallengeButtons();
  });
  btn.dataset.scene = scene.id;
  scenesBar.appendChild(btn);
}

function refreshChallengeButtons() {
  for (const btn of challengesBar.querySelectorAll('button')) {
    btn.classList.toggle('active', !!view.challenge && btn.dataset.challenge === view.challenge.id);
  }
  for (const btn of scenesBar.querySelectorAll('button')) {
    btn.classList.toggle('active', !view.challenge && btn.dataset.scene === currentSceneId);
  }
}

for (const challenge of CHALLENGES) {
  const btn = makeButton(challenge.name, challenge.blurb, () => {
    view.challenge = loadChallenge(world, challenge.id);
    challengeWon = false;
    view.challengeStatus = view.challenge.check(world);
    refreshChallengeButtons();
  });
  btn.dataset.challenge = challenge.id;
  challengesBar.appendChild(btn);
}

// Transport controls: pause, single step, speed, gravity, wind, sound.
const pauseBtn = document.getElementById('pause-btn');
pauseBtn.addEventListener('click', () => {
  view.paused = !view.paused;
  pauseBtn.textContent = view.paused ? '▶ Play' : '⏸ Pause';
  pauseBtn.classList.toggle('active', view.paused);
});
document.getElementById('step-btn').addEventListener('click', () => {
  view.paused = true;
  pauseBtn.textContent = '▶ Play';
  stepOnce();
});
const speedBtn = document.getElementById('speed-btn');
speedBtn.addEventListener('click', () => {
  const idx = SPEEDS.indexOf(view.speed);
  view.speed = SPEEDS[(idx + 1) % SPEEDS.length];
  speedBtn.textContent = `${view.speed}×`;
});
const gravitySlider = document.getElementById('gravity');
const windSlider = document.getElementById('wind');
gravitySlider.addEventListener('input', () => {
  world.gravityScale = parseFloat(gravitySlider.value);
  document.getElementById('gravity-val').textContent = `${world.gravityScale.toFixed(1)}×`;
});
windSlider.addEventListener('input', () => {
  world.wind = parseFloat(windSlider.value);
  document.getElementById('wind-val').textContent = `${world.wind > 0 ? '+' : ''}${world.wind}`;
});
document.getElementById('sound-btn').addEventListener('click', (e) => {
  view.soundOn = !view.soundOn;
  sounds.setEnabled(view.soundOn);
  e.currentTarget.textContent = view.soundOn ? '🔊 Sound' : '🔇 Muted';
});
document.getElementById('undo-btn').addEventListener('click', () => undo(world));
document.getElementById('clear-btn').addEventListener('click', () => {
  pushUndo(world);
  clearDynamic(world);
});

// ---------------------------------------------------------------- input

const input = createInput(canvas, world, {
  onPlace: () => sounds.pop(false),
  onBomb: () => sounds.pop(true),
  onErase: () => sounds.click(),
  onGrab: () => sounds.ensure(),
  onSpringArm: () => {
    view.springArmed = true;
  },
});

window.addEventListener('keydown', (event) => {
  if (event.key === ' ' && event.target === document.body) {
    event.preventDefault();
    pauseBtn.click();
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    undo(world);
  }
  if (event.key.toLowerCase() === 'c' && !event.ctrlKey && !event.metaKey) {
    pushUndo(world);
    clearDynamic(world);
  }
  if (event.key.toLowerCase() === 'r' && !event.ctrlKey && !event.metaKey) {
    if (view.challenge) {
      view.challenge = loadChallenge(world, view.challenge.id);
      challengeWon = false;
    } else {
      view.scene = loadScene(world, currentSceneId);
    }
  }
  if (event.key.toLowerCase() === 'g' && !event.ctrlKey && !event.metaKey) {
    world.gravityScale = -world.gravityScale;
    gravitySlider.value = String(world.gravityScale);
    document.getElementById('gravity-val').textContent = `${world.gravityScale.toFixed(1)}×`;
  }
});

// ---------------------------------------------------------------- loop

let accumulator = 0;
let lastTime = performance.now();
let lastImpact = 0;

function stepOnce() {
  input.applyGrab(STEP);
  step(world, STEP);
  afterStep();
}

function afterStep() {
  // Collision thuds: listen to the fastest body for impacts.
  let fastest = 0;
  for (const b of world.bodies) {
    if (b.static) continue;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > fastest) fastest = speed;
  }
  if (fastest > 500 && performance.now() - lastImpact > 240) {
    lastImpact = performance.now();
    sounds.thud(fastest);
  }
  if (view.challenge) {
    const status = view.challenge.check(world);
    view.challengeStatus = status;
    if (status.done && !challengeWon) {
      challengeWon = true;
      sounds.fanfare();
    }
  }
}

function frame(now) {
  const elapsed = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  if (!view.paused) {
    accumulator += elapsed * view.speed;
    let guard = 0;
    while (accumulator >= STEP && guard < 8) {
      stepOnce();
      accumulator -= STEP;
      guard++;
    }
    if (guard >= 8) accumulator = 0;
  }
  view.springArmed = !!input.state.springFirst;
  render(ctx, world, view);
  requestAnimationFrame(frame);
}

function renderOnce() {
  if (view.challenge) view.challengeStatus = view.challenge.check(world);
  render(ctx, world, view);
}

// ---------------------------------------------------------------- boot

view.scene = loadScene(world, currentSceneId);
selectTool('grab');
refreshChallengeButtons();
document.getElementById('gravity-val').textContent = '1.0×';
document.getElementById('wind-val').textContent = '0';

window.__tumbleworks = { world, view, input, sounds, loadScene, loadChallenge };
window.__shotReady = false;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  // Staged shots run synchronously: build, step, render, signal ready.
  runShot(world, shot, {
    renderOnce,
    setScene(scene) {
      view.scene = scene;
      view.challenge = null;
      currentSceneId = scene.id;
      refreshChallengeButtons();
    },
    setChallenge(challenge) {
      view.challenge = challenge;
      view.scene = null;
      challengeWon = false;
      refreshChallengeButtons();
    },
  });
} else {
  requestAnimationFrame(frame);
}