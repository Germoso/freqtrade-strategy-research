import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getConfig, getResult, getRun } from "@/lib/api";
import { RunProgress } from "@/components/run-progress";
import { RunDashboard } from "@/components/run-dashboard";
import { ErrorPanel, ServiceUnavailable } from "@/components/error-panel";

export const dynamic = "force-dynamic";

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let meta;
  try {
    meta = await getRun(id);
  } catch (error) {
    return <ServiceUnavailable detail={error instanceof Error ? error.message : undefined} />;
  }
  if (!meta) notFound();

  if (meta.status !== "completed") {
    return (
      <div className="shell py-10">
        <Link href="/runs" className="btn-ghost mb-5 px-0">
          <ArrowLeft className="h-3.5 w-3.5" />
          Historial
        </Link>
        <RunProgress runId={meta.id} initial={meta} />
      </div>
    );
  }

  try {
    const [result, config] = await Promise.all([getResult(id), getConfig()]);
    return <RunDashboard meta={meta} result={result} config={config} />;
  } catch (error) {
    return (
      <div className="shell py-10">
        <ErrorPanel
          title="No se pudo cargar el resultado"
          message={error instanceof Error ? error.message : "Error desconocido."}
          backHref="/runs"
          backLabel="Volver al historial"
        />
      </div>
    );
  }
}
