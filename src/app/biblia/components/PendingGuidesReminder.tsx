import { useEffect } from "react";
import { useNavigate } from "react-router";
import { useDialogStore, type DialogConfig } from "@/app/store/dialogStore";
import { useAuthStore } from "@/app/auth/store/auth.store";
import { useModulePermissionsStore } from "@/app/auth/store/modulePermissions.store";
import { getGuideAlertSettings, GUIDE_ALERT_SETTINGS_CHANGED, listPendingGuides } from "../services/bibleCalendarApi";

const REMINDER_INTERVAL = 60_000;
const DIALOG_RETRY_INTERVAL = 5_000;

export default function PendingGuidesReminder() {
  const navigate = useNavigate();
  const usuarioId = Number(useAuthStore((state) => state.user?.id) ?? 0);
  const canReadBible = useModulePermissionsStore((state) =>
    state.allowedModules.includes("biblia") && Boolean(state.moduleActions.biblia?.read),
  );

  useEffect(() => {
    if (!usuarioId || !canReadBible) return;

    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let reminder: DialogConfig | null = null;
    let interval = REMINDER_INTERVAL;
    let checking = false;
    let refreshRequested = false;

    const schedule = (delay: number) => {
      clearTimeout(timer);
      if (active) timer = setTimeout(() => void checkPendingGuides(), delay);
    };

    const checkPendingGuides = async () => {
      if (checking) return;
      if (useDialogStore.getState().isOpen) {
        schedule(DIALOG_RETRY_INTERVAL);
        return;
      }

      checking = true;
      try {
        const [pending, settings] = await Promise.all([
          listPendingGuides(usuarioId), getGuideAlertSettings(),
        ]);
        if (!active) return;
        interval = settings.minutos * 60_000;
        if (!pending.length) {
          schedule(interval);
          return;
        }
        if (useDialogStore.getState().isOpen) {
          schedule(DIALOG_RETRY_INTERVAL);
          return;
        }

        reminder = {
          title: "Guías pendientes",
          size: "sm",
          content: () => (
            <p className="text-sm text-slate-700">
              Hay {pending.length} {pending.length === 1 ? "actividad pendiente" : "actividades pendientes"} de asignar guía.
            </p>
          ),
          confirmLabel: "Ir a la Biblia",
          cancelLabel: "Cerrar",
          onConfirm: () => navigate("/biblia"),
          onClose: () => {
            reminder = null;
            schedule(interval);
          },
        };
        useDialogStore.getState().openDialog(reminder);
      } catch (error) {
        console.error("No se pudieron consultar los guías pendientes:", error);
        schedule(interval);
      } finally {
        checking = false;
        if (refreshRequested) {
          refreshRequested = false;
          schedule(0);
        }
      }
    };

    const onSettingsChanged = () => {
      if (checking) {
        refreshRequested = true;
        return;
      }
      clearTimeout(timer);
      schedule(0);
    };
    window.addEventListener(GUIDE_ALERT_SETTINGS_CHANGED, onSettingsChanged);
    void checkPendingGuides();
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener(GUIDE_ALERT_SETTINGS_CHANGED, onSettingsChanged);
      if (reminder && useDialogStore.getState().config === reminder) {
        useDialogStore.getState().closeDialog();
      }
    };
  }, [usuarioId, canReadBible, navigate]);

  return null;
}
