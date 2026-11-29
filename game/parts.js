// parts.js — the buildable parts of Gravity Foundry and how they become
// physics. A beam is two joint particles joined by a stiff rod; a cable
// is the same pair joined by a tension-only constraint; balls, wheels and
// the capsule are heavy circle particles; an anchor is a fixed joint.
// Endpoints snap to a 10 px grid and reuse a nearby joint, so beams that
// meet at a point really connect — triangles are what make a bridge hold.

import {
  addConstraint,
  addParticle,
  addZone,
  entityAt,
  findParticleNear,
  removeEntity,
} from './physics.js';

export const GRID = 10;
export const SNAP_REUSE = 9;

export const PART_DEFS = [
  { id: 'beam', name: 'Wood Beam', cost: 10, drag: true, color: '#8a5a2b', hint: 'Drag between two points to place a wooden beam.' },
  { id: 'steel', name: 'Steel Beam', cost: 20, drag: true, color: '#5d6b7a', hint: 'Drag to place a heavy steel beam. Strong, but heavy.' },
  { id: 'cable', name: 'Cable', cost: 5, drag: true, color: '#3a3230', hint: 'Drag to string a cable. Holds only when pulled taut.' },
  { id: 'ball', name: 'Iron Ball', cost: 15, drag: false, color: '#4c4f57', hint: 'Click to drop a heavy iron ball. Great for load tests.' },
  { id: 'wheel', name: 'Wheel', cost: 15, drag: false, color: '#7a4a21', hint: 'Click to drop a wheel. It rolls — use it as a roller or a cart.' },
  { id: 'capsule', name: 'Capsule', cost: 0, drag: false, color: '#e8641f', hint: 'Click to place the launch capsule. One per run.' },
  { id: 'anchor', name: 'Anchor Pin', cost: 5, drag: false, color: '#c8ccd4', hint: 'Click to pin a fixed anchor point to the air.' },
  { id: 'wind', name: 'Wind Zone', cost: 10, drag: true, color: '#4aa3df', hint: 'Drag a rectangle: a steady wind blows right inside it.' },
  { id: 'gravity', name: 'Low-G Zone', cost: 10, drag: true, color: '#9a6ee8', hint: 'Drag a rectangle: gravity inside drops to a tenth.' },
  { id: 'eraser', name: 'Eraser', cost: 0, drag: false, color: '#d9534f', hint: 'Click a part to remove it and refund half its cost.' },
];

export function partDef(id) {
  return PART_DEFS.find((d) => d.id === id) || null;
}

export function snap(v) {
  return Math.round(v / GRID) * GRID;
}

function jointAt(world, x, y) {
  // Reuse any small joint nearby — including a fixed anchor pin, so a beam
  // dragged to an anchor really attaches to it. Circles (balls, wheels,
  // capsules) are never reused as joints.
  const near = findParticleNear(world, x, y, SNAP_REUSE);
  if (near && near.r <= 5) return near;
  return addParticle(world, x, y, { r: 4, mass: 1, kind: 'joint' });
}

function register(world, kind, particleIds, constraintIds, extra = {}) {
  const e = {
    id: world.nextEntityId++,
    kind,
    particleIds,
    constraintIds,
    cost: extra.cost ?? 0,
    ...extra,
  };
  world.entities.push(e);
  return e;
}

function beamKind(kind) {
  if (kind === 'steel') {
    return {
      stiff: 1, breakStrain: 0.9, width: 9, color: '#6b7a8c',
      colorDark: '#46525f', mass: 2.2,
    };
  }
  return {
    stiff: 0.9, breakStrain: 0.45, width: 8, color: '#9c6b33',
    colorDark: '#6e4a20', mass: 1,
  };
}

export function placeBeam(world, x1, y1, x2, y2, kind = 'beam') {
  const def = beamKind(kind);
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 18) return null;
  const a = jointAt(world, x1, y1);
  const b = jointAt(world, x2, y2);
  if (a === b) return null;
  a.mass = Math.max(a.mass, def.mass);
  b.mass = Math.max(b.mass, def.mass);
  const c = addConstraint(world, a, b, {
    stiff: def.stiff,
    type: 'rod',
    breakStrain: def.breakStrain,
    kind,
    width: def.width,
    color: def.color,
  });
  return register(world, kind, [a.id, b.id], [c.id], {
    cost: partDef(kind).cost,
    color: def.color,
    colorDark: def.colorDark,
    width: def.width,
    x1, y1, x2, y2,
  });
}

export function placeCable(world, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 18) return null;
  const a = jointAt(world, x1, y1);
  const b = jointAt(world, x2, y2);
  if (a === b) return null;
  const c = addConstraint(world, a, b, {
    stiff: 1,
    type: 'cable',
    breakStrain: 0.8,
    rest: len * 1.04,
    kind: 'cable',
    width: 3,
    color: '#2e2826',
  });
  return register(world, 'cable', [a.id, b.id], [c.id], {
    cost: partDef('cable').cost,
    x1, y1, x2, y2,
  });
}

function placeCircle(world, x, y, kind) {
  const spec = {
    ball: { r: 16, mass: 5, color: '#4c4f57', cost: 15 },
    wheel: { r: 18, mass: 2.5, color: '#7a4a21', cost: 15 },
    capsule: { r: 14, mass: 2, color: '#e8641f', cost: 0 },
  }[kind];
  const p = addParticle(world, x, y, {
    r: spec.r, mass: spec.mass, kind, color: spec.color,
  });
  return register(world, kind, [p.id], [], {
    cost: spec.cost, color: spec.color, r: spec.r,
  });
}

export function placeBall(world, x, y) { return placeCircle(world, x, y, 'ball'); }
export function placeWheel(world, x, y) { return placeCircle(world, x, y, 'wheel'); }

export function placeCapsule(world, x, y) {
  // One capsule at a time: placing a new one removes the old.
  const old = world.entities.find((e) => e.kind === 'capsule');
  if (old) removeEntity(world, old);
  return placeCircle(world, x, y, 'capsule');
}

export function placeAnchor(world, x, y) {
  const p = addParticle(world, x, y, { r: 5, mass: 1, fixed: true, kind: 'anchor', color: '#c8ccd4' });
  return register(world, 'anchor', [p.id], [], { cost: partDef('anchor').cost });
}

export function placeZone(world, x1, y1, x2, y2, kind) {
  const x = Math.min(x1, x2);
  const y = Math.min(y1, y2);
  const w = Math.abs(x2 - x1);
  const h = Math.abs(y2 - y1);
  if (w < 40 || h < 40) return null;
  const z = addZone(world, x, y, w, h, kind, kind === 'wind'
    ? { fx: 0.5, fy: 0, label: 'WIND' }
    : { fx: 0, fy: 0, gscale: 0.1, label: 'LOW-G' });
  const e = register(world, kind === 'wind' ? 'wind' : 'gravity', [], [], {
    cost: partDef(kind).cost, zone: z,
  });
  e.zone = z;
  return e;
}

export function eraseAt(world, x, y) {
  const e = entityAt(world, x, y, 22);
  if (!e) return null;
  // Zones are stored on the entity; drop the zone record too.
  if (e.zone) world.zones = world.zones.filter((z) => z !== e.zone);
  removeEntity(world, e);
  return e;
}

export function totalSpent(world) {
  return world.entities.reduce((s, e) => s + (e.cost || 0), 0);
}
