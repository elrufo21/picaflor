import {
  AutocompleteControlled,
  SelectControlled,
  TextControlled,
} from "@/components/ui/inputs";
import { useForm } from "react-hook-form";
import { useEffect, useMemo, useState } from "react";
import { useCanalVenta } from "../../hooks/useCanalVenta";
import { showToast } from "@/components/ui/AppToast";
import { useDialogStore } from "@/app/store/dialogStore";
import { usePackageStore } from "../../store/fulldayStore";
import { useAuthStore } from "@/app/auth/store/auth.store";
import type { AuthUser } from "@/app/auth/store/auth.store";
import { AUTH_STORAGE_KEY } from "@/shared/auth/session";
import { API_BASE_URL } from "@/shared/config/api";

type ComercialOption = { value: string; label: string };

const normalizeCanalSearch = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase("es");

const toComercialOption = (user: Record<string, unknown>): ComercialOption | null => {
  if (Number(user.areaId ?? user.AreaId) !== 15) return null;

  const value = String(user.usuarioID ?? user.UsuarioID ?? user.id ?? "").trim();
  const firstWord = (value: unknown) => String(value ?? "").trim().split(/\s+/)[0] ?? "";
  const label = [firstWord(user.nombres ?? user.Nombres), firstWord(user.apellidos ?? user.Apellidos)]
    .filter(Boolean)
    .join(" ") || String(user.usuarioAlias ?? user.UsuarioAlias ?? "").trim();
  return value && label ? { value, label: label.toUpperCase() } : null;
};

const normalizeSessionText = (value: unknown): string =>
  String(value ?? "").trim();

const resolveSessionLockedCanalVenta = (authUser: AuthUser | null) => {
  const currentId = normalizeSessionText(authUser?.canalVentaId);
  const currentName = normalizeSessionText(authUser?.canalVentaNombre);
  if (currentId && currentName) {
    return { canalVentaId: currentId, canalVentaNombre: currentName };
  }

  if (typeof window === "undefined") return null;

  try {
    const rawSession = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!rawSession) return null;

    const parsed = JSON.parse(rawSession) as {
      user?: { canalVentaId?: unknown; canalVentaNombre?: unknown };
    };
    const storedId = normalizeSessionText(parsed?.user?.canalVentaId);
    const storedName = normalizeSessionText(parsed?.user?.canalVentaNombre);
    if (!storedId || !storedName) return null;

    return { canalVentaId: storedId, canalVentaNombre: storedName };
  } catch {
    return null;
  }
};

type CanalVentaDialogValues = {
  label: string;
  contacto: string;
  telefono: string;
  email: string;
};

