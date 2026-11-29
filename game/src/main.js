// Tumbleworks boot and loop: builds the DOM toolbar and panels, runs the fixed
// 1/60 s simulation, paints every frame, and stages ?shot= scenes for screenshots.
//
// ?seed=N fixes the scene randomness. ?shot=tower|bridge|car|domino|challenge
// (with &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { STEP, TOOLS, CHALLENGES, SCENES } from './config.js';
import { createWorld, clearDynamic, step, showMessage, dynamicCount, snapshot, undo as undoWorld } from './world.js';
import { buildScene } from './scenes.js';
import { startChallenge, stopChallenge, checkChallenge, challengeBombsLeft } from './challenges.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { setSoundEnabled, playClick, playSnap, playThud, playWin } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);

// Shared UI state: the input module and the renderer both read it.
const ui = {
  tool: 'grab',
  ghost: null,
  springFrom: null,
  pointer: null,
  setTool(id) {
    ui.tool = id;
    ui.springFrom = null;
    ui.ghost = null;
    document.querySelectorAll('.tool-btn').forEach((b) => b.classList.toggle('active', b.dataset.tool === id));
    const def = TOOLS.find((t) => t.id === id);
    document.getElementById('tool-hint').textContent = def ? `${def.name} — ${def.hint}` : '';
  },
  togglePause() {
    world.paused = !world.paused;
    document.getElementById('pause-btn').textContent = world.paused ? '▶ Play' : '⏸ Pause';
    playClick();
  },
  resetScene() {
    snapshot(world);
    stopChallenge(world);
    clearDynamic(world);
    buildScene(world, ui.scene);
    showMessage(world, `${SCENES.find((s) => s.id === ui.scene)?.name ?? 'Scene'} loaded — build, break, bounce!`, 4);
    updateChallengeCard();
  },
  flipGravity() {
    world.gravityScale = world.gravityScale > 0 ? -1 : 1;
    document.getElementById('gravity').value = String(world.gravityScale);
    document.getElementById('gravity-label').textContent = `Gravity ${world.gravityScale.toFixed(2)}×`;
    showMessage(world, world.gravityScale > 0 ? 'Gravity: down' : 'Gravity: UP — everything floats!', 2);
  },
  onClear() { updateChallengeCard(); },
  scene: 'tower',
};

let world = createWorld(seed);

// ---- DOM: toolbar, top bar, side panel ------------------------------------
function buildToolbar() {
  const bar = document.getElementById('toolbar');
  for (const t of TOOLS) {
    const btn = document.createElement('button');
    btn.className = 'tool-btn';
    btn.dataset.tool = t.id;
    btn.innerHTML = `<span class="tool-icon">${toolIcon(t.id)}</span><span class="tool-name">${t.name}</span><span class="tool-key">${t.key}</span>`;
    btn.title = `${t.name} (${t.key}) — ${t.hint}`;
    btn.addEventListener('click', () => { ui.setTool(t.id); playClick(); });
    bar.appendChild(btn);
  }
}

function toolIcon(id) {
  return { grab: '✋', ball: '●', box: '▣', plank: '▬', wheel: '◎', spring: '∿', pin: '📌', bomb: '💣', sand: '∷', erase: '⌫' }[id] ?? '•';
}

function buildPanels() {
  const sceneSel = document.getElementById('scene-select');
  for (const s of SCENES) {
    const opt = document.createElement('option');
    opt.value = s.id; opt.textContent = s.name;
    sceneSel.appendChild(opt);
  }
  sceneSel.value = ui.scene;
  sceneSel.addEventListener('change', () => { ui.scene = sceneSel.value; ui.resetScene(); playClick(); });

  const chalSel = document.getElementById('challenge-select');
  const free = document.createElement('option');
  free.value = ''; free.textContent = 'Free Play';
  chalSel.appendChild(free);
  for (const c of CHALLENGES) {
    const opt = document.createElement('option');
    opt.value = c.id; opt.textContent = c.name;
    chalSel.appendChild(opt);
  }
  chalSel.addEventListener('change', () => {
    if (chalSel.value) {
      startChallenge(world, chalSel.value);
      playClick();
    } else {
      stopChallenge(world);
      ui.resetScene();
    }
    updateChallengeCard();
  });

  document.getElementById('pause-btn').addEventListener('click', ui.togglePause);
  document.getElementById('step-btn').addEventListener('click', () => {
    if (!world.paused) ui.togglePause();
    step(world, STEP);
    playClick();
  });
  document.getElementById('speed').addEventListener('change', (e) => { world.speed = Number(e.target.value); });
  document.getElementById('gravity').addEventListener('input', (e) => {
    world.gravityScale = Number(e.target.value);
    document.getElementById('gravity-label').textContent = `Gravity ${world.gravityScale.toFixed(2)}×`;
  });
  document.getElementById('wind').addEventListener('input', (e) => {
    world.wind = Number(e.target.value);
    document.getElementById('wind-label').textContent = `Wind ${world.wind > 0 ? '+' : ''}${world.wind}`;
  });
  document.getElementById('sound-btn').addEventListener('click', (e) => {
    const on = e.target.textContent.includes('🔊');
    setSoundEnabled(!on);
    e.target.textContent = on ? '🔇 Muted' : '🔊 Sound';
  });
  document.getElementById('undo-btn').addEventListener('click', () => { if (undoWorld(world)) playSnap(); });
  document.getElementById('clear-btn').addEventListener('click', () => { snapshot(world); clearDynamic(world); showMessage(world, 'Lot cleared — fresh canvas!', 2); updateChallengeCard(); });
  document.getElementById('reset-btn').addEventListener('click', ui.resetScene);
}

