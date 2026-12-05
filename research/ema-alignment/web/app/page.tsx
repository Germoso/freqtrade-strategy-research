import { redirect } from "next/navigation";
import { getConfig } from "@/lib/api";
import { EmptyLanding } from "@/components/empty-landing";
import { ServiceUnavailable } from "@/components/error-panel";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let config;
  try {
    config = await getConfig();
  } catch (error) {
    return <ServiceUnavailable detail={error instanceof Error ? error.message : undefined} />;
  }

  if (config.latest_run) {
    redirect(`/runs/${config.latest_run.id}`);
  }
  return <EmptyLanding config={config} />;
}
