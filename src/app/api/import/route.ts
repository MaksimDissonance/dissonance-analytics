import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  INVALID_ENGINE_OUTPUT_ERROR,
  errorMessage,
  makeTempDir,
  parseAuditOutput,
  runEngine,
  writeCurrentAuditAtomic,
} from "@/lib/python";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Запас на границы multipart-формы, чтобы отсечь огромные запросы до разбора. */
const MULTIPART_OVERHEAD_BYTES = 1024 * 1024;

const SIZE_LIMIT_ERROR =
  "Файл больше 10 МБ. «Диссонанс Analytics» принимает выгрузки .xlsx до 10 МБ — уменьшите число строк или разделите файл.";

function jsonError(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

/** Проверка, что formData вернула именно файл (без хрупкого instanceof между realm). */
function isUploadedFile(value: FormDataEntryValue | null): value is File {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as File;
  return (
    typeof candidate.name === "string" &&
    typeof candidate.size === "number" &&
    typeof candidate.arrayBuffer === "function"
  );
}

function isXlsxName(name: string): boolean {
  return name.trim().toLowerCase().endsWith(".xlsx");
}

/**
 * POST /api/import — multipart с полем `file`:
 * проверка .xlsx и размера → временная папка → `engine.cli calculate` →
 * проверка JSON → атомарная замена `data/audit-current.json`.
 * Исходный файл и временные результаты удаляются в `finally`.
 * При ошибке текущий аудит не меняется.
 */
export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return jsonError(
      "Файл не передан. Прикрепите выгрузку в формате .xlsx в поле «file» и повторите попытку.",
      400,
    );
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_FILE_BYTES + MULTIPART_OVERHEAD_BYTES) {
    return jsonError(SIZE_LIMIT_ERROR, 413);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError(
      "Не удалось прочитать файл из запроса. Выберите файл .xlsx ещё раз и повторите загрузку.",
      400,
    );
  }

  const file = form.get("file");
  if (!isUploadedFile(file)) {
    return jsonError(
      "Файл не выбран. Прикрепите выгрузку в формате .xlsx в поле «file» и повторите попытку.",
      400,
    );
  }

  if (!isXlsxName(file.name)) {
    return jsonError(
      "Поддерживается только формат Excel .xlsx. Скачайте шаблон «Диссонанс Analytics» и сохраните выгрузку как книгу Excel (.xlsx).",
      400,
    );
  }

  if (file.size <= 0) {
    return jsonError("Файл пустой (0 байт). Сохраните книгу Excel с данными и попробуйте ещё раз.", 400);
  }

  if (file.size > MAX_FILE_BYTES) {
    return jsonError(SIZE_LIMIT_ERROR, 413);
  }

  let tmpDir: string | null = null;

  try {
    let bytes: Buffer;
    try {
      bytes = Buffer.from(await file.arrayBuffer());
    } catch {
      return jsonError(
        "Не удалось прочитать файл из запроса. Выберите файл .xlsx ещё раз и повторите загрузку.",
        400,
      );
    }

    if (bytes.byteLength === 0) {
      return jsonError(
        "Файл пустой (0 байт). Сохраните книгу Excel с данными и попробуйте ещё раз.",
        400,
      );
    }
    if (bytes.byteLength > MAX_FILE_BYTES) {
      return jsonError(SIZE_LIMIT_ERROR, 413);
    }

    tmpDir = await makeTempDir("dissonance-import-");
    const inputPath = path.join(tmpDir, "input.xlsx");
    const outPath = path.join(tmpDir, "audit.json");
    await writeFile(inputPath, bytes);

    const result = await runEngine(["calculate", "--in", inputPath, "--out", outPath]);
    if (!result.ok) {
      // Ошибки валидации движка (кривой файл) — 400; сбой запуска или таймаут — 500.
      return jsonError(result.error, result.kind === "engine" ? 400 : 500);
    }

    let raw: string;
    try {
      raw = await readFile(outPath, "utf8");
    } catch {
      return jsonError(INVALID_ENGINE_OUTPUT_ERROR, 500);
    }

    const audit = parseAuditOutput(raw);
    if (!audit) {
      return jsonError(INVALID_ENGINE_OUTPUT_ERROR, 500);
    }

    try {
      await writeCurrentAuditAtomic(raw);
    } catch (error) {
      console.error(`[api/import] не удалось сохранить аудит: ${errorMessage(error)}`);
      return jsonError(
        "Не удалось сохранить расчёт в data/audit-current.json. Проверьте права на папку data и попробуйте ещё раз.",
        500,
      );
    }

    return NextResponse.json({
      ok: true,
      meta: {
        company: audit.meta.company,
        period: audit.meta.period,
        skuCount: audit.meta.skuCount,
        qualityScore: audit.quality.score,
        source: audit.meta.source,
      },
    });
  } catch (error) {
    console.error(`[api/import] непредвиденная ошибка: ${errorMessage(error)}`);
    return jsonError(
      "Не удалось обработать файл на сервере. Попробуйте ещё раз или верните демо-набор.",
      500,
    );
  } finally {
    if (tmpDir) {
      await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}