const CanalVentaDialogForm = ({
  payload,
  setPayload,
}: {
  payload: Partial<CanalVentaDialogValues>;
  setPayload: (next: Record<string, unknown>) => void;
}) => {
  const { control } = useForm<CanalVentaDialogValues>({
    defaultValues: {
      label: String(payload.label ?? ""),
      contacto: String(payload.contacto ?? ""),
      telefono: String(payload.telefono ?? ""),
      email: String(payload.email ?? ""),
    },
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="md:col-span-2">
          <TextControlled<CanalVentaDialogValues>
            name="label"
            control={control}
            label="Nombre"
            placeholder="Ej: AEROMAR TRAVEL"
            required
            size="small"
            onChange={(e) => {
              setPayload({ ...payload, label: e.target.value });
            }}
            disableHistory
          />
        </div>
        <TextControlled<CanalVentaDialogValues>
          name="contacto"
          control={control}
          label="Contacto"
          placeholder="Ej: DIANA"
          required
          size="small"
          onChange={(e) => {
            setPayload({ ...payload, contacto: e.target.value });
          }}
          disableHistory
        />
        <TextControlled<CanalVentaDialogValues>
          name="telefono"
          control={control}
          label="Teléfono"
          placeholder="Ej: 984821760"
          required
          size="small"
          onChange={(e) => {
            setPayload({ ...payload, telefono: e.target.value });
          }}
          disableHistory
        />
        <div className="md:col-span-2">
          <TextControlled<CanalVentaDialogValues>
            name="email"
            control={control}
            label="Email"
            type="email"
            disableAutoUppercase
            placeholder="Ej: contacto@canal.com"
            size="small"
            onChange={(e) => {
              setPayload({ ...payload, email: e.target.value });
            }}
            disableHistory
          />
        </div>
      </div>
    </form>
  );
};

const CanalVentaComponent = ({
  control,
  setValue,
  watch,
  isEditMode = false,
}) => {
  const { isEditing, formData } = usePackageStore();
  const authUser = useAuthStore((state) => state.user);
  const lockedCanalVenta = useMemo(
    () => resolveSessionLockedCanalVenta(authUser),
    [authUser],
  );
  const isCanalVentaLocked = Boolean(lockedCanalVenta);
  const canUseCredit =
    authUser?.permiteLiquidacionCredito === true ||
    String(authUser?.permiteLiquidacionCredito ?? "")
      .trim()
      .toLowerCase() === "true" ||
    String(authUser?.permiteLiquidacionCredito ?? "").trim() === "1";
  const isExternalUser =
    String(authUser?.tipoUsuario ?? "")
      .trim()
      .toUpperCase() === "EXTERNO" ||
    authUser?.isExternal === true ||
    Number(authUser?.canalVentaId ?? 0) > 0;
  const showCreditOption = canUseCredit || isEditMode;
  const canEditFechaViaje = isEditing && isEditMode;
  const { openDialog } = useDialogStore();
  const { canalVentaList, addCanalToList, saveCanalVenta } = useCanalVenta();
  const [comercialOptions, setComercialOptions] = useState<ComercialOption[]>([]);

  useEffect(() => {
    let active = true;
    void fetch(`${API_BASE_URL}/UsuariosCrud/list?estado=ACTIVO`)
      .then((response) => (response.ok ? response.json() : []))
      .then((users: unknown) => {
        if (!active || !Array.isArray(users)) return;
        setComercialOptions(
          users.flatMap((user) => {
            const option = toComercialOption(user as Record<string, unknown>);
            return option ? [option] : [];
          }),
        );
      })
      .catch(() => {
        if (active) setComercialOptions([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedComercial = watch("comercial");
  useEffect(() => {
    const selectedId = String(selectedComercial?.value ?? selectedComercial ?? "").trim();
    if (!selectedId) return;

    const option = comercialOptions.find((item) => item.value === selectedId);
    if (option && option.label !== selectedComercial?.label) {
      setValue("comercial", option);
    }
  }, [comercialOptions, selectedComercial, setValue]);
  const lockedCanalVentaOption = useMemo(() => {
    if (!lockedCanalVenta) return null;

    const canalVentaId = normalizeSessionText(lockedCanalVenta.canalVentaId);
    const canalVentaNombre = normalizeSessionText(
      lockedCanalVenta.canalVentaNombre,
    );

    const foundOption =
      canalVentaList.find(
        (option) =>
          normalizeSessionText(option.value).toLowerCase() ===
            canalVentaId.toLowerCase() ||
          normalizeSessionText(option.label).toLowerCase() ===
            canalVentaNombre.toLowerCase() ||
          normalizeSessionText(option.auxiliar).toLowerCase() ===
            canalVentaNombre.toLowerCase(),
      ) ?? null;

    if (foundOption) {
      return {
        ...foundOption,
        auxiliar: foundOption.auxiliar ?? canalVentaNombre,
      };
    }

    return {
      value: canalVentaId,
      label: canalVentaNombre,
      auxiliar: canalVentaNombre,
    };
  }, [lockedCanalVenta, canalVentaList]);

  useEffect(() => {
    if (!lockedCanalVentaOption) return;

    setValue("canalDeVenta", lockedCanalVentaOption, {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
    setValue(
      "canalVenta",
      lockedCanalVentaOption.auxiliar ?? lockedCanalVentaOption.label,
      {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: true,
      },
    );
    setValue("canalDeVentaTelefono", lockedCanalVentaOption.telefono ?? "", {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
  }, [lockedCanalVentaOption, setValue]);

  const parseCanalId = (value: string) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const normalizeDateInputValue = (value?: unknown): string => {
    const raw = String(value ?? "").trim();
    if (!raw) return "";

    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) return raw.slice(0, 10);

    const slashDate = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (slashDate) {
      const [, day, month, year] = slashDate;
      return `${year}-${month}-${day}`;
    }

    return "";
  };

  const initialFechaViajeFromForm = normalizeDateInputValue(formData?.fechaViaje);

  const minFechaViajeEdicion =
    canEditFechaViaje && isEditMode ? initialFechaViajeFromForm : "";

  const handleAddCanalVenta = () => {
    if (isCanalVentaLocked) return;

    openDialog({
      title: "Nuevo canal de venta",
      description: "Crea un canal de venta sin salir del formulario.",
      size: "md",
      initialPayload: {
        label: "",
        value: "",
        contacto: "",
        telefono: "",
        email: "",
        search: "",
        editingValue: "",
      },
      confirmLabel: "Guardar canal",
      content: ({ payload, setPayload }: any) => (
        <CanalVentaDialogForm payload={payload} setPayload={setPayload} />
      ),
      onConfirm: async (data: any) => {
        const label = String(data.label ?? "").trim();
        const contacto = String(data.contacto ?? "").trim();
        const telefono = String(data.telefono ?? "").trim();
        const email = String(data.email ?? "").trim();
        const editingValue = String(data.editingValue ?? "").trim();

        if (!label) {
          showToast({
            title: "Atención",
            description: "Ingresa el nombre del canal de venta.",
            type: "warning",
          });
          throw new Error("Nombre de canal de venta requerido");
        }

        if (!contacto) {
          showToast({
            title: "Atención",
            description: "Ingresa el contacto del canal de venta.",
            type: "warning",
          });
          throw new Error("Contacto de canal de venta requerido");
        }

        if (!telefono) {
          showToast({
            title: "Atención",
            description: "Ingresa el teléfono del canal de venta.",
            type: "warning",
          });
          throw new Error("Teléfono de canal de venta requerido");
        }

        if (email && !/^[^\s@]+@[^\s@]+\.com$/i.test(email)) {
          showToast({
            title: "Atención",
            description:
              "Si ingresas correo, debe tener un formato válido con @ y .com",
            type: "warning",
          });
          throw new Error("Formato de email inválido");
        }

        try {
          const savedId = await saveCanalVenta({
            idAuxiliar: parseCanalId(editingValue),
            auxiliar: label,
            telefono,
            contacto,
            email,
          });

          const savedOption = {
            label,
            value: String(savedId),
            contacto: contacto || undefined,
            telefono: telefono || undefined,
            email: email || undefined,
            auxiliar: label,
          };

          addCanalToList(savedOption, editingValue);
          setValue("canalDeVenta", savedOption);
          setValue("canalVenta", label);
          setValue("canalDeVentaTelefono", savedOption.telefono ?? "");
          showToast({
            title: "Exito",
            description: `Canal guardado correctamente (ID ${savedId}).`,
            type: "success",
          });
        } catch (error: unknown) {
          const message =
            error instanceof Error ? error.message : String(error ?? "");
          const description =
            message.trim() || "No se pudo guardar el canal de venta.";
          showToast({
            title: "Error",
            description,
            type: "error",
          });
          throw error;
        }
      },
    });
  };

  /**Data para los select */

  const estadoPagoOptions = [
    { value: "CANCELADO", label: "Cancelado" },
    { value: "ACUENTA", label: "A Cuenta" },
    ...(showCreditOption ? [{ value: "CREDITO", label: "Crédito" }] : []),
  ];
  const monedaOptions = [
    { value: "SOLES", label: "Soles" },
    { value: "DOLARES", label: "Dólares" },
  ];
  const grupoOptions = [
    { value: "", label: "SELECCIONE" },
    { value: "COMPARTIDO", label: "COMPARTIDO" },
    { value: "PRIVADO", label: "PRIVADO" },
  ];

  const handleCanalDeVentaChange = (e: any) => {
    setValue("canalDeVentaTelefono", e.telefono);
  };
  return (
    <div className="p-3 space-y-2">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="col-span-2">
          {isExternalUser ? (
            <SelectControlled
              name="grupo"
              control={control}
              label="Grupo"
              options={grupoOptions}
              disabled={!isEditing}
              size="small"
            />
          ) : (
            <AutocompleteControlled
              onValueChange={(value) => {
                handleCanalDeVentaChange(value);

                setTimeout(() => {
                  document
                    .querySelector<HTMLInputElement>("#canalDeVentaTelefono")
                    ?.focus();
                }, 0);
              }}
              name="canalDeVenta"
              options={canalVentaList}
              filterOptions={(options, state) => {
                const query = normalizeCanalSearch(state.inputValue);
                return query
                  ? options.filter((option) =>
                      normalizeCanalSearch(option.label).includes(query),
                    )
                  : options;
              }}
              control={control}
              label="Canal de venta"
              disabled={isCanalVentaLocked}
              inputEndAdornment={
                isCanalVentaLocked ? null :
                <button
                  type="button"
                  className="px-2.5 py-1.5 rounded-md bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700 transition-colors"
                  onClick={handleAddCanalVenta}
                >
                  Nuevo
                </button>
              }
              getOptionLabel={(option: any) => option.label}
              size="small"
              className="w-full"
            />
          )}
        </div>
        <TextControlled
          name="counter"
          control={control}
          label="Counter"
          disabled
          size="small"
        />
        <AutocompleteControlled
          name="comercial"
          control={control}
          label="Comercial"
          options={comercialOptions}
          getOptionLabel={(option: ComercialOption) => option.label}
          isOptionEqualToValue={(option, value) => option.value === value.value}
          disabled={!isEditing}
          size="small"
        />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <TextControlled
          id="canalDeVentaTelefono"
          name="canalDeVentaTelefono"
          control={control}
          label="Teléfono"
          inputProps={{
            "data-focus-next": "#moneda-input",
          }}
          size="small"
        />
        <SelectControlled
          name="moneda"
          control={control}
          label="Moneda"
          options={monedaOptions}
          disabled={!isEditing}
          required
          size="small"
          data-focus-next='input[name="fechaViaje"]'
          inputProps={{ id: "moneda-input" }}
        />
        <TextControlled
          id="fechaViaje"
          name="fechaViaje"
          control={control}
          label="Fecha de viaje"
          type="date"
          size="small"
          disabled={!canEditFechaViaje}
          onChange={(event) => {
            if (!canEditFechaViaje) return;

            const minFechaViaje = minFechaViajeEdicion;
            const nextFechaViaje = normalizeDateInputValue(event.target.value);

            if (minFechaViaje && nextFechaViaje && nextFechaViaje < minFechaViaje) {
              setValue("fechaViaje", minFechaViaje, {
                shouldDirty: true,
                shouldTouch: true,
                shouldValidate: true,
              });
              showToast({
                title: "Validación",
                description:
                  "En modo edición, la fecha de viaje solo puede moverse desde la fecha actual hacia adelante.",
                type: "warning",
              });
            }
          }}
          InputLabelProps={{ shrink: true }}
          inputProps={{
            "data-focus-next": 'input[id="condicion"]',
            min: minFechaViajeEdicion || undefined,
          }}
        />
        <AutocompleteControlled
          id="condicion"
          name="condicion"
          control={control}
          label="Condición"
          onValueChange={(e) => {
            if (e?.value === "ACUENTA" || e?.value === "CREDITO") {
              setValue("acuenta", 0);
              setValue("deposito", 0);
              setValue("efectivo", 0);
            }
            if (e?.value === "CANCELADO") {
              setValue("acuenta", watch("precioTotal"));
              setValue("medioPago", "");
              setValue("entidadBancaria", "-");
              setValue("nroOperacion", "");
            }
            if (e?.value === "ACUENTA" || e?.value === "CREDITO") {
              setValue("medioPago", "");
              setValue("entidadBancaria", "-");
              setValue("nroOperacion", "");
            }
          }}
          options={estadoPagoOptions}
          getOptionLabel={(option: any) => option.label}
          isOptionEqualToValue={(option: any, value: any) =>
            option.value === value.value
          }
          data-focus-next='input[name="nombreCompleto"]'
          size="small"
        />
      </div>
    </div>
  );
};

export default CanalVentaComponent;
