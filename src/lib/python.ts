import "server-only";

import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { AuditData } from "./audit-types";
import { validateAuditShape } from "./audit-validate";

/** Корень проекта: Next.js запускается из папки с package.json. */
export const PROJECT_ROOT = process.cwd();

/** Папка активного аудита и единственный файл, который читает интерфейс. */
export const AUDIT_DATA_DIR = path.join(PROJECT_ROOT, "data");
export const CURRENT_AUDIT_PATH = path.join(AUDIT_DATA_DIR, "audit-current.json");

/** Понятная подсказка, если Python-движок не удалось запустить. */
export const PYTHON_SETUP_HINT =
  "Не удалось запустить Python-движок. Выполните npm run setup и попробуйте ещё раз.";

/** Ошибка формата выходного JSON — общая для /api/demo и /api/import. */
export const INVALID_ENGINE_OUTPUT_ERROR =
  "Расчёт вернул данные неожиданного формата. Выполните npm run setup и попробуйте ещё раз.";

export const DEFAULT_ENGINE_TIMEOUT_MS = 60_000;

const MAX_CAPTURE_CHARS = 256_000;
const MAX_STDERR_TAIL_CHARS = 900;
const RENAME_ATTEMPTS = 4;

export type EngineFailureKind = "spawn" | "timeout" | "engine";

export type EngineResult =
  | { ok: true; stdout: string }
  | { ok: false; error: string; kind: EngineFailureKind };

function cleanString(value: string | undefined | null): string {
  return typeof value === "string" ? value.trim() : "";
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Python для запуска движка:
 * 1) `DISSONANCE_PYTHON`, если задан и указывает на существующий файл;
 * 2) `.venv` проекта (Windows — `Scripts/python.exe`, POSIX — `bin/python`);
 * 3) системный `python` из PATH — если пакетов нет, движок вернёт понятную ошибку.
 */
export function resolvePython(): string {
  const override =
    cleanString(process.env.DISSONANCE_PYTHON) || cleanString(process.env.MARGA_PYTHON);
  if (override && existsSync(override)) return override;

  const venvPython =
    process.platform === "win32"
      ? path.join(PROJECT_ROOT, ".venv", "Scripts", "python.exe")
      : path.join(PROJECT_ROOT, ".venv", "bin", "python");
  if (existsSync(venvPython)) return venvPython;

  return "python";
}

/** Достаёт `{"error": "..."}` из stderr CLI (последняя подходящая JSON-строка). */
export function extractEngineError(stderr: string): string | null {
  const lines = stderr
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");

  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index];
    if (!line.startsWith("{")) continue;
    try {
      const parsed: unknown = JSON.parse(line);
      if (parsed && typeof parsed === "object" && "error" in parsed) {
        const message = (parsed as { error?: unknown }).error;
        if (typeof message === "string" && message.trim() !== "") return message.trim();
      }
    } catch {
      // не JSON — пробуем следующую строку
    }
  }
  return null;
}

function fallbackEngineError(
  stderr: string,
  code: number | null,
  signal: NodeJS.Signals | null,
): string {
  const tail = stderr
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .slice(-3)
    .join(" ")
    .slice(0, MAX_STDERR_TAIL_CHARS);
  const exit = code ?? signal ?? "?";
  if (tail) return `Python-движок завершился с ошибкой (код ${exit}): ${tail}`;
  return `${PYTHON_SETUP_HINT} (код выхода ${exit})`;
}

/**
 * Запускает `python -m engine.cli <args>` из корня проекта с UTF-8 и таймаутом.
 * Ошибки движка возвращаются как `{ ok: false, error, kind }` и не бросают исключений.
 */
