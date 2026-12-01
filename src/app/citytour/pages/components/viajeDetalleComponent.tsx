import { Autocomplete, TextField } from "@mui/material";
import { Controller, useWatch, type UseFormReturn } from "react-hook-form";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePackageData } from "../../hooks/usePackageData";
import { TextControlled } from "@/components/ui/inputs";
import { showToast } from "@/components/ui/AppToast";
import { formatCurrency, roundCurrency } from "@/shared/helpers/formatCurrency";
import { normalizeLegacyXmlPayload } from "@/shared/helpers/normalizeLegacyXmlPayload";
import { usePackageStore } from "../../store/cityTourStore";
import { useParams } from "react-router";
import { useDialogStore } from "@/app/store/dialogStore";
import { useMaintenanceStore } from "@/app/mantenimiento/store/maintenance.store";
import { useAuthStore } from "@/app/auth/store/auth.store";
import HotelFormDialog, {
  type HotelFormValues,
} from "@/app/mantenimiento/hotels/components/HotelFormDialog";
import { serviciosDB, type DireccionHotel } from "@/app/db/serviciosDB";
import { refreshServiciosData } from "@/app/db/serviciosSync";

type ActivityRowKey = "act1" | "act2" | "act3";
type ActivityOption = {
  value: string;
  label: string;
  id?: string;
  precioVenta?: number;
  precioBase?: number;
  precioDol?: number;
  visitas?: string;
};

const ACTIVITY_ROWS: { key: ActivityRowKey; label: string }[] = [
  { key: "act1", label: "Actividad 1" },
  { key: "act2", label: "Actividad 2" },
  { key: "act3", label: "Actividad 3" },
];

const TURNOS = ["AM", "PM"];
const FIXED_ACTIVITY_KEY: ActivityRowKey = "act1";
const HOTEL_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const TURNO_LABEL_PATTERN = /^(.*)\s(AM|PM)$/i;
const sortHotelOptions = (options: { value: string; label: string }[] = []) =>
  [...options].sort((a, b) =>
    String(a.label ?? "").localeCompare(String(b.label ?? ""), "es", {
      sensitivity: "base",
    }),
  );

