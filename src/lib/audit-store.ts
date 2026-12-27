import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { AuditData } from "./audit-types";
import { isAuditData } from "./audit-validate";

/** Путь к единственному активному аудиту. Читается только на сервере. */
export function getAuditFilePath(): string {
  return path.join(process.cwd(), "data", "audit-current.json");
}

/**
 * Читает активный аудит с диска. Возвращает null, если файла нет,
 * он не читается, не является JSON или не похож на аудит — страницы не должны падать.
 */
export async function readCurrentAudit(): Promise<AuditData | null> {
  try {
    const raw = await readFile(getAuditFilePath(), "utf8");
    const parsed: unknown = JSON.parse(raw);
    return isAuditData(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
