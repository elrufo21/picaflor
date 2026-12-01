import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Plus, Calendar, RefreshCw, Trash2 } from "lucide-react";

import DndTable from "../../../components/dataTabla/DndTable";
import { usePackageStore } from "../store/cityTourStore";
import {
  fetchEgresos,
  fetchTotalImpuestosIslas,
  guardarEgresos,
} from "../services/cityTourApi";
import { serviciosDB } from "@/app/db/serviciosDB";
import { refreshServiciosData } from "@/app/db/serviciosSync";
import { showToast } from "../../../components/ui/AppToast";
import { useDialogStore } from "@/app/store/dialogStore";
import { useModulePermissionsStore } from "@/app/auth/store/modulePermissions.store";
import { useAuthStore } from "@/app/auth/store/auth.store";
import { useSubmodulePermissionsStore } from "@/app/auth/store/submodulePermissions.store";
import { useGuias } from "../../mantenimiento/guides/hooks/useGuias";
import { useTransportes } from "../../mantenimiento/transport/hooks/useTransportes";

/* =========================
   HELPERS
========================= */

// 🔥 PARSER BACKEND → TABLE
function parsePackages(raw: any) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== "string") return [];

  const rows = raw
    .split("¬")
    .map((r) => r.trim())
    .filter(Boolean);

  return rows
    .map((row) => {
      const cols = row.split("|");
      if (cols.length < 7) return null;

      const [
        id,
        destino,
        fecha,
        cantTotalPax,
        cantMaxPax,
        disponibles,
        estado,
        region,
        accionTexto,
        idDetalle,
        transporte,
        guia,
      ] = cols;

      return {
        id: Number(id),
        idProducto: Number(id),
        destino,
        fecha,
        cantTotalPax: Number(cantTotalPax),
        cantMaxPax: Number(cantMaxPax),
        disponibles: Number(disponibles),
        estado,
        region,
        accionTexto,
        idDetalle: Number(idDetalle),
        transporte: transporte ?? "",
        guia: guia ?? "",
      };
    })
    .filter(Boolean);
}

/* =========================
   TYPES
========================= */

type CantMaxChange = {
  idDetalle: number;
  cantMax: number;
};

type ProgramacionEditChange = {
  idDetalle: number;
  cantMax: number;
  transporte: string;
  guia: string;
};

type OperationDraft = {
  id: string;
  tipo: "TRANSPORTE" | "GUIA" | "LIBRE";
  concepto: string;
  precio: string;
};

const newOperation = (
  tipo: OperationDraft["tipo"] = "LIBRE",
  concepto = "",
): OperationDraft => ({
  id: `${Date.now()}-${Math.random()}`,
  tipo,
  concepto,
  precio: "",
});

const OPERATION_CONCEPTS = [
  "INGRESO",
  "MOV 1",
  "MOV 2",
  "GUIA 1",
  "TC",
  "GUIA HUGO",
  "EXTERNOS",
  "ISLAS",
  "IMPUESTOS",
  "ALMUERZOS",
  "TUBULARES",
  "TUB SUNSET",
] as const;

const toApiDate = (value?: string) => {
  const match = String(value ?? "").match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return match
    ? `${match[3]}-${match[2]}-${match[1]}`
    : String(value ?? "").slice(0, 10);
};

/* =========================
   COMPONENT
========================= */

