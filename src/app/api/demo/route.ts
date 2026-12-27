import { readFile, rm } from "node:fs/promises";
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

function jsonError(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

/**
 * POST /api/demo — пересобирает демо-аудит Python-движком во временной папке
 * и атомарно заменяет `data/audit-current.json`. Тело запроса не используется.
 */
export async function POST() {
  let tmpDir: string | null = null;

  try {
    tmpDir = await makeTempDir("dissonance-demo-");
    const outPath = path.join(tmpDir, "audit.json");

    const result = await runEngine(["demo", "--out", outPath]);
    if (!result.ok) {
      return jsonError(result.error, 500);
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
      console.error(`[api/demo] не удалось сохранить аудит: ${errorMessage(error)}`);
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
    console.error(`[api/demo] непредвиденная ошибка: ${errorMessage(error)}`);
    return jsonError("Не удалось подготовить демо-расчёт. Попробуйте ещё раз.", 500);
  } finally {
    if (tmpDir) {
      await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}
