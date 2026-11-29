// ui.js — the DOM around the canvas: the build/spawn toolbar, the top
// bar (levels, score, run controls) and the challenge panel. All labels
// are plain text, so the toolbar stays readable in a screenshot.

import { PART_DEFS } from './parts.js';
import { LEVELS } from './levels.js';

const TOOL_SWATCH = {
  beam: '#9c6b33',
  steel: '#6b7a8c',
  cable: '#2e2826',
  ball: '#4c4f57',
  wheel: '#7a4a21',
  capsule: '#e8641f',
  anchor: '#c8ccd4',
  wind: '#4aa3df',
  gravity: '#9a6ee8',
  eraser: '#d9534f',
};

export function buildToolbar(game) {
  const bar = document.getElementById('toolbar');
  bar.innerHTML = '';
  const title = document.createElement('div');
  title.className = 'tb-title';
  title.textContent = 'BUILD / SPAWN';
  bar.appendChild(title);
  for (const def of PART_DEFS) {
    const b = document.createElement('button');
    b.className = 'tool';
    b.dataset.tool = def.id;
    b.type = 'button';
    const sw = document.createElement('span');
    sw.className = 'swatch';
    sw.style.background = TOOL_SWATCH[def.id] || '#888';
    b.appendChild(sw);
    const label = document.createElement('span');
    label.className = 'tool-label';
    label.textContent = def.name;
    b.appendChild(label);
    const cost = document.createElement('span');
    cost.className = 'tool-cost';
    cost.textContent = def.cost > 0 ? `${def.cost}c` : 'free';
    b.appendChild(cost);
    b.addEventListener('click', () => game.selectTool(def.id));
    bar.appendChild(b);
  }
  const hint = document.createElement('div');
  hint.className = 'tb-hint';
  hint.id = 'tool-hint';
  hint.textContent = PART_DEFS[0].hint;
  bar.appendChild(hint);
}

export function buildTopbar(game) {
  const tabs = document.getElementById('level-tabs');
  tabs.innerHTML = '';
  for (const level of LEVELS) {
    const b = document.createElement('button');
    b.className = 'level-tab';
    b.dataset.level = level.id;
    b.type = 'button';
    b.textContent = level.short;
    b.title = level.name;
    b.addEventListener('click', () => game.loadLevel(level.id));
    tabs.appendChild(b);
  }
  document.getElementById('btn-run').addEventListener('click', () => game.toggleRun());
  document.getElementById('btn-reset').addEventListener('click', () => game.resetLevel());
  document.getElementById('btn-test').addEventListener('click', () => game.pressAction());
  document.getElementById('btn-sound').addEventListener('click', (ev) => {
    const muted = game.toggleSound();
    ev.currentTarget.textContent = muted ? 'Sound: off' : 'Sound: on';
  });
}

export function updateHud(game) {
  const level = game.level;
  const spent = game.spent();
  document.getElementById('hud-score').textContent = `Score ${game.score}`;
  document.getElementById('hud-budget').textContent = `Spent ${spent} / ${level.budget}c`;
  document.getElementById('hud-parts').textContent = `${game.world.entities.length} parts`;
  document.getElementById('hud-mode').textContent = game.running ? '▶ RUNNING' : '❚❚ BUILD';
  document.getElementById('btn-run').textContent = game.running ? '❚❚ Pause' : '▶ Run';
  const action = document.getElementById('btn-test');
  if (level.id === 'gap') action.textContent = '⚖ Test Load';
  else if (level.id === 'tower') action.textContent = '≋ Start Gust';
  else if (level.id === 'ring') action.textContent = '➤ Launch';
  else action.textContent = '—';
  action.disabled = level.id === 'free';
  document.querySelectorAll('.level-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.level === level.id);
  });
  document.querySelectorAll('.tool').forEach((t) => {
    t.classList.toggle('active', t.dataset.tool === game.tool);
  });
  const hint = document.getElementById('tool-hint');
  if (hint) {
    const def = PART_DEFS.find((d) => d.id === game.tool);
    if (def) hint.textContent = def.hint;
  }
  const goal = document.getElementById('goal-text');
  if (goal) goal.textContent = level.goal;
  const status = document.getElementById('goal-status');
  if (status) status.textContent = game.challengeText;
  const bar = document.getElementById('goal-progress');
  if (bar) bar.style.width = `${Math.round((game.challengeProgress || 0) * 100)}%`;
  const panel = document.getElementById('challenge');
  if (panel) {
    panel.classList.toggle('passed', !!game.challengeDone);
    panel.classList.toggle('failed', !!game.challengeFailed);
  }
}

let toastTimer = 0;
export function toast(text, ms = 2600) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
