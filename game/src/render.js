// The renderer: paints the sky, the ground, every body, spring, pin and
// particle, then the in-world banners. The DOM toolbar and panels live in
// index.html; this file only draws on the canvas.
import { WORLD } from './config.js';
import { bodyCorners, springEndpoints } from './physics.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let skyGrad = null;
  let groundGrad = null;
  let lastW = 0, lastH = 0;

  function resize(w, h) {
    if (w === lastW && h === lastH) return;
    lastW = w; lastH = h;
    canvas.width = Math.floor(w * window.devicePixelRatio);
    canvas.height = Math.floor(h * window.devicePixelRatio);
    ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
    skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, '#7ec8f7');
    skyGrad.addColorStop(0.55, '#bfe6fb');
    skyGrad.addColorStop(0.8, '#ffe9b8');
    skyGrad.addColorStop(1, '#ffd9a0');
    groundGrad = ctx.createLinearGradient(0, WORLD.groundY, 0, h);
    groundGrad.addColorStop(0, '#6b8f5e');
    groundGrad.addColorStop(1, '#4a6b40');
  }

  // World-space backdrop: sun, clouds and hills across the 1600x900 lot.
  // The sky gradient itself is painted in screen space before the transform.
  function drawBackground(w, h, time) {
    const W = WORLD.width;
    // Sun with a soft halo.
    const sx = W - 170, sy = 130;
    const halo = ctx.createRadialGradient(sx, sy, 10, sx, sy, 120);
    halo.addColorStop(0, 'rgba(255, 236, 160, 0.95)');
    halo.addColorStop(0.35, 'rgba(255, 214, 110, 0.55)');
    halo.addColorStop(1, 'rgba(255, 214, 110, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 130, sy - 130, 260, 260);
    ctx.fillStyle = '#ffdf6b';
    ctx.beginPath(); ctx.arc(sx, sy, 44, 0, Math.PI * 2); ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 340 + time * 12) % (W + 320)) - 160;
      const cy = 70 + i * 46;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 62, 20, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 40, cy + 8, 44, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 42, cy + 9, 40, 15, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills.
    ctx.fillStyle = '#8fb573';
    ctx.beginPath();
    ctx.moveTo(0, WORLD.groundY);
    for (let x = 0; x <= W; x += 80) {
      ctx.lineTo(x, WORLD.groundY - 60 - Math.sin(x * 0.004 + 1.3) * 42);
    }
    ctx.lineTo(W, WORLD.groundY);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7ba266';
    ctx.beginPath();
    ctx.moveTo(0, WORLD.groundY);
    for (let x = 0; x <= W; x += 60) {
      ctx.lineTo(x, WORLD.groundY - 26 - Math.sin(x * 0.007 + 4) * 22);
    }
    ctx.lineTo(W, WORLD.groundY);
    ctx.closePath(); ctx.fill();
    void w; void h;
  }

  function drawBody(b, time) {
    ctx.save();
    const groundGap = WORLD.groundY - b.y;
    if (groundGap > 0 && groundGap < 320 && !b.static) {
      const alpha = 0.22 * (1 - groundGap / 320);
      ctx.fillStyle = `rgba(20, 40, 20, ${alpha})`;
      ctx.beginPath();
      ctx.ellipse(b.x, WORLD.groundY + 8, (b.shape === 'circle' ? b.r : b.w / 2) * 0.9, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    ctx.lineWidth = 3;
    ctx.strokeStyle = b.edge;
    ctx.fillStyle = b.color;
    if (b.shape === 'circle') {
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Spokes so spin reads clearly; a motor wheel gets a hub.
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(b.r * 0.85, 0);
      ctx.moveTo(0, 0); ctx.lineTo(-b.r * 0.5, b.r * 0.7);
      ctx.moveTo(0, 0); ctx.lineTo(-b.r * 0.5, -b.r * 0.7);
      ctx.stroke();
      if (b.motor) {
        ctx.fillStyle = '#3d4b5c';
        ctx.beginPath(); ctx.arc(0, 0, Math.max(5, b.r * 0.28), 0, Math.PI * 2); ctx.fill();
      }
      if (b.isGold) {
        ctx.fillStyle = '#fff3b0';
        ctx.font = `bold ${Math.max(12, b.r)}px system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('★', 0, 1);
      }
    } else {
      const hw = b.w / 2, hh = b.h / 2;
      roundRect(ctx, -hw, -hh, b.w, b.h, Math.min(7, hh));
      ctx.fill(); ctx.stroke();
      // Wood grain / plank lines, metal rivets, stone cracks by material.
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1.5;
      if (b.material === 'wood') {
        ctx.beginPath();
        ctx.moveTo(-hw + 6, 0); ctx.lineTo(hw - 6, 0);
        ctx.moveTo(-hw + 6, -hh * 0.45); ctx.lineTo(hw - 6, -hh * 0.45);
        ctx.moveTo(-hw + 6, hh * 0.45); ctx.lineTo(hw - 6, hh * 0.45);
        ctx.stroke();
      } else if (b.material === 'metal') {
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        for (const [rx, ry] of [[-hw + 10, -hh + 10], [hw - 10, -hh + 10], [-hw + 10, hh - 10], [hw - 10, hh - 10]]) {
          ctx.beginPath(); ctx.arc(rx, ry, 3, 0, Math.PI * 2); ctx.fill();
        }
      } else if (b.material === 'stone') {
        ctx.beginPath();
        ctx.moveTo(-hw * 0.3, -hh); ctx.lineTo(-hw * 0.1, 0); ctx.lineTo(-hw * 0.4, hh);
        ctx.moveTo(hw * 0.4, -hh); ctx.lineTo(hw * 0.2, hh * 0.4);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawSpring(s) {
    const { ax, ay, bx, by } = springEndpoints(s);
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    const dx = bx - ax, dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const px = -dy / len, py = dx / len;
    const coils = Math.max(3, Math.floor(len / 16));
    ctx.strokeStyle = s.pin ? '#3d4b5c' : '#d94f3d';
    ctx.lineWidth = s.pin ? 4 : 3;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    for (let i = 1; i < coils; i++) {
      const t = i / coils;
      const off = (i % 2 === 0 ? 1 : -1) * 7;
      ctx.lineTo(ax + dx * t + px * off, ay + dy * t + py * off);
    }
    ctx.lineTo(bx, by);
    ctx.stroke();
    if (s.pin) {
      ctx.fillStyle = '#3d4b5c';
      ctx.beginPath(); ctx.arc(bx, by, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(bx, by, 3, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#d94f3d';
      ctx.beginPath(); ctx.arc(ax, ay, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(bx, by, 4, 0, Math.PI * 2); ctx.fill();
    }
    void mx; void my;
  }

  function drawParticles(world) {
    for (const p of world.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'ring') {
        ctx.strokeStyle = `rgba(255, 210, 122, ${a})`;
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? 1 + (1 - a) * 1.6 : 1), 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawGoalZone(world) {
    const c = world.challenge;
    if (!c || !c.goal) return;
    const g = c.goal;
    const pulse = 0.35 + 0.15 * Math.sin(world.time * 4);
    ctx.fillStyle = `rgba(80, 200, 90, ${pulse})`;
    ctx.strokeStyle = '#2f9e44';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    roundRect(ctx, g.x, g.y, g.w, g.h, 12);
    ctx.fill(); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#2f9e44';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(c.id === 'tower' ? 'KNOCK BLOCKS OFF THIS PLATFORM' : '★ GOAL ★', g.x + g.w / 2, g.y - 12);
  }

  function drawGhost(state) {
    const g = state.ghost;
    if (!g) return;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#1c2733';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    if (g.shape === 'circle') {
      ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.save();
      ctx.translate(g.x, g.y); ctx.rotate(g.angle);
      roundRect(ctx, -g.w / 2, -g.h / 2, g.w, g.h, 6);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.setLineDash([]);
    // Spring link preview: a line from the first clicked body to the cursor.
    if (g.linkFrom) {
      ctx.strokeStyle = '#d94f3d';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(g.linkFrom.x, g.linkFrom.y); ctx.lineTo(g.x, g.y); ctx.stroke();
    }
    ctx.restore();
  }

  function drawBanner(world, w) {
    const m = world.message;
    if (!m || world.time > m.until) return;
    ctx.save();
    ctx.font = '600 21px system-ui, sans-serif';
    const tw = ctx.measureText(m.text).width;
    const bw = Math.min(w - 40, tw + 44);
    const bx = (w - bw) / 2, by = 76;
    ctx.fillStyle = 'rgba(20, 30, 40, 0.82)';
    roundRect(ctx, bx, by, bw, 46, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(m.text, w / 2, by + 24, bw - 30);
    ctx.restore();
  }

  function draw(state, world, w, h) {
    resize(w, h);
    // Screen space: the sky covers the whole canvas first.
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);
    // Letterbox the 1600x900 world into the window.
    const scale = Math.min(w / WORLD.width, h / WORLD.height);
    const ox = (w - WORLD.width * scale) / 2;
    const oy = (h - WORLD.height * scale) / 2;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    if (world.shake > 0.5) {
      const s = world.shake;
      // Deterministic wobble (a function of time) so staged screenshots repeat.
      ctx.translate(Math.sin(world.time * 91.7) * s * 0.5, Math.cos(world.time * 113.3) * s * 0.5);
    }
    drawBackground(w, h, world.time);
    // Ground slab.
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, WORLD.groundY, WORLD.width, WORLD.height - WORLD.groundY);
    ctx.fillStyle = '#3d5a34';
    ctx.fillRect(0, WORLD.groundY, WORLD.width, 6);
    drawGoalZone(world);
    // Static bodies first (cliffs, ramps), then springs under dynamic bodies.
    for (const b of world.bodies) if (b.static) drawBody(b, world.time);
    for (const s of world.springs) drawSpring(s);
    for (const b of world.bodies) if (!b.static) drawBody(b, world.time);
    drawParticles(world);
    drawGhost(state);
    drawBanner(world, WORLD.width);
    ctx.restore();
    // The strip below the world rect keeps the ground colour on tall windows.
    const worldBottom = oy + WORLD.height * scale;
    if (worldBottom < h) {
      ctx.fillStyle = '#4a6b40';
      ctx.fillRect(0, worldBottom, w, h - worldBottom);
    }
    // Paused veil, in screen space.
    if (world.paused) {
      ctx.fillStyle = 'rgba(20, 30, 40, 0.35)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('❚❚  PAUSED', w / 2, h / 2 - 10);
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText('Press Space or the Play button to resume', w / 2, h / 2 + 28);
    }
  }

  // Convert a client (mouse) point to world coordinates, inverting the letterbox.
  function toWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width, h = rect.height;
    const scale = Math.min(w / WORLD.width, h / WORLD.height);
    const ox = (w - WORLD.width * scale) / 2;
    const oy = (h - WORLD.height * scale) / 2;
    return { x: (clientX - rect.left - ox) / scale, y: (clientY - rect.top - oy) / scale };
  }

  return { draw, toWorld };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
