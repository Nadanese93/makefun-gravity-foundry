// physics.js — a small deterministic 2D Verlet physics engine, written for
// Gravity Foundry. No external code: particles, distance constraints
// (rods that push and pull, cables that only pull), static segments, wind
// and gravity zones, and circle collision. Every step is a pure function
// of the world state plus a seeded RNG, so a fixed number of steps always
// reproduces the same scene (this is what the ?shot= screenshots rely on).

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorld(width, height) {
  return {
    width,
    height,
    gravity: 0.42,
    particles: [],
    constraints: [],
    segments: [],
    zones: [],
    entities: [],
    effects: [],
    rings: [],
    events: [],
    time: 0,
    stepCount: 0,
    nextParticleId: 1,
    nextConstraintId: 1,
    nextEntityId: 1,
    rng: mulberry32(20261129),
    stats: { breaks: 0, peakStrain: 0 },
  };
}

export function addParticle(world, x, y, opts = {}) {
  const p = {
    id: world.nextParticleId++,
    x, y,
    px: x - (opts.vx || 0),
    py: y - (opts.vy || 0),
    r: opts.r ?? 4,
    mass: opts.mass ?? 1,
    fixed: !!opts.fixed,
    kind: opts.kind || 'joint',
    color: opts.color || '#888888',
  };
  world.particles.push(p);
  return p;
}

