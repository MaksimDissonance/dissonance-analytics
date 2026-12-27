"""Регрессионные тесты scripts/setup-python.mjs: поиск Python только версии 3.11+."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
NODE = shutil.which("node")

pytestmark = pytest.mark.skipif(NODE is None, reason="Node.js не установлен — тесты setup-python.mjs пропущены")


def run_node_module(code: str, env: dict[str, str] | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(
        [NODE, "--input-type=module", "-e", code],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        timeout=60,
    )


def test_candidate_probe_checks_python_version_and_skips_old_interpreter():
    code = """
import { candidateList, findBasePython, VERSION_PROBE } from './scripts/setup-python.mjs';
const calls = [];
const candidates = [
  { command: 'python', args: [] },
  { command: 'python3', args: [] },
  { command: 'py', args: ['-3'] },
];
// Имитируем: первый кандидат — старый Python 3.10 (проба версии не проходит), второй — 3.12.
const probe = (candidate) => { calls.push(candidate.command); return candidate.command !== 'python'; };
const picked = findBasePython({ candidates, probe });
const winWithEnv = candidateList({ PYTHON: 'C:/custom/python.exe' }, 'win32');
const win = candidateList({}, 'win32');
const posix = candidateList({}, 'linux');
console.log(JSON.stringify({ picked, calls, probe: VERSION_PROBE, winWithEnv, win, posix }));
"""
    result = run_node_module(code)
    assert result.returncode == 0, result.stderr
    data = json.loads(result.stdout)

    # Старый кандидат отсеян, выбран следующий рабочий
    assert data["picked"] == {"command": "python3", "args": []}
    assert data["calls"] == ["python", "python3"]
    # Проба действительно проверяет sys.version_info >= (3, 11)
    assert "sys.version_info" in data["probe"]
    assert "3, 11" in data["probe"]

    # Порядок кандидатов: явный PYTHON, затем python, затем py -3 (Windows) / python3 (POSIX)
    assert data["winWithEnv"][0] == {"command": "C:/custom/python.exe", "args": []}
    assert [c["command"] for c in data["win"]] == ["python", "py"]
    assert data["win"][-1] == {"command": "py", "args": ["-3"]}
    assert [c["command"] for c in data["posix"]] == ["python", "python3"]
    assert all(c["command"] != "py" for c in data["posix"])


def test_version_probe_accepts_current_python_and_rejects_too_old():
    code = """
import { VERSION_PROBE } from './scripts/setup-python.mjs';
import { spawnSync } from 'node:child_process';
const py = process.env.MARGA_TEST_PYTHON;
const ok = spawnSync(py, ['-c', VERSION_PROBE], { encoding: 'utf8' });
const impossible = VERSION_PROBE.replace('3, 11', '99, 0');
const old = spawnSync(py, ['-c', impossible], { encoding: 'utf8' });
console.log(JSON.stringify({ ok: ok.status, old: old.status }));
"""
    env = {**os.environ, "MARGA_TEST_PYTHON": sys.executable}
    result = run_node_module(code, env=env)
    assert result.returncode == 0, result.stderr
    data = json.loads(result.stdout)
    assert data["ok"] == 0, "Текущий Python (3.11+) должен проходить пробу версии"
    assert data["old"] == 1, "Проба должна отклонять интерпретатор ниже требуемой версии"


def test_importing_setup_module_has_no_side_effects():
    # Импорт модуля (как в тестах выше) не должен запускать установку или создавать маркер
    code = """
import { MIN_PYTHON_TEXT, findBasePython } from './scripts/setup-python.mjs';
console.log(JSON.stringify({ min: MIN_PYTHON_TEXT, none: findBasePython({ candidates: [], probe: () => true }) }));
"""
    result = run_node_module(code)
    assert result.returncode == 0, result.stderr
    data = json.loads(result.stdout)
    assert data == {"min": "3.11", "none": None}
