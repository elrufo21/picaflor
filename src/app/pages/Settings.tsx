import { BellRing } from "lucide-react";
import { Navigate } from "react-router";
import GuideAlertSettings from "@/app/biblia/components/GuideAlertSettings";
import { useAuthStore } from "@/app/auth/store/auth.store";
import { useModulePermissionsStore } from "@/app/auth/store/modulePermissions.store";

export default function Settings() {
  const areaId = useAuthStore((state) => String(state.user?.areaId ?? state.user?.area ?? "").trim());
  const { loaded, canAccessModule, canAccessAction } = useModulePermissionsStore();
  if (!loaded) return null;
  if (areaId !== "10" || !canAccessModule("biblia") || !canAccessAction("biblia", "read")) return <Navigate to="/403" replace />;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Ajustes</h1>
        <p className="mt-1 text-sm text-slate-600">Selecciona una opción para configurar el sistema.</p>
      </header>
      <div className="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="Opciones de ajustes">
          <button type="button" aria-current="page" className="flex w-full items-center gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-left text-sm font-semibold text-orange-800">
            <BellRing size={19} /> Guías pendientes
          </button>
        </nav>
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">Guías pendientes</h2>
          <p className="mb-6 mt-1 text-sm text-slate-600">Configura cuándo avisar sobre actividades sin guía asignado.</p>
          <GuideAlertSettings />
        </section>
      </div>
    </div>
  );
}
