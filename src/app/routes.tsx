import { createBrowserRouter } from "react-router";
import type { ReactNode } from "react";
import MainLayout from "./layout/MainLayout";
import Projects from "./pages/Projects";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";
import fulldayRoutes from "./fullday/router";
import programacionRoutes from "./programacion/routes";
import cashFlowRoutes from "./cashFlow/routes";
import citytourRoutes from "./citytour/router";
import maintenanceRoutes from "./mantenimiento/routes";
import securityRoutes from "./security/routes";
import travelPackageRoutes from "./travelPackage/router";
import RequireAuth from "./components/RequireAuth";
import RequireModuleAccess from "./components/RequireModuleAccess";
import ModuleDefaultRedirect from "./components/ModuleDefaultRedirect";
import Login from "./auth/pages/Login";
import ExternalUserRegister from "./auth/pages/ExternalUserRegister";
import PasswordRecovery from "./auth/pages/PasswordRecovery";
import Forbidden from "./pages/Forbidden";
import type { ModuleCode } from "./auth/mockModulePermissions";
import saleLiquidationRoutes from "./saleLiquidation/router";
import bibleRoutes from "./biblia/routes";
import transferRoutes from "./traslados/routes";

type RouteEntry = {
  path?: string;
  element?: ReactNode;
  handle?: unknown;
};

const withModuleGuard = (routes: RouteEntry[], moduleCode: ModuleCode) =>
  routes.map((route) => ({
    ...route,
    element: route.element ? (
      <RequireModuleAccess moduleCode={moduleCode}>
        {route.element}
      </RequireModuleAccess>
    ) : (
      route.element
    ),
  }));

const router = createBrowserRouter([
  {
    path: "/login",
    element: <Login />,
  },
  {
    path: "/registro-externo",
    element: <ExternalUserRegister />,
  },
  {
    path: "/recuperar-clave",
    element: <PasswordRecovery />,
  },

  {
    path: "/",
    element: (
      <RequireAuth>
        <MainLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <ModuleDefaultRedirect /> },
      { path: "403", element: <Forbidden /> },
      { path: "projects", element: <Projects /> },
      { path: "reports", element: <Reports /> },
      { path: "settings", element: <Settings /> },
      ...withModuleGuard(
        saleLiquidationRoutes as RouteEntry[],
        "sale_liquidation",
      ),
      ...withModuleGuard(fulldayRoutes, "fullday"),
      ...withModuleGuard(programacionRoutes, "programacion"),
      ...withModuleGuard(citytourRoutes as RouteEntry[], "citytour"),
      ...withModuleGuard(travelPackageRoutes as RouteEntry[], "paquete_viaje"),
      ...withModuleGuard(cashFlowRoutes as RouteEntry[], "cashflow"),
      ...withModuleGuard(bibleRoutes as RouteEntry[], "biblia"),
      ...withModuleGuard(transferRoutes as RouteEntry[], "traslados"),
      ...withModuleGuard(maintenanceRoutes as RouteEntry[], "maintenance"),
      ...withModuleGuard(securityRoutes as RouteEntry[], "security"),
      { path: "*", element: <ModuleDefaultRedirect /> },
    ],
  },
]);

export default router;
