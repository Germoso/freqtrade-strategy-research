# Tendencia histórica en perpetuos de Bybit

El universo fijo es el del archivo `top50-coverage.csv`. Se usan velas de
5 minutos del 29 de julio al 22 de noviembre de 2026 (UTC). Los primeros
tres días inicializan las EMA de 10 y 20 períodos.

Ejecutar con el entorno Python de Freqtrade, que incluye pandas, PyArrow,
Requests y TA-Lib. Indicar en `--local` un directorio de velas Bybit 5m
en formato Feather de Freqtrade y en `--cache` un directorio para la
descarga de Bybit. El script imprime el top 20 y escribe
`trend-ranking.csv` con todos los contratos evaluados.

La puntuación principal es el porcentaje de velas evaluables en rachas
de 24 velas o más de alineación estrictamente alcista o bajista. Los
cruces entre EMA10 y EMA20 por mil velas sirven para desempatar.
`median_er` es la mediana del Efficiency Ratio de Kaufman en bloques
fijos de dos horas. Los puestos de cada subperíodo se calculan con
rachas contenidas en sus propias fechas.

`rank_active` y `sustained_active` repiten el cómputo de rachas
interrumpiéndolas en cada vela sin volumen y conservando el mismo
denominador de velas evaluables. Las EMA siguen usando todos los cierres
válidos. Esta comparación muestra cuánto depende el resultado de
alineaciones que atraviesan velas sin operaciones.

## Web interactiva

La carpeta `web/` contiene un dashboard Next.js y la carpeta `compute/`
un servicio FastAPI que reutiliza este mismo núcleo (`ema_ranking/core.py`).
Permite elegir ventana, fecha de corte, periodos de EMA y temporalidad de las
velas, lanzar el cálculo bajo demanda y explorar ranking, tramos y series por
símbolo. El despliegue en Dokploy está documentado en `README.md`.

El CLI ahora acepta `--start`, `--end`, `--split`, `--fast-ema`, `--slow-ema`
y `--timeframe` (fechas UTC inclusivas, temporalidad 5m por defecto) además de
`--cache` y `--local`. Sin esos argumentos reproduce la ventana y las EMAs
10/20 del informe.
