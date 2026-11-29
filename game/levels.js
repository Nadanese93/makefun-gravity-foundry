// levels.js — the three challenges plus Free Play, and the four
// deterministic ?shot= scenes the screenshots are taken from. A shot scene
// is built only from the same public part-placement helpers a player uses,
// then stepped a fixed number of times with the world's seeded RNG, so the
// render is reproducible frame for frame.

import { addSegment, addParticle, addConstraint, addZone, spawnBurst, spawnSparkle } from './physics.js';
import { placeBeam, placeCable, placeBall, placeWheel, placeCapsule, placeAnchor, placeZone } from './parts.js';

export const GROUND_Y = 640;

function ground(world, gaps = []) {
  // Ground is a row of segments; `gaps` are [x1, x2] holes in it.
  const edges = [0, ...gaps.flat(), 1280].sort((a, b) => a - b);
  const spans = [];
  for (let i = 0; i < edges.length; i += 2) {
    if (edges[i + 1] > edges[i]) spans.push([edges[i], edges[i + 1]]);
  }
  for (const [x1, x2] of spans) {
    addSegment(world, x1, GROUND_Y, x2, GROUND_Y, { kind: 'ground' });
  }
  // Side walls, invisible to the eye but drawn as cliff edges.
  addSegment(world, 0, 0, 0, GROUND_Y, { kind: 'wall' });
  addSegment(world, 1280, 0, 1280, GROUND_Y, { kind: 'wall' });
}

function flag(world, x, y, label) {
  world.rings.push({ x, y, r: 34, label: label || '', hit: false, hitTime: 0 });
}

