import type { AppConfig, RunMeta, RunResult, SeriesPayload } from "./types";

const COMPUTE_URL = process.env.COMPUTE_URL ?? "http://127.0.0.1:8000";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string): Promise<T> {
  const response = await fetch(`${COMPUTE_URL}${path}`, {
    cache: "no-store",
    headers: { accept: "application/json" },
  });
  if (!response.ok) {
    let message = `Error ${response.status}`;
    try {
      const payload = (await response.json()) as { detail?: string };
      if (payload.detail) message = payload.detail;
    } catch {
      // keep the status message
    }
    throw new ApiError(message, response.status);
  }
  return (await response.json()) as T;
}

export async function getConfig(): Promise<AppConfig> {
  return request<AppConfig>("/api/config");
}

export async function getLatestRun(): Promise<RunMeta | null> {
  try {
    return await request<RunMeta>("/api/runs/latest");
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function listRuns(): Promise<{ runs: RunMeta[] }> {
  return request<{ runs: RunMeta[] }>("/api/runs");
}

export async function getRun(id: string): Promise<RunMeta | null> {
  try {
    return await request<RunMeta>(`/api/runs/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function getResult(id: string): Promise<RunResult> {
  return request<RunResult>(`/api/runs/${encodeURIComponent(id)}/result`);
}

export async function getSeries(
  id: string,
  symbol: string,
  points = 2000,
): Promise<SeriesPayload | null> {
  try {
    return await request<SeriesPayload>(
      `/api/runs/${encodeURIComponent(id)}/series/${encodeURIComponent(symbol)}?points=${points}`,
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export { COMPUTE_URL };
