import { proxyRequest } from "@/lib/proxy";

export async function GET(request: Request) {
  return proxyRequest(request, "/api/runs");
}

export async function POST(request: Request) {
  return proxyRequest(request, "/api/runs");
}
