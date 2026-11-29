// render.js — draws the whole scene on one canvas. Every texture is
// procedural (gradients, grain lines, rivets, hatch marks) so the game
// needs no image assets at all. Beams redden as their strain rises, so
// the player can see a structure about to fail before it does.

import { GROUND_Y } from './levels.js';

function sky(ctx, w, h, t) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#7ec8e3');
  g.addColorStop(0.55, '#a8d8ea');
  g.addColorStop(1, '#f6e3b8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Sun with soft halo.
  const sx = 1120;
  const sy = 92;
  const halo = ctx.createRadialGradient(sx, sy, 10, sx, sy, 130);
  halo.addColorStop(0, 'rgba(255, 236, 160, 0.9)');
  halo.addColorStop(1, 'rgba(255, 236, 160, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sx - 140, sy - 140, 280, 280);
  ctx.fillStyle = '#ffdf6b';
  ctx.beginPath();
  ctx.arc(sx, sy, 38, 0, Math.PI * 2);
  ctx.fill();
  // Drifting clouds (positions from time, so shots stay identical when frozen).
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [cx, cy, s] of [[220, 110, 1], [520, 70, 0.7], [820, 150, 0.9], [150, 220, 0.6]]) {
    const x = ((cx + t * 4) % 1400) - 60;
    cloud(ctx, x, cy, s);
  }
  // Distant hills.
  ctx.fillStyle = '#8fb573';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(240, GROUND_Y - 130, 480, GROUND_Y);
  ctx.quadraticCurveTo(760, GROUND_Y - 170, 1040, GROUND_Y);
  ctx.quadraticCurveTo(1180, GROUND_Y - 90, 1280, GROUND_Y);
  ctx.lineTo(1280, GROUND_Y + 4);
  ctx.lineTo(0, GROUND_Y + 4);
  ctx.closePath();
  ctx.fill();
}

function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
  ctx.arc(x + 24 * s, y - 8 * s, 18 * s, 0, Math.PI * 2);
  ctx.arc(x + 48 * s, y, 20 * s, 0, Math.PI * 2);
  ctx.arc(x + 22 * s, y + 8 * s, 18 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawGrid(ctx, w, h) {
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 40) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); }
  for (let y = 0; y <= h; y += 40) { ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); }
  ctx.stroke();
}

function drawZones(ctx, world, t) {
  for (const z of world.zones) {
    if (z.kind === 'wind') {
      ctx.fillStyle = 'rgba(74, 163, 223, 0.13)';
      ctx.fillRect(z.x, z.y, z.w, z.h);
      ctx.strokeStyle = 'rgba(74, 163, 223, 0.55)';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.strokeRect(z.x, z.y, z.w, z.h);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(30, 90, 140, 0.75)';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(z.label, z.x + 10, z.y + 20);
      // Moving chevrons show the wind direction.
      ctx.strokeStyle = 'rgba(30, 90, 140, 0.6)';
      ctx.lineWidth = 3;
      const off = (t * 60) % 48;
      for (let x = z.x + 20 + off; x < z.x + z.w - 20; x += 48) {
        for (let y = z.y + 44; y < z.y + z.h - 16; y += 52) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 12, y + 8);
          ctx.lineTo(x, y + 16);
          ctx.stroke();
        }
      }
    } else {
      ctx.fillStyle = 'rgba(154, 110, 232, 0.13)';
      ctx.fillRect(z.x, z.y, z.w, z.h);
      ctx.strokeStyle = 'rgba(154, 110, 232, 0.6)';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.strokeRect(z.x, z.y, z.w, z.h);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(80, 40, 150, 0.8)';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(z.label, z.x + 10, z.y + 20);
      ctx.fillStyle = 'rgba(80, 40, 150, 0.5)';
      ctx.font = 'bold 20px system-ui, sans-serif';
      const bob = Math.sin(t * 2) * 4;
      for (let x = z.x + 24; x < z.x + z.w - 20; x += 56) {
        ctx.fillText('↑', x, z.y + z.h - 14 + bob);
      }
    }
  }
}