const PackageList = () => {
  const BTN_ADD_SUBMODULE_CODE =
    "citytour.programacion_liquidaciones.btn_agregar";
  const BTN_SAVE_SUBMODULE_CODE =
    "citytour.programacion_liquidaciones.btn_guardar";
  const BTN_EGRESOS_SUBMODULE_CODE =
    "citytour.programacion_liquidaciones.btn_egresos";
  const BTN_UTILIDAD_SUBMODULE_CODE =
    "citytour.programacion_liquidaciones.btn_utilidad";

  /* =========================
     STATES
  ========================= */

  const [productId, setProductId] = useState<string>("");
  const [productos, setProductos] = useState<any[]>([]);
  const [destino, setDestino] = useState<string>("");
  const [selectedPackages, setSelectedPackages] = useState<any[]>([]);
  const [cantMaxChanges, setCantMaxChanges] = useState<CantMaxChange[]>([]);
  const { guias } = useGuias();
  const { transportes } = useTransportes();

  const inputRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const operationPriceRefs = useRef<Record<string, HTMLInputElement | null>>(
    {},
  );
  const userAreaId = useAuthStore((state) => String(state.user?.areaId ?? ""));
  const authUser = useAuthStore((state) => state.user);
  const canViewListado = authUser?.isExternal !== true;
  const canAccessAction = useModulePermissionsStore(
    (state) => state.canAccessAction,
  );
  const { canAccessSubmodule, canAccessSubmoduleAction, allowedSubmodules } =
    useSubmodulePermissionsStore();
  const hasSubmoduleActionRules =
    String(authUser?.rawSubmoduleActions ?? "").trim().length > 0;
  const hasSubmodulePermissions = allowedSubmodules.length > 0;
  const canCreateProgramacion = hasSubmoduleActionRules
    ? canAccessSubmoduleAction(BTN_ADD_SUBMODULE_CODE, "create")
    : hasSubmodulePermissions
      ? canAccessSubmodule(BTN_ADD_SUBMODULE_CODE)
      : canAccessAction("citytour", "create");
  const canEditProgramacion = hasSubmoduleActionRules
    ? canAccessSubmoduleAction(BTN_SAVE_SUBMODULE_CODE, "edit")
    : hasSubmodulePermissions
      ? canAccessSubmodule(BTN_SAVE_SUBMODULE_CODE)
      : canAccessAction("citytour", "edit");
  const canManageEgresos = hasSubmoduleActionRules
    ? canAccessSubmoduleAction(BTN_EGRESOS_SUBMODULE_CODE, "edit")
    : hasSubmodulePermissions
      ? canAccessSubmodule(BTN_EGRESOS_SUBMODULE_CODE)
      : canAccessAction("citytour", "edit");
  const canViewUtilidad = hasSubmoduleActionRules
    ? canAccessSubmoduleAction(BTN_UTILIDAD_SUBMODULE_CODE, "read")
    : hasSubmodulePermissions
      ? canAccessSubmodule(BTN_UTILIDAD_SUBMODULE_CODE)
      : canAccessAction("citytour", "read");

  const {
    packages,
    loadPackages,
    loading,
    loadServiciosFromDB,
    createProgramacion,
    deleteProgramacion,
    editarCantMax,
    date,
    setDate,
    setSelectedFullDayName,
  } = usePackageStore();
  const navigate = useNavigate();
  const openDialog = useDialogStore((state) => state.openDialog);

  const location = useLocation();
  const refreshKey =
    location.state && typeof location.state === "object"
      ? (location.state as { refresh?: unknown }).refresh
      : undefined;
  useEffect(() => {
    let canceled = false;

    const refreshServices = async () => {
      try {
        await refreshServiciosData();
        await loadServiciosFromDB();
        const data = await serviciosDB.productosCityTourOrdena.toArray();
        if (!canceled) {
          setProductos(data);
        }
      } catch (err) {
        console.error("Error recargando servicios de City Tour", err);
      }
    };

    refreshServices();

    return () => {
      canceled = true;
    };
  }, [location.pathname, loadServiciosFromDB]);

  useEffect(() => {
    loadPackages(date);
  }, [date, loadPackages]);

  useEffect(() => {
    if (!refreshKey) return;
    loadPackages(date);
  }, [date, loadPackages, refreshKey]);

  useEffect(() => {
    setCantMaxChanges([]);
    setSelectedPackages([]);
  }, [packages]);

  const parsedPackages = useMemo(() => parsePackages(packages), [packages]);
  const tableData = parsedPackages;

  const handleRowClick = useCallback(
    (row: { id?: number }) => {
      if (row?.id) {
        navigate(`/citytour/${row.id}/passengers/new`);
      }
    },
    [navigate],
  );

  const handleListadoClick = useCallback(
    (row: {
      id?: number;
      idProducto?: number;
      destino?: string;
      transporte?: string;
      guia?: string;
    }) => {
      const idProducto = row?.idProducto ?? row?.id;
      if (!idProducto) return;
      setSelectedFullDayName(row?.destino ?? "");
      navigate(`/citytour/${idProducto}/listado`, {
        state: {
          transporte: row?.transporte ?? "",
          guia: row?.guia ?? "",
        },
      });
    },
    [navigate, setSelectedFullDayName],
  );

  const handleCantMaxChange = (value: number, row: any) => {
    const idDetalle = row.original.idDetalle;

    setCantMaxChanges((prev) => {
      const exists = prev.find((p) => p.idDetalle === idDetalle);

      if (exists) {
        return prev.map((p) =>
          p.idDetalle === idDetalle ? { ...p, cantMax: value } : p,
        );
      }

      return [
        ...prev,
        {
          idDetalle,
          cantMax: value,
        },
      ];
    });
  };

  const handleOperacionesClick = async (row: any) => {
    const idProducto = Number(row.idProducto ?? row.id);
    const fecha = toApiDate(row.fecha);
    if (!idProducto || !fecha) return;

    let initialEntries: OperationDraft[] = [
      newOperation("TRANSPORTE"),
      newOperation("GUIA"),
      newOperation("LIBRE", "INGRESO"),
    ];

    let totalImpuestos = 0;
    try {
      const [egresos, impuestos] = await Promise.all([
        fetchEgresos(idProducto, fecha),
        fetchTotalImpuestosIslas(idProducto, fecha),
      ]);
      totalImpuestos = impuestos;
      if (egresos.length) {
        initialEntries = egresos.map((egreso) => {
          const concepto = egreso.concepto;
          const normalized = concepto.trim().toLowerCase();
          const tipo = transportes.some(
            (item) => item.nombreTransporte.trim().toLowerCase() === normalized,
          )
            ? "TRANSPORTE"
            : guias.some(
                  (item) => item.nombre.trim().toLowerCase() === normalized,
                )
              ? "GUIA"
              : "LIBRE";
          return {
            id: String(egreso.idEgreso),
            tipo,
            concepto,
            precio:
              concepto === "IMPUESTOS"
                ? String(totalImpuestos)
                : String(egreso.monto),
          };
        });
      }
    } catch (error) {
      showToast({
        title: "No se pudieron cargar los egresos",
        description:
          error instanceof Error ? error.message : "Inténtalo nuevamente.",
        type: "error",
      });
      return;
    }

    openDialog({
      title: `Egresos · ${row.destino || "City Tour"}`,
      description: `Fecha: ${row.fecha || date}`,
      size: "lg",
      confirmLabel: canEditProgramacion ? "Guardar" : "Cerrar",
      showCancel: canEditProgramacion,
      cancelLabel: "Cancelar",
      initialPayload: { entries: initialEntries },
      content: ({ payload, setPayload }) => {
        const entries = Array.isArray(payload.entries)
          ? (payload.entries as OperationDraft[])
          : [];
        const updateEntries = (nextEntries: OperationDraft[]) =>
          setPayload({ ...payload, entries: nextEntries });
        const total = entries.reduce(
          (sum, entry) => sum + (Number(entry.precio) || 0),
          0,
        );

        return (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[460px] text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Concepto</th>
                    <th className="px-3 py-2">Precio (S/)</th>
                    <th className="w-12 px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => {
                    const availableTransportes = transportes.filter(
                      (item) =>
                        item.activo &&
                        (!row.region ||
                          item.region.trim().toLowerCase() ===
                            String(row.region).trim().toLowerCase()),
                    );
                    const availableGuias = guias.filter(
                      (item) =>
                        item.activo &&
                        (!row.region ||
                          item.region.trim().toLowerCase() ===
                            String(row.region).trim().toLowerCase()),
                    );
                    const options =
                      entry.tipo === "TRANSPORTE"
                        ? (availableTransportes.length
                            ? availableTransportes
                            : transportes.filter((item) => item.activo)
                          ).map((item) => item.nombreTransporte)
                        : entry.tipo === "GUIA"
                          ? (availableGuias.length
                              ? availableGuias
                              : guias.filter((item) => item.activo)
                            ).map((item) => item.nombre)
                          : OPERATION_CONCEPTS;
                    const updateEntry = (change: Partial<OperationDraft>) =>
                      updateEntries(
                        entries.map((item) =>
                          item.id === entry.id ? { ...item, ...change } : item,
                        ),
                      );

                    return (
                      <tr key={entry.id} className="border-t border-slate-100">
                        <td className="px-3 py-2">
                          <select
                            value={entry.concepto}
                            disabled={!canEditProgramacion}
                            onChange={(event) => {
                              const concepto = event.target.value;
                              updateEntry({
                                concepto,
                                precio:
                                  concepto === "IMPUESTOS"
                                    ? String(totalImpuestos)
                                    : "",
                              });
                              requestAnimationFrame(() =>
                                operationPriceRefs.current[entry.id]?.focus(),
                              );
                            }}
                            className="w-full rounded-md border border-slate-300 px-2 py-1.5"
                          >
                            <option value="">
                              Seleccione{" "}
                              {entry.tipo === "TRANSPORTE"
                                ? "transporte"
                                : entry.tipo === "GUIA"
                                  ? "guía"
                                  : "concepto"}
                            </option>
                            {options.map((name) => (
                              <option key={name} value={name}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={entry.precio}
                            ref={(element) => {
                              operationPriceRefs.current[entry.id] = element;
                            }}
                            disabled={!canEditProgramacion}
                            readOnly={entry.concepto === "IMPUESTOS"}
                            onChange={(event) =>
                              updateEntry({ precio: event.target.value })
                            }
                            onKeyDown={(event) => {
                              const direction =
                                event.key === "ArrowUp"
                                  ? -1
                                  : event.key === "ArrowDown"
                                    ? 1
                                    : 0;
                              if (!direction) return;
                              const next =
                                entries[
                                  entries.findIndex(
                                    (item) => item.id === entry.id,
                                  ) + direction
                                ];
                              if (!next) return;
                              event.preventDefault();
                              operationPriceRefs.current[next.id]?.focus();
                            }}
                            className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-right read-only:bg-slate-100"
                          />
                        </td>
                        <td className="px-3 py-2 text-center">
                          <button
                            type="button"
                            disabled={
                              !canEditProgramacion || entries.length === 1
                            }
                            onClick={() =>
                              updateEntries(
                                entries.filter((item) => item.id !== entry.id),
                              )
                            }
                            className="text-rose-600 hover:text-rose-800 disabled:cursor-not-allowed disabled:opacity-30"
                            title="Quitar"
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t-2 border-slate-200 bg-slate-50">
                  <tr>
                    <td className="px-3 py-3 text-right text-sm font-semibold text-slate-700">
                      Total
                    </td>
                    <td className="px-3 py-3 text-right text-base font-bold text-slate-900">
                      S/ {total.toFixed(2)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
            {canEditProgramacion && (
              <button
                type="button"
                onClick={() => updateEntries([...entries, newOperation()])}
                className="inline-flex items-center gap-2 rounded-lg border border-sky-200 px-3 py-2 text-sm font-medium text-sky-700 hover:bg-sky-50"
              >
                <Plus size={16} /> Agregar concepto
              </button>
            )}
          </div>
        );
      },
      onConfirm: async (payload) => {
        if (!canEditProgramacion) return true;
        const entries = Array.isArray(payload.entries)
          ? (payload.entries as OperationDraft[])
          : [];
        const invalidEntry = entries.some(
          (entry) =>
            !entry.concepto.trim() ||
            !entry.precio.trim() ||
            !Number.isFinite(Number(entry.precio)) ||
            Number(entry.precio) < 0,
        );
        if (invalidEntry) {
          showToast({
            title: "Completa las operaciones",
            description: "Completa el concepto y registra un precio válido.",
            type: "warning",
          });
          return false;
        }

        try {
          await guardarEgresos({
            idProducto,
            fecha,
            usuario:
              authUser?.displayName?.trim() || authUser?.username || "sistema",
            egresos: entries.map((entry) => ({
              concepto: entry.concepto.trim(),
              monto: Number(entry.precio),
            })),
          });
          showToast({
            title: "Egresos registrados",
            description: "Los egresos quedaron guardados.",
            type: "success",
          });
          return true;
        } catch (error) {
          showToast({
            title: "No se pudieron guardar los egresos",
            description:
              error instanceof Error ? error.message : "Inténtalo nuevamente.",
            type: "error",
          });
          return false;
        }
      },
    });
  };

  const handleUtilidadClick = (row: any) => {
    navigate("/citytour/utilidad", {
      state: { fullDay: row, isCityTour: true },
    });
  };

  const handleGuardarCambios = async () => {
    if (!canEditProgramacion) {
      showToast({
        title: "Sin permiso",
        description: "No tienes permiso para guardar cambios en este módulo.",
        type: "warning",
      });
      return;
    }

    if (cantMaxChanges.length === 0) {
      showToast({
        title: "Sin cambios",
        description: "No hay cambios para guardar",
        type: "info",
      });
      return;
    }

    try {
      const changedIds = new Set<number>([
        ...cantMaxChanges.map((x) => x.idDetalle),
      ]);

      const rowsById = new Map<number, any>(
        tableData.map((row: any) => [row.idDetalle ?? row.id, row]),
      );

      const payload: ProgramacionEditChange[] = Array.from(changedIds).map(
        (idDetalle) => {
          const row = rowsById.get(idDetalle);
          const maxChange = cantMaxChanges.find(
            (x) => x.idDetalle === idDetalle,
          );
          const cantMax = Number(maxChange?.cantMax ?? row?.cantMaxPax ?? 0);

          return {
            idDetalle,
            cantMax: Number.isFinite(cantMax) ? cantMax : 0,
            transporte: String(row?.transporte ?? "").trim(),
            guia: String(row?.guia ?? "").trim(),
          };
        },
      );

      await editarCantMax(payload, date);
      setCantMaxChanges([]);
      showToast({
        title: "Guardado",
        description: "Cambios guardados correctamente",
        type: "success",
      });
    } catch (e: any) {
      showToast({ title: "Error", description: e.message, type: "error" });
    }
  };

  const handleAddServicio = async () => {
    if (!canCreateProgramacion) {
      showToast({
        title: "Sin permiso",
        description: "No tienes permiso para agregar en este módulo.",
        type: "warning",
      });
      return;
    }

    if (!productId) {
      showToast({
        title: "Atención",
        description: "Seleccione un producto",
        type: "warning",
      });
      return;
    }

    try {
      const result = await createProgramacion({
        idProducto: Number(productId),
        destino,
        fecha: date,
        cantMax: 0,
        region: "SUR",
      });
      if (result === "EXISTE") {
        showToast({
          title: "Error",
          description: "Ya existe este registro",
          type: "error",
        });
        return;
      }
      /* showToast({
        title: "Éxito",
        description: "Se agrego el registro correctamente",
        type: "success",
      });*/
    } catch (e: any) {
      showToast({ title: "Error", description: e.message, type: "error" });
    }
  };
  const { user } = useAuthStore();
  const isExternalUser = useMemo(() => {
    const tipoUsuario = String(user?.tipoUsuario ?? "")
      .trim()
      .toUpperCase();
    const externalFlag = user?.isExternal === true;
    const canalVentaId = Number(user?.canalVentaId ?? 0);

    return (
      tipoUsuario === "EXTERNO" ||
      externalFlag ||
      (Number.isFinite(canalVentaId) && canalVentaId > 0)
    );
  }, [user]);
  const columns = useMemo(
    () => [
      { accessorKey: "destino", header: "Destino" },
      { accessorKey: "fecha", header: "Fecha" },
      {
        accessorKey: "cantTotalPax",
        header: "Total Pax",
        meta: { align: "center" },
      },
      {
        accessorKey: "cantMaxPax",
        header: "Max Pax",
        meta: { align: "center" },
        cell: ({ row, table }: any) => {
          const rowIndex = row.index;
          const rowId = row.original.idDetalle ?? row.original.id;

          return (
            <input
              ref={(el) => {
                inputRefs.current[rowIndex] = el;
              }}
              type="number"
              min={0}
              disabled={!canEditProgramacion}
              readOnly={!canEditProgramacion}
              tabIndex={canEditProgramacion ? 0 : -1}
              defaultValue={
                row.original.cantMaxPax === 0 ? "" : row.original.cantMaxPax
              }
              onClick={(e) => e.stopPropagation()}
              onBlur={(e) => {
                if (!canEditProgramacion) return;
                handleCantMaxChange(Number(e.target.value), row);
              }}
              onKeyDown={(e) => {
                if (!canEditProgramacion) return;
                if (e.key === "ArrowDown" || e.key === "Enter") {
                  e.preventDefault();
                  const next = inputRefs.current[rowIndex + 1];
                  next?.focus();
                }

                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  const prev = inputRefs.current[rowIndex - 1];
                  prev?.focus();
                }
              }}
              className={`w-20 text-center border border-slate-300 rounded-md px-2 py-1 text-sm
          focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
            canEditProgramacion
              ? ""
              : "bg-slate-100 text-slate-500 cursor-not-allowed"
          }`}
            />
          );
        },
      },

      {
        accessorKey: "disponibles",
        header: "Disponibles",
        meta: { align: "center" },
      },
      {
        id: "action",
        header: "Acciones",
        meta: { align: "center" },
        cell: ({ row }: any) => (
          <div className="flex flex-wrap justify-center gap-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (row.original.estado === "BLOQUEADO") return;
                handleRowClick({ id: row.original.id });
              }}
              className={`w-28 px-3 py-1.5 rounded-lg text-xs font-semibold
                ${
                  row.original.estado === "BLOQUEADO"
                    ? "bg-red-100 text-red-700 hover:bg-red-200"
                    : "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                }`}
            >
              {row.original.estado}
            </button>
            {canViewListado && <button
              onClick={(e) => {
                e.stopPropagation();
                if (Number(row.original.cantTotalPax) === 0) return;
                handleListadoClick(row.original);
              }}
              className={`w-28 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-100 text-emerald-700 hover:bg-emerald-200
                `}
            >
              {row.original.accionTexto}
            </button>}
            {canManageEgresos && (
              <button
                onClick={(event) => {
                  event.stopPropagation();
                  handleOperacionesClick(row.original);
                }}
                className="rounded-lg bg-sky-100 px-3 py-1.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-200"
              >
                EGRESOS
              </button>
            )}
            {canViewUtilidad && (
              <button
                onClick={(event) => {
                  event.stopPropagation();
                  handleUtilidadClick(row.original);
                }}
                className="rounded-lg bg-violet-100 px-3 py-1.5 text-xs font-semibold text-violet-700 transition hover:bg-violet-200"
              >
                UTILIDAD
              </button>
            )}
          </div>
        ),
      },
    ],
    [
      canEditProgramacion,
      canManageEgresos,
      canViewListado,
      canViewUtilidad,
      handleRowClick,
      handleListadoClick,
      guias,
      transportes,
    ],
  );

  const confirmDeleteSelected = useCallback(() => {
    if (selectedPackages.length === 0) {
      return;
    }

    openDialog({
      title: "Eliminar registros",
      size: "sm",
      confirmLabel: "Eliminar",
      cancelLabel: "Cancelar",
      onConfirm: async () => {
        try {
          for (const pkg of selectedPackages) {
            const idToDelete = pkg.idDetalle ?? pkg.id;
            await deleteProgramacion(idToDelete, date);
          }

          setSelectedPackages([]);
        } catch (err) {
          console.error("Error eliminando:", err);
        }
      },
      content: () => (
        <p className="text-sm text-slate-700">
          Deseas eliminar{" "}
          {selectedPackages.length === 1 ? "este registro" : "estos registros"}?
          <br />
          Esta accion no se puede deshacer.
        </p>
      ),
    });
  }, [selectedPackages, deleteProgramacion, date, openDialog]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable;

      if (isInput) return;

      if (e.key === "Delete" || e.key === "Backspace") {
        confirmDeleteSelected();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [confirmDeleteSelected]);
  return (
    <div className="w-full">
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
        <div className="flex flex-col gap-4 w-full md:flex-row md:items-end">
          {/* FECHA */}
          <div className="w-full sm:w-auto">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Fecha
            </label>
            <div className="relative">
              <Calendar
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={16}
              />
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border rounded-lg"
              />
            </div>
          </div>

          {/* DESTINO */}
          {!isExternalUser && (
            <div className="w-full md:max-w-xs">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Destino
              </label>
              <select
                value={productId}
                onChange={(e) => {
                  const i = e.target.selectedIndex;
                  setDestino(e.target.options[i].text);
                  setProductId(e.target.value);
                }}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              >
                <option value="">Seleccione</option>
                {productos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* AGREGAR */}
          {canCreateProgramacion && (
            <button
              onClick={handleAddServicio}
              className="
              w-full md:w-auto
              px-4 py-2
              bg-emerald-600 text-white
              rounded-lg
              hover:bg-emerald-700
              transition
              flex justify-center
            "
            >
              <Plus size={18} />
            </button>
          )}

          {/* BOTONES DERECHA */}
          <div
            className="
        w-full
        flex gap-2
        flex-col sm:flex-row
        md:ml-auto md:w-auto
      "
          >
            {canEditProgramacion && (
              <button
                onClick={handleGuardarCambios}
                className="
          w-full sm:w-auto
                px-5 py-2
                rounded-lg
                bg-blue-600 text-white
                hover:bg-blue-700
                transition
              "
              >
                Guardar
              </button>
            )}
            <button
              onClick={() => loadPackages(date)}
              title="Refrescar"
              className="
          w-full sm:w-auto
          p-2
          rounded-lg
          bg-emerald-500
          text-slate-100
          hover:bg-emerald-600
          transition
          flex justify-center items-center
        "
            >
              <RefreshCw size={18} />
            </button>
          </div>
        </div>
      </div>

      <DndTable
        data={tableData.filter((c) => c.id)}
        columns={columns}
        isLoading={loading}
        enableRowSelection
        onSelectionChange={setSelectedPackages}
        enableDateFilter={false}
        enableSearching={false}
        enableFiltering={false}
        enableSorting={false}
      />
    </div>
  );
};

export default PackageList;
