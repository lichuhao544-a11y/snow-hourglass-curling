/**
 * main.ts — Snow Hourglass Curling 比赛打包提交入口（Node 22 标准库，零外部依赖）
 *
 * 职责：
 * - 将仓库中的 game/ 与 screenshots/ 完整复制到输出目录（MAKEFUN_OUTPUT_DIR 或 /output）
 * - 调用未修改的官方 vendor/makefun-game.ts 中的 buildDossier 生成逐字节确定的 dossier.json
 * - 校验输出是否满足官方文件数、总字节数、单张截图 256 KiB 与目录结构门禁，遇拒绝时输出完整诊断
 */

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const REPO_ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// 严格对齐 best-curling-game-20261228-2125 门禁上限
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
      `[Snow Hourglass Curling] Packaged -> ${OUTPUT_DIR} | game: ${gameStats.files} files (${gameStats.bytes} bytes) | screenshots: ${shotStats.files} files (${shotStats.bytes} bytes) | dossier: ${dossierBytes.length} bytes`,
    );
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`[Snow Hourglass Curling] buildDossier refused entry (${err.limit ?? 'rule'}): ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

packageEntry();
