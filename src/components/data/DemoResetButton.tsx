"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, LoaderCircle, RotateCcw, TriangleAlert } from "lucide-react";

type ResetState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "success" }
  | { kind: "error"; message: string };

export interface DemoResetButtonProps {
  /** Текст кнопки в покое. */
  label?: string;
  /** Текст кнопки во время запроса. */
  loadingLabel?: string;
  /** Куда перейти после успеха (например, «/app» со страницы загрузки). */
  redirectTo?: string;
  /** Классы кнопки: заменяют оформление по умолчанию. */
  buttonClassName?: string;
}

function extractError(payload: unknown): string | null {
  if (payload && typeof payload === "object" && "error" in payload) {
    const value = (payload as { error?: unknown }).error;
    if (typeof value === "string" && value.trim() !== "") return value.trim();
  }
  return null;
}

/**
 * Возвращает демо-набор: POST /api/demo → router.refresh() (и переход, если задан redirectTo).
 * Если маршрут недоступен (404) или вернул ошибку, показываем понятное сообщение.
 */
export function DemoResetButton({
  label = "Вернуть демо-набор",
  loadingLabel = "Возвращаем демо-набор…",
  redirectTo,
  buttonClassName = "btn btn-outline max-sm:w-full",
}: DemoResetButtonProps = {}) {
  const router = useRouter();
  const [state, setState] = useState<ResetState>({ kind: "idle" });

  async function handleReset() {
    if (state.kind === "loading") return;
    setState({ kind: "loading" });
    try {
      const response = await fetch("/api/demo", { method: "POST" });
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
              "Сброс демо-набора недоступен: сервер не нашёл маршрут /api/demo. Перезапустите приложение и попробуйте ещё раз.",
          });
          return;
        }
        setState({
          kind: "error",
          message:
            extractError(payload) ??
            `Не удалось вернуть демо-набор (код ответа ${response.status}). Попробуйте ещё раз.`,
        });
        return;
      }

      setState({ kind: "success" });
      if (redirectTo) {
        router.push(redirectTo);
      }
      router.refresh();
    } catch {
      setState({
        kind: "error",
        message:
          "Не удалось связаться с сервером. Проверьте, что приложение запущено, и попробуйте ещё раз.",
      });
    }
  }

  const loading = state.kind === "loading";

  return (
    <div className="flex min-w-0 shrink-0 flex-col items-start gap-2 max-sm:w-full">
      <button
        type="button"
        onClick={handleReset}
        disabled={loading}
        aria-busy={loading}
        className={buttonClassName}
      >
        {loading ? (
          <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
        ) : (
          <RotateCcw size={16} aria-hidden="true" />
        )}
        {loading ? loadingLabel : label}
      </button>

      <div aria-live="polite" className="w-full">
        {state.kind === "success" && (
          <p className="flex items-start gap-1.5 text-xs font-semibold leading-relaxed text-success-ink">
            <CheckCircle2 size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            {redirectTo
              ? "Демо-набор восстановлен — открываем обзор…"
              : "Демо-набор восстановлен — данные на странице обновляются."}
          </p>
        )}
        {state.kind === "error" && (
          <p
            role="alert"
            className="flex items-start gap-1.5 text-xs font-semibold leading-relaxed text-danger"
          >
            <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            {state.message}
          </p>
        )}
      </div>
    </div>
  );
}
