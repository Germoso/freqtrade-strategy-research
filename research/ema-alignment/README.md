# EMA Rank — web de research

Dashboard público para el estudio de alineación de EMAs en Bybit. Permite elegir la ventana,
los periodos de EMA y la temporalidad de las velas, lanzar el cálculo bajo demanda y explorar
el ranking, los tramos y la serie de cada símbolo.

Temporalidades disponibles: `1m`, `3m`, `5m`, `15m`, `30m`, `1h`, `2h` y `4h`.

El cálculo reutiliza el mismo núcleo Python que `rank_trends.py`:

```text
research/ema-alignment/
├── ema_ranking/core.py      # lógica compartida (CLI + servicio)
├── rank_trends.py           # CLI original, ahora parametrizable
├── compute/                 # FastAPI + jobs + caché Bybit
├── web/                     # Next.js + React + Recharts
├── tests/                   # pytest del núcleo y de los jobs
├── docker-compose.yml       # producción / Dokploy
└── docker-compose.local.yml # override para probar en local
```

## Arquitectura

```text
Navegador
   │
   ▼
web (Next.js :3000, público)
   │  proxy interno /api/*
   ▼
compute (FastAPI :8000, solo red interna)
   ├── Bybit API v5 (klines de la temporalidad elegida)
   ├── /data/cache  (feather por símbolo y temporalidad)
   └── /data/runs   (resultado, CSV y series por símbolo)
```

- **web**: renderiza el dashboard y hace de proxy. No tiene acceso directo a Bybit.
- **compute**: descarga, cachea y calcula. Una ejecución activa como máximo.
- **Volumen `ema-ranking-data`**: persistente, contiene caché y ejecuciones.
- **Sin base de datos**: metadatos y resultados son JSON/Parquet con escritura atómica.

## Desarrollo local

### 1. Dependencias Python

Con `uv` (recomendado):

```bash
cd research/ema-alignment
uv venv /tmp/ema-venv --python 3.12
uv pip install --python /tmp/ema-venv/bin/python \
  pandas pyarrow TA-Lib requests fastapi 'uvicorn[standard]' pytest httpx
```

### 2. Servicio de cálculo

```bash
cd research/ema-alignment/compute
PYTHONPATH=.. \
CACHE_DIR=/tmp/ema-cache \
RUNS_DIR=/tmp/ema-runs \
UNIVERSE_CSV=../top50-coverage.csv \
/tmp/ema-venv/bin/uvicorn app.main:app --reload --port 8000
```

### 3. Web

```bash
cd research/ema-alignment/web
npm install
COMPUTE_URL=http://127.0.0.1:8000 npm run dev
```

Abre `http://localhost:3000`.

### 4. CLI original

```bash
cd research/ema-alignment
/tmp/ema-venv/bin/python rank_trends.py \
  --cache /tmp/ema-cache \
  --local /ruta/a/velas/freqtrade \
  --start 2026-08-01 \
  --end 2026-11-22 \
  --split 2026-10-01 \
  --fast-ema 10 \
  --slow-ema 20 \
  --timeframe 5m
```

`--local` es opcional. Sin él descarga todo desde Bybit. El resultado por defecto se escribe en
`trend-ranking.csv` y mantiene las mismas columnas que el estudio original.

## Docker local

Dokploy crea la red `dokploy-network`. Para probar en local:

```bash
cd research/ema-alignment
docker compose -f docker-compose.yml -f docker-compose.local.yml up --build
```

La web queda en `http://localhost:3000`. La primera vez, el override crea la red
`dokploy-network` como red local.

## Despliegue en Dokploy

1. Sube el repositorio a Git. **Importante:** la carpeta `research/` debe estar trackeada;
   Dokploy construye desde el repositorio.
2. En Dokploy, crea una aplicación de tipo **Docker Compose**.
3. Selecciona el repositorio y usa como compose path:

   ```text
   research/ema-alignment/docker-compose.yml
   ```

4. Comprueba que existe la red externa `dokploy-network`. Es la red que usa Dokploy para
   enrutar dominios. Si no existe:

   ```bash
   docker network create dokploy-network
   ```

5. Despliega. El servicio `web` expone el puerto `3000`; `compute` no expone puertos.
6. En **Domains**, asigna tu dominio al servicio `web`, path `/`, container port `3000`.
7. Guarda y redeploy.

### Variables de entorno

`compute`:

