import Link from "next/link";
import { AlertTriangle, BookOpen, Calculator, Database, Split, TimerReset } from "lucide-react";
import { SectionHeading } from "@/components/section-heading";

const steps = [
  {
    icon: Database,
    title: "1. Velas de Bybit",
    body: "Se descargan velas de la temporalidad elegida (5m por defecto) del mercado linear de Bybit para el universo fijo de 50 símbolos. La ventana se evalúa en UTC y se añade un calentamiento previo de al menos 3 días o EMA lenta + 5 barras.",
  },
  {
    icon: Calculator,
    title: "2. Alineación estricta",
    body: "Se calculan dos EMAs (rápida y lenta, 10/20 por defecto) sobre segmentos continuos de cierre. Una vela es alcista si la EMA rápida está por encima de la lenta y bajista si está por debajo. Se exige alineación estricta; no se usan pendientes ni umbrales adicionales.",
  },
  {
    icon: TimerReset,
    title: "3. Rachas de 24 barras",
    body: "Se agrupan velas consecutivas con la misma dirección. Solo cuentan las rachas de 24 barras o más (2 horas en 5m, 4 días en 4h). El resto se considera 0. Sustained es el porcentaje de velas evaluables que caen dentro de esas rachas.",
  },
  {
    icon: Split,
    title: "4. Dos tramos",
    body: "La ventana se parte en una fecha de corte. Los ranks R1 y R2 permiten comprobar si el resultado es estable o depende de un período concreto. El corte se puede fijar o dejar en el punto medio.",
  },
];

const metrics = [
  ["Sustained", "Porcentaje de velas evaluables dentro de rachas de alineación de 24+ barras. Métrica principal."],
  ["Alcista / Bajista", "Descomposición de sustained por dirección de la alineación."],
  ["Cruces / 1.000 velas", "Cambios de signo entre la EMA rápida y la lenta. Desempata el ranking: menos rotación es mejor."],
  ["ER mediano", "Mediana del Efficiency Ratio de Kaufman en bloques de 24 velas. Se muestrea una vez por bloque."],
  ["Cobertura", "Porcentaje de velas de la ventana con cierre disponible."],
  ["Volumen cero", "Porcentaje de velas con volumen 0. Señala posibles datos muertos o ilíquidos."],
  ["Sustained activo", "Como sustained, pero cortando las rachas en cada vela sin volumen. Mismo denominador de velas evaluables."],
  ["Evaluables", "Velas con ambas EMAs disponibles dentro de la ventana. Las velas de calentamiento no cuentan."],
];

export default function MethodologyPage() {
  return (
    <div className="shell py-10 sm:py-14">
      <SectionHeading
        kicker="Metodología"
        title="Qué calcula exactamente esta web"
        description="La web reutiliza el mismo núcleo Python que el script de research rank_trends.py. Los números no son una señal de trading: son una medida descriptiva de persistencia de la alineación."
        actions={
          <Link href="/" className="btn-outline">
            Ir al análisis
          </Link>
        }
      />

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        {steps.map((step) => {
          const Icon = step.icon;
          return (
            <article key={step.title} className="panel p-5">
              <Icon className="h-5 w-5 text-teal" />
              <h2 className="mt-4 text-base font-semibold text-mist">{step.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
            </article>
          );
        })}
      </div>

      <section className="mt-12">
        <SectionHeading
          kicker="Diccionario"
          title="Métricas de la tabla"
          description="Todas las métricas se recalculan por período. La columna principal es sustained; el resto ayuda a interpretar el contexto."
        />
        <div className="panel mt-5 overflow-hidden">
          <table className="data-table min-w-[720px]">
            <thead>
              <tr>
                <th>Métrica</th>
                <th>Interpretación</th>
              </tr>
            </thead>
            <tbody>
              {metrics.map(([name, description]) => (
                <tr key={name} className="cursor-default">
                  <td className="w-56 font-mono text-xs text-mist">{name}</td>
                  <td className="whitespace-normal text-xs leading-relaxed text-muted">{description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-12 grid gap-4 lg:grid-cols-2">
        <div className="panel p-5">
          <p className="eyebrow">Fórmula</p>
          <h2 className="mt-1 text-lg font-semibold text-mist">Sustained</h2>
          <pre className="mt-4 overflow-auto border border-line bg-ink p-4 font-mono text-[11px] leading-relaxed text-muted">
{`sustained =
  100 × (velas en rachas de 24+ barras)
        / (velas evaluables de la ventana)

racha = secuencia consecutiva con la misma
         dirección de EMA rápida − EMA lenta`}
          </pre>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            La EMA rápida y la lenta se eligen en el formulario (10/20 por defecto) y deben cumplir
            rápida &lt; lenta. Una racha se reinicia al cambiar de dirección, al aparecer un hueco de
            datos o al empezar la ventana evaluada. El calentamiento (al menos 3 días o EMA lenta +
            5 barras) sirve para que las EMAs tengan historia antes de la primera vela evaluable.
          </p>
        </div>
        <div className="panel p-5">
          <p className="eyebrow">Fórmula</p>
          <h2 className="mt-1 text-lg font-semibold text-mist">Efficiency Ratio</h2>
          <pre className="mt-4 overflow-auto border border-line bg-ink p-4 font-mono text-[11px] leading-relaxed text-muted">
{`ER = |close(t) − close(t−24)|
     / Σ |close(i) − close(i−1)|
       para i en (t−23..t)`}
          </pre>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            El ER se muestrea una vez por cada bloque de 24 velas y se resume con la mediana del
            período. Un ER alto indica un recorrido más limpio; uno bajo, más ida y vuelta.
          </p>
        </div>
      </section>

      <section className="mt-12 border border-amber/30 bg-amber/[0.045] p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber" />
          <div>
            <h2 className="text-lg font-semibold text-mist">Límites y advertencias</h2>
            <div className="mt-3 grid gap-3 text-sm leading-relaxed text-muted sm:grid-cols-2">
              <p>
                La lista de 50 símbolos es fija y se eligió con un ranking posterior a las ventanas
                históricas. Existe sesgo de selección: no es un universo reconstruido en vivo.
              </p>
              <p>
                El ranking no modela comisiones, funding, deslizamiento, latencia ni profundidad de
                libro. No es una estrategia ejecutable ni una recomendación de inversión.
              </p>
              <p>
                Los datos de Bybit pueden contener huecos, velas sin volumen o símbolos con historia
                incompleta. La columna de cobertura y la lista de fallos existen para hacerlo visible.
              </p>
              <p>
                La fecha de corte cambia los ranks R1 y R2. Un resultado estable en ambos tramos es
                más creíble que uno concentrado en un solo período.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-10 flex flex-col gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs text-muted">
          <BookOpen className="h-4 w-4 text-teal" />
          <span>
            Código de referencia: <span className="font-mono text-mist">rank_trends.py</span> y{" "}
            <span className="font-mono text-mist">ema_ranking/core.py</span>.
          </span>
        </div>
        <Link href="/" className="btn-primary">
          Calcular un ranking
        </Link>
      </section>
    </div>
  );
}