function drawSegments(ctx, world) {
  for (const s of world.segments) {
    if (s.kind === 'ground') {
      // Dirt body with a grassy top edge.
      ctx.strokeStyle = '#5a4632';
      ctx.lineWidth = 84;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1 + 42);
      ctx.lineTo(s.x2, s.y2 + 42);
      ctx.stroke();
      ctx.strokeStyle = '#6db35a';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1 - 2);
      ctx.lineTo(s.x2, s.y2 - 2);
      ctx.stroke();
      ctx.strokeStyle = '#4c8a3f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = s.x1 + 8; x < s.x2; x += 26) {
        ctx.moveTo(x, s.y1 - 6);
        ctx.lineTo(x + 4, s.y1 - 14);
        ctx.moveTo(x + 8, s.y1 - 6);
        ctx.lineTo(x + 12, s.y1 - 13);
      }
      ctx.stroke();
      // Dirt speckles.
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      for (let x = s.x1 + 14; x < s.x2; x += 34) {
        ctx.fillRect(x, s.y1 + 16, 5, 4);
        ctx.fillRect(x + 16, s.y1 + 34, 4, 4);
      }
    } else if (s.kind === 'cradle') {
      ctx.strokeStyle = '#d9a521';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      ctx.lineCap = 'butt';
    } else {
      // Cliff wall: a dark edge so the world reads as bounded.
      ctx.strokeStyle = 'rgba(70, 60, 50, 0.5)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
  }
}