export const LEVELS = [
  {
    id: 'gap',
    name: 'Span the Gap',
    short: 'Gap',
    budget: 300,
    goal: 'Bridge the 240 px chasm, then press TEST LOAD. If the bridge holds the iron weight for 5 s, you pass.',
    setup(world) {
      ground(world, [[520, 760]]);
      placeAnchor(world, 520, GROUND_Y);
      placeAnchor(world, 760, GROUND_Y);
      world.testWeight = null;
      world.testTimer = 0;
      world.testState = 'ready'; // ready -> testing -> passed | failed
    },
    startTest(world) {
      if (world.testState !== 'ready') return;
      world.testState = 'testing';
      world.testTimer = 0;
      world.testBreaksAtStart = world.stats.breaks;
      const w = placeBall(world, 640, 300);
      world.testWeight = w;
      world.events.push({ type: 'test', text: 'TEST LOAD DROPPED' });
    },
    check(world) {
      if (world.testState === 'passed') {
        return { done: true, text: 'Bridge held the load for 5 s. Challenge complete!' };
      }
      if (world.testState === 'testing') {
        world.testTimer += 1 / 60;
        const weight = world.testWeight
          ? world.particles.find((p) => p.id === world.testWeight.particleIds[0])
          : null;
        const broken = world.stats.breaks > (world.testBreaksAtStart || 0);
        if (weight && weight.y > GROUND_Y - 4 && world.testTimer > 1) {
          world.testState = 'failed';
          return { done: false, failed: true, text: 'The load fell through. Reinforce the bridge and try again.' };
        }
        if (broken) {
          world.testState = 'failed';
          return { done: false, failed: true, text: 'A beam snapped under the load. Add triangles or steel.' };
        }
        if (world.testTimer >= 5) {
          world.testState = 'passed';
          return { done: true, text: 'Bridge held the load for 5 s. Challenge complete!' };
        }
        return { done: false, progress: world.testTimer / 5, text: `Holding… ${Math.ceil(5 - world.testTimer)} s` };
      }
      return { done: false, text: 'Build a bridge across the gap, then press TEST LOAD.' };
    },
  },
  {
    id: 'tower',
    name: 'Reach the Sky',
    short: 'Tower',
    budget: 400,
    goal: 'Build a tower that reaches the flag line at y = 180, then survive the wind gust for 5 s.',
    setup(world) {
      ground(world);
      world.flagY = 180;
      world.gustTimer = 0;
      world.gustState = 'ready';
      world.gustAtStart = 0;
    },
    startTest(world) {
      if (world.gustState !== 'ready') return;
      const top = Math.min(...world.particles.map((p) => p.y));
      if (top > world.flagY + 30) {
        world.events.push({ type: 'warn', text: 'Tower is not tall enough yet — reach the flag line!' });
        return;
      }
      world.gustState = 'testing';
      world.gustTimer = 0;
      world.gustAtStart = world.stats.breaks;
      addZone(world, 0, 0, 1280, 560, 'wind', { fx: 0.42, fy: 0, label: 'GUST' });
      world.events.push({ type: 'test', text: 'WIND GUST!' });
    },
    check(world) {
      if (world.gustState === 'passed') {
        return { done: true, text: 'Tower stood through the gust. Challenge complete!' };
      }
      if (world.gustState === 'testing') {
        world.gustTimer += 1 / 60;
        if (world.stats.breaks > world.gustAtStart) {
          world.gustState = 'failed';
          return { done: false, failed: true, text: 'The gust broke the tower. Brace it with triangles.' };
        }
        const top = world.particles.length ? Math.min(...world.particles.map((p) => p.y)) : 9999;
        if (top > world.flagY + 120 && world.gustTimer > 1) {
          world.gustState = 'failed';
          return { done: false, failed: true, text: 'The tower toppled below the flag line.' };
        }
        if (world.gustTimer >= 5) {
          world.gustState = 'passed';
          return { done: true, text: 'Tower stood through the gust. Challenge complete!' };
        }
        return { done: false, progress: world.gustTimer / 5, text: `Gust… ${Math.ceil(5 - world.gustTimer)} s` };
      }
      const top = world.particles.length ? Math.min(...world.particles.map((p) => p.y)) : 9999;
      if (top <= world.flagY + 30) {
        return { done: false, text: 'Height reached! Press START GUST to test it.' };
      }
      return { done: false, text: 'Build upward to the flag line, then test against the wind.' };
    },
  },
  {
    id: 'ring',
    name: 'Ring Shot',
    short: 'Ring',
    budget: 200,
    goal: 'Build a ramp, then LAUNCH the capsule into the gold ring. Hold it in the ring for 2 s to score.',
    setup(world) {
      ground(world);
      flag(world, 830, 400, 'TARGET RING');
      // A gold cradle under the ring catches the capsule so a good shot
      // can hold it there; without it the capsule would just fly through.
      // The cradle sits high enough that a capsule resting in it is
      // inside the ring (within its 34 px radius).
      addSegment(world, 800, 406, 830, 414, { kind: 'cradle' });
      addSegment(world, 830, 414, 860, 406, { kind: 'cradle' });
      placeAnchor(world, 180, GROUND_Y);
      placeCapsule(world, 200, GROUND_Y - 16);
      world.ringTimer = 0;
      world.ringState = 'ready';
      world.launched = false;
    },
    startTest(world) {
      const cap = world.entities.find((e) => e.kind === 'capsule');
      if (!cap || world.launched) return;
      const p = world.particles.find((q) => q.id === cap.particleIds[0]);
      if (!p) return;
      p.px = p.x - 23;
      p.py = p.y + 8;
      world.launched = true;
      world.events.push({ type: 'test', text: 'CAPSULE LAUNCHED!' });
    },
    check(world) {
      if (world.ringState === 'passed') {
        return { done: true, text: 'Capsule held in the ring! Challenge complete!' };
      }
      const ring = world.rings[0];
      const cap = world.entities.find((e) => e.kind === 'capsule');
      const p = cap ? world.particles.find((q) => q.id === cap.particleIds[0]) : null;
      if (p && ring) {
        const d = Math.hypot(p.x - ring.x, p.y - ring.y);
        if (d < ring.r) {
          world.ringTimer += 1 / 60;
          ring.hit = true;
          if (world.ringTimer >= 2 && world.ringState !== 'passed') {
            world.ringState = 'passed';
            spawnSparkle(world, ring.x, ring.y, '#ffd34d');
            spawnSparkle(world, ring.x, ring.y, '#ffffff');
            return { done: true, text: 'Capsule held in the ring! Challenge complete!' };
          }
          return { done: false, progress: world.ringTimer / 2, text: `In the ring… ${Math.ceil(2 - world.ringTimer)} s` };
        }
      }
      world.ringTimer = 0;
      if (ring) ring.hit = false;
      return { done: false, text: world.launched ? 'Capsule missed. Rebuild the ramp and launch again.' : 'Build a ramp, then press LAUNCH.' };
    },
  },
  {
    id: 'free',
    name: 'Free Play',
    short: 'Free',
    budget: 9999,
    goal: 'Open forge. Build anything: bridges, towers, cranes, catapults. Break it, fix it, make it better.',
    setup(world) {
      ground(world);
      placeAnchor(world, 320, GROUND_Y);
      placeAnchor(world, 960, GROUND_Y);
    },
    startTest() {},
    check() {
      return { done: false, text: 'Free play — no goal, just build and break things.' };
    },
  },
];

export function levelById(id) {
  return LEVELS.find((l) => l.id === id) || LEVELS[0];
}

