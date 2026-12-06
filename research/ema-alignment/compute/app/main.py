from __future__ import annotations

from datetime import date
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

from .jobs import (
    InvalidParams,
    JobManager,
    RunBusy,
    RunParams,
    RunRateLimited,
    default_params,
    series_payload,
)
from .settings import (
    CACHE_DIR,
    KEEP_RUNS,
    MAX_SERIES_POINTS,
    PERIOD_LABELS,
    RUNS_DIR,
    SYMBOL_WORKERS,
    UNIVERSE_CSV,
)
from .store import RunStore

app = FastAPI(title="EMA Alignment Research API", version="1.0.0")
store = RunStore(RUNS_DIR, KEEP_RUNS)
manager = JobManager(store, CACHE_DIR, UNIVERSE_CSV, symbol_workers=SYMBOL_WORKERS)


class RunRequest(BaseModel):
    start: date | None = None
    end: date | None = None
    split: date | None = None
    fast_ema: int | None = None
    slow_ema: int | None = None
    timeframe: str | None = None
    force_refresh: bool = False


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def json_error(status: int, detail: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"detail": detail})


@app.get("/health")
def health():
    return {
        "status": "ok",
        "universe": len(manager.symbols),
        "cache_dir": str(CACHE_DIR),
        "runs_dir": str(RUNS_DIR),
    }


@app.get("/api/config")
def config():
    return manager.config()


@app.get("/api/runs")
def list_runs():
    return {"runs": manager.list_runs(), "periods": [
        {"key": key, "label": label} for key, label in PERIOD_LABELS.items()
    ]}


@app.post("/api/runs")
def create_run(payload: RunRequest, request: Request):
    defaults = default_params()
    params = RunParams(
        start=payload.start or date.fromisoformat(str(defaults["start"])),
        end=payload.end or date.fromisoformat(str(defaults["end"])),
        split=payload.split,
        fast_ema=payload.fast_ema if payload.fast_ema is not None else int(defaults["fast_ema"]),
        slow_ema=payload.slow_ema if payload.slow_ema is not None else int(defaults["slow_ema"]),
        timeframe=payload.timeframe or str(defaults["timeframe"]),
        force_refresh=payload.force_refresh,
    )
    try:
        meta = manager.start(params, client_ip(request))
    except InvalidParams as error:
        return json_error(422, str(error))
    except RunBusy as error:
        return json_error(409, str(error))
    except RunRateLimited as error:
        return json_error(429, str(error))
    status = 200 if meta.get("reused") else 201
    return JSONResponse(status_code=status, content=meta)


@app.get("/api/runs/latest")
def latest_run():
    meta = store.latest_completed()
    if not meta:
        raise HTTPException(status_code=404, detail="Todavía no hay análisis guardados.")
    return meta


@app.get("/api/runs/{run_id}")
def get_run(run_id: str):
    meta = manager.get(run_id)
    if not meta:
        raise HTTPException(status_code=404, detail="Análisis no encontrado.")
    return meta


@app.get("/api/runs/{run_id}/result")
def get_result(run_id: str):
    meta = manager.get(run_id)
    if not meta:
        raise HTTPException(status_code=404, detail="Análisis no encontrado.")
    if meta.get("status") != "completed":
        raise HTTPException(status_code=409, detail="El análisis todavía no está listo.")
    result = store.load_result(run_id)
    if not result:
        raise HTTPException(status_code=404, detail="Resultado no encontrado.")
    return result


@app.get("/api/runs/{run_id}/series/{symbol}")
def get_series(
    run_id: str,
    symbol: str,
    points: int = Query(default=2000, ge=200, le=MAX_SERIES_POINTS),
):
    meta = manager.get(run_id)
    if not meta:
        raise HTTPException(status_code=404, detail="Análisis no encontrado.")
    symbol = symbol.upper()
    if symbol not in manager.symbols:
        raise HTTPException(status_code=404, detail="Símbolo fuera del universo.")
    payload = series_payload(store.series_path(run_id, symbol), points)
    if payload is None:
        raise HTTPException(status_code=404, detail="Serie no disponible para este símbolo.")
    return payload


@app.get("/api/runs/{run_id}/csv")
def get_csv(run_id: str):
    meta = manager.get(run_id)
    if not meta:
        raise HTTPException(status_code=404, detail="Análisis no encontrado.")
    path = store.csv_path(run_id)
    if not path.exists():
        raise HTTPException(status_code=404, detail="CSV no disponible.")
    return FileResponse(path, media_type="text/csv", filename=f"trend-ranking-{run_id}.csv")


@app.post("/api/runs/{run_id}/cancel")
def cancel_run(run_id: str):
    meta = manager.cancel(run_id)
    if not meta:
        raise HTTPException(status_code=409, detail="No hay un análisis en ejecución con ese id.")
    return meta


@app.exception_handler(Exception)
async def unhandled_exception(_: Request, error: Exception):
    return JSONResponse(status_code=500, content={"detail": f"Error interno: {error}"})
