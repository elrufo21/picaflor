import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@mui/material";
import { TextControlled } from "@/components/ui/inputs";
import { showToast } from "@/components/ui/AppToast";
import { getGuideAlertSettings, saveGuideAlertSettings } from "../services/bibleCalendarApi";

type FormValues = { dias: string; minutos: string };

export default function GuideAlertSettings() {
  const { control, handleSubmit, reset } = useForm<FormValues>({ defaultValues: { dias: "", minutos: "" } });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getGuideAlertSettings().then((settings) => {
      if (active) reset({ dias: String(settings.dias), minutos: String(settings.minutos) });
    }).catch(() => {
      if (active) setLoadError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [reset]);

  const onSubmit = async (values: FormValues) => {
    const dias = Number(values.dias);
    const minutos = Number(values.minutos);
    if (!/^\d+$/.test(values.dias) || !/^\d+$/.test(values.minutos) ||
        dias > 36500 || minutos < 1 || minutos > 1440) {
      showToast({ title: "Revisa los valores", description: "Ingresa de 0 a 36500 días y de 1 a 1440 minutos.", type: "warning" });
      return;
    }
    setSaving(true);
    try {
      await saveGuideAlertSettings({ dias, minutos });
      showToast({ title: "Ajustes guardados", type: "success" });
    } catch {
      showToast({ title: "No se pudieron guardar los ajustes", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-sm text-slate-600">Cargando ajustes...</p>;
  if (loadError) return <p role="alert" className="text-sm text-red-700">No se pudieron cargar los ajustes. Recarga la página para volver a intentar.</p>;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex max-w-xl flex-col gap-5">
      <TextControlled<FormValues>
        name="dias" control={control} type="number" label="Plazo para asignar guía (días)"
        size="small" inputProps={{ min: 0, max: 36500, step: 1 }}
        helperText="Días completos desde el registro de la actividad."
      />
      <TextControlled<FormValues>
        name="minutos" control={control} type="number" label="Frecuencia del aviso (minutos)"
        size="small" inputProps={{ min: 1, max: 1440, step: 1 }}
        helperText="Tiempo entre recordatorios mientras haya pendientes."
      />
      <p className="text-sm text-slate-600">Estos ajustes se aplican a todos los usuarios de Operaciones.</p>
      <div><Button type="submit" variant="contained" disabled={saving}>{saving ? "Guardando..." : "Guardar cambios"}</Button></div>
    </form>
  );
}
