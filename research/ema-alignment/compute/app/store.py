"""Filesystem persistence for analysis runs."""
from __future__ import annotations

import json
import os
import shutil
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    os.replace(tmp, path)


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


class RunStore:
    def __init__(self, runs_dir: Path, keep_runs: int = 20):
        self.runs_dir = Path(runs_dir)
        self.keep_runs = keep_runs
        self.runs_dir.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()

    def run_dir(self, run_id: str) -> Path:
        return self.runs_dir / run_id

    def meta_path(self, run_id: str) -> Path:
        return self.run_dir(run_id) / "meta.json"

    def result_path(self, run_id: str) -> Path:
        return self.run_dir(run_id) / "result.json"

    def csv_path(self, run_id: str) -> Path:
        return self.run_dir(run_id) / "ranking.csv"

    def series_path(self, run_id: str, symbol: str) -> Path:
        return self.run_dir(run_id) / "series" / f"{symbol}.parquet"

    def create(self, run_id: str, meta: dict) -> dict:
        with self._lock:
            self.run_dir(run_id).mkdir(parents=True, exist_ok=True)
            self.save_meta(run_id, meta)
        return meta

    def save_meta(self, run_id: str, meta: dict) -> None:
        with self._lock:
            write_json(self.meta_path(run_id), meta)

    def load_meta(self, run_id: str) -> dict | None:
        path = self.meta_path(run_id)
        if not path.exists():
            return None
        return read_json(path)

    def load_result(self, run_id: str) -> dict | None:
        path = self.result_path(run_id)
        if not path.exists():
            return None
        return read_json(path)

    def save_result(self, run_id: str, result: dict) -> None:
        with self._lock:
            write_json(self.result_path(run_id), result)

    def list_meta(self) -> list[dict]:
        metas: list[dict] = []
        if not self.runs_dir.exists():
            return metas
        for child in self.runs_dir.iterdir():
            if not child.is_dir():
                continue
            meta = self.load_meta(child.name)
            if meta:
                metas.append(meta)
        metas.sort(key=lambda item: item.get("created_at", ""), reverse=True)
        return metas

    def latest_completed(self) -> dict | None:
        for meta in self.list_meta():
            if meta.get("status") == "completed":
                return meta
        return None

    def find_completed(self, params_key: str) -> dict | None:
        for meta in self.list_meta():
            if meta.get("status") == "completed" and meta.get("params_key") == params_key:
                return meta
        return None

    def mark_stale_running(self) -> None:
        for meta in self.list_meta():
            if meta.get("status") in {"queued", "running"}:
                meta["status"] = "failed"
                meta["error"] = "El servicio se reinició antes de terminar el análisis."
                meta["finished_at"] = utc_now()
                self.save_meta(meta["id"], meta)

    def prune(self) -> None:
        metas = [meta for meta in self.list_meta() if meta.get("status") not in {"queued", "running"}]
        for meta in metas[self.keep_runs:]:
            shutil.rmtree(self.run_dir(meta["id"]), ignore_errors=True)
