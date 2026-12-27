#!/usr/bin/env node
/**
 * Идемпотентная подготовка Python-окружения «Маржи».
 *
 * Что делает:
 *   1. Если в корне проекта нет рабочего .venv — создаёт его через `python -m venv .venv`.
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
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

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

if (!existsSync(requirementsPath)) {
  fail(`не найден файл ${rel(requirementsPath)}`);
}

const requirementsText = readFileSync(requirementsPath, "utf8");
const requirementsHash = createHash("sha256").update(requirementsText).digest("hex");
const importsCheck = "import pandas, openpyxl, pytest";

function venvIsAlive() {
  if (!existsSync(venvPython)) return false;
  return run(venvPython, ["-c", importsCheck], { capture: true }).ok;
}

function markerMatches() {
  if (!existsSync(markerPath)) return false;
  try {
    return readFileSync(markerPath, "utf8").split(/\r?\n/)[0].trim() === requirementsHash;
  } catch {
    return false;
  }
}

function findBasePython() {
  const candidates = [];
  if (process.env.PYTHON) candidates.push({ command: process.env.PYTHON, args: [] });
  candidates.push({ command: "python", args: [] });
  if (!isWindows) candidates.push({ command: "python3", args: [] });
  if (isWindows) candidates.push({ command: "py", args: ["-3"] });

  for (const candidate of candidates) {
    const probe = run(candidate.command, [...candidate.args, "-c", "import sys; print(sys.version)"], { capture: true });
    if (probe.ok) return candidate;
  }
  return null;
}

// 1. Быстрый путь: окружение готово и requirements не менялись
if (markerMatches() && venvIsAlive()) {
  log(`Python-окружение готово: ${rel(venvDir)} (${isWindows ? "Scripts" : "bin"}/python)`);
  process.exit(0);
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
      "не найден Python 3.11+. Установите Python с python.org (отметьте «Add python.exe to PATH») и повторите запуск.",
    );
  }
  log(`Создаю виртуальное окружение ${rel(venvDir)} через «${base.command} ${[...base.args, "-m", "venv", ".venv"].join(" ")}»`);
  const created = run(base.command, [...base.args, "-m", "venv", ".venv"]);
  if (!created.ok || !existsSync(venvPython)) {
    fail("не удалось создать .venv. Проверьте, что установлен Python 3.11+ с модулем venv.");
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
if (!run(venvPython, ["-c", importsCheck], { capture: true }).ok) {
  fail("пакеты установлены, но не импортируются. Удалите папку .venv и повторите запуск.");
}
writeFileSync(markerPath, `${requirementsHash}\n${new Date().toISOString()}\n`, "utf8");
log(`Готово: ${rel(venvDir)} подготовлено, маркер ${rel(markerPath)} записан.`);
