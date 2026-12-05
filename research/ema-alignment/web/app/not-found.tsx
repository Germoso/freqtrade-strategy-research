import Link from "next/link";
import { SearchX } from "lucide-react";

export default function NotFound() {
  return (
    <div className="shell py-20">
      <div className="mx-auto max-w-xl panel p-8 text-center">
        <SearchX className="mx-auto h-8 w-8 text-amber" />
        <p className="eyebrow mt-5">404</p>
        <h1 className="mt-2 text-2xl font-semibold text-mist">No encontramos ese análisis</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          La ejecución o el símbolo no existe, fue eliminado por la limpieza automática o la URL no
          es correcta.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/" className="btn-primary">
            Ir al inicio
          </Link>
          <Link href="/runs" className="btn-outline">
            Ver historial
          </Link>
        </div>
      </div>
    </div>
  );
}
