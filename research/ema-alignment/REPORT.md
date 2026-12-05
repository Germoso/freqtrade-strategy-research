# Backtest de alineación EMA 10/20/50/200 en Bybit

Ninguna de las 13 variantes fue rentable en ambos tramos del universo de
50 pares con el costo base. La variante de 1h fue rentable en agosto y
septiembre y perdió en octubre y noviembre. La de 15m quedó cerca del
equilibrio en el segundo tramo y perdió en el primero.

## Datos y ejecución

- **50 pares** del ranking verificado el 24 de noviembre de 2026. Cada
  par tiene 33.696 velas Bybit de 5m, desde el 29 de julio hasta el 22 de
  noviembre inclusive. Los primeros días sirven para inicializar
  indicadores. Se midió del 1 de agosto al 30 de septiembre y del 1 de
  octubre al 22 de noviembre. Fechas en UTC.
- **10 pares** con historial más largo como comprobación secundaria,
  desde el 3 de enero al 30 de junio y del 1 de julio al 22 de noviembre.
  Ambas muestras comparten instrumentos y fechas. La comprobación de
  diez pares también arroja pérdidas en todas las variantes con costo base.
- La lista de 50 es fija y se eligió con un ranking posterior a las
  ventanas históricas. El resultado tiene sesgo de selección. El monitor
  en vivo actualiza su lista cada 30 minutos.
- Señal al cierre cuando las EMAs pasan a estar estrictamente ordenadas.
  Entrada en la apertura siguiente. En 15m y 1h se usan únicamente
  velas completas de esas temporalidades.
- Cartera de 1.000 USDT, 200 USDT de nominal por operación, máximo cinco
  posiciones y una por par, a 1×. Ante señales simultáneas tienen prioridad
  los pares con mayor volumen de las últimas 24 horas. Cada tramo reinicia
  el capital y liquida las posiciones al cierre de la última vela. La
  cartera exige saldo libre para abrir otra posición.
- Se probó cierre al romperse la alineación, salida por tiempo, TP/SL,
  solo long, solo short, tendencia de 1h, volatilidad, ruptura y
  retroceso a EMA20. Las variantes TP/SL vencen a las cuatro horas.
  En una vela que toca ambos niveles se prioriza el stop, salvo que la
  apertura ya haya alcanzado uno de los niveles.
- Costo base de 0,055% taker por lado más 2 puntos básicos de
  deslizamiento por lado. También se midieron 0 y 5 puntos básicos con
  la misma comisión. Costo y saldo libre pueden cambiar qué entradas
  ejecuta la cartera. El drawdown usa capital sobre operaciones cerradas.
  Funding, latencia, profundidad y precisión de órdenes quedan fuera del
  modelo. El deslizamiento es supuesto, no una medición del libro.

Fuentes oficiales de Bybit para [velas históricas](https://bybit-exchange.github.io/docs/v5/market/kline)
y [comisiones de perpetuos](https://www.bybit.com/en/help-center/article/FAQ-USDT-Perpetual-and-Expiry-Contracts).

## Resultados destacados del universo de 50 pares

Rentabilidad neta con el costo base. El drawdown y el número de operaciones
corresponden al segundo tramo.

| Regla | Ago–sep | Oct–22 nov | Drawdown | Operaciones |
|---|---:|---:|---:|---:|
| 5m, salida al perder la alineación | −64,77% | −53,75% | 57,18% | 1.950 |
| 5m, TP 2% y SL 1% | −43,44% | −35,57% | 40,56% | 1.908 |
| 5m, TP 2% y SL 1%, filtro de tendencia de 1h | −52,30% | −20,42% | 21,57% | 2.057 |
| 5m, retroceso posterior a EMA20, TP 2% y SL 1% | −51,75% | −40,04% | 42,35% | 1.743 |
| 15m, salida a las 4h | −21,65% | −1,73% | 30,49% | 1.110 |
| 1h, salida a las 12h | +15,66% | −16,35% | 19,65% | 371 |

La variante de 15m obtuvo +6,96% en el segundo tramo con comisión y
sin deslizamiento. Con 2 puntos básicos por lado perdió 1,73%, y con 5
perdió 52,05%. En el segundo tramo, la variante de 5m solo short con TP
2% y SL 1% también pasa de +3,44% sin deslizamiento a −11,33% con el
costo base. Ambas seguían perdiendo en agosto y septiembre sin
deslizamiento.

## Siguiente hipótesis de investigación

Mantener la alineación como alerta y probar una entrada que reduzca
rotación. La hipótesis concreta es una **alineación de 15m seguida por
una ruptura del máximo o mínimo de la vela de señal**. Fijar la regla
antes de medir y compararla con la entrada inmediata de 15m. Medir en un
período nuevo con ranking de volumen reconstruido a cada actualización,
funding y costos de ejecución observados. Pedir rentabilidad neta positiva
en varios tramos y revisar si se concentra en pocos pares. Ni las señales
de 15m ni las de 1h justifican automatizar entradas con estos resultados.

## Archivos

- `backtest.py` ejecuta la simulación. Recibe un directorio de velas Feather
  con columnas `date, open, high, low, close, volume` y, opcionalmente,
  `turnover`, seguido de las fechas de inicio, corte y fin exclusivo.
- `top50.csv` y `ten-pairs.csv` contienen todas las variantes y sus costos.
- `top50-coverage.csv` contiene los símbolos, fechas y cobertura de las velas.
