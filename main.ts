// Starforge Duels — hand-in program (Node 22, standard library only).
//
// The playable game is the static site under game/ (index.html plus ES
// modules, no build step, no network). This program copies game/ and
// screenshots/ next to the dossier the judge reads and writes
// dossier.json with the vendored make.fun library, using the scorer's
// caps so anything it would refuse is refused here first, loudly.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Without MAKEFUN_OUTPUT_DIR the output directory is /output, which is
// where the grader expects the entry to land.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's limits: at most 4 screenshots of 256 KiB, at most 993
// entries / 48 MiB under game/, no game path over 1000 bytes, and the
// dossier text itself capped at 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyIntoOutput(name: string): void {
  const from = join(repoRoot, name);
  if (!existsSync(from)) {
    console.error(`main.ts: ${name}/ is missing beside main.ts — nothing to hand in.`);
    process.exit(1);
  }
  cpSync(from, join(outputDir, name), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyIntoOutput('game');
copyIntoOutput('screenshots');

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`main.ts: wrote ${join(outputDir, 'dossier.json')} (${dossier.length} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: buildDossier refused this entry: ${err.message}`);
    process.exit(1);
  }
  throw err;
}
