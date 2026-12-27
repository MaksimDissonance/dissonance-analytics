"use client";

import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Calculator,
  CircleCheck,
  Download,
  FileSpreadsheet,
  LoaderCircle,
  RotateCcw,
  TriangleAlert,
  Upload,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { formatBytes, pluralRu } from "@/lib/format";

/** Лимит совпадает с серверной проверкой POST /api/import. */
const MAX_FILE_BYTES = 10 * 1024 * 1024;

interface ImportMeta {
  company: string;
  period: string;
  skuCount: number;
  qualityScore: number;
  source: string;
}

type ImportState =
  | { kind: "idle" }
  | { kind: "uploading" }
  | { kind: "success"; meta: ImportMeta | null }
  | { kind: "error"; message: string };

const DEFAULT_ERROR =
  "Не удалось обработать файл. Проверьте, что это файл по шаблону «Диссонанс Analytics», и попробуйте ещё раз.";

function extractError(payload: unknown): string | null {
  if (payload && typeof payload === "object" && "error" in payload) {
    const value = (payload as { error?: unknown }).error;
    if (typeof value === "string" && value.trim() !== "") return value.trim();
  }
  return null;
}

function extractMeta(payload: unknown): ImportMeta | null {
  if (!payload || typeof payload !== "object") return null;
  const candidate = payload as { ok?: unknown; meta?: unknown };
  if (candidate.ok !== true || !candidate.meta || typeof candidate.meta !== "object") return null;
  const meta = candidate.meta as Record<string, unknown>;
  if (
    typeof meta.company !== "string" ||
    typeof meta.period !== "string" ||
    typeof meta.skuCount !== "number" ||
    typeof meta.qualityScore !== "number"
  ) {
    return null;
  }
  return {
    company: meta.company,
    period: meta.period,
    skuCount: meta.skuCount,
    qualityScore: meta.qualityScore,
    source: typeof meta.source === "string" ? meta.source : "upload",
  };
}

function validateFile(file: File): string | null {
  if (!file.name.trim().toLowerCase().endsWith(".xlsx")) {
    return "Проверьте, что это файл по шаблону «Диссонанс Analytics»: нужен Excel .xlsx. Скачайте шаблон и сохраните выгрузку как книгу Excel (.xlsx).";
  }
  if (file.size <= 0) {
    return "Файл пустой (0 байт). Проверьте, что книга сохранена с данными, и попробуйте ещё раз.";
  }
  if (file.size > MAX_FILE_BYTES) {
    return `Файл весит ${formatBytes(file.size)} — это больше лимита 10 МБ. Уменьшите число строк или разделите выгрузку.`;
  }
  return null;
}

/**
 * Зона загрузки Excel: drag&drop и выбор файла, проверка до отправки,
 * состояния «считаем / готово / ошибка» и переход в обзор после успеха.
 */