export function runEngine(
  args: string[],
  opts: { timeoutMs?: number } = {},
): Promise<EngineResult> {
  const timeoutMs =
    typeof opts.timeoutMs === "number" && Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0
      ? opts.timeoutMs
      : DEFAULT_ENGINE_TIMEOUT_MS;
  const python = resolvePython();

  return new Promise<EngineResult>((resolve) => {
    let settled = false;
    let timedOut = false;
    let stdout = "";
    let stderr = "";
    const timers: Array<ReturnType<typeof setTimeout>> = [];

    const finish = (result: EngineResult) => {
      if (settled) return;
      settled = true;
      for (const pending of timers) clearTimeout(pending);
      resolve(result);
    };

    const timeoutMessage = `Расчёт занял больше ${Math.max(1, Math.round(timeoutMs / 1000))} с и был остановлен. Попробуйте файл меньшего размера или повторите попытку.`;

    let child: ReturnType<typeof spawn>;
    try {
      // Turbopack не должен трассировать весь проект из-за динамического пути к Python.
      child = spawn(/* turbopackIgnore: true */ python, ["-m", "engine.cli", ...args], {
        cwd: PROJECT_ROOT,
        env: {
          ...process.env,
          PYTHONIOENCODING: "utf-8",
          PYTHONUTF8: "1",
        },
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch {
      resolve({ ok: false, kind: "spawn", error: PYTHON_SETUP_HINT });
      return;
    }

    timers.push(
      setTimeout(() => {
        timedOut = true;
        child.kill();
        // Если процесс не завершился после kill, не держим запрос дольше.
        const hardStop = setTimeout(() => {
          finish({ ok: false, kind: "timeout", error: timeoutMessage });
        }, 1_500);
        hardStop.unref?.();
        timers.push(hardStop);
      }, timeoutMs),
    );

    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");

    child.stdout?.on("data", (chunk: string) => {
      if (stdout.length < MAX_CAPTURE_CHARS) {
        stdout += chunk.slice(0, MAX_CAPTURE_CHARS - stdout.length);
      }
    });
    child.stderr?.on("data", (chunk: string) => {
      if (stderr.length < MAX_CAPTURE_CHARS) {
        stderr += chunk.slice(0, MAX_CAPTURE_CHARS - stderr.length);
      }
    });

    child.on("error", () => {
      // ENOENT, EACCES и прочие сбои запуска интерпретатора.
      finish({ ok: false, kind: "spawn", error: PYTHON_SETUP_HINT });
    });

    child.on("close", (code, signal) => {
      if (timedOut) {
        finish({ ok: false, kind: "timeout", error: timeoutMessage });
        return;
      }
      if (code === 0) {
        finish({ ok: true, stdout });
        return;
      }
      const engineError = extractEngineError(stderr);
      finish({
        ok: false,
        kind: "engine",
        error: engineError ?? fallbackEngineError(stderr, code, signal),
      });
    });
  });
}

/** Разбирает и проверяет JSON, который записал движок. `null` — файл не годится. */
export function parseAuditOutput(raw: string): AuditData | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return validateAuditShape(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Временная папка в os.tmpdir() для входного Excel или выходного JSON. */
export async function makeTempDir(prefix: string): Promise<string> {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Атомарно заменяет `data/audit-current.json` готовым JSON движка:
 * пишет временный файл в `data/` и переименовывает его поверх текущего.
 * При любой ошибке временный файл удаляется, а прежний аудит остаётся нетронутым.
 */
export async function writeCurrentAuditAtomic(jsonText: string): Promise<void> {
  await mkdir(AUDIT_DATA_DIR, { recursive: true });
  const tempPath = path.join(
    AUDIT_DATA_DIR,
    `.audit-current.${process.pid}.${randomBytes(6).toString("hex")}.tmp`,
  );

  try {
    await writeFile(tempPath, jsonText, "utf8");

    let lastError: unknown = null;
    for (let attempt = 0; attempt < RENAME_ATTEMPTS; attempt += 1) {
      try {
        await rename(tempPath, CURRENT_AUDIT_PATH);
        lastError = null;
        break;
      } catch (error) {
        lastError = error;
        const code = (error as NodeJS.ErrnoException).code;
        // Windows: антивирус или индексатор могут кратко удерживать файл — пробуем ещё раз.
        if (code !== "EPERM" && code !== "EBUSY" && code !== "EACCES" && code !== "EEXIST") {
          throw error;
        }
        await sleep(40 * (attempt + 1));
      }
    }
    if (lastError) throw lastError;
  } finally {
    await rm(tempPath, { force: true }).catch(() => {});
  }
}
