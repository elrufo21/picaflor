import { API_BASE_URL } from "@/shared/config/api";
import {
  assertValidArray,
  fullSyncTable,
  transformServiciosData,
} from "@/shared/helpers/helpers";
import { serviciosDB } from "@/app/db/serviciosDB";

export type ServiciosData = {
  productos: { id: number; nombre: string; region?: string }[];
  preciosProducto: {
    idProducto: number;
    precioBase: number;
    visitas: string;
    precioVenta: number;
    precioDol?: number;
  }[];
  canales: { id: number; nombre: string; contacto?: string; email?: string }[];
  actividades: {
    id: number;
    actividad: string;
    descripcion?: string | null;
    idProducto: number;
    estado?: string | null;
  }[];
  partidas: { id: number; partida: string; idProducto: number }[];
  auxiliares: {
    id: number;
    telefono: string;
    contacto?: string;
    email?: string;
  }[];
  preciosActividades: {
    idActi: number;
    precioSol: number;
    entradaSol: number;
    precioDol: number;
    entradaDol: number;
  }[];
  horasPartida: { idParti: number; hora: string }[];
  almuerzos: { id: number; nombre: string }[];
  traslados: { id: number; nombre: string }[];
  preciosAlmuerzo: { id: number; precioSol: number; precioDol: number }[];
  preciosTraslado: { id: number; precioSol: number; precioDol: number }[];
  hoteles: { id: number; nombre: string; region: string }[];
  direccionesHotel: { idHotel: number; direccion: string }[];
  ubigeos: { id: string; nombre: string }[];
  productosCityTourOrdena: { id: number; nombre: string; region?: string }[];
  productosResto: {
    id: number;
    nombre: string;
    region?: string;
    precioVenta: number;
    precioDol: number;
  }[];
};

const SERVICIOS_ENDPOINT = `${API_BASE_URL}/Programacion/listServ`;

async function fetchServiciosFromApi(): Promise<ServiciosData> {
  const response = await fetch(SERVICIOS_ENDPOINT, {
    headers: {
      accept: "text/plain",
    },
  });
  if (!response.ok) {
    throw new Error(
      `Error cargando servicios (${response.status} ${response.statusText})`,
    );
  }
  const rawText = await response.text();
  return transformServiciosData(rawText);
}

async function persistServiciosData(data: ServiciosData): Promise<void> {
  assertValidArray("productos", "id", data.productos);
  assertValidArray("preciosProducto", "idProducto", data.preciosProducto);
  assertValidArray("canales", "id", data.canales);
  assertValidArray("actividades", "id", data.actividades);
  assertValidArray("partidas", "id", data.partidas);
  assertValidArray("auxiliares", "id", data.auxiliares);
  assertValidArray("preciosActividades", "idActi", data.preciosActividades);
  assertValidArray("horasPartida", "idParti", data.horasPartida);
  assertValidArray("almuerzos", "id", data.almuerzos);
  assertValidArray("traslados", "id", data.traslados);
  assertValidArray("preciosAlmuerzo", "id", data.preciosAlmuerzo);
  assertValidArray("preciosTraslado", "id", data.preciosTraslado);
  assertValidArray("hoteles", "id", data.hoteles);
  assertValidArray("direccionesHotel", "idHotel", data.direccionesHotel);
  assertValidArray("ubigeos", "id", data.ubigeos);
  assertValidArray(
    "productosCityTourOrdena",
    "id",
    data.productosCityTourOrdena,
  );
  assertValidArray("productosResto", "id", data.productosResto);

  await serviciosDB.transaction(
    "rw",
    [
      serviciosDB.productos,
      serviciosDB.preciosProducto,
      serviciosDB.canales,
      serviciosDB.actividades,
      serviciosDB.partidas,
      serviciosDB.auxiliares,
      serviciosDB.preciosActividades,
      serviciosDB.horasPartida,
      serviciosDB.almuerzos,
      serviciosDB.traslados,
      serviciosDB.preciosAlmuerzo,
      serviciosDB.preciosTraslado,
      serviciosDB.hoteles,
      serviciosDB.direccionesHotel,
      serviciosDB.ubigeos,
      serviciosDB.productosCityTourOrdena,
      serviciosDB.productosResto,
    ] as const,
    async () => {
      await fullSyncTable(serviciosDB.productos, data.productos, "id");
      await fullSyncTable(
        serviciosDB.productosCityTourOrdena,
        data.productosCityTourOrdena,
        "id",
      );
      await fullSyncTable(
        serviciosDB.productosResto,
        data.productosResto,
        "id",
      );

      await serviciosDB.preciosProducto.bulkPut(data.preciosProducto);
      await serviciosDB.canales.bulkPut(data.canales);
      await serviciosDB.actividades.bulkPut(data.actividades);
      await serviciosDB.partidas.bulkPut(data.partidas);
      await serviciosDB.auxiliares.bulkPut(data.auxiliares);
      await serviciosDB.preciosActividades.bulkPut(data.preciosActividades);
      await serviciosDB.horasPartida.bulkPut(data.horasPartida);
      await serviciosDB.almuerzos.bulkPut(data.almuerzos);
      await serviciosDB.traslados.bulkPut(data.traslados);
      await serviciosDB.preciosAlmuerzo.bulkPut(data.preciosAlmuerzo);
      await serviciosDB.preciosTraslado.bulkPut(data.preciosTraslado);
      await fullSyncTable(serviciosDB.hoteles, data.hoteles, "id");
      await fullSyncTable(
        serviciosDB.direccionesHotel,
        data.direccionesHotel,
        "idHotel",
      );
      await serviciosDB.ubigeos.bulkPut(data.ubigeos);
    },
  );
}

let pendingRefresh: Promise<ServiciosData> | null = null;

export function refreshServiciosData(): Promise<ServiciosData> {
  if (pendingRefresh) return pendingRefresh;

  pendingRefresh = fetchServiciosFromApi()
    .then((data) => persistServiciosData(data).then(() => data))
    .finally(() => {
      pendingRefresh = null;
    });

  return pendingRefresh;
}

export function queueServiciosRefresh() {
  void refreshServiciosData().catch((error) => {
    console.error("Error al refrescar servicios locales", error);
  });
}