const ViajeDetalleComponent = ({ control, setValue, getValues, watch }) => {
  const { idProduct } = useParams();
  const { isEditing } = usePackageStore();
  const authUser = useAuthStore((state) => state.user);
  const isExternalUser =
    String(authUser?.tipoUsuario ?? "")
      .trim()
      .toUpperCase() === "EXTERNO" ||
    authUser?.isExternal === true ||
    Number(authUser?.canalVentaId ?? 0) > 0;
  const { openDialog } = useDialogStore();
  const addHotel = useMaintenanceStore((state) => state.addHotel);
  const {
    partidas,
    hoteles,
    horasPartida,
    precioProducto,
    direccionesHotel,
    productosCityTourDetalle,
  } = usePackageData(idProduct, setValue);
  const cantPax = Number(watch("cantPax") || 0);
  const moneda = String(watch("moneda") ?? "PEN")
    .trim()
    .toUpperCase();
  const disponibles = Number(watch("disponibles") ?? 0);
  const prevCantPaxRef = useRef<number | null>(null);
  const prevPuntoPartidaRef = useRef<string | null>(null);
  const otrosPartidasRef = useRef<HTMLInputElement | null>(null);
  const [hotelHistoryUnlocked, setHotelHistoryUnlocked] = useState(false);
  const hotelHistoryFieldNameRef = useRef(
    `nh-hotel-${Math.random().toString(36).slice(2, 10)}`,
  );
  const hotelFormRef = useRef<UseFormReturn<HotelFormValues> | null>(null);
  const [hotelesOptions, setHotelesOptions] = useState<
    { value: string; label: string }[]
  >([]);
  const [direccionesHotelOptions, setDireccionesHotelOptions] = useState<
    DireccionHotel[]
  >([]);
  useEffect(() => {
    setHotelesOptions(sortHotelOptions(hoteles ?? []));
  }, [hoteles]);
  useEffect(() => {
    setDireccionesHotelOptions(direccionesHotel ?? []);
  }, [direccionesHotel]);
  const productOptions = useMemo<ActivityOption[]>(
    () =>
      (productosCityTourDetalle || [])
        .map((producto) => ({
          value: String(producto.id),
          label: normalizeLegacyXmlPayload(
            String(producto.nombre ?? ""),
          ).trim(),
          id: String(producto.id),
          precioVenta: Number(producto.precioVenta || 0),
          precioBase: Number(producto.precioBase || 0),
          precioDol: Number(producto.precioDol || 0),
          visitas: normalizeLegacyXmlPayload(
            String(producto.visitas ?? ""),
          ).trim(),
        }))
        .filter((option) => option.value && option.label),
    [productosCityTourDetalle],
  );

  const serviciosWatch = useWatch({
    control,
    name: [
      "detalle.act1.servicio",
      "detalle.act2.servicio",
      "detalle.act3.servicio",
    ],
  });
  const visitasValue = watch("visitas") || "";

  const totales = useWatch({
    control,
    name: ["detalle.act1.total", "detalle.act2.total", "detalle.act3.total"],
  });

  const selectedActivityValues = (serviciosWatch || [])
    .map((servicio) => String(servicio?.value ?? "").trim())
    .filter(Boolean);

  const fixedProductOption = useMemo(() => {
    const fixedId = String(precioProducto?.id ?? "").trim();
    if (!fixedId) return null;
    return (
      productOptions.find((option) => String(option.value) === fixedId) ?? null
    );
  }, [productOptions, precioProducto?.id]);

  const fixedCurrentOption = useMemo(() => {
    const fixedServicio = serviciosWatch?.[0];
    const fixedValue = String(fixedServicio?.value ?? "").trim();
    if (fixedValue) {
      const matched = productOptions.find(
        (option) => String(option.value) === fixedValue,
      );
      if (matched) return matched;
    }
    return fixedProductOption;
  }, [serviciosWatch, productOptions, fixedProductOption]);

  const SubTotal = ({ name, visible = true }) => {
    const total = useWatch({ control, name });

    if (!visible || !total || Number(total) === 0) return null;
    return <>{formatCurrency(total)}</>;
  };

  const getPrecioActividad = (option: ActivityOption | null) => {
    if (!option) return 0;
    const isUsd = moneda === "USD";
    const precioDol = Number(option.precioDol || 0);
    const precioVenta = Number(option.precioVenta || 0);
    const precioBase = Number(option.precioBase || 0);
    const precio = isUsd
      ? precioDol > 0
        ? precioDol
        : precioVenta > 0
          ? precioVenta
          : precioBase
      : precioVenta > 0
        ? precioVenta
        : precioBase;
    return roundCurrency(precio);
  };

  const isRowInactive = (rowKey: ActivityRowKey) => {
    const servicio = getValues(`detalle.${rowKey}.servicio`);
    return !servicio || !servicio.value;
  };

  const isRowLocked = (rowKey: ActivityRowKey) => rowKey === FIXED_ACTIVITY_KEY;

  const handlePrecioChange = (rowKey: ActivityRowKey, value: number) => {
    if (!isEditing) return;

    const rounded = roundCurrency(value);
    const cant = Number(getValues(`detalle.${rowKey}.cant`)) || 0;

    setValue(`detalle.${rowKey}.precio`, rounded, { shouldDirty: true });
    setValue(`detalle.${rowKey}.total`, roundCurrency(rounded * cant), {
      shouldDirty: true,
    });
  };

  const handleServiceChange = (
    rowKey: ActivityRowKey,
    value: string,
    onChange: (value: ActivityOption | null) => void,
  ) => {
    if (!isEditing || isRowLocked(rowKey)) return;

    if (cantPax <= 0 && value !== "") {
      showToast({
        title: "Alerta",
        description: "Anade un pasajero por lo menos.",
        type: "error",
      });
      return;
    }

    const selected =
      (productOptions || []).find((option) => option.value === value) ?? null;
    onChange(selected);

    if (!selected) {
      setValue(`detalle.${rowKey}.turno`, "", { shouldDirty: true });
      setValue(`detalle.${rowKey}.precio`, 0, { shouldDirty: true });
      setValue(`detalle.${rowKey}.cant`, 0, { shouldDirty: true });
      setValue(`detalle.${rowKey}.total`, 0, { shouldDirty: true });
      return;
    }

    const precio = getPrecioActividad(selected);
    setValue(`detalle.${rowKey}.precio`, precio, { shouldDirty: true });
    setValue(`detalle.${rowKey}.cant`, cantPax, { shouldDirty: true });
    setValue(`detalle.${rowKey}.total`, roundCurrency(precio * cantPax), {
      shouldDirty: true,
    });
  };

  const normalizeProductLabel = (label: string) =>
    normalizeLegacyXmlPayload(String(label ?? ""))
      .trim()
      .replace(/\s+/g, " ")
      .toUpperCase();

  const splitProductLabelTurno = (label: string) => {
    const normalized = normalizeProductLabel(label);
    const match = normalized.match(TURNO_LABEL_PATTERN);
    if (!match) return { base: normalized, turno: "" };
    return { base: match[1].trim(), turno: match[2].trim().toUpperCase() };
  };

  const findSiblingProductByTurno = (
    selectedOption: ActivityOption | null,
    targetTurno: string,
  ) => {
    if (!selectedOption) return null;
    const normalizedTurno = String(targetTurno ?? "").trim().toUpperCase();
    if (!TURNOS.includes(normalizedTurno)) return selectedOption;

    const { base } = splitProductLabelTurno(selectedOption.label);
    if (!base) return selectedOption;

    const expectedLabel = `${base} ${normalizedTurno}`;
    const exactMatch =
      (productOptions || []).find(
        (option) => normalizeProductLabel(option.label) === expectedLabel,
      ) ?? null;
    if (exactMatch) return exactMatch;

    return (
      (productOptions || []).find((option) => {
        const optionTurno = splitProductLabelTurno(option.label);
        return optionTurno.base === base && optionTurno.turno === normalizedTurno;
      }) ?? selectedOption
    );
  };

  const handleTurnoChange = (
    rowKey: ActivityRowKey,
    turnoValue: string,
    onChange: (value: string) => void,
  ) => {
    if (!isEditing) return;

    onChange(turnoValue);
    if (!isRowLocked(rowKey)) return;

    const currentServicio = getValues(`detalle.${rowKey}.servicio`);
    const currentValue = String(currentServicio?.value ?? "").trim();
    const currentOption =
      (productOptions || []).find(
        (option) => String(option.value ?? "").trim() === currentValue,
      ) ??
      fixedCurrentOption ??
      null;

    const nextOption = findSiblingProductByTurno(currentOption, turnoValue);
    if (!nextOption) return;

    const nextValue = String(nextOption.value ?? "").trim();
    if (!nextValue || nextValue === currentValue) return;

    const precio = getPrecioActividad(nextOption);
    const currentCant = Number(getValues(`detalle.${rowKey}.cant`)) || 0;
    const targetCant = currentCant > 0 ? currentCant : cantPax;

    setValue(`detalle.${rowKey}.servicio`, nextOption, { shouldDirty: true });
    setValue(`detalle.${rowKey}.precio`, precio, { shouldDirty: true });
    setValue(`detalle.${rowKey}.cant`, targetCant, { shouldDirty: true });
    setValue(`detalle.${rowKey}.total`, roundCurrency(precio * targetCant), {
      shouldDirty: true,
    });
  };

  const getActivityOptions = (
    rowKey: ActivityRowKey,
    currentValue: string,
  ): (ActivityOption & { descripcion?: string })[] => {
    if (isRowLocked(rowKey)) {
      return fixedCurrentOption ? [fixedCurrentOption] : [];
    }

    return (productOptions || []).filter((option) => {
      const value = String(option.value ?? "").trim();
      if (!value) return false;
      if (value === String(currentValue ?? "").trim()) return true;
      return !selectedActivityValues.includes(value);
    });
  };

  const getTurnoOptions = () => TURNOS;

  const handleKeyNav = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;

    e.preventDefault();
    const container = e.currentTarget.closest("[data-grid-form]");
    if (!container) return;

    const sameColumnInputs = Array.from(
      container.querySelectorAll<HTMLInputElement>(
        'input[data-nav-col="precio"]:not([disabled])',
      ),
    ).filter((el) => el.offsetParent !== null);

    const currentIndex = sameColumnInputs.indexOf(e.currentTarget);
    if (currentIndex === -1) return;

    const nextIndex =
      e.key === "ArrowDown" ? currentIndex + 1 : currentIndex - 1;
    const target = sameColumnInputs[nextIndex];
    target?.focus();
  };

  useEffect(() => {
    if (!isEditing) return;
    if (disponibles <= 0) return;
    if (cantPax <= disponibles) return;

    showToast({
      title: "Alerta",
      description: "No puedes superar la cantidad de asientos disponibles.",
      type: "error",
    });
    setValue("cantPax", 0);
  }, [cantPax, disponibles, setValue, isEditing]);

  useEffect(() => {
    const suma = (totales || []).reduce(
      (acc, val) => acc + Number(val || 0),
      0,
    );
    setValue("precioTotal", roundCurrency(suma));
  }, [totales, setValue]);

  useEffect(() => {
    const selectedValues = (serviciosWatch || [])
      .map((servicio) => String(servicio?.value ?? "").trim())
      .filter(Boolean);

    const visitasProductos = selectedValues
      .map(
        (value) =>
          productOptions?.find((producto) => String(producto.value) === value)
            ?.visitas,
      )
      .map((visitasProducto) =>
        normalizeLegacyXmlPayload(String(visitasProducto ?? "")).trim(),
      )
      .filter((visitasProducto): visitasProducto is string =>
        Boolean(visitasProducto),
      );

    const visitasBase = normalizeLegacyXmlPayload(
      String(precioProducto?.visitas || ""),
    );

    const visitasFromActivities =
      visitasProductos.length > 0
        ? Array.from(new Set(visitasProductos)).join(" / ")
        : visitasBase;

    const currentVisitas = normalizeLegacyXmlPayload(
      String(getValues("visitas") || ""),
    );
    if (currentVisitas === visitasFromActivities) return;

    setValue("visitas", visitasFromActivities, {
      shouldDirty: true,
      shouldTouch: false,
    });
  }, [
    serviciosWatch,
    productOptions,
    precioProducto?.visitas,
    getValues,
    setValue,
  ]);

  useEffect(() => {
    if (!isEditing) {
      prevCantPaxRef.current = cantPax;
      return;
    }

    if (prevCantPaxRef.current === cantPax) return;
    prevCantPaxRef.current = cantPax;

    ACTIVITY_ROWS.forEach((row) => {
      const servicio = getValues(`detalle.${row.key}.servicio`);
      if (!servicio || !servicio.value) {
        setValue(`detalle.${row.key}.cant`, 0, { shouldDirty: true });
        setValue(`detalle.${row.key}.total`, 0, { shouldDirty: true });
        return;
      }

      const precio = Number(getValues(`detalle.${row.key}.precio`)) || 0;
      setValue(`detalle.${row.key}.cant`, cantPax, { shouldDirty: true });
      setValue(`detalle.${row.key}.total`, roundCurrency(precio * cantPax), {
        shouldDirty: true,
      });
    });
  }, [cantPax, isEditing, getValues, setValue]);

  useEffect(() => {
    if (!isEditing) return;
    if (!fixedCurrentOption) return;

    const currentServicio = getValues(`detalle.${FIXED_ACTIVITY_KEY}.servicio`);
    const currentValue = String(currentServicio?.value ?? "").trim();
    const currentOption =
      (productOptions || []).find(
        (option) => String(option.value ?? "").trim() === currentValue,
      ) ?? fixedCurrentOption;
    const currentOptionValue = String(currentOption.value ?? "").trim();
    const defaultPrecio = getPrecioActividad(currentOption);
    const currentPrecio =
      Number(getValues(`detalle.${FIXED_ACTIVITY_KEY}.precio`)) || 0;
    const targetPrecio =
      currentValue !== currentOptionValue ? defaultPrecio : currentPrecio;
    const targetCant = cantPax;
    const targetTotal = roundCurrency(targetPrecio * targetCant);
    const currentCant =
      Number(getValues(`detalle.${FIXED_ACTIVITY_KEY}.cant`)) || 0;
    const currentTotal =
      Number(getValues(`detalle.${FIXED_ACTIVITY_KEY}.total`)) || 0;

    if (
      currentValue === currentOptionValue &&
      currentPrecio === targetPrecio &&
      currentCant === targetCant &&
      currentTotal === targetTotal
    ) {
      return;
    }

    if (currentValue !== currentOptionValue) {
      setValue(`detalle.${FIXED_ACTIVITY_KEY}.servicio`, currentOption, {
        shouldDirty: false,
      });
    }
    if (targetPrecio !== currentPrecio) {
      setValue(`detalle.${FIXED_ACTIVITY_KEY}.precio`, targetPrecio, {
        shouldDirty: false,
      });
    }
    setValue(`detalle.${FIXED_ACTIVITY_KEY}.cant`, targetCant, {
      shouldDirty: false,
    });
    setValue(`detalle.${FIXED_ACTIVITY_KEY}.total`, targetTotal, {
      shouldDirty: false,
    });
  }, [
    isEditing,
    fixedCurrentOption,
    productOptions,
    cantPax,
    getValues,
    setValue,
  ]);

  useEffect(() => {
    if (!isEditing) return;

    ACTIVITY_ROWS.forEach((row, index) => {
      if (isRowLocked(row.key)) return;

      const servicio = serviciosWatch[index];
      const inactive = !servicio || !servicio.value;
      if (!inactive) return;

      setValue(`detalle.${row.key}.turno`, "", { shouldDirty: true });
      setValue(`detalle.${row.key}.precio`, 0, { shouldDirty: true });
      setValue(`detalle.${row.key}.cant`, 0, { shouldDirty: true });
      setValue(`detalle.${row.key}.total`, 0, { shouldDirty: true });
    });
  }, [serviciosWatch, isEditing, setValue]);

  useEffect(() => {
    if (!isEditing) return;
    if (!precioProducto) return;
    if (cantPax <= 0) return;

    ACTIVITY_ROWS.forEach((row) => {
      const servicio = getValues(`detalle.${row.key}.servicio`);
      if (!servicio || !servicio.value) return;

      const precio = Number(getValues(`detalle.${row.key}.precio`)) || 0;
      setValue(`detalle.${row.key}.cant`, cantPax, { shouldDirty: false });
      setValue(`detalle.${row.key}.total`, roundCurrency(precio * cantPax), {
        shouldDirty: false,
      });
    });
  }, [precioProducto, cantPax, isEditing, getValues, setValue]);

  const handleHotelChange = (idHotel: string) => {
    const direccion = direccionesHotelOptions?.find(
      (direccionItem) => direccionItem.idHotel == Number(idHotel),
    );
    setValue("otrosPartidas", direccion?.direccion ?? "");
  };
  const normalizeHotelName = (value?: string) =>
    String(value ?? "")
      .trim()
      .toUpperCase();
  const upsertHotelOption = (option: { value: string; label: string }) => {
    setHotelesOptions((prev) => {
      const next = (prev ?? []).filter(
        (item) =>
          normalizeHotelName(item.label) !== normalizeHotelName(option.label),
      );
      return sortHotelOptions([...next, option]);
    });
  };
  const handleAddHotel = () => {
    openDialog({
      title: "Nuevo hotel",
      description: "Crea un hotel sin salir del formulario.",
      size: "md",
      confirmLabel: "Guardar hotel",
      content: () => <HotelFormDialog formRef={hotelFormRef} />,
      onConfirm: () => {
        if (!hotelFormRef.current) return;
        return hotelFormRef.current.handleSubmit(async (values) => {
          const hotelName = normalizeHotelName(values.hotel);
          const region = String(values.region ?? "").trim();
          const horaIngreso = String(values.horaIngreso ?? "").trim();
          const horaSalida = String(values.horaSalida ?? "").trim();
          const direccion = String(values.direccion ?? "")
            .trim()
            .toUpperCase();

          if (!region) {
            showToast({
              title: "Atención",
              description: "Ingresa la región del hotel.",
              type: "warning",
            });
            throw new Error("Región de hotel requerida");
          }
          if (!hotelName) {
            showToast({
              title: "Atención",
              description: "Ingresa el nombre del hotel.",
              type: "warning",
            });
            throw new Error("Nombre de hotel requerido");
          }

          if (
            (hotelesOptions ?? []).some(
              (hotelOption) =>
                normalizeHotelName(hotelOption.label) === hotelName,
            )
          ) {
            showToast({
              title: "Atención",
              description: "Ese hotel ya existe en la lista.",
              type: "warning",
            });
            throw new Error("Hotel duplicado");
          }

          await addHotel({
            hotel: hotelName,
            region,
            horaIngreso,
            horaSalida,
            direccion,
          });
          await refreshServiciosData();

          const hotelesPersistidos = await serviciosDB.hoteles.toArray();
          const persistedHotel =
            hotelesPersistidos.find(
              (hotelItem) =>
                normalizeHotelName(hotelItem.nombre) === hotelName &&
                String(hotelItem.region ?? "")
                  .trim()
                  .toUpperCase() === region.toUpperCase(),
            ) ??
            hotelesPersistidos.find(
              (hotelItem) => normalizeHotelName(hotelItem.nombre) === hotelName,
            );

          if (!persistedHotel) {
            showToast({
              title: "Error",
              description:
                "No se pudo sincronizar el hotel en la base local. Intenta nuevamente.",
              type: "error",
            });
            throw new Error("Hotel sin sincronizacion local");
          }

          const persistedHotelId = Number(persistedHotel.id);

          if (direccion) {
            await serviciosDB.direccionesHotel.put({
              idHotel: persistedHotelId,
              direccion,
            });
          }

          upsertHotelOption({
            value: String(persistedHotelId),
            label: persistedHotel.nombre,
          });
          if (direccion) {
            setDireccionesHotelOptions((prev) => [
              ...(prev ?? []).filter(
                (item) => item.idHotel !== persistedHotelId,
              ),
              { idHotel: persistedHotelId, direccion },
            ]);
          }
          setValue(
            "hotel",
            { value: String(persistedHotelId), label: persistedHotel.nombre },
            { shouldDirty: true },
          );
          if (isHotel && direccion) {
            setValue("otrosPartidas", direccion, { shouldDirty: true });
          }
          setTimeout(() => {
            document.querySelector<HTMLInputElement>("#otrosPartidas")?.focus();
          }, 0);
        })();
      },
    });
  };

  const puntoPartida = watch("puntoPartida");
  const isHotel = puntoPartida === "HOTEL";
  const isOtros = puntoPartida === "OTROS";
  const isOtrosPartidasEnabled = isEditing && isOtros;

  useEffect(() => {
    const currentPuntoPartida = String(puntoPartida ?? "")
      .trim()
      .toUpperCase();
    const prevPuntoPartida = prevPuntoPartidaRef.current;
    prevPuntoPartidaRef.current = currentPuntoPartida;

    if (!isEditing) return;
    if (prevPuntoPartida === null || prevPuntoPartida === currentPuntoPartida)
      return;

    setValue("otrosPartidas", "", { shouldDirty: true });

    if (isOtros) {
      setValue("hotel", null, { shouldDirty: true });
      return;
    }

    if (!isHotel) {
      setValue("hotel", null, { shouldDirty: true });
    }
  }, [isEditing, isHotel, isOtros, puntoPartida, setValue]);

  return (
    <div className="p-2.5 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2">
        <label className="flex flex-col text-sm md:col-span-3">
          <span className="font-semibold mb-1">Punto partida</span>

          <Controller
            name="puntoPartida"
            control={control}
            defaultValue=""
            render={({ field }) => (
              <select
                {...field}
                className="rounded-lg border px-2.5 py-1.5"
                onChange={(e) => {
                  const selectedValue = e.target.value;
                  field.onChange(selectedValue);

                  const partida = partidas?.find(
                    (partidaItem) => partidaItem.value === selectedValue,
                  );
                  const hora =
                    horasPartida?.find(
                      (horaItem) =>
                        String(horaItem.idParti) === String(partida?.id),
                    )?.hora ?? "";

                  setValue("horaPartida", hora, { shouldDirty: true });

                  if (isEditing && selectedValue === "OTROS") {
                    setTimeout(() => {
                      otrosPartidasRef.current?.focus();
                    }, 0);
                  }
                }}
              >
                <option value="">Seleccione</option>
                <option value="HOTEL">Hotel</option>
                <option value="OTROS">Otros</option>

                {partidas?.map((partidaItem) => (
                  <option key={partidaItem.id} value={partidaItem.value}>
                    {partidaItem.label}
                  </option>
                ))}
              </select>
            )}
          />
        </label>

        <label className="flex flex-col text-sm md:col-span-2">
          <span className="font-semibold mb-1">Hotel</span>

          <Controller
            name="hotel"
            control={control}
            render={({ field }) => (
              <Autocomplete
                options={hotelesOptions || []}
                getOptionLabel={(option) => option.label}
                isOptionEqualToValue={(option, value) =>
                  option.value === value?.value
                }
                size="small"
                value={field.value || null}
                disabled={!isHotel}
                onChange={(_, option) => {
                  if (!option) {
                    field.onChange(null);
                    return;
                  }

                  handleHotelChange(option.value);
                  field.onChange(option);
                  setTimeout(() => {
                    document
                      .querySelector<HTMLInputElement>("#otrosPartidas")
                      ?.focus();
                  }, 0);
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    placeholder="-"
                    autoComplete="off"
                    id={`${hotelHistoryFieldNameRef.current}-input`}
                    InputProps={{
                      ...params.InputProps,
                      endAdornment: (
                        <>
                          {!isExternalUser && (
                            <button
                              type="button"
                              className="mr-2 px-2.5 py-1.5 rounded-md bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700 transition-colors disabled:cursor-not-allowed disabled:opacity-60"
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={handleAddHotel}
                              disabled={!isEditing}
                            >
                              Nuevo
                            </button>
                          )}
                          {params.InputProps.endAdornment}
                        </>
                      ),
                    }}
                    inputProps={{
                      ...params.inputProps,
                      name: hotelHistoryFieldNameRef.current,
                      autoComplete: "new-password",
                      autoCorrect: "off",
                      spellCheck: false,
                      autoCapitalize: "none",
                      readOnly:
                        !hotelHistoryUnlocked ||
                        (params.inputProps as { readOnly?: boolean })?.readOnly,
                      "aria-autocomplete": "none",
                      "data-lpignore": "true",
                      "data-1p-ignore": "true",
                      "data-bwignore": "true",
                      "data-form-type": "other",
                      "data-autocomplete": "off",
                      onFocus: (event: React.FocusEvent<HTMLInputElement>) => {
                        if (!hotelHistoryUnlocked) {
                          setHotelHistoryUnlocked(true);
                        }
                        (
                          params.inputProps as {
                            onFocus?: (
                              e: React.FocusEvent<HTMLInputElement>,
                            ) => void;
                          }
                        )?.onFocus?.(event);
                      },
                    }}
                  />
                )}
              />
            )}
          />
        </label>

        <label className="flex flex-col text-sm sm:col-span-2 md:col-span-5">
          <span className="font-semibold mb-1">Otros partidas</span>
          <TextControlled
            control={control}
            id="otrosPartidas"
            name="otrosPartidas"
            className="rounded-lg"
            disabled={!isOtrosPartidasEnabled}
            transform={(value) => value.toUpperCase()}
            size="small"
            disableHistory
            inputRef={otrosPartidasRef}
          />
        </label>

        <label className="flex flex-col text-sm md:col-span-5">
          <span className="font-semibold mb-1">Visitas y excursiones</span>
          <textarea
            rows={4}
            disabled
            className="rounded-lg border px-2 py-1.5"
            value={visitasValue}
          />
        </label>
      </div>

      <div
        data-grid-form
        className="w-full border border-black text-sm overflow-x-auto"
      >
        <div className="hidden md:grid grid-cols-[140px_1fr_100px_120px_100px_120px] border-b font-bold">
          <div />
          <div className="border-l p-2">Detalle</div>
          <div className="border-l p-2 text-center">Turno</div>
          <div className="border-l p-2 text-center">Precio</div>
          <div className="border-l p-2 text-center">Cant</div>
          <div className="border-l p-2 text-center">SubTotal</div>
        </div>

        {ACTIVITY_ROWS.map((row) => (
          <div key={row.key} className="border-b">
            <div className="md:hidden p-3 space-y-3">
              <div>
                <span className="bg-orange-500 text-white text-xs px-2 py-1 rounded inline-block">
                  {row.label}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Detalle
                </label>
                <Controller
                  name={`detalle.${row.key}.servicio`}
                  control={control}
                  render={({ field }) => (
                    <select
                      className="w-full border rounded px-2 py-1 disabled:bg-slate-100"
                      value={field.value?.value ?? ""}
                      disabled={!isEditing || isRowLocked(row.key)}
                      onChange={(e) =>
                        handleServiceChange(
                          row.key,
                          e.target.value,
                          field.onChange,
                        )
                      }
                    >
                      <option value="">(SELECCIONE)</option>
                      {getActivityOptions(row.key, field.value?.value).map(
                        (option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ),
                      )}
                    </select>
                  )}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Turno
                </label>
                <Controller
                  name={`detalle.${row.key}.turno`}
                  control={control}
                  render={({ field }) => (
                    <select
                      className="w-full border rounded px-2 py-1 disabled:bg-slate-100"
                      value={field.value ?? ""}
                      disabled={!isEditing || isRowInactive(row.key)}
                      onChange={(e) =>
                        handleTurnoChange(row.key, e.target.value, field.onChange)
                      }
                    >
                      <option value="">-</option>
                      {getTurnoOptions().map((turno) => (
                        <option key={turno} value={turno}>
                          {turno}
                        </option>
                      ))}
                    </select>
                  )}
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Precio
                  </label>
                  <Controller
                    name={`detalle.${row.key}.precio`}
                    control={control}
                    render={({ field }) => (
                      <input
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        data-nav-col="precio"
                        className="w-full border px-2 py-1 text-right disabled:bg-slate-100"
                        value={field.value === 0 ? "" : field.value}
                        disabled={
                          !isEditing ||
                          isRowInactive(row.key) ||
                          isRowLocked(row.key)
                        }
                        onChange={(e) => {
                          const raw = e.target.value;
                          handlePrecioChange(
                            row.key,
                            raw === "" ? 0 : Number(raw || 0),
                          );
                        }}
                        onKeyDown={handleKeyNav}
                      />
                    )}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Cant
                  </label>
                  <Controller
                    name={`detalle.${row.key}.cant`}
                    control={control}
                    render={({ field }) => (
                      <input
                        readOnly
                        className="w-full border px-2 py-1 text-right bg-slate-100"
                        value={field.value === 0 ? "" : field.value}
                      />
                    )}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">
                    SubTotal
                  </label>
                  <div className="w-full border px-2 py-2 text-right font-bold bg-slate-50 flex items-center justify-end min-h-[30px]">
                    <SubTotal
                      name={`detalle.${row.key}.total`}
                      visible={!isRowInactive(row.key)}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="hidden md:grid grid-cols-[140px_1fr_100px_120px_100px_120px]">
              <div className="flex items-center px-2">
                <span className="bg-orange-500 text-white text-xs px-2 py-1 rounded">
                  {row.label}
                </span>
              </div>

              <div className="border-l p-1">
                <Controller
                  name={`detalle.${row.key}.servicio`}
                  control={control}
                  render={({ field }) => (
                    <select
                      className="w-full border rounded px-2 py-1 disabled:bg-slate-100"
                      value={field.value?.value ?? ""}
                      disabled={!isEditing || isRowLocked(row.key)}
                      onChange={(e) =>
                        handleServiceChange(
                          row.key,
                          e.target.value,
                          field.onChange,
                        )
                      }
                    >
                      <option value="">(SELECCIONE)</option>
                      {getActivityOptions(row.key, field.value?.value).map(
                        (option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ),
                      )}
                    </select>
                  )}
                />
              </div>

              <div className="border-l p-1">
                <Controller
                  name={`detalle.${row.key}.turno`}
                  control={control}
                  render={({ field }) => (
                    <select
                      className="w-full border rounded px-2 py-1 disabled:bg-slate-100"
                      value={field.value ?? ""}
                      disabled={!isEditing || isRowInactive(row.key)}
                      onChange={(e) =>
                        handleTurnoChange(row.key, e.target.value, field.onChange)
                      }
                    >
                      <option value="">-</option>
                      {getTurnoOptions().map((turno) => (
                        <option key={turno} value={turno}>
                          {turno}
                        </option>
                      ))}
                    </select>
                  )}
                />
              </div>

              <div className="border-l p-1">
                <Controller
                  name={`detalle.${row.key}.precio`}
                  control={control}
                  render={({ field }) => (
                    <input
                      type="number"
                      step="0.01"
                      inputMode="decimal"
                      data-nav-col="precio"
                      className="w-full border px-2 py-1 text-right disabled:bg-slate-100"
                      value={field.value === 0 ? "" : field.value}
                      disabled={!isEditing || isRowInactive(row.key)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        handlePrecioChange(
                          row.key,
                          raw === "" ? 0 : Number(raw || 0),
                        );
                      }}
                      onKeyDown={handleKeyNav}
                    />
                  )}
                />
              </div>

              <div className="border-l p-1">
                <Controller
                  name={`detalle.${row.key}.cant`}
                  control={control}
                  render={({ field }) => (
                    <input
                      readOnly
                      className="w-full border px-2 py-1 text-right bg-slate-100"
                      value={field.value === 0 ? "" : field.value}
                    />
                  )}
                />
              </div>

              <div className="border-l p-2 text-right font-bold">
                <SubTotal
                  name={`detalle.${row.key}.total`}
                  visible={!isRowInactive(row.key)}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ViajeDetalleComponent;
