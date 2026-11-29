// main.ts — Gravity Foundry build entrypoint (Node 22 stdlib only).
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with buildDossier from ./vendor/makefun-game.ts.
// Paths resolve from this file's own location, never from the working
// directory, and the output is deterministic: two runs produce
// byte-identical files.

import { cpSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const out = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

// Guard: the output directory must never be inside the repo, because the
// build wipes it first (rmSync) — a mis-set MAKEFUN_OUTPUT_DIR would
// otherwise delete the game's own source.
const rootResolved = resolve(root);
if (out === rootResolved || out.startsWith(rootResolved + '/')) {
  throw new Error(`MAKEFUN_OUTPUT_DIR must be outside the repo: ${out}`);
}

function countFiles(dir) {
  let files = 0;
  let bytes = 0;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      const sub = countFiles(p);
      files += sub.files;
      bytes += sub.bytes;
    } else {
      files++;
      bytes += st.size;
    }
  }
  return { files, bytes };
}

mkdirSync(out, { recursive: true });
for (const name of readdirSync(out)) rmSync(join(out, name), { recursive: true, force: true });
cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(root, 'screenshots'), join(out, 'screenshots'), { recursive: true });
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(out, 'dossier.json'), dossier);

const game = countFiles(join(out, 'game'));
const shots = countFiles(join(out, 'screenshots'));
console.log(`Gravity Foundry build complete -> ${out}`);
console.log(`  game: ${game.files} files, ${game.bytes} bytes`);
console.log(`  screenshots: ${shots.files} files, ${shots.bytes} bytes`);
console.log(`  dossier.json: ${Buffer.byteLength(dossier)} bytes`);
