// main.js — Gravity Foundry entrypoint: input, the fixed-step loop, level
// flow, scoring, and the deterministic ?shot=1..4 scenes used for the
// screenshots. The game is fully playable with mouse and keyboard:
// click a toolbar part, click or drag on the canvas to place it,
// Space runs or pauses the simulation, R resets the level.

import { createWorld, step } from './physics.js';
import {
  PART_DEFS,
  partDef,
  snap,
  placeBeam,
  placeCable,
  placeBall,
  placeWheel,
  placeCapsule,
  placeAnchor,
  placeZone,
  eraseAt,
  totalSpent,
} from './parts.js';
import { LEVELS, levelById, buildShotScene } from './levels.js';
import { render } from './render.js';
import { buildToolbar, buildTopbar, updateHud, toast } from './ui.js';
import {
  ensureAudio,
  playClick,
  playPlace,
  playBreak,
  playLaunch,
  playWin,
  playFail,
  toggleMute,
} from './audio.js';

const W = 1280;
const H = 720;

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.tool = 'beam';
    this.running = false;
    this.score = 0;
    this.challengeText = '';
    this.challengeProgress = 0;
    this.challengeDone = false;
    this.challengeFailed = false;
    this.drag = null;
    this.preview = null;
    this.shot = 0;
    this.frozen = false;
    this.lastBreakSound = 0;
    this.level = LEVELS[0];
    this.world = null;
    this.loadLevel('gap');
    this.bindInput();
  }

  loadLevel(id) {
    this.level = levelById(id);
    this.world = createWorld(W, H);
    this.world.events = [];
    this.level.setup(this.world);
    this.running = false;
    this.challengeDone = false;
    this.challengeFailed = false;
    this.challengeProgress = 0;
    this.challengeText = this.level.goal;
    this.drag = null;
    this.preview = null;
    this.frozen = false;
    updateHud(this);
  }

  resetLevel() {
    this.loadLevel(this.level.id);
    playClick();
    toast(`${this.level.name} reset.`);
  }

  spent() {
    return this.world ? totalSpent(this.world) : 0;
  }

  selectTool(id) {
    this.tool = id;
    this.drag = null;
    this.preview = null;
    ensureAudio();
    playClick();
    updateHud(this);
  }

  toggleRun() {
    ensureAudio();
    this.running = !this.running;
    playClick();
    updateHud(this);
  }

  toggleSound() {
    ensureAudio();
    return toggleMute();
  }

  pressAction() {
    ensureAudio();
    if (this.level.id === 'ring') playLaunch();
    this.level.startTest(this.world);
    this.running = true;
    updateHud(this);
  }

  canAfford(cost) {
    return this.spent() + cost <= this.level.budget;
  }

  placeAt(toolId, x1, y1, x2, y2) {
    const def = partDef(toolId);
    if (!def) return false;
    if (def.cost > 0 && !this.canAfford(def.cost)) {
      toast(`Not enough budget — ${def.name} costs ${def.cost}c.`);
      return false;
    }
    let made = null;
    if (toolId === 'beam') made = placeBeam(this.world, x1, y1, x2, y2, 'beam');
    else if (toolId === 'steel') made = placeBeam(this.world, x1, y1, x2, y2, 'steel');
    else if (toolId === 'cable') made = placeCable(this.world, x1, y1, x2, y2);
    else if (toolId === 'ball') made = placeBall(this.world, x1, y1);
    else if (toolId === 'wheel') made = placeWheel(this.world, x1, y1);
    else if (toolId === 'capsule') made = placeCapsule(this.world, x1, y1);
    else if (toolId === 'anchor') made = placeAnchor(this.world, x1, y1);
    else if (toolId === 'wind') made = placeZone(this.world, x1, y1, x2, y2, 'wind');
    else if (toolId === 'gravity') made = placeZone(this.world, x1, y1, x2, y2, 'gravity');
    else if (toolId === 'eraser') {
      const removed = eraseAt(this.world, x1, y1);
      if (removed) {
        const refund = Math.floor((removed.cost || 0) / 2);
        toast(`Removed ${removed.kind} — refunded ${refund}c.`);
        playClick();
        updateHud(this);
        return true;
      }
      return false;
    }
    if (!made) {
      if (def.drag) toast('Drag a little further — parts need some length.');
      return false;
    }
    playPlace();
    updateHud(this);
    return true;
  }

  canvasPos(ev) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(W, ev.clientX - rect.left)),
      y: Math.max(0, Math.min(H, ev.clientY - rect.top)),
    };
  }

  bindInput() {
    this.canvas.addEventListener('mousedown', (ev) => {
      ensureAudio();
      if (ev.button !== 0) return;
      const { x, y } = this.canvasPos(ev);
      const def = partDef(this.tool);
      if (!def) return;
      if (def.drag) {
        this.drag = { x1: snap(x), y1: snap(y), x2: snap(x), y2: snap(y) };
        this.preview = { ...this.drag, kind: this.tool, rect: this.tool === 'wind' || this.tool === 'gravity' };
      } else {
        this.placeAt(this.tool, snap(x), snap(y), snap(x), snap(y));
      }
    });
    this.canvas.addEventListener('mousemove', (ev) => {
      if (!this.drag) return;
      const { x, y } = this.canvasPos(ev);
      this.drag.x2 = snap(x);
      this.drag.y2 = snap(y);
      this.preview = { ...this.drag, kind: this.tool, rect: this.tool === 'wind' || this.tool === 'gravity' };
    });
    window.addEventListener('mouseup', () => {
      if (!this.drag) return;
      const d = this.drag;
      this.drag = null;
      this.preview = null;
      this.placeAt(this.tool, d.x1, d.y1, d.x2, d.y2);
    });
    this.canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
    window.addEventListener('keydown', (ev) => {
      if (ev.code === 'Space') {
        ev.preventDefault();
        this.toggleRun();
      } else if (ev.key === 'r' || ev.key === 'R') {
        this.resetLevel();
      } else if (ev.key === 'Escape') {
        this.drag = null;
        this.preview = null;
      } else if (ev.key >= '1' && ev.key <= '9') {
        const def = PART_DEFS[Number(ev.key) - 1];
        if (def) this.selectTool(def.id);
      } else if (ev.key === '0') {
        const def = PART_DEFS[9];
        if (def) this.selectTool(def.id);
      }
    });
  }

  runShot(n) {
    this.shot = n;
    this.world = createWorld(W, H);
    this.world.events = [];
    buildShotScene(this.world, n);
    const steps = this.world.shotSteps || 0;
    for (let i = 0; i < steps; i++) step(this.world);
    // Freeze: the render loop keeps drawing the same settled frame.
    this.frozen = true;
    this.running = false;
    this.level = n === 2 ? levelById('tower') : n === 4 ? levelById('ring') : levelById('gap');
    this.challengeText = this.world.shotNote || '';
    this.challengeProgress = n === 4 ? 1 : 0;
    this.challengeDone = n === 4;
    // Keep the ghost beam as the live preview so every frame draws it.
    this.preview = this.world.ghostBeam
      ? { x1: this.world.ghostBeam.x1, y1: this.world.ghostBeam.y1, x2: this.world.ghostBeam.x2, y2: this.world.ghostBeam.y2, kind: 'beam' }
      : null;
    render(this.ctx, this.world, { buildMode: n === 3, preview: this.preview });
    updateHud(this);
  }

  frame() {
    if (!this.frozen && this.running) {
      step(this.world);
      for (const ev of this.world.events) {
        if (ev.type === 'break') {
          const now = performance.now();
          if (now - this.lastBreakSound > 120) {
            playBreak();
            this.lastBreakSound = now;
          }
        }
      }
      const res = this.level.check(this.world);
      if (res) {
        this.challengeText = res.text;
        this.challengeProgress = res.progress || 0;
        if (res.done && !this.challengeDone) {
          this.challengeDone = true;
          const bonus = 500 + Math.max(0, this.level.budget - this.spent());
          this.score += bonus;
          playWin();
          toast(`Challenge complete! +${bonus} points.`, 4000);
        } else if (res.failed && !this.challengeFailed) {
          this.challengeFailed = true;
          playFail();
          toast(res.text, 4000);
        }
      }
    }
    render(this.ctx, this.world, { buildMode: !this.running, preview: this.preview });
    updateHud(this);
    requestAnimationFrame(() => this.frame());
  }

  start() {
    const params = new URLSearchParams(window.location.search);
    const shot = Number(params.get('shot') || 0);
    buildToolbar(this);
    buildTopbar(this);
    if (shot >= 1 && shot <= 4) {
      this.runShot(shot);
    }
    requestAnimationFrame(() => this.frame());
  }
}

const game = new Game();
game.start();
