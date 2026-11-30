// Emberwood — entry program for the make.fun best-survival-game bounty.
// Node 22, standard library only. It hands the game in: copies this repo's
// game/ and screenshots/ into the output directory (MAKEFUN_OUTPUT_DIR outside
// the grader, /output inside it) and writes /output/dossier.json with the
// vendored make.fun library, buildDossier from vendor/makefun-game.ts.
// The program is deterministic: two runs over the same repo write the same bytes.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the gate enforces on the handed-in entry. They mirror the kit's
// reference caps: dossier text 160 KiB, at most 4 screenshots of 256 KiB,
// game/ at most 993 entries and 48 MiB, paths at most 1000 bytes.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`emberwood main.ts: ${message}`);
  process.exit(1);
}

// A quick local sanity pass before buildDossier does its own strict check:
// game/index.html must exist, screenshots/ must hold 3 or 4 PNG/JPEG files.
function preflight(): string[] {
  const problems: string[] = [];
  const gameDir = join(repoRoot, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) {
    problems.push('game/index.html is missing');
  }
  const shotsDir = join(repoRoot, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir)
      .filter((name) => !name.startsWith('.'))
      .sort();
    if (shots.length < 3 || shots.length > 4) {
      problems.push(`screenshots/ holds ${shots.length} files, need 3 or 4`);
    }
    for (const name of shots) {
      const full = join(shotsDir, name);
      if (!statSync(full).isFile()) {
        problems.push(`screenshots/${name} is not a regular file`);
        continue;
      }
      if (!/^[A-Za-z0-9._-]+$/.test(name) || name.startsWith('-')) {
        problems.push(`screenshots/${name} has an illegal name`);
      }
      if (statSync(full).size > (CAPS.screenshots?.max_bytes ?? 262144)) {
        problems.push(`screenshots/${name} is over 256 KiB`);
      }
    }
  }
  return problems;
}

function handIn(): void {
  const problems = preflight();
  if (problems.length > 0) fail(`refusing to hand in:\n  - ${problems.join('\n  - ')}`);

  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });

  try {
    writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, CAPS));
  } catch (err) {
    if (err instanceof DossierError) {
      fail(`buildDossier refused the entry: ${err.message}`);
    }
    throw err;
  }

  const shots = readdirSync(join(outputDir, 'screenshots'))
    .filter((name) => !name.startsWith('.'))
    .sort();
  console.log(`emberwood: handed in game/ + ${shots.length} screenshots (${shots.join(', ')})`);
  console.log(`emberwood: dossier.json written to ${join(outputDir, 'dossier.json')}`);
}

handIn();