| Variable | Default | Descripción |
|---|---|---|
| `CACHE_DIR` | `/data/cache` | Velas descargadas por símbolo |
| `RUNS_DIR` | `/data/runs` | Resultados, CSV y series |
| `UNIVERSE_CSV` | `/app/top50-coverage.csv` | Universo fijo de 50 símbolos |
| `SYMBOL_WORKERS` | `4` | Descargas concurrentes |
| `MAX_RANGE_DAYS` | `366` | Ventana máxima |
| `MIN_RANGE_DAYS` | `2` | Ventana mínima |
| `RUN_COOLDOWN_SECONDS` | `30` | Espera entre ejecuciones nuevas |
| `KEEP_RUNS` | `20` | Ejecuciones conservadas |
| `DEFAULT_MONTHS` | `3` | Meses por defecto del formulario, contados desde hoy UTC |
| `DEFAULT_START` | vacío | Fecha inicial fija opcional; anula la ventana dinámica |
| `DEFAULT_END` | vacío | Fecha final fija opcional; anula la ventana dinámica |
| `DEFAULT_SPLIT` | vacío | Corte fijo opcional; por defecto, punto medio |
| `DEFAULT_FAST_EMA` | `10` | EMA rápida por defecto |
| `DEFAULT_SLOW_EMA` | `20` | EMA lenta por defecto |
| `MIN_EMA` | `2` | Periodo mínimo permitido para las EMAs |
| `MAX_EMA` | `500` | Periodo máximo permitido para las EMAs |
| `DEFAULT_TIMEFRAME` | `5m` | Temporalidad por defecto (`1m`, `3m`, `5m`, `15m`, `30m`, `1h`, `2h`, `4h`) |

`web`:

| Variable | Default | Descripción |
|---|---|---|
| `COMPUTE_URL` | `http://compute:8000` | URL interna del servicio de cálculo |

### Recursos

La configuración de Compose limita `compute` a 2 GB / 2 CPU y `web` a 512 MB / 1 CPU. El coste de
la primera descarga depende de la temporalidad: una ventana de 114 días en 5m son unas 1.700
peticiones, y en 1m puede ser unas cinco veces más. Las siguientes ventanas reutilizan la caché de
esa temporalidad y terminan en segundos si el rango ya está descargado.

## API del servicio

```text
GET    /health
GET    /api/config
GET    /api/runs
POST   /api/runs                     {start, end, split, timeframe, fast_ema, slow_ema, force_refresh}
GET    /api/runs/latest
GET    /api/runs/{id}
GET    /api/runs/{id}/result
GET    /api/runs/{id}/series/{symbol}?points=2000
GET    /api/runs/{id}/csv
POST   /api/runs/{id}/cancel
```

Las fechas son días UTC inclusivos. El servicio calcula internamente el fin exclusivo y el
calentamiento, que es como mínimo 3 días o `slow_ema + 5` barras en la temporalidad elegida.
`split` es el primer día del segundo tramo. `timeframe` selecciona la temporalidad de las velas.
`fast_ema` y `slow_ema` definen la alineación (10/20 por defecto) y deben cumplir
`2 ≤ fast_ema < slow_ema`.

## Seguridad y límites

- Lectura pública; no hay login.
- Una ejecución activa como máximo y cooldown por IP.
- Universo fijo de 50 símbolos; no se aceptan símbolos arbitrarios.
- Rango máximo configurable; por defecto 366 días.
- `compute` no está expuesto a Internet.
- Se reutiliza un resultado completado si la ventana, el corte, la temporalidad, las EMAs y el
  universo coinciden.
- No se modelan comisiones, funding, deslizamiento ni liquidez. Es una herramienta descriptiva,
  no una señal de inversión.

## Tests

```bash
cd research/ema-alignment
/tmp/ema-venv/bin/python -m pytest -q

cd web
npm run typecheck
npm run build
```

El test de paridad manual compara una ejecución de la ventana original contra
`trend-ranking.csv`:

```bash
/tmp/ema-venv/bin/python rank_trends.py --cache /tmp/ema-cache --start 2026-08-01 --end 2026-11-22 --split 2026-10-01
```

## Solución de problemas

- **La web muestra “Servicio de cálculo no disponible”**: revisa que `compute` esté healthy y que
  `COMPUTE_URL` sea `http://compute:8000` dentro de Compose.
- **Bybit devuelve rate limit**: reduce `SYMBOL_WORKERS` a 2 y redeploy.
- **Un símbolo falla**: la ejecución continúa; revisa la lista de fallos al final del dashboard.
- **La primera ejecución tarda**: es normal. La caché evita repetir la descarga.
- **El dominio no abre**: confirma que el dominio apunta a `web` y al puerto `3000`.
