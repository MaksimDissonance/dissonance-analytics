"""CLI Python-ядра «Диссонанс Analytics».

Команды (запуск из корня проекта):
    python -m engine.cli demo --out PATH
    python -m engine.cli template --out PATH
    python -m engine.cli calculate --in XLSX --out PATH

При ошибке в stderr печатается JSON ``{"error": "..."}`` и код возврата ненулевой.
Выходные файлы пишутся атомарно (временный файл + os.replace).
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import traceback

from .calc import calculate_audit
from .excel_io import read_workbook, write_template
from .io_utils import atomic_write_json
from .models import MargaError


def _reconfigure_streams() -> None:
    """UTF-8 для stdout/stderr, чтобы русские сообщения и «₽» не ломались на Windows."""
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
        except (AttributeError, ValueError, OSError):
            pass


def _emit_error(message: str) -> None:
    payload = json.dumps({"error": message}, ensure_ascii=False)
    sys.stderr.write(payload + "\n")
    sys.stderr.flush()


class _JsonArgumentParser(argparse.ArgumentParser):
    """ArgumentParser, который и ошибки аргументов печатает JSON-ом в stderr."""

    def error(self, message: str) -> None:  # type: ignore[override]
        _emit_error(f"Неверные аргументы командной строки: {message}")
        self.exit(2)


def _build_parser() -> argparse.ArgumentParser:
    parser = _JsonArgumentParser(
        prog="python -m engine.cli",
        description="«Диссонанс Analytics»: расчёт прибыльности товаров, демо-разбор и Excel-шаблон.",
    )
    sub = parser.add_subparsers(dest="command", required=True, parser_class=_JsonArgumentParser)

    p_demo = sub.add_parser("demo", help="сформировать демо-разбор (JSON)")
    p_demo.add_argument("--out", required=True, metavar="PATH", help="путь к выходному JSON")

    p_template = sub.add_parser("template", help="создать Excel-шаблон для загрузки")
    p_template.add_argument("--out", required=True, metavar="PATH", help="путь к выходному .xlsx")

    p_calc = sub.add_parser("calculate", help="рассчитать прибыльность товаров из Excel-книги")
    p_calc.add_argument("--in", dest="in_path", required=True, metavar="XLSX", help="путь к входной книге .xlsx")
    p_calc.add_argument("--out", required=True, metavar="PATH", help="путь к выходному JSON")

    return parser


def _run(args: argparse.Namespace) -> None:
    if args.command == "demo":
        from .demo import build_demo_audit

        audit = build_demo_audit()
        atomic_write_json(args.out, audit)
    elif args.command == "template":
        write_template(args.out)
    elif args.command == "calculate":
        data = read_workbook(args.in_path)
        audit = calculate_audit(data)
        atomic_write_json(args.out, audit)
    else:  # pragma: no cover — argparse не пропустит неизвестную команду
        raise MargaError(f"Неизвестная команда: {args.command}")


def main(argv: list[str] | None = None) -> int:
    _reconfigure_streams()
    parser = _build_parser()
    args = parser.parse_args(argv)
    try:
        _run(args)
    except MargaError as exc:
        _emit_error(str(exc))
        return 1
    except Exception as exc:  # noqa: BLE001 — непредвиденная ошибка тоже понятным JSON-ом
        _emit_error(f"Внутренняя ошибка ядра: {exc}")
        if os.environ.get("MARGA_DEBUG"):
            traceback.print_exc()
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
