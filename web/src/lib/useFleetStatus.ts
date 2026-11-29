import { useQuery } from "@tanstack/react-query";
import { getOverview } from "./api";
import { summarizeFleet, type FleetStatus } from "./syncStatus";

/** The sync line for the top bar and sidebar, from the same overview the Home page reads. */
export function useFleetStatus(): FleetStatus | null {
  const overview = useQuery({ queryKey: ["overview"], queryFn: getOverview, refetchInterval: 60_000 });
  return overview.data ? summarizeFleet(overview.data.devices, overview.data.lastSyncAt) : null;
}
