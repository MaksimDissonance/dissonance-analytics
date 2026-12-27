"""Атомарная запись файлов: временный файл рядом с целевым + os.replace."""

from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path
from typing import Any

from .models import MargaError


def atomic_write_bytes(path: str | os.PathLike[str], data: bytes) -> None:
    """Записать ``data`` в ``path`` атомарно.

    При любой ошибке целевой файл остаётся нетронутым, а временный удаляется.
    """
    raw_target = os.fspath(path)
    if not str(raw_target).strip():
        raise MargaError("Не указан путь для сохранения файла.")
    target = Path(raw_target)
    if target.exists() and target.is_dir():
        raise MargaError(f"Не удалось записать файл: путь «{target}» указывает на папку.")

    parent = target.parent if str(target.parent) else Path(".")
    try:
        parent.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        raise MargaError(f"Не удалось создать папку «{parent}» для файла «{target}»: {exc}") from exc

    tmp_name: str | None = None
    try:
        fd, tmp_name = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=str(parent))
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_name, target)
        tmp_name = None
    except OSError as exc:
        raise MargaError(f"Не удалось записать файл «{target}»: {exc}") from exc
    finally:
        if tmp_name is not None:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass


def atomic_write_json(path: str | os.PathLike[str], payload: Any) -> None:
    """Сериализовать ``payload`` в UTF-8 JSON (без NaN) и записать атомарно."""
    try:
        text = json.dumps(payload, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    except (TypeError, ValueError) as exc:
        raise MargaError(f"Не удалось сериализовать результат в JSON: {exc}") from exc
    atomic_write_bytes(path, text.encode("utf-8"))
