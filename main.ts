// BotArena Meridian entrypoint (Node 22, standard library only).
//
// Hands the entry in: copies the static app from game/ and the four
// screenshots from screenshots/ into the output directory, then writes
// dossier.json there with the vendored make.fun library so the judge
// reads exactly the files that were submitted.
//
// Local run:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// In the grader container MAKEFUN_OUTPUT_DIR is unset and /output is used.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps the dossier gate enforces for this bounty: four screenshots of at
// most 256 KiB each, a bounded game tree, and a text budget for the
// dossier itself. Passing them here means a local run fails the same way
// the gate would, instead of surprising us after submission.
const gateCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  const from = join(repoRoot, name);
  if (!existsSync(from)) {
    throw new Error(`BotArena entry is missing its ${name}/ directory`);
  }
  cpSync(from, join(outputDir, name), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyTree('game');
copyTree('screenshots');

try {
  const dossier = buildDossier(outputDir, gateCaps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`BotArena dossier written: ${dossier.length} bytes`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`BotArena dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
