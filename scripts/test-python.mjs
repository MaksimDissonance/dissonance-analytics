#!/usr/bin/env node
/**
 * Запуск Python-тестов движка «Диссонанс Analytics»: `python -m pytest engine/tests -q`.
 *
 * Интерпретатор выбирается так же, как в приложении (src/lib/python.ts):
 *   1. DISSONANCE_PYTHON — если переменная задана и путь существует;
 *   2. .venv проекта (Windows: Scripts/python.exe, POSIX: bin/python);
 *   3. системный python3/python из PATH.
 *
 * Дополнительные аргументы передаются в pytest: `npm run test:engine -- -k excel`.
 * Запуск: `npm run test:engine` (или `node scripts/test-python.mjs`).
 */

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const isWindows = process.platform === "win32";

function resolveCandidates() {
  const candidates = [];
  const override = (process.env.DISSONANCE_PYTHON || process.env.MARGA_PYTHON || "").trim();
  if (override && existsSync(override)) candidates.push(override);

  const venvPython = isWindows
    ? join(root, ".venv", "Scripts", "python.exe")
    : join(root, ".venv", "bin", "python");
  if (existsSync(venvPython)) candidates.push(venvPython);

  candidates.push(isWindows ? "python" : "python3", "python");
  return candidates;
}

function main() {
  const extraArgs = process.argv.slice(2);
  const pytestArgs = ["-m", "pytest", "engine/tests", "-q", ...extraArgs];
  const candidates = resolveCandidates();

  for (const python of candidates) {
    const result = spawnSync(python, pytestArgs, {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" },
    });

    if (result.error && result.error.code === "ENOENT") {
      // Такого интерпретатора нет — пробуем следующий кандидат.
      continue;
    }
    if (result.error) {
      console.error(`[test-python] Не удалось запустить ${python}: ${result.error.message}`);
      process.exit(1);
    }
    process.exit(result.status ?? 1);
  }

  console.error(
    "[test-python] Не найден Python. Установите Python 3.11+ и выполните `npm run setup` " +
      "(создаст .venv) или укажите путь в переменной DISSONANCE_PYTHON.",
  );
  process.exit(1);
}

main();