export function findParticleNear(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const p of world.particles) {
    const dx = p.x - x;
    const dy = p.y - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

export function addConstraint(world, a, b, opts = {}) {
  const rest = opts.rest ?? Math.hypot(a.x - b.x, a.y - b.y);
  const c = {
    id: world.nextConstraintId++,
    a, b,
    rest,
    stiff: opts.stiff ?? 1,
    type: opts.type || 'rod', // 'rod' pushes and pulls, 'cable' only pulls
    breakStrain: opts.breakStrain ?? 0.6,
    kind: opts.kind || 'beam',
    width: opts.width ?? 8,
    color: opts.color || '#8a5a2b',
    alive: true,
    strain: 0,
  };
  world.constraints.push(c);
  return c;
}

export function addSegment(world, x1, y1, x2, y2, opts = {}) {
  const s = {
    x1, y1, x2, y2,
    kind: opts.kind || 'ground',
    color: opts.color || '#3f7a3a',
    top: opts.top || '#6db35a',
    oneWay: !!opts.oneWay,
  };
  world.segments.push(s);
  return s;
}

export function addZone(world, x, y, w, h, kind, opts = {}) {
  const z = {
    x, y, w, h,
    kind, // 'wind' or 'gravity'
    fx: opts.fx ?? 0.35,
    fy: opts.fy ?? 0,
    gscale: opts.gscale ?? 0.12,
    label: opts.label || kind,
  };
  world.zones.push(z);
  return z;
}

function zoneAt(world, x, y) {
  for (const z of world.zones) {
    if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return z;
  }
  return null;
}

function applyForces(world) {
  for (const p of world.particles) {
    if (p.fixed) continue;
    let gx = 0;
    let gy = world.gravity;
    const z = zoneAt(world, p.x, p.y);
    if (z) {
      if (z.kind === 'wind') { gx += z.fx; gy += z.fy; }
      if (z.kind === 'gravity') { gy = world.gravity * z.gscale; gx += z.fx; gy += z.fy; }
    }
    // Verlet velocity with light air damping, then gravity.
    const vx = (p.x - p.px) * 0.995;
    const vy = (p.y - p.py) * 0.995;
    p.px = p.x;
    p.py = p.y;
    p.x += vx + gx;
    p.y += vy + gy;
  }
}

function solveConstraints(world) {
  for (const c of world.constraints) {
    if (!c.alive) continue;
    const a = c.a;
    const b = c.b;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const strain = (dist - c.rest) / c.rest;
    c.strain = strain;
    if (Math.abs(strain) > world.stats.peakStrain) {
      world.stats.peakStrain = Math.abs(strain);
    }
    if (Math.abs(strain) > c.breakStrain) {
      c.alive = false;
      world.stats.breaks++;
      spawnBurst(world, (a.x + b.x) / 2, (a.y + b.y) / 2, 10, '#c9a06a');
      world.events.push({ type: 'break', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      continue;
    }
    if (c.type === 'cable' && dist <= c.rest) continue; // slack cable does nothing
    const diff = (dist - c.rest) / dist;
    const wa = a.fixed ? 0 : 1 / a.mass;
    const wb = b.fixed ? 0 : 1 / b.mass;
    const sum = wa + wb;
    if (sum === 0) continue;
    // Split the full correction by inverse mass, scaled by stiffness.
    const ox = dx * diff * c.stiff;
    const oy = dy * diff * c.stiff;
    if (!a.fixed) { a.x += ox * (wa / sum); a.y += oy * (wa / sum); }
    if (!b.fixed) { b.x -= ox * (wb / sum); b.y -= oy * (wb / sum); }
  }
}

// Contact response for one surface: drop the velocity component into
// the surface (the particle rests on it instead of jittering off) and
// keep the tangential part, scaled down by friction. vx0/vy0 is the
// velocity BEFORE this step's positional pushes: pushes move the
// position without moving px/py, so reading the velocity after them
// would mistake the push distance for speed — a capsule shoved by two
// beams at a joint once bounced back at 22 px/step from a 10 px/step
// approach. The caller passes the pre-push velocity.
function applyContact(p, nx, ny, friction, vx0, vy0) {
  let vx = vx0;
  let vy = vy0;
  const vn = vx * nx + vy * ny;
  vx -= nx * vn;
  vy -= ny * vn;
  vx *= (1 - friction);
  vy *= (1 - friction);
  p.px = p.x - vx;
  p.py = p.y - vy;
}

function collideSegments(world) {
  for (const p of world.particles) {
    if (p.fixed) continue;
    // Pre-push velocity for the contact response (see applyContact).
    const vx0 = p.x - p.px;
    const vy0 = p.y - p.py;
    for (const s of world.segments) {
      const dx = s.x2 - s.x1;
      const dy = s.y2 - s.y1;
      const len = Math.hypot(dx, dy) || 0.0001;
      const nx = -dy / len;
      const ny = dx / len;
      // Signed distance of the current and previous positions to the
      // segment's line: a sign flip means the particle tunnelled through
      // it since the last step, so it is put back on the side it came from.
      const sd = (p.x - s.x1) * nx + (p.y - s.y1) * ny;
      const sdPrev = (p.px - s.x1) * nx + (p.py - s.y1) * ny;
      let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / (len * len);
      t = Math.max(0, Math.min(1, t));
      const cx = s.x1 + dx * t;
      const cy = s.y1 + dy * t;
      const ox = p.x - cx;
      const oy = p.y - cy;
      const d = Math.hypot(ox, oy);
      if (d < p.r) {
        if (d > 0.0001) {
          const push = (p.r - d) / d;
          p.x += ox * push;
          p.y += oy * push;
          applyContact(p, ox / d, oy / d, 0.35, vx0, vy0);
        } else {
          const side = sdPrev >= 0 ? 1 : -1;
          p.x = cx + nx * side * p.r;
          p.y = cy + ny * side * p.r;
          applyContact(p, nx * side, ny * side, 0.35, vx0, vy0);
        }
      } else if (d >= p.r && d < p.r + 1 && Math.hypot(p.x - p.px, p.y - p.py) < 8) {
        // Skin branch, gated on speed: a resting joint placed exactly on
        // the ground sits at d == r and slips below the line without ever
        // being "inside" it or crossing it. Only slow particles get the
        // snap — a fast circle merely flying past a parallel beam must be
        // left alone, or it gets pinched between deck and brace.
        const vn = (p.x - p.px) * nx + (p.y - p.py) * ny;
        let side;
        if (sdPrev > 0) side = 1;
        else if (sdPrev < 0) side = -1;
        else side = vn >= 0 ? -1 : 1;
        p.x = cx + nx * side * p.r;
        p.y = cy + ny * side * p.r;
        applyContact(p, nx * side, ny * side, 0.35, vx0, vy0);
      } else if (sd * sdPrev < 0 && d < p.r + 30) {
        const side = sdPrev >= 0 ? 1 : -1;
        p.x = cx + nx * side * p.r;
        p.y = cy + ny * side * p.r;
        applyContact(p, nx * side, ny * side, 0.35, vx0, vy0);
      }
    }
  }
}

function collideCircles(world) {
  const ps = world.particles;
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    if (a.r <= 5) continue; // joints are points, not balls
    for (let j = i + 1; j < ps.length; j++) {
      const b = ps[j];
      if (b.r <= 5) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 <= 0.0001) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) / d;
      const wa = a.fixed ? 0 : 1 / a.mass;
      const wb = b.fixed ? 0 : 1 / b.mass;
      const sum = wa + wb;
      if (sum === 0) continue;
      const ox = dx * push * 0.5;
      const oy = dy * push * 0.5;
      if (!a.fixed) { a.x -= ox * (wa / sum) * 2; a.y -= oy * (wa / sum) * 2; }
      if (!b.fixed) { b.x += ox * (wb / sum) * 2; b.y += oy * (wb / sum) * 2; }
    }
  }
}