function beamColor(c) {
  const s = Math.min(1, Math.abs(c.strain) / Math.max(0.05, c.breakStrain));
  if (s < 0.45) return c.color;
  // Blend toward warning red as the beam nears its breaking strain.
  const t = (s - 0.45) / 0.55;
  const base = hexRgb(c.color);
  return `rgb(${Math.round(base[0] + (214 - base[0]) * t)}, ${Math.round(base[1] + (48 - base[1]) * t)}, ${Math.round(base[2] + (48 - base[2]) * t)})`;
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function drawConstraints(ctx, world) {
  for (const c of world.constraints) {
    if (!c.alive) continue;
    const a = c.a;
    const b = c.b;
    if (c.type === 'cable') {
      // A slack cable sags; a taut one draws straight.
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const slack = Math.max(0, c.rest - dist);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 + slack * 0.55;
      ctx.strokeStyle = '#2e2826';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.stroke();
      continue;
    }
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(angle);
    ctx.fillStyle = beamColor(c);
    ctx.fillRect(0, -c.width / 2, len, c.width);
    // Grain / plating lines along the beam.
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(4, -c.width / 4);
    ctx.lineTo(len - 4, -c.width / 4);
    ctx.moveTo(4, c.width / 4);
    ctx.lineTo(len - 4, c.width / 4);
    ctx.stroke();
    if (c.kind === 'steel') {
      // Rivets at both ends.
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.arc(7, 0, 2.2, 0, Math.PI * 2);
      ctx.arc(len - 7, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Wood knots.
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(len * 0.5, 0, 5, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Joint bolts at both ends.
    for (const p of [a, b]) {
      ctx.fillStyle = '#3a2c18';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d8c9a8';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawParticles(ctx, world, t) {
  for (const p of world.particles) {
    if (p.kind === 'joint') continue; // joints are drawn as bolts on beams
    if (p.kind === 'anchor') {
      ctx.fillStyle = '#8f959e';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8ebef';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5d636d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.stroke();
      continue;
    }
    const g = ctx.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.2, p.x, p.y, p.r);
    if (p.kind === 'ball') {
      g.addColorStop(0, '#7d818c');
      g.addColorStop(1, '#33363d');
    } else if (p.kind === 'wheel') {
      g.addColorStop(0, '#a06838');
      g.addColorStop(1, '#5d3a17');
    } else if (p.kind === 'capsule') {
      g.addColorStop(0, '#ff8a3c');
      g.addColorStop(1, '#c14e0e');
    } else {
      g.addColorStop(0, '#bbbbbb');
      g.addColorStop(1, '#666666');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (p.kind === 'wheel') {
      // Spokes rotate with travel so rolling reads on screen.
      const rot = p.x * 0.05;
      ctx.strokeStyle = 'rgba(40,20,5,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = rot + (i * Math.PI) / 3;
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(a) * (p.r - 2), p.y + Math.sin(a) * (p.r - 2));
      }
      ctx.stroke();
      ctx.fillStyle = '#e8dcc0';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (p.kind === 'capsule') {
      // Window + fins: this is the payload the player must deliver.
      ctx.fillStyle = '#bfe8ff';
      ctx.beginPath();
      ctx.arc(p.x, p.y - 2, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7a4a21';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x - p.r + 2, p.y + p.r * 0.5);
      ctx.lineTo(p.x - p.r - 5, p.y + p.r * 0.9);
      ctx.moveTo(p.x + p.r - 2, p.y + p.r * 0.5);
      ctx.lineTo(p.x + p.r + 5, p.y + p.r * 0.9);
      ctx.stroke();
    }
    if (p.kind === 'ball') {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRings(ctx, world, t) {
  for (const ring of world.rings) {
    const pulse = ring.hit ? 1 + Math.sin(t * 6) * 0.06 : 1;
    const glow = ctx.createRadialGradient(ring.x, ring.y, ring.r * 0.4, ring.x, ring.y, ring.r * 1.5);
    glow.addColorStop(0, ring.hit ? 'rgba(255, 211, 77, 0.5)' : 'rgba(255, 211, 77, 0.16)');
    glow.addColorStop(1, 'rgba(255, 211, 77, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(ring.x - ring.r * 1.6, ring.y - ring.r * 1.6, ring.r * 3.2, ring.r * 3.2);
    ctx.strokeStyle = ring.hit ? '#ffd34d' : '#d9a521';
    ctx.lineWidth = 7 * pulse;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r - 6, 0, Math.PI * 2);
    ctx.stroke();
    if (ring.label) {
      ctx.fillStyle = '#7a5b00';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ring.label, ring.x, ring.y - ring.r - 10);
      ctx.textAlign = 'left';
    }
  }
}

function drawEffects(ctx, world) {
  for (const e of world.effects) {
    const a = Math.max(0, e.life / e.maxLife);
    ctx.globalAlpha = a * 0.85;
    ctx.fillStyle = e.color;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.size * (1 + (1 - a) * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, world, preview) {
  if (!preview) return;
  const { x1, y1, x2, y2, kind } = preview;
  ctx.save();
  if (preview.rect) {
    const x = Math.min(x1, x2);
    const y = Math.min(y1, y2);
    const w = Math.abs(x2 - x1);
    const h = Math.abs(y2 - y1);
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = kind === 'wind' ? 'rgba(30, 90, 140, 0.85)' : 'rgba(80, 40, 150, 0.85)';
    ctx.fillStyle = kind === 'wind' ? 'rgba(74, 163, 223, 0.15)' : 'rgba(154, 110, 232, 0.15)';
    ctx.lineWidth = 2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = kind === 'wind' ? '#1e5a8c' : '#502896';
    ctx.fillText(`${Math.round(w)} × ${Math.round(h)} px`, x + 8, y + 18);
    ctx.restore();
    return;
  }
  ctx.setLineDash([7, 5]);
  ctx.strokeStyle = kind === 'cable' ? 'rgba(40,30,25,0.8)' : 'rgba(20,90,40,0.85)';
  ctx.lineWidth = kind === 'cable' ? 3 : 8;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(20,90,40,0.9)';
  ctx.beginPath();
  ctx.arc(x2, y2, 5, 0, Math.PI * 2);
  ctx.fill();
  const len = Math.round(Math.hypot(x2 - x1, y2 - y1));
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillStyle = '#14522a';
  ctx.fillText(`${len} px`, (x1 + x2) / 2 + 8, (y1 + y2) / 2 - 8);
  ctx.restore();
}

export function drawFlagLine(ctx, world) {
  if (world.flagY == null) return;
  ctx.save();
  ctx.setLineDash([10, 8]);
  ctx.strokeStyle = 'rgba(217, 83, 79, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, world.flagY);
  ctx.lineTo(1280, world.flagY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#d9534f';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('▲ FLAG LINE — build up to here', 200, world.flagY - 10);
  ctx.restore();
}

export function render(ctx, world, opts = {}) {
  const t = world.time;
  sky(ctx, 1280, 720, t);
  if (opts.buildMode) drawGrid(ctx, 1280, 720);
  drawZones(ctx, world, t);
  drawFlagLine(ctx, world);
  drawSegments(ctx, world);
  drawRings(ctx, world, t);
  drawConstraints(ctx, world);
  drawParticles(ctx, world, t);
  drawEffects(ctx, world);
  drawGhost(ctx, world, opts.preview || world.ghostBeam || null);
}
