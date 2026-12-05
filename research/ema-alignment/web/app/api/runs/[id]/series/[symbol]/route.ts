import { proxyRequest } from "@/lib/proxy";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; symbol: string }> },
) {
  const { id, symbol } = await params;
  const url = new URL(request.url);
  const points = url.searchParams.get("points");
  const suffix = points ? `?points=${encodeURIComponent(points)}` : "";
  return proxyRequest(
    request,
    `/api/runs/${encodeURIComponent(id)}/series/${encodeURIComponent(symbol)}${suffix}`,
  );
}