export function ImportForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [state, setState] = useState<ImportState>({ kind: "idle" });

  const uploading = state.kind === "uploading";
  const succeeded = state.kind === "success";
  const busy = uploading || succeeded;

  function resetInput() {
    if (inputRef.current) inputRef.current.value = "";
  }

  function acceptFile(candidate: File) {
    const problem = validateFile(candidate);
    if (problem) {
      setFile(null);
      setState({ kind: "error", message: problem });
      return;
    }
    setFile(candidate);
    setState({ kind: "idle" });
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    if (chosen) acceptFile(chosen);
    // Сбрасываем value, чтобы можно было выбрать тот же файл ещё раз.
    resetInput();
  }

  function removeFile() {
    if (busy) return;
    setFile(null);
    setState({ kind: "idle" });
    resetInput();
  }

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (busy) return;
    dragDepth.current += 1;
    setDragging(true);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.dataTransfer.dropEffect = busy ? "none" : "copy";
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (busy) return;
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) acceptFile(dropped);
  }

  async function upload() {
    if (!file || busy) return;
    setState({ kind: "uploading" });

    const body = new FormData();
    body.append("file", file, file.name);

    try {
      const response = await fetch("/api/import", { method: "POST", body });
      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        if (response.status === 404) {
          setState({
            kind: "error",
            message:
              "Загрузка пока недоступна: сервер не нашёл маршрут /api/import. Перезапустите приложение и попробуйте ещё раз.",
          });
          return;
        }
        setState({
          kind: "error",
          message:
            extractError(payload) ?? `${DEFAULT_ERROR} (код ответа ${response.status})`,
        });
        return;
      }

      setState({ kind: "success", meta: extractMeta(payload) });
      // Короткая пауза, чтобы сообщение об успехе успело прочитаться и озвучиться.
      await new Promise((resolve) => setTimeout(resolve, 500));
      router.push("/app");
      router.refresh();
    } catch {
      setState({
        kind: "error",
        message:
          "Не удалось связаться с сервером. Проверьте, что приложение запущено, и повторите попытку.",
      });
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void upload();
  }

  const dropActive = dragging && !busy;

  return (
    <form
      id="upload"
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="import-form-title"
      className="card min-w-0 scroll-mt-24 p-5 sm:p-6 lg:p-7"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <p className="eyebrow">Файл с данными</p>
          <h2
            id="import-form-title"
            className="mt-2 text-[1.5rem] leading-tight text-ink sm:text-[1.7rem]"
          >
            Загрузите файл
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Excel (.xlsx) по шаблону «Диссонанс Analytics», до 10 МБ. Расчёт займёт несколько секунд и заменит
            текущий расчёт.
          </p>
        </div>
        <a href="/template-dissonance.xlsx" download className="btn btn-soft btn-sm shrink-0 max-sm:self-start">
          <Download size={15} aria-hidden="true" />
          Скачать шаблон Excel
        </a>
      </div>

      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "mt-5 rounded-[20px] border-2 border-dashed px-4 py-6 text-center transition-colors sm:px-6 sm:py-8",
          dropActive ? "border-accent bg-accent-soft" : "border-border bg-surface-2/50",
          busy && "opacity-70",
        )}
      >
        <input
          ref={inputRef}
          id="import-file"
          name="file"
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="peer sr-only"
          onChange={handleInputChange}
          disabled={busy}
          aria-describedby="import-file-hint"
        />
        <label
          htmlFor="import-file"
          className={cn(
            "mx-auto flex max-w-md cursor-pointer flex-col items-center gap-2 rounded-2xl px-2 py-1",
            "peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-4 peer-focus-visible:outline-accent",
            busy && "cursor-not-allowed",
          )}
        >
          <span
            className={cn(
              "inline-flex h-14 w-14 items-center justify-center rounded-full transition-colors",
              dropActive ? "bg-accent text-white" : "bg-accent-soft text-accent-soft-ink",
            )}
            aria-hidden="true"
          >
            <Upload size={24} />
          </span>
          <span className="mt-1 text-base font-extrabold leading-snug text-ink">
            {dropActive ? "Отпустите файл здесь" : "Перетащите файл сюда"}
          </span>
          <span className="text-sm leading-relaxed text-muted">
            или{" "}
            <span className="font-bold text-accent underline decoration-accent/40 underline-offset-2">
              выберите на компьютере
            </span>
          </span>
          <span id="import-file-hint" className="mt-1 text-xs font-semibold text-muted">
            Только Excel .xlsx · до 10 МБ
          </span>
        </label>
      </div>

      {file && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface px-3.5 py-3 sm:flex-nowrap">
          <span
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-accent-soft text-accent-soft-ink"
            aria-hidden="true"
          >
            <FileSpreadsheet size={20} />
          </span>
          <div className="min-w-0 flex-1 basis-[55%]">
            <p className="truncate text-sm font-extrabold text-ink" title={file.name}>
              {file.name}
            </p>
            <p className="text-xs font-semibold text-muted num">
              {formatBytes(file.size)} · Excel .xlsx
            </p>
          </div>
          <button
            type="button"
            onClick={removeFile}
            disabled={busy}
            className="btn btn-ghost shrink-0 px-3 text-sm"
            aria-label={`Убрать файл ${file.name}`}
          >
            <X size={16} aria-hidden="true" />
            Убрать
          </button>
        </div>
      )}

      <div aria-live="polite" className="mt-4">
        {uploading && (
          <div className="flex items-center gap-3 rounded-2xl border border-accent/25 bg-accent-soft px-4 py-3.5">
            <span
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-accent"
              aria-hidden="true"
            >
              <LoaderCircle size={20} className="animate-spin" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-ink">Считаем прибыльность…</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Раскладываем выручку на закупку, логистику, склад и сборку. Обычно это занимает
                несколько секунд.
              </p>
            </div>
          </div>
        )}

        {succeeded && (
          <div
            role="status"
            className="flex items-center gap-3 rounded-2xl border border-success/25 bg-success-bg px-4 py-3.5"
          >
            <span
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-success-ink"
              aria-hidden="true"
            >
              <CircleCheck size={20} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-ink">Расчёт готов. Открываем обзор…</p>
              {state.kind === "success" && state.meta && (
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  {state.meta.company} · {state.meta.period} · {state.meta.skuCount}{" "}
                  {pluralRu(state.meta.skuCount, "товар", "товара", "товаров")}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {state.kind === "error" && (
        <div role="alert" className="mt-4 rounded-2xl border border-danger/25 bg-danger-bg px-4 py-4">
          <div className="flex items-start gap-3">
            <span
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-danger"
              aria-hidden="true"
            >
              <TriangleAlert size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold text-danger">Не получилось загрузить файл</p>
              <p className="mt-1.5 break-words text-sm leading-relaxed text-ink">
                {state.message}
              </p>
              <p className="mt-2.5 text-xs leading-relaxed text-muted">
                Проверьте, что файл сделан по шаблону «Диссонанс Analytics»: на месте листы
                «Параметры», «Продажи» и «Расходы», колонки не переименованы, а в числовых ячейках
                нет пустых значений, текста и отрицательных сумм.
              </p>
              {file && (
                <button
                  type="button"
                  onClick={() => void upload()}
                  disabled={busy}
                  className="btn btn-outline btn-sm mt-3"
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Повторить
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
        <p className="text-xs leading-relaxed text-muted sm:max-w-[320px]">
          Новый расчёт заменит текущий. Если в файле ошибка, активный расчёт останется прежним.
        </p>
        <button
          type="submit"
          disabled={!file || busy}
          aria-busy={uploading}
          className="btn btn-primary btn-lg w-full shrink-0 sm:w-auto"
        >
          {uploading ? (
            <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />
          ) : succeeded ? (
            <CircleCheck size={18} aria-hidden="true" />
          ) : (
            <Calculator size={18} aria-hidden="true" />
          )}
          {uploading ? "Считаем…" : succeeded ? "Расчёт готов" : "Запустить расчёт"}
        </button>
      </div>
    </form>
  );
}
