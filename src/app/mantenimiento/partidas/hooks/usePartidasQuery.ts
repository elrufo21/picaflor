import { useQuery } from "@tanstack/react-query";

import { useMaintenanceStore } from "@/app/mantenimiento/store/maintenance.store";
import { fetchPartidasApi, partidasQueryKey } from "../services/partidas.api";

export function usePartidasQuery() {
  const setPartidas = useMaintenanceStore((s) => s.setPartidas);

  return useQuery({
    queryKey: partidasQueryKey,
    queryFn: fetchPartidasApi,
    staleTime: 1000 * 60,
    onSuccess: (data) => setPartidas(data ?? []),
  });
}
