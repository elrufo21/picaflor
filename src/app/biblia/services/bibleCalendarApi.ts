import { API_BASE_URL } from "@/shared/config/api";
import { parseCanalPayload } from "@/app/fullday/hooks/canalUtils";
import { apiRequest } from "@/shared/helpers/apiRequest";

export type BibleCalendarEvent = {
  id: string;
  creatorId: string;
  date: string;
  time: string;
  title: string;
  color: string;
  cellColors: Record<string, { background?: string; text?: string }>;
  monitored: boolean;
  idioma: string;
  pax: string;
  noteId: string;
  service: string;
  counterId: string;
  auxiliarId: string;
  clientId: string;
  transportId: string;
  guideId: string;
  destination: string;
  telefono: string;
  observacion: string;
  estado: string;
};

export type BibleCalendarCatalogOption = { id: string; label: string };

export type PendingGuide = { id: string; date: string; time: string; service: string };
export type GuideAlertSettings = { dias: number; minutos: number };
export const GUIDE_ALERT_SETTINGS_CHANGED = "picaflor:guide-alert-settings-changed";

const settingsEndpoint = `${API_BASE_URL}/Programacion/biblia-config-alerta-guias`;

export const getGuideAlertSettings = async (): Promise<GuideAlertSettings> => {
  const data = await apiRequest<string>({ url: settingsEndpoint });
  const parts = typeof data === "string" ? data.split("|") : [];
  const [dias, minutos] = parts.map(Number);
  if (parts.length !== 2 || !Number.isInteger(dias) || dias < 0 || dias > 36500 ||
      !Number.isInteger(minutos) || minutos < 1 || minutos > 1440) {
    throw new Error("La configuración de alertas no es válida.");
  }
  return { dias, minutos };
};

export const saveGuideAlertSettings = async (settings: GuideAlertSettings) => {
  await apiRequest({ url: settingsEndpoint, method: "PUT", data: settings });
  window.dispatchEvent(new Event(GUIDE_ALERT_SETTINGS_CHANGED));
};

export type BibleCalendarCatalogs = {
  products: BibleCalendarCatalogOption[];
  counters: BibleCalendarCatalogOption[];
  canales: BibleCalendarCatalogOption[];
  transportes: BibleCalendarCatalogOption[];
  guias: BibleCalendarCatalogOption[];
};

export type SaveBibleCalendarEvent = {
  id?: string;
  date: string;
  time: string;
  title: string;
  monitored: boolean;
  idioma: string;
  pax: string;
  noteId: string;
  service: string;
  counterId: string;
  auxiliarId: string;
  clientId: string;
  transportId: string;
  guideId: string;
  destination: string;
  telefono: string;
  observacion: string;
  estado: string;
  cellColors?: Record<string, { background?: string; text?: string }>;
  usuarioId?: number;
};

const endpoint = `${API_BASE_URL}/Programacion/biblia-calendario`;
const colors = ["bg-sky-600", "bg-violet-600", "bg-emerald-600", "bg-amber-600"];

const sanitize = (value: string | number | undefined | null) =>
  String(value ?? "").replace(/[|¬]/g, " ").trim();

const parseCellColors = (value: string | undefined) =>
  (value ?? "").replace(/Â/g, "").split(",").reduce<Record<string, { background?: string; text?: string }>>((colors, pair) => {
    const [column, background, text] = pair.split(":");
    if (column && (background || text)) {
      colors[column] = {
        ...(background ? { background } : {}),
        ...(text ? { text } : {}),
      };
    }
    return colors;
  }, {});

const serializeCellColors = (colors?: Record<string, { background?: string; text?: string }>) =>
  Object.entries(colors ?? {})
    .filter(([, style]) => style.background || style.text)
    .map(([column, style]) => `${column}:${style.background ?? ""}:${style.text ?? ""}`)
    .join(",");

const parseResponse = (raw: string) => {
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "string" ? parsed : parsed;
  } catch {
    return raw;
  }
};

const execute = async (valores: string) => {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ valores }),
  });
  const raw = (await response.text()).trim();
  const parsed = parseResponse(raw);
  const data = typeof parsed === "string" ? parsed : raw;

  if (!response.ok || data.startsWith("ERROR|")) {
    throw new Error(data.replace(/^ERROR\|?/, "") || "No se pudo completar la operación.");
  }

  return data;
};

export const listPendingGuides = async (usuarioId: number, todos = false): Promise<PendingGuide[]> => {
  const response = await fetch(`${API_BASE_URL}/Programacion/biblia-guias-pendientes?usuarioId=${usuarioId}&todos=${todos}`);
  const raw = (await response.text()).trim();
  const parsed = parseResponse(raw);
  const data = typeof parsed === "string" ? parsed : raw;
  if (!response.ok || data.startsWith("ERROR|")) {
    throw new Error(data.replace(/^ERROR\|?/, "") || "No se pudieron consultar los guías pendientes.");
  }
  if (!data) throw new Error("La consulta de guías pendientes no devolvió una respuesta válida.");
  if (data === "~") return [];
  return data.split("¬").flatMap((row) => {
    const [id, date, time, service] = row.split("|");
    return id && date ? [{ id, date, time: time || "", service: service || "" }] : [];
  });
};