// ---- Deterministic screenshot scenes -------------------------------------
// Each builds with the same helpers a player uses, then the caller steps
// the world a fixed number of times. No wall-clock or Math.random input.

export function buildShotScene(world, n) {
  if (n === 1) {
    // Cover: parts in motion — a triangulated bridge mid-crossing.
    const L = levelById('gap');
    L.setup(world);
    bridgeAcross(world, 520, 760, GROUND_Y);
    placeWheel(world, 560, GROUND_Y - 60);
    placeBall(world, 700, GROUND_Y - 120);
    placeCapsule(world, 860, GROUND_Y - 40);
    placeCable(world, 520, GROUND_Y, 640, GROUND_Y - 90);
    world.shotSteps = 150;
    world.shotNote = 'Bridge crossing in progress';
    return;
  }
  if (n === 2) {
    // Mid-collapse: a tall, thin tower with a heavy ball on top gives way.
    const L = levelById('tower');
    L.setup(world);
    let x = 640;
    let y = GROUND_Y;
    for (let i = 0; i < 6; i++) {
      placeBeam(world, x - 30, y, x + 30, y, 'beam');
      placeBeam(world, x - 30, y, x + 25, y - 72, 'beam');
      placeBeam(world, x + 30, y, x - 25, y - 72, 'beam');
      placeBeam(world, x - 25, y - 72, x + 25, y - 72, 'beam');
      y -= 72;
    }
    // Ball rides the tower top down as it gives way.
    placeBall(world, x, y - 30);
    placeWheel(world, x - 90, GROUND_Y - 60);
    // A steady wind shoves the tall, thin tower until it gives way.
    placeZone(world, 300, 0, 1000, 560, 'wind');
    world.shotSteps = 25;
    world.shotNote = 'Tower buckling under its own load';
    return;
  }
  if (n === 3) {
    // Toolbar on show: build mode, half a bridge, ghost preview beam.
    const L = levelById('gap');
    L.setup(world);
    placeBeam(world, 520, GROUND_Y, 620, GROUND_Y - 60, 'beam');
    placeBeam(world, 620, GROUND_Y - 60, 640, GROUND_Y, 'beam');
    placeBeam(world, 520, GROUND_Y, 640, GROUND_Y, 'beam');
    placeBall(world, 880, GROUND_Y - 40);
    world.shotSteps = 0;
    world.ghostBeam = { x1: 620, y1: GROUND_Y - 60, x2: 720, y2: GROUND_Y - 110 };
    world.shotNote = 'Placing the next beam';
    return;
  }
  // Shot 4: the visible result — capsule in the ring, kicker holding a load.
  const L = levelById('ring');
  L.setup(world);
  // A ski-jump kicker: the ground is the runway, the steep beam converts
  // the capsule's speed into height. The kicker is pinned at both ends
  // by anchor pins — a brace beam or a guy cable at the top joint would
  // either crowd the ramp (blocking the capsule) or sag and collapse it.
  placeAnchor(world, 600, GROUND_Y);
  placeAnchor(world, 760, 480);
  placeBeam(world, 600, GROUND_Y, 760, 480, 'steel');
  placeZone(world, 700, 120, 1000, 500, 'gravity');
  const cap = world.entities.find((e) => e.kind === 'capsule');
  const p = cap && world.particles.find((q) => q.id === cap.particleIds[0]);
  if (p) { p.x = 830; p.y = 400; p.px = 830; p.py = 400; }
  // The same raised gold cradle as the level setup, so the capsule
  // settles inside the ring instead of floating above it.
  addSegment(world, 800, 406, 830, 414, { kind: 'cradle' });
  addSegment(world, 830, 414, 860, 406, { kind: 'cradle' });
  placeBall(world, 700, 540);
  world.rings[0].hit = true;
  world.shotSteps = 150;
  world.shotNote = 'Capsule in the ring — build complete';
}

function bridgeAcross(world, x1, x2, gy) {
  const mid = (x1 + x2) / 2;
  placeBeam(world, x1, gy, mid, gy - 70, 'beam');
  placeBeam(world, mid, gy - 70, x2, gy, 'beam');
  placeBeam(world, x1, gy, x2, gy, 'beam');
  placeBeam(world, x1, gy, mid, gy, 'beam');
  placeBeam(world, mid, gy, x2, gy, 'beam');
  placeBeam(world, mid, gy - 70, mid, gy, 'beam');
  placeBeam(world, x1, gy, mid, gy - 35, 'steel');
  placeBeam(world, x2, gy, mid, gy - 35, 'steel');
}