function collideBeams(world) {
  // Circles (balls, wheels, the capsule) rest and roll on beams: each live
  // rod is a thick segment the circle is pushed out of. Without this, a
  // load dropped on a bridge would fall straight through it. The signed-
  // distance flip test catches fast circles that tunnel through a beam
  // between steps, the same way collideSegments catches ground tunnelling.
  // Position is pushed out of every beam touched, but the velocity is
  // only fixed once per particle per step (deepest contact): zeroing it
  // against two beams at a joint would eat the circle's speed and trap
  // it in the joint.
  for (const p of world.particles) {
    if (p.fixed || p.r <= 5) continue;
    // Pre-push velocity for the contact response (see applyContact).
    const vx0 = p.x - p.px;
    const vy0 = p.y - p.py;
    let best = null;
    for (const c of world.constraints) {
      if (!c.alive || c.type !== 'rod') continue;
      const a = c.a;
      const b = c.b;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 0.0001;
      const nx = -dy / len;
      const ny = dx / len;
      const sd = (p.x - a.x) * nx + (p.y - a.y) * ny;
      const sdPrev = (p.px - a.x) * nx + (p.py - a.y) * ny;
      let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (len * len);
      t = Math.max(0, Math.min(1, t));
      const cx = a.x + dx * t;
      const cy = a.y + dy * t;
      const ox = p.x - cx;
      const oy = p.y - cy;
      const minD = p.r + c.width / 2;
      const d = Math.hypot(ox, oy);
      // Skin branch, gated on speed like collideSegments: only a slow
      // circle resting exactly on a beam gets the snap.
      if (d < minD) {
        if (d > 0.0001) {
          const push = (minD - d) / d;
          p.x += ox * push;
          p.y += oy * push;
          if (!best || minD - d > best.depth) best = { nx: ox / d, ny: oy / d, depth: minD - d };
        } else {
          const side = sdPrev >= 0 ? 1 : -1;
          p.x = cx + nx * side * minD;
          p.y = cy + ny * side * minD;
          if (!best || minD > best.depth) best = { nx: nx * side, ny: ny * side, depth: minD };
        }
      } else if (d >= minD && d < minD + 1 && Math.hypot(p.x - p.px, p.y - p.py) < 8) {
        const vn = (p.x - p.px) * nx + (p.y - p.py) * ny;
        let side;
        if (sdPrev > 0) side = 1;
        else if (sdPrev < 0) side = -1;
        else side = vn >= 0 ? -1 : 1;
        p.x = cx + nx * side * minD;
        p.y = cy + ny * side * minD;
        if (!best || 1 > best.depth) best = { nx: nx * side, ny: ny * side, depth: 1 };
      } else if (sd * sdPrev < 0 && d < minD + 30) {
        const side = sdPrev >= 0 ? 1 : -1;
        p.x = cx + nx * side * minD;
        p.y = cy + ny * side * minD;
        if (!best || 1 > best.depth) best = { nx: nx * side, ny: ny * side, depth: 1 };
      }
    }
    if (best) applyContact(p, best.nx, best.ny, 0.02, vx0, vy0);
  }
}

