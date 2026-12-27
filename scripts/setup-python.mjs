#!/usr/bin/env node
/**
 * Подготовка Python-окружения «Диссонанс Analytics».
 *
 * Что делает:
 *   1. Если в корне проекта нет рабочего .venv — создаёт его через `python -m venv .venv`.
 *      Кандидат (python / python3 / py -3) проверяется пробой версии: подходит только Python 3.11+,
 *      поэтому старый системный `python` не перекроет рабочий `py -3`.
 *   2. Если в .venv ещё нет пакетов из engine/requirements.txt (или requirements изменились) —
 *      ставит их через pip из .venv.
 *   3. После успешной проверки импортов пишет маркер .venv/.marga-ready с хэшем requirements.
 *
 * Повторный запуск при неизменных requirements и живом .venv ничего не делает (быстро, без сети).
 * Работает в Windows (Scripts/python.exe) и POSIX (bin/python).
 *
 * Запуск: node scripts/setup-python.mjs  (или npm run setup)
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

/** Минимальная поддерживаемая версия Python (её требует pandas 3.x). */
export const MIN_PYTHON = Object.freeze([3, 11]);
export const MIN_PYTHON_TEXT = MIN_PYTHON.join(".");

/**
 * Проба кандидата: процесс завершается с кодом 0 только на Python >= 3.11.
 * Проверяется именно версия, а не просто факт запуска интерпретатора.
 */
export const VERSION_PROBE = `import sys; raise SystemExit(0 if sys.version_info >= (${MIN_PYTHON[0]}, ${MIN_PYTHON[1]}) else 1)`;

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const venvDir = join(root, ".venv");
const isWindows = process.platform === "win32";
const venvPython = isWindows ? join(venvDir, "Scripts", "python.exe") : join(venvDir, "bin", "python");
const requirementsPath = join(root, "engine", "requirements.txt");
const markerPath = join(venvDir, ".marga-ready");
const rel = (p) => relative(root, p) || ".";

function log(message) {
  console.log(`[setup-python] ${message}`);
}

function run(command, args, { capture = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    encoding: "utf8",
    shell: false,
  });
  return {
    ok: !result.error && result.status === 0,
    stdout: result.stdout || "",
    stderr: result.stderr || "",
    error: result.error,
  };
}

function fail(message) {
  console.error(`[setup-python] ОШИБКА: ${message}`);
  process.exit(1);
}

/**
 * Кандидаты на базовый Python в порядке приоритета:
 * явный DISSONANCE_PYTHON (или устаревший PYTHON/MARGA_PYTHON) из окружения,
 * затем `python`, затем `py -3` (Windows) или `python3` (POSIX).
 */
export function candidateList(env = process.env, platform = process.platform) {
  const candidates = [];
  const explicit = env.DISSONANCE_PYTHON || env.MARGA_PYTHON || env.PYTHON;
  if (explicit) candidates.push({ command: explicit, args: [] });
  candidates.push({ command: "python", args: [] });
  if (platform === "win32") {
    candidates.push({ command: "py", args: ["-3"] });
  } else {
    candidates.push({ command: "python3", args: [] });
  }
  return candidates;
}

/** Проверить кандидата: интерпретатор запускается и его версия >= 3.11. */
export function defaultProbe(candidate) {
  return run(candidate.command, [...candidate.args, "-c", VERSION_PROBE], { capture: true }).ok;
}

/** Вернуть первого кандидата, прошедшего проверку версии, или null. */
export function findBasePython({ candidates = candidateList(), probe = defaultProbe } = {}) {
  for (const candidate of candidates) {
    if (probe(candidate)) return candidate;
  }
  return null;
}

function venvIsAlive() {
  if (!existsSync(venvPython)) return false;
  return run(venvPython, ["-c", "import pandas, openpyxl, pytest"], { capture: true }).ok;
}

function markerHash() {
  if (!existsSync(markerPath)) return null;
  try {
    return readFileSync(markerPath, "utf8").split(/\r?\n/)[0].trim();
  } catch {
    return null;
  }
}

function main() {
  if (!existsSync(requirementsPath)) {
    fail(`не найден файл ${rel(requirementsPath)}`);
  }

  const requirementsText = readFileSync(requirementsPath, "utf8");
  const requirementsHash = createHash("sha256").update(requirementsText).digest("hex");

  // 1. Быстрый путь: окружение готово и requirements не менялись
  if (markerHash() === requirementsHash && venvIsAlive()) {
    log(`Python-окружение готово: ${rel(venvDir)} (${isWindows ? "Scripts" : "bin"}/python)`);
    return;
  }

  // 2. Создаём .venv, если его нет или он повреждён
  const needsCreate = !existsSync(venvPython) || !run(venvPython, ["-c", "import sys"], { capture: true }).ok;
  if (needsCreate) {
    if (existsSync(venvDir)) {
      log(`Папка ${rel(venvDir)} нерабочая — пересоздаю виртуальное окружение`);
      try {
        rmSync(venvDir, { recursive: true, force: true });
      } catch (error) {
        fail(`не удалось удалить старую папку ${rel(venvDir)}: ${error.message}. Удалите её вручную и повторите.`);
      }
    }
    const base = findBasePython();
    if (!base) {
      fail(
        `не найден Python ${MIN_PYTHON_TEXT}+. Установите Python ${MIN_PYTHON_TEXT}+ с python.org ` +
          "(отметьте «Add python.exe to PATH») и повторите запуск.",
      );
    }
    log(
      `Создаю виртуальное окружение ${rel(venvDir)} через «${base.command} ` +
        `${[...base.args, "-m", "venv", ".venv"].join(" ")}» (Python ${MIN_PYTHON_TEXT}+)`,
    );
    const created = run(base.command, [...base.args, "-m", "venv", ".venv"]);
    if (!created.ok || !existsSync(venvPython)) {
      fail(`не удалось создать .venv через «${base.command}». Проверьте установку Python ${MIN_PYTHON_TEXT}+ с модулем venv.`);
    }
  }

  // 3. Устанавливаем зависимости из engine/requirements.txt через pip из .venv
  log(`Устанавливаю зависимости из ${rel(requirementsPath)}…`);
  const installed = run(venvPython, [
    "-m",
    "pip",
    "install",
    "--disable-pip-version-check",
    "--no-input",
    "-r",
    requirementsPath,
  ]);
  if (!installed.ok) {
    fail(
      "не удалось установить зависимости (pandas, openpyxl, pytest). Проверьте доступ в интернет и повторите запуск.",
    );
  }

  // 4. Проверяем импорты и пишем маркер только после успеха
  if (!run(venvPython, ["-c", "import pandas, openpyxl, pytest"], { capture: true }).ok) {
    fail("пакеты установлены, но не импортируются. Удалите папку .venv и повторите запуск.");
  }
  writeFileSync(markerPath, `${requirementsHash}\n${new Date().toISOString()}\n`, "utf8");
  log(`Готово: ${rel(venvDir)} подготовлено, маркер ${rel(markerPath)} записан.`);
}

function isEntryPoint() {
  if (!process.argv[1]) return false;
  try {
    const self = realpathSync(fileURLToPath(import.meta.url));
    const entry = realpathSync(process.argv[1]);
    return process.platform === "win32" ? self.toLowerCase() === entry.toLowerCase() : self === entry;
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  main();
}
