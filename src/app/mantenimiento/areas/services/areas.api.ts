import type { Area } from "@/app/mantenimiento/types/maintenance";
import { apiRequest } from "@/shared/helpers/apiRequest";
import { API_BASE_URL } from "@/shared/config/api";

export const areasQueryKey = ["areas"] as const;

type AreaApiResponse = {
  areaId: number;
  areaNombre: string;
};

export const fetchAreasApi = async (): Promise<Area[]> => {
  const response = await apiRequest<
    | AreaApiResponse[]
    | {
        id?: string | number;
        nombre?: string;
        areaId?: number;
        areaNombre?: string;
      }[]
  >({
    url: `${API_BASE_URL}/Area/list`,
    method: "GET",
    fallback: [],
  });

  return (
    response?.map((item: any) => ({
      id: item.id ?? item.areaId,
      area: item.nombre ?? item.areaNombre ?? "",
    })) ?? []
  );
};

type SavedArea = {
  id?: number;
  nombre?: string;
  areaId?: number;
  areaNombre?: string;
};

export const saveAreaApi = (id: number | undefined, data: Partial<Area>) =>
  apiRequest<SavedArea | string>({
    url: `${API_BASE_URL}/Area/${id ?? "registerarea"}`,
    method: id === undefined ? "POST" : "PUT",
    data: { areaId: id ?? 0, areaNombre: data.area ?? "" },
    config: {
      headers: { Accept: "*/*", "Content-Type": "application/json" },
    },
    fallback: { ...data, id: id ?? Date.now() },
  });

export const deleteAreaApi = (id: number) =>
  apiRequest({
    url: `${API_BASE_URL}/Area/${id}`,
    method: "DELETE",
    config: { headers: { Accept: "*/*" } },
    fallback: null,
  });
