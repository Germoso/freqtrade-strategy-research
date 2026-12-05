import { getConfig } from "@/lib/api";

export async function GET() {
  try {
    return Response.json(await getConfig());
  } catch {
    return Response.json({ detail: "Servicio de cálculo no disponible." }, { status: 502 });
  }
}
