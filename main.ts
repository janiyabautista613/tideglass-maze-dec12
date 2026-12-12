// Tideglass — The Sunken Maze: a make.fun best-maze-game entry (Node 22, standard library
// only). The game is this directory's game/ folder — plain static files a desktop browser
// loads offline (game/index.html plus its ES modules, no library, no network request).
// This program hands it in: it copies game/ and screenshots/ from beside this file to the
// output directory (/output in the grader, MAKEFUN_OUTPUT_DIR locally) and writes
// dossier.json with buildDossier from the vendored make.fun library, unchanged from the kit.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Local hand-in check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the others refuse an
// entry the scorer would refuse (more than 4 screenshots or one over 256 KiB, too many or
// too large game files, an over-long path under game/).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`Tideglass handed in: game/, screenshots/ and dossier.json written to ${out}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: buildDossier refused this entry: ${err.message}`);
    console.error('Check screenshots/ holds 3-4 PNG/JPEG images, each at most 256 KiB,');
    console.error('and that game/ is plain files with game/index.html at its root.');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
