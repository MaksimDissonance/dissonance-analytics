import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function source(...parts: string[]): string {
  return readFileSync(path.join(process.cwd(), ...parts), "utf8");
}

describe("plain-language copy for data, report and import", () => {
  it("explains data sources without old jargon headings", () => {
    const page = source("src", "app", "app", "data", "page.tsx");

    for (const phrase of [
      "Откуда взялись",
      "Каждое число можно проверить: вот что мы учли и какие данные стоит уточнить.",
      "Полнота данных",
      "Оценка показателей",
      "Как распределяются расходы",
      "Группа расходов и как распределяем",
      "По какому показателю",
      "Отнесено на товары",
      "Что приняли в расчёте",
      "Что проверили",
      "Точные термины для финансиста",
      "Склад: площадь и дни хранения",
      "Сборка: минуты и зарплаты",
      "Что не относим на товары",
      "Сбросит активный расчёт к демо-набору",
    ]) {
      expect(page, phrase).toContain(phrase);
    }

    expect(page).not.toMatch(/аудит/i);
    expect(page).not.toMatch(/Качество данных|Пулы и драйверы|Распределено пулов|Допущения/);
  });

  it("titles the printed report and its sections in plain language", () => {
    const report = source("src", "components", "report", "ReportDocument.tsx");

    for (const phrase of [
      "Отчёт о прибыльности товаров",
      "От выручки к прибыли",
      "Топ-12 товаров, которые съедают прибыль",
      "Топ-10 товаров по прибыли",
      "Что будет, если…",
      "Полнота данных",
      "Как считаем",
      "Приложение: все товары",
      "Прибыль после склада",
      "Прибыль после переменных расходов",
      "Прибыль после закупки",
      "Прибыльность",
      "Что приняли в расчёте",
    ]) {
      expect(report, phrase).toContain(phrase);
    }

    expect(report).not.toMatch(/\bSKU\b/);
    expect(report).not.toMatch(
      /аудит|Вклад|Звезда|Донор|Балласт|Мост прибыли|Качество данных|Методика/i,
    );
  });

  it("uses plain metadata and empty state on the report page", () => {
    const page = source("src", "app", "app", "report", "page.tsx");
    expect(page).toContain("Отчёт о прибыльности товаров");
    expect(page).toContain("Отчёт собирается из активного расчёта");
    expect(page).not.toMatch(/аудит|SKU/i);
  });

  it("asks to upload data and start a calculation on the import screen", () => {
    const page = source("src", "app", "app", "import", "page.tsx");
    const form = source("src", "components", "import", "ImportForm.tsx");

    for (const phrase of [
      "Три шага до расчёта",
      "Один товар — одна строка",
      "показатели, по которым",
      "Открыть демо-расчёт",
      "Готовим демо-расчёт…",
      "Пока нет активного расчёта",
      "36 товаров оптовой компании",
      "сохраним текущий расчёт",
    ]) {
      expect(page, phrase).toContain(phrase);
    }
    for (const phrase of [
      "Запустить расчёт",
      "Расчёт готов. Открываем обзор…",
      "Расчёт готов",
      "Excel (.xlsx) по шаблону «Диссонанс Analytics»",
      "Проверьте, что это файл по шаблону «Диссонанс Analytics»",
      "Проверьте, что файл сделан по шаблону",
      "Если в файле ошибка, активный расчёт останется прежним",
    ]) {
      expect(form, phrase).toContain(phrase);
    }

    for (const [name, text] of [
      ["import page", page],
      ["import form", form],
    ] as const) {
      expect(text, name).not.toMatch(/\bSKU\b/);
      expect(text, name).not.toMatch(/аудит|драйвер/i);
    }
  });

  it("returns plain user-facing errors from the API and engine helper", () => {
    const demo = source("src", "app", "api", "demo", "route.ts");
    const upload = source("src", "app", "api", "import", "route.ts");
    const python = source("src", "lib", "python.ts");

    expect(demo).toContain("Не удалось сохранить расчёт в data/audit-current.json");
    expect(demo).toContain("Не удалось подготовить демо-расчёт");
    expect(upload).toContain("Не удалось сохранить расчёт в data/audit-current.json");
    expect(python).toContain("Расчёт вернул данные неожиданного формата");

    for (const text of [demo, upload, python]) {
      expect(text).not.toContain("Не удалось сохранить аудит");
      expect(text).not.toContain("Не удалось подготовить демо-аудит");
      expect(text).not.toContain("Движок вернул аудит");
    }
  });

  it("keeps the README free of old client-facing jargon", () => {
    const readme = source("README.md");
    expect(readme).not.toMatch(/\bSKU\b/);
    expect(readme).not.toMatch(/аудит|драйвер|пул/i);
    expect(readme).toContain("Запустить расчёт");
    expect(readme).toContain("Открыть демо-расчёт");
    expect(readme).toContain("Лидер по прибыли");
  });
});
