// Input: mouse + keyboard for every tool. Pointer positions are converted to
// world coordinates through the renderer; the ghost preview the renderer draws
// lives on the shared ui state.
import { TOOLS } from './config.js';
import {
  bodyAt, clearDynamic, explode, pinBody, removeBody, removeSpring, snapshot,
  spawnBody, spawnSand, springAt, makeSpringInWorld, showMessage, undo as undoWorld,
} from './world.js';
import { playClick, playExplosion, playPop, playSnap } from './audio.js';
import { challengeBombsLeft } from './challenges.js';

const MIN_DRAG = 8;

export function createInput(canvas, renderer, world, ui) {
  let dragStart = null; // {x, y} world point where the current drag began
  let dragBody = null; // body picked up by the grab tool
  let sandPouring = false;
  let lastSand = 0;

  function tool() { return ui.tool; }

  function setGhost(ghost) { ui.ghost = ghost; }

  function pickSpringTarget(p) {
    return bodyAt(world, p.x, p.y);
  }

  function onDown(e) {
    canvas.focus?.();
    const p = renderer.toWorld(e.clientX, e.clientY);
    ui.pointer = p;
    dragStart = p;
    const t = tool();
    if (t === 'grab') {
      const b = bodyAt(world, p.x, p.y);
      if (b) {
        dragBody = b;
        world.grab = { body: b, x: p.x, y: p.y };
        playClick();
      }
    } else if (t === 'spring') {
      const b = pickSpringTarget(p);
      if (b) {
        if (!ui.springFrom) {
          ui.springFrom = b;
          playClick();
        } else if (b !== ui.springFrom) {
          snapshot(world);
          makeSpringInWorld(world, ui.springFrom, b, 0, 0, 0, 0);
          playSnap();
          ui.springFrom = null;
          setGhost(null);
        } else {
          ui.springFrom = null;
          setGhost(null);
        }
      } else {
        ui.springFrom = null;
        setGhost(null);
      }
    } else if (t === 'pin') {
      // Clicking near a pin's anchor frees it; otherwise pin the body under the point.
      const nearPin = world.springs.find((s) => s.pin && Math.hypot(s.anchorX - p.x, s.anchorY - p.y) < 22);
      if (nearPin) {
        snapshot(world);
        removeSpring(world, nearPin);
        playSnap();
        return;
      }
      const b = bodyAt(world, p.x, p.y);
      if (b) {
        snapshot(world);
        pinBody(world, b, p.x, p.y);
        playSnap();
      }
    } else if (t === 'bomb') {
      const left = challengeBombsLeft(world);
      if (left === 0) {
        showMessage(world, 'Out of bombs! The tower challenge allows three.', 3);
        return;
      }
      explode(world, p.x, p.y, 1);
      playExplosion();
      if (world.challenge && world.challenge.id === 'tower') world.challenge.bombsUsed++;
    } else if (t === 'sand') {
      sandPouring = true;
      pourSand(p);
    } else if (t === 'erase') {
      const b = bodyAt(world, p.x, p.y);
      if (b) { snapshot(world); removeBody(world, b); playPop(); return; }
      const s = springAt(world, p.x, p.y);
      if (s) { snapshot(world); removeSpring(world, s); playSnap(); }
    }
    // ball / box / plank / wheel wait for pointerup (drag sizes them).
  }

  function pourSand(p) {
    const now = performance.now();
    if (now - lastSand < 16) return;
    lastSand = now;
    for (let i = 0; i < 4; i++) spawnSand(world, p.x, p.y);
  }

  function onMove(e) {
    const p = renderer.toWorld(e.clientX, e.clientY);
    ui.pointer = p;
    if (world.grab) { world.grab.x = p.x; world.grab.y = p.y; }
    if (sandPouring) pourSand(p);
    if (!dragStart) { setGhost(null); return; }
    const t = tool();
    const dx = p.x - dragStart.x, dy = p.y - dragStart.y;
    const dist = Math.hypot(dx, dy);
    if (t === 'ball') {
      setGhost({ shape: 'circle', x: dragStart.x, y: dragStart.y, r: Math.max(12, Math.min(70, dist / 2)) });
    } else if (t === 'box') {
      setGhost({ shape: 'box', x: (dragStart.x + p.x) / 2, y: (dragStart.y + p.y) / 2, w: Math.max(20, Math.abs(dx)), h: Math.max(20, Math.abs(dy)), angle: 0 });
    } else if (t === 'plank') {
      setGhost({ shape: 'box', x: (dragStart.x + p.x) / 2, y: (dragStart.y + p.y) / 2, w: Math.max(30, dist), h: 16, angle: Math.atan2(dy, dx) });
    } else if (t === 'spring' && ui.springFrom) {
      setGhost({ shape: 'circle', x: p.x, y: p.y, r: 6, linkFrom: { x: ui.springFrom.x, y: ui.springFrom.y } });
    }
  }

  function onUp(e) {
    const p = renderer.toWorld(e.clientX, e.clientY);
    if (world.grab) { world.grab = null; dragBody = null; }
    sandPouring = false;
    if (!dragStart) return;
    const t = tool();
    const dx = p.x - dragStart.x, dy = p.y - dragStart.y;
    const dist = Math.hypot(dx, dy);
    if (t === 'ball') {
      snapshot(world);
      spawnBody(world, { shape: 'circle', x: dragStart.x, y: dragStart.y, r: dist < MIN_DRAG ? 24 : Math.max(12, Math.min(70, dist / 2)), material: 'rubber' });
      playPop();
    } else if (t === 'box') {
      snapshot(world);
      spawnBody(world, {
        shape: 'box',
        x: (dragStart.x + p.x) / 2, y: (dragStart.y + p.y) / 2,
        w: dist < MIN_DRAG ? 64 : Math.max(20, Math.abs(dx)),
        h: dist < MIN_DRAG ? 64 : Math.max(20, Math.abs(dy)),
        material: 'wood',
      });
      playPop();
    } else if (t === 'plank') {
      if (dist >= MIN_DRAG) {
        snapshot(world);
        spawnBody(world, {
          shape: 'box',
          x: (dragStart.x + p.x) / 2, y: (dragStart.y + p.y) / 2,
          w: Math.max(30, dist), h: 16, material: 'wood', angle: Math.atan2(dy, dx),
        });
        playPop();
      }
    } else if (t === 'wheel') {
      snapshot(world);
      const w = spawnBody(world, { shape: 'circle', x: p.x, y: p.y, r: 28, material: 'rubber', motor: 7 });
      if (w) playPop();
    }
    setGhost(null);
    dragStart = null;
  }

  function onWheel(e) {
    if (!world.grab) return;
    e.preventDefault();
    world.grab.body.angVel += (e.deltaY > 0 ? 1 : -1) * 1.6;
  }

  function onKey(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
    const key = e.key.toLowerCase();
    const found = TOOLS.find((t) => t.key === key);
    if (found) {
      ui.setTool(found.id);
      e.preventDefault();
      return;
    }
    if (key === ' ' || key === 'p') { ui.togglePause(); e.preventDefault(); }
    else if (key === 'c') { snapshot(world); clearDynamic(world); ui.onClear?.(); }
    else if (key === 'z' && (e.ctrlKey || e.metaKey)) { undoWorld(world); e.preventDefault(); }
    else if (key === 'r') { ui.resetScene(); }
    else if (key === 'g') { ui.flipGravity(); }
    else if (key === 'escape') { ui.setTool('grab'); ui.springFrom = null; setGhost(null); }
  }

  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKey);
  // Releasing the pointer outside the window still ends the drag.
  window.addEventListener('blur', () => { world.grab = null; dragBody = null; sandPouring = false; dragStart = null; setGhost(null); });
  void dragBody;
}
