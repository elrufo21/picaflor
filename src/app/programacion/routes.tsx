import { Navigate, useLocation } from "react-router";
import ProgramacionLiquidaciones from "./pages/programacionLiquidaciones";

function RedirectToProgramacion() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: "/fullday/programacion/liquidaciones", search, hash }} replace />;
}

export default [
  {
    path: "fullday/programacion",
    element: <RedirectToProgramacion />,
  },
  {
    path: "citytour/programacion",
    element: <RedirectToProgramacion />,
  },
  {
    path: "citytour/programacion/liquidaciones",
    element: <RedirectToProgramacion />,
  },
  {
    path: "fullday/programacion/liquidaciones",
    element: <ProgramacionLiquidaciones />,
    handle: {
      breadcrumb: [
        { label: "Full Day", to: "/fullday" },
        { label: "Programación" },
        { label: "Liquidaciones" },
      ],
    },
  },
];
