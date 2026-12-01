import { useQuery } from "@tanstack/react-query";

import { useMaintenanceStore } from "@/app/mantenimiento/store/maintenance.store";
import { fetchHotelsApi, hotelsQueryKey } from "../services/hotels.api";

export function useHotelsQuery() {
  const setHotels = useMaintenanceStore((s) => s.setHotels);

  return useQuery({
    queryKey: hotelsQueryKey,
    queryFn: fetchHotelsApi,
    staleTime: 1000 * 60,
    onSuccess: (data) => setHotels(data ?? []),
  });
}
