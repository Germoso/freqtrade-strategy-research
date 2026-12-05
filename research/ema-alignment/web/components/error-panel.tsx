import Link from "next/link";
import { AlertTriangle, ArrowLeft, ServerCrash } from "lucide-react";

export function ErrorPanel({
  title,
  message,
  backHref = "/",
  backLabel = "Volver al inicio",
}: {
  title: string;
  message: string;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="panel border-danger/30 p-6 sm:p-8">
      <div className="flex items-start gap-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center border border-danger/40 bg-danger/10 text-danger">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-mist">{title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">{message}</p>
          <Link href={backHref} className="btn-outline mt-5">
            <ArrowLeft className="h-4 w-4" />
            {backLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ServiceUnavailable({ detail }: { detail?: string }) {
  return (
    <div className="shell py-16">
      <div className="mx-auto max-w-2xl">
        <div className="panel border-danger/30 p-8">
          <ServerCrash className="h-8 w-8 text-danger" />
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-mist">
            Servicio de cálculo no disponible
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            La web no puede contactar con el contenedor <span className="font-mono text-mist">compute</span>.
            Comprueba que ambos servicios estén levantados y que <span className="font-mono text-mist">COMPUTE_URL</span>{" "}
            apunte a la URL interna correcta.
          </p>
          {detail && (
            <pre className="mt-5 overflow-auto border border-line bg-ink p-3 font-mono text-xs text-danger">
              {detail}
            </pre>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/" className="btn-outline">
              Reintentar
            </Link>
            <Link href="/metodologia" className="btn-ghost">
              Ver metodología
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
