import { ChevronLeft } from "lucide-react";
import { useNavigate } from "react-router";

export default function BackToLiquidaciones() {
  const navigate = useNavigate();

  return (
    <button
      type="button"
      aria-label="Volver a programación"
      className="mr-8"
      onClick={() => navigate("/fullday/programacion/liquidaciones")}
    >
      <ChevronLeft />
    </button>
  );
}
