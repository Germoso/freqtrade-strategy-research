import Link from "next/link";
import {
  Activity,
  ArrowDownRight,
  BarChart3,
  Crosshair,
  Database,
  Gauge,
  Layers3,
  TimerReset,
} from "lucide-react";
import type { AppConfig } from "@/lib/types";
import { AnalysisForm } from "@/components/analysis-form";
import { SectionHeading } from "@/components/section-heading";

const metrics = [
  {
    icon: Gauge,
    title: "Sustained",
    text: "Porcentaje de velas evaluables dentro de rachas de alineación de las EMAs configuradas (10/20 por defecto) de 24 barras o más.",
    accent: "text-lime",
  },
  {
    icon: Crosshair,
    title: "Cruces / 1k",
    text: "Rotación de la alineación por cada mil velas. Desempata el ranking: menos cruces es mejor.",
    accent: "text-teal",
  },
  {
    icon: Activity,
    title: "Sustained activo",
    text: "Repite la métrica cortando rachas en velas sin volumen para detectar dependencia de datos muertos.",
    accent: "text-amber",
  },
  {
    icon: BarChart3,
    title: "ER mediano",
    text: "Efficiency Ratio de Kaufman en bloques de 24 velas. Mide cuánto se mueve el precio por unidad de recorrido.",
    accent: "text-mist",
  },
];

export function EmptyLanding({ config }: { config: AppConfig }) {
  return (
    <div className="shell py-10 sm:py-14">
      <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
        <section>
          <div className="flex flex-wrap items-center gap-2">
            <span className="tag">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-amber" />
              Sin análisis guardados
            </span>
            <span className="tag">
              <Database className="h-3 w-3" />
              Bybit linear · {config.defaults.timeframe}
            </span>
          </div>

          <h1 className="mt-7 max-w-3xl text-4xl font-semibold leading-[1.04] tracking-[-0.035em] text-mist sm:text-5xl lg:text-6xl">
            Mide la tendencia
            <br />
            <span className="text-lime">que aguanta.</span>
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-muted sm:text-base">
            Ranking interactivo de los 50 perpetuos de Bybit con mayor cobertura del estudio.
            Calcula qué símbolos mantienen la alineación de sus EMAs durante más tiempo y con
            menos rotación, sobre velas de temporalidad configurable.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
            {[
              { value: String(config.universe.length), label: "símbolos" },
              { value: config.defaults.timeframe, label: "por defecto" },
              { value: "24", label: "velas mínimas" },
              { value: "UTC", label: "zona horaria" },
            ].map((item) => (
              <div key={item.label} className="bg-panel px-3 py-3">
                <p className="numeric text-xl text-mist">{item.value}</p>
                <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-dim">
                  {item.label}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href="#nuevo" className="btn-primary">
              Calcular el primer ranking
              <ArrowDownRight className="h-4 w-4" />
            </a>
            <Link href="/metodologia" className="btn-outline">
              Cómo se calcula
            </Link>
          </div>

          <div className="mt-10 border-l-2 border-line-bright pl-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-dim">
              La primera ejecución descarga el histórico de velas
            </p>
            <p className="mt-2 max-w-lg text-xs leading-relaxed text-muted">
              La caché es persistente y se guarda por temporalidad: las ventanas posteriores
              reutilizan las velas ya descargadas. El cálculo corre en un servicio aparte y la
              interfaz muestra el progreso en vivo.
            </p>
          </div>
        </section>

        <section id="nuevo" className="lg:sticky lg:top-24">
          <AnalysisForm config={config} />
        </section>
      </div>

      <section className="mt-16">
        <SectionHeading
          kicker="Qué mide"
          title="Cuatro números, una hipótesis"
          description="La pregunta no es solo si hay tendencia, sino si la alineación de las EMAs se mantiene el tiempo suficiente para ser investigable."
        />
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map((metric) => {
            const Icon = metric.icon;
            return (
              <article key={metric.title} className="panel p-4">
                <Icon className={`h-5 w-5 ${metric.accent}`} />
                <h3 className="mt-4 font-mono text-xs uppercase tracking-[0.12em] text-mist">
                  {metric.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-muted">{metric.text}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="mt-14 grid gap-4 lg:grid-cols-3">
        {[
          {
            icon: Layers3,
            step: "01",
            title: "Descarga",
            text: "Se piden velas de la temporalidad elegida a Bybit para el universo fijo y la ventana elegida. Solo se descarga lo que falta.",
          },
          {
            icon: TimerReset,
            step: "02",
            title: "Calcula",
            text: "EMA rápida y lenta por segmentos continuos. Cada racha de alineación estricta de 24+ barras cuenta para el ranking.",
          },
          {
            icon: Gauge,
            step: "03",
            title: "Compara",
            text: "El resultado se parte en dos tramos con la fecha de corte que elijas para comprobar si el ranking es estable.",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.step} className="panel relative overflow-hidden p-5">
              <span className="numeric absolute right-4 top-3 text-4xl text-line-bright/50">
                {item.step}
              </span>
              <Icon className="h-5 w-5 text-teal" />
              <h3 className="mt-5 text-base font-semibold text-mist">{item.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-muted">{item.text}</p>
            </article>
          );
        })}
      </section>
    </div>
  );
}