function collideBounds(world) {
  for (const p of world.particles) {
    if (p.fixed) continue;
    if (p.x < p.r) p.x = p.r;
    if (p.x > world.width - p.r) p.x = world.width - p.r;
    if (p.y > world.height - p.r) p.y = world.height - p.r;
  }
}

export function spawnBurst(world, x, y, n, color) {
  for (let i = 0; i < n; i++) {
    const ang = world.rng() * Math.PI * 2;
    const sp = 0.5 + world.rng() * 2.2;
    world.effects.push({
      kind: 'dust',
      x, y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - 0.6,
      life: 26 + Math.floor(world.rng() * 18),
      maxLife: 44,
      size: 2 + world.rng() * 3.5,
      color,
    });
  }
}

export function spawnSparkle(world, x, y, color) {
  world.effects.push({
    kind: 'spark',
    x, y,
    vx: (world.rng() - 0.5) * 1.2,
    vy: -0.4 - world.rng() * 0.8,
    life: 40,
    maxLife: 40,
    size: 3 + world.rng() * 3,
    color,
  });
}

function updateEffects(world) {
  for (const e of world.effects) {
    e.x += e.vx;
    e.y += e.vy;
    e.vy += 0.03;
    e.vx *= 0.985;
    e.life--;
  }
  world.effects = world.effects.filter((e) => e.life > 0);
}

// Parts that fall into the chasm (below the world floor) are lost: puff
// them out and drop the entities that owned them, so a failed bridge
// really costs the player instead of piling parts up behind the help bar.
function sweepLost(world) {
  // Below the floor clamp a circle rests at height - r, so the loss line
  // must sit above that or nothing is ever swept.
  const lost = world.particles.filter((p) => !p.fixed && p.y > world.height - 24);
  if (!lost.length) return;
  for (const p of lost) {
    spawnBurst(world, p.x, world.height - 24, 8, '#8a7a5a');
    const doomed = world.entities.filter((e) => e.particleIds.includes(p.id));
    for (const e of doomed) removeEntity(world, e);
  }
  world.particles = world.particles.filter((p) => !lost.includes(p));
  for (const c of world.constraints) {
    if (lost.includes(c.a) || lost.includes(c.b)) c.alive = false;
  }
}

export function step(world) {
  world.events = [];
  applyForces(world);
  for (let i = 0; i < 9; i++) solveConstraints(world);
  collideSegments(world);
  collideBeams(world);
  // Beams can shove a circle through the ground (they run after the
  // ground pass), so the ground pass runs again to catch it.
  collideSegments(world);
  collideCircles(world);
  collideBounds(world);
  sweepLost(world);
  updateEffects(world);
  world.time += 1 / 60;
  world.stepCount++;
}

export function removeEntity(world, entity) {
  world.constraints = world.constraints.filter((c) => !entity.constraintIds.includes(c.id));
  world.entities = world.entities.filter((e) => e.id !== entity.id);
  // Drop particles no other live constraint or entity still references.
  const used = new Set();
  for (const c of world.constraints) { used.add(c.a.id); used.add(c.b.id); }
  for (const e of world.entities) {
    for (const pid of e.particleIds) used.add(pid);
  }
  world.particles = world.particles.filter((p) => {
    if (!entity.particleIds.includes(p.id)) return true;
    return used.has(p.id);
  });
}

export function entityAt(world, x, y, maxDist = 22) {
  let best = null;
  let bestD = maxDist;
  for (const e of world.entities) {
    for (const pid of e.particleIds) {
      const p = world.particles.find((q) => q.id === pid);
      if (!p) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = e; }
    }
    for (const cid of e.constraintIds) {
      const c = world.constraints.find((q) => q.id === cid);
      if (!c || !c.alive) continue;
      const mx = (c.a.x + c.b.x) / 2;
      const my = (c.a.y + c.b.y) / 2;
      const d = Math.hypot(mx - x, my - y);
      if (d < bestD + 10) { bestD = d; best = e; }
    }
  }
  return best;
}
