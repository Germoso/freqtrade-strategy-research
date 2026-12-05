export async function GET() {
  const computeUrl = process.env.COMPUTE_URL ?? "http://127.0.0.1:8000";
  let compute = false;
  try {
    const response = await fetch(`${computeUrl}/health`, { cache: "no-store" });
    compute = response.ok;
  } catch {
    compute = false;
  }
  return Response.json({ status: "ok", compute });
}
