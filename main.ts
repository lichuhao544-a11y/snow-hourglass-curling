// Build a deterministic offline dossier using the vendored competition packager.
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const REPO_ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const ENTRY_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyDirectoryClean(srcDir: string, dstDir: string): void {
  if (existsSync(dstDir)) {
    rmSync(dstDir, { recursive: true, force: true });
  }
  mkdirSync(dstDir, { recursive: true });
  if (existsSync(srcDir)) {
    cpSync(srcDir, dstDir, { recursive: true });
  }
}

function summarizeDirectory(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (!existsSync(current)) continue;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      const st = lstatSync(full);
      if (st.isDirectory()) {
        stack.push(full);
      } else if (st.isFile()) {
        files += 1;
        bytes += st.size;
      }
    }
  }
  return { files, bytes };
}

function packageEntry(): void {
  const srcGame = join(REPO_ROOT, 'game');
  const srcShots = join(REPO_ROOT, 'screenshots');
  const outGame = join(OUTPUT_DIR, 'game');
  const outShots = join(OUTPUT_DIR, 'screenshots');

  mkdirSync(OUTPUT_DIR, { recursive: true });
  copyDirectoryClean(srcGame, outGame);
  copyDirectoryClean(srcShots, outShots);

  try {
    const dossierBytes = buildDossier(OUTPUT_DIR, ENTRY_CAPS);
    const dossierPath = join(OUTPUT_DIR, 'dossier.json');
    writeFileSync(dossierPath, dossierBytes);

    const gameStats = summarizeDirectory(outGame);
    const shotStats = summarizeDirectory(outShots);
    console.log(
      `[Snowglass Curling] Packaged -> ${OUTPUT_DIR} | game: ${gameStats.files} files (${gameStats.bytes} bytes) | screenshots: ${shotStats.files} files (${shotStats.bytes} bytes) | dossier: ${dossierBytes.length} bytes`,
    );
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`[Snowglass Curling] buildDossier refused entry (${err.limit ?? 'rule'}): ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

packageEntry();