export const listBibleCalendarEvents = async (from: string, to: string): Promise<BibleCalendarEvent[]> => {
  const data = await execute(`LISTAR|${from}|${to}`);
  if (!data || data === "~") return [];

  return data.split("¬").flatMap((row, index) => {
    const fields = row.split("|");
    const id = fields[0]?.trim();
    const date = fields[1]?.trim();
    if (!id || !date) return [];

    return [{
      id,
      creatorId: fields[27]?.trim() || "",
      date,
      time: fields[2]?.trim() || "09:00",
      title: fields[3]?.trim() || "",
      color: colors[index % colors.length],
      cellColors: parseCellColors(fields[26]?.trim()),
      monitored: fields[4]?.trim() === "1",
      counterId: fields[5]?.trim() === "0" ? "" : fields[5]?.trim() || "",
      service: fields[8]?.trim() || "",
      idioma: fields[9]?.trim() || "",
      pax: fields[10]?.trim() === "0" ? "" : fields[10]?.trim() || "",
      clientId: fields[12]?.trim() || "",
      noteId: fields[14]?.trim() || "",
      auxiliarId: fields[15]?.trim() || "",
      transportId: fields[18]?.trim() || "",
      guideId: fields[20]?.trim() || "",
      observacion: fields[22]?.trim() || "",
      estado: fields[23]?.trim() || "ACTIVO",
      destination: fields[24]?.trim() || "",
      telefono: fields[25]?.trim() || "",
    }];
  });
};

export const saveBibleCalendarEvent = async ({
  id, date, time, title, monitored, idioma, pax, noteId, service, counterId, auxiliarId, clientId,
  transportId, guideId, observacion, estado, usuarioId, destination, telefono, cellColors,
}: SaveBibleCalendarEvent) => {
  if (!noteId.trim()) throw new Error("La LQ es obligatoria.");

  const values = [
    "GUARDAR", id ?? "", date, time, title, monitored ? "1" : "0", idioma, pax, noteId, service,
    counterId, auxiliarId, clientId, transportId, guideId, observacion, estado,
    usuarioId && usuarioId > 0 ? usuarioId : "", destination, telefono, serializeCellColors(cellColors),
  ].map(sanitize);
  return execute(values.join("|"));
};

export const deleteBibleCalendarEvent = async (id: string, usuarioId?: number) =>
  execute(`ELIMINAR|${sanitize(id)}|${usuarioId && usuarioId > 0 ? sanitize(usuarioId) : ""}`);

const loadCatalog = async (path: string) => {
  const response = await fetch(`${API_BASE_URL}${path}`, { headers: { accept: "application/json, text/plain" } });
  if (!response.ok) throw new Error(`No se pudo cargar ${path}.`);
  return parseResponse(await response.text());
};

const asOption = (id: unknown, label: unknown): BibleCalendarCatalogOption | null => {
  const normalizedId = String(id ?? "").trim();
  const normalizedLabel = String(label ?? "").trim();
  return normalizedId && normalizedLabel ? { id: normalizedId, label: normalizedLabel } : null;
};

const asRows = (payload: unknown) => Array.isArray(payload) ? payload as Record<string, unknown>[] : [];

const isExternalUser = (row: Record<string, unknown>) =>
  String(row.tipoUsuario ?? row.TipoUsuario ?? "").trim().toUpperCase() === "EXTERNO" ||
  ["1", "true"].includes(String(row.usuarioExterno ?? row.UsuarioExterno ?? row.esExterno ?? "").trim().toLowerCase());

const isActiveUser = (row: Record<string, unknown>) =>
  String(row.usuarioEstado ?? row.UsuarioEstado ?? row.estado ?? row.Estado ?? "").trim().toUpperCase() === "ACTIVO";

const counterLabel = (row: Record<string, unknown>) => {
  const firstName = String(row.nombres ?? row.Nombres ?? "").trim().split(/\s+/)[0];
  const firstLastName = String(row.apellidos ?? row.Apellidos ?? "").trim().split(/\s+/)[0];
  return [firstName, firstLastName].filter(Boolean).join(" ") || String(row.nombre ?? row.Nombre ?? row.usuarioAlias ?? row.UsuarioAlias ?? "").trim();
};

export const loadBibleCalendarCatalogs = async (): Promise<BibleCalendarCatalogs> => {
  const [products, counters, canales, transportes, guias] = await Promise.all([
    loadCatalog("/Productos/listaPro?companiaId=1").catch(() => []),
    loadCatalog("/UsuariosCrud/list?estado=ACTIVO").catch(() => []),
    loadCatalog("/Programacion/traerCanalVentaDetalle").catch(() => []),
    loadCatalog("/Transporte/list").catch(() => []),
    loadCatalog("/Guia/list").catch(() => []),
  ]);

  return {
    products: asRows(products).flatMap((row) => {
      const option = asOption(row.id ?? row.idProducto ?? row.IdProducto, row.descripcion ?? row.productoNombre ?? row.ProductoNombre);
      return option ? [option] : [];
    }),
    counters: asRows(counters).flatMap((row) => {
      if (!isActiveUser(row) || isExternalUser(row)) return [];
      const option = asOption(row.usuarioID ?? row.UsuarioID, counterLabel(row));
      return option ? [option] : [];
    }),
    canales: parseCanalPayload(canales).flatMap((item) => {
      const option = asOption(item.value, item.label);
      return option ? [option] : [];
    }),
    transportes: asRows(transportes).flatMap((row) => {
      const option = asOption(row.idTransporte ?? row.IdTransporte, row.nombreTransporte ?? row.NombreTransporte);
      return option ? [option] : [];
    }),
    guias: asRows(guias).flatMap((row) => {
      const option = asOption(row.idGuia ?? row.IdGuia, row.nombre ?? row.Nombre);
      return option ? [option] : [];
    }),
  };
};
