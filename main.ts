// Tumbleworks — hand-in program for the make.fun physics sandbox bounty.
// Copies game/ and screenshots/ from this repository into the output
// directory and writes /output/dossier.json with the kit's library.
// Runs twice and must write the same bytes both times; everything here is
// deterministic (no timestamps, no random choices, sorted listings).
// The output directory itself is never removed: on the grader it is a
// mount point on a read-only root, so deleting it fails with EPERM.
// Instead only its contents are cleared, with a helper that makes
// read-only copies writable first (the grader's copies land mode 0444/0555).

import { chmodSync, cpSync, lstatSync, mkdirSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Remove a path even when its files and directories are read-only:
// make each entry writable before unlinking it. A directory is made
// writable BEFORE its entries are removed (unlinking needs write
// permission on the containing directory), then removed itself.
function removeTree(p: string): void {
  const st = lstatSync(p);
  if (st.isDirectory()) {
    chmodSync(p, 0o755);
    for (const entry of readdirSync(p)) removeTree(join(p, entry));
    rmdirSync(p);
  } else {
    chmodSync(p, 0o644);
    unlinkSync(p);
  }
}

mkdirSync(outDir, { recursive: true });
for (const entry of readdirSync(outDir)) removeTree(join(outDir, entry));

cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

console.log(`Tumbleworks handed in: ${outDir} (dossier ${dossier.length} bytes)`);
