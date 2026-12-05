"use client";

import { useEffect } from "react";
import { AlertOctagon } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="shell py-20">
      <div className="mx-auto max-w-xl panel border-danger/30 p-8 text-center">
        <AlertOctagon className="mx-auto h-8 w-8 text-danger" />
        <p className="eyebrow mt-5">Error inesperado</p>
        <h1 className="mt-2 text-2xl font-semibold text-mist">Algo se rompió en la interfaz</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          {error.message || "Error desconocido."}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <button type="button" onClick={reset} className="btn-primary">
            Reintentar
          </button>
          <a href="/" className="btn-outline">
            Volver al inicio
          </a>
        </div>
      </div>
    </div>
  );
}