function updateChallengeCard() {
  const card = document.getElementById('challenge-card');
  const c = world.challenge;
  if (!c) {
    card.innerHTML = '<h2>Free Play</h2><p>Pick a tool on the left and build whatever you like. Try a challenge for a goal — or just blow things up.</p>';
    return;
  }
  const bombs = challengeBombsLeft(world);
  card.innerHTML = `<h2>${c.def.name} ${c.won ? '★'.repeat(c.stars) + '☆'.repeat(3 - c.stars) : ''}</h2>
    <p>${c.def.blurb}</p>
    <p class="challenge-stats">Parts used: <b>${c.partsUsed}</b> (par ${c.def.par}) · Time: <b>${Math.round(world.time - c.startedAt)}s</b>${c.id === 'tower' ? ` · Bombs left: <b>${bombs}</b>` : ''}</p>
    ${c.won ? '<p class="challenge-won">Challenge complete! Pick another, or keep playing.</p>' : ''}`;
}

// ---- Stats line ------------------------------------------------------------
let frames = 0, lastFpsAt = performance.now(), fps = 60;
function updateStats(force = false) {
  const now = performance.now();
  frames++;
  if (force || now - lastFpsAt >= 500) {
    if (!force) fps = Math.round((frames * 1000) / (now - lastFpsAt));
    frames = 0; lastFpsAt = now;
    document.getElementById('stats').textContent =
      `Objects ${dynamicCount(world)} · Springs ${world.springs.length} · ${fps} fps · Broken ${world.stats.broken} · Booms ${world.stats.explosions}`;
  }
  if (world.challenge) updateChallengeCardThrottled();
}

let lastCardAt = 0;
function updateChallengeCardThrottled() {
  const now = performance.now();
  if (now - lastCardAt < 500) return;
  lastCardAt = now;
  updateChallengeCard();
}

// ---- Sizing ----------------------------------------------------------------
function viewport() {
  const rect = canvas.parentElement.getBoundingClientRect();
  return { w: Math.max(320, rect.width), h: Math.max(240, rect.height) };
}

// ---- Shot mode: stage, paint, signal ready --------------------------------
function runShot(name) {
  const staged = stageShot(name);
  world = staged;
  const toolForShot = { tower: 'bomb', bridge: 'grab', car: 'wheel', domino: 'ball', challenge: 'plank' }[name] ?? 'grab';
  const sceneForShot = { tower: 'tower', bridge: 'bridge', car: 'car', domino: 'domino', challenge: 'tower' }[name] ?? 'tower';
  ui.scene = sceneForShot;
  const sceneSel = document.getElementById('scene-select');
  if (sceneSel) sceneSel.value = sceneForShot;
  if (name === 'challenge') {
    const chalSel = document.getElementById('challenge-select');
    if (chalSel) chalSel.value = 'bridge';
  }
  ui.setTool(toolForShot);
  updateChallengeCard();
  updateStats(true);
  let painted = 0;
  function paint() {
    const { w, h } = viewport();
    renderer.draw(ui, world, w, h);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

// ---- Live game --------------------------------------------------------------
function runGame() {
  buildScene(world, ui.scene);
  showMessage(world, 'Welcome to Tumbleworks — pick a tool and build something!', 6);
  createInput(canvas, renderer, world, ui);
  let accumulator = 0;
  let last = performance.now();
  let wonAnnounced = false;

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min((now - last) / 1000, 0.25);
    last = now;
    if (!world.paused) {
      accumulator += elapsed * world.speed;
      let guard = 0;
      while (accumulator >= STEP && guard < 8) {
        const events = step(world, STEP);
        for (const hit of events.impacts) {
          if (hit.strength > 320) playThud(hit.strength);
        }
        if (events.brokenSprings.length > 0) playSnap();
        accumulator -= STEP;
        guard++;
      }
      if (guard >= 8) accumulator = 0;
      checkChallenge(world);
      if (world.challenge?.won && !wonAnnounced) {
        wonAnnounced = true;
        playWin();
      }
      if (!world.challenge?.won) wonAnnounced = false;
    }
    const { w, h } = viewport();
    renderer.draw(ui, world, w, h);
    updateStats();
  }
  requestAnimationFrame(frame);
}

buildToolbar();
buildPanels();
ui.setTool('grab');
updateChallengeCard();

// Debug handle for play-testing (used by the maker's own screenshot and
// interaction scripts): read-only access to the live world.
window.__tumbleworks = {
  world: () => world,
  ui: () => ui,
  version: 'tumbleworks-fresh-1',
};

if (shot) runShot(shot);
else runGame();
