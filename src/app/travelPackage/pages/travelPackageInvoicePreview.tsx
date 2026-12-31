import { useEffect, useMemo, useState } from "react";
import { pdf } from "@react-pdf/renderer";
import { pdfjs } from "react-pdf";
import { useLocation, useNavigate, useParams } from "react-router";
import { ChevronLeft, Download, Printer } from "lucide-react";

import { showToast } from "@/components/ui/AppToast";
import PackageInvoicePdf, {
  type PackageInvoiceData,
} from "@/components/invoice/PackageInvoice";

type LocationState = {
  invoiceData?: PackageInvoiceData;
  packageId?: string | number;
  notaId?: string | number;
  fromNewTravelPackage?: boolean;
};

const STORAGE_KEY = "travel-package:invoice-preview:data:v1";
const INVOICE_HEIGHT = 760;
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

const readStoredInvoiceData = (): PackageInvoiceData | null => {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as PackageInvoiceData)
      : null;
  } catch {
    return null;
  }
};

const TravelPackageInvoicePreview = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id?: string }>();
  const location = useLocation();
  const {
    invoiceData: stateInvoiceData,
    packageId,
    notaId,
    fromNewTravelPackage,
  } = (location.state ?? {}) as LocationState;
  const invoiceData = useMemo(
    () => stateInvoiceData ?? readStoredInvoiceData(),
    [stateInvoiceData],
  );
  const effectiveNotaId = [
    notaId,
    invoiceData?.notaId,
    packageId,
    id,
  ]
    .map((value) => String(value ?? "").trim())
    .find((value) => value.length > 0) ?? "";
  const pdfName = useMemo(() => {
    const fecha =
      String(invoiceData?.fechaEmision ?? "")
        .trim()
        .replace(/\//g, "-") || "SIN-FECHA";
    return `${fecha}-PaqueteViaje-NOTA-${effectiveNotaId || "SIN-NOTA"}.pdf`;
  }, [effectiveNotaId, invoiceData?.fechaEmision]);

  const [generatedPdf, setGeneratedPdf] = useState<{ blob: Blob; url: string } | null>(null);

  useEffect(() => {
    if (!invoiceData) return;
    let cancelled = false;
    let url = "";
    setGeneratedPdf(null);

    const generate = async () => {
      let blob: Blob | undefined;
      for (const scale of [1, 0.94, 0.88, 0.82, 0.76]) {
        blob = await pdf(
          <PackageInvoicePdf data={invoiceData} pdfName={pdfName} scale={scale} />,
        ).toBlob();
        const document = await pdfjs.getDocument({ data: await blob.arrayBuffer() }).promise;
        const pageCount = document.numPages;
        await document.destroy();
        if (cancelled) return;
        if (pageCount <= 1) break;
      }
      if (!blob || cancelled) return;
      url = URL.createObjectURL(blob);
      setGeneratedPdf({ blob, url });
    };

    void generate().catch((error) => {
      if (!cancelled) {
        showToast({ title: "Error", description: "No se pudo generar el PDF.", type: "error" });
        console.error("No se pudo generar el PDF del paquete", error);
      }
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [invoiceData, pdfName]);

  const createPdfBlob = async () => {
    if (!generatedPdf) throw new Error("El PDF todavía se está preparando.");
    return generatedPdf.blob;
  };

  const handleDownload = async () => {
    try {
      const blob = await createPdfBlob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = pdfName;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (error: any) {
      showToast({
        title: "Error",
        description: error?.message ?? "No se pudo descargar el PDF.",
        type: "error",
      });
    }
  };

  const handlePrint = async () => {
    try {
      const blob = await createPdfBlob();
      const url = URL.createObjectURL(blob);
      const popup = window.open(url, "_blank");
      if (!popup) {
        URL.revokeObjectURL(url);
        showToast({
          title: "Atención",
          description: "Permite ventanas emergentes para imprimir.",
          type: "warning",
        });
        return;
      }
      popup.focus();
      popup.addEventListener("load", () => {
        popup.print();
      });
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error: any) {
      showToast({
        title: "Error",
        description: error?.message ?? "No se pudo imprimir el PDF.",
        type: "error",
      });
    }
  };

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const backPath = fromNewTravelPackage
    ? "/paquete-viaje/new"
    : "/fullday/programacion/liquidaciones";
  const backTitle = fromNewTravelPackage
    ? "Volver al formulario"
    : "Volver a programaciones";
  const handleNavigateBack = () => {
    navigate(backPath);
  };
  const handleNavigateToLiquidaciones = () => {
    navigate("/fullday/programacion/liquidaciones");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleNavigateBack}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-50"
            title={backTitle}
            aria-label={backTitle}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="rounded-lg bg-slate-50 px-4 py-2 text-sm text-slate-700">
            <span className="font-semibold">Paquete:</span>{" "}
            <span>{effectiveNotaId || "-"}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleNavigateToLiquidaciones}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-700 transition hover:bg-slate-50"
          >
            Ver listado
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {invoiceData ? (
          isMobile ? (
            <div className="flex flex-col items-center justify-center gap-4 rounded-xl border border-slate-200 p-6 text-center">
              <p className="text-sm text-slate-600">
                La vista previa no está disponible en móviles.
              </p>
              <button
                type="button"
                onClick={handleDownload}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
              >
                Descargar PDF
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
              >
                Abrir / Imprimir
              </button>
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="absolute right-4 top-4 z-20 flex items-center gap-2 rounded-xl bg-white/80 p-2 shadow-lg backdrop-blur-md">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-300"
                >
                  <Download className="h-4 w-4" />
                  Descargar
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="flex items-center gap-2 rounded-lg bg-slate-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  <Printer className="h-4 w-4" />
                  Imprimir
                </button>
              </div>

              {generatedPdf ? (
                <iframe
                  title="Vista previa del paquete de viaje"
                  src={`${generatedPdf.url}#toolbar=0`}
                  style={{ width: "100%", height: INVOICE_HEIGHT }}
                />
              ) : (
                <div className="flex items-center justify-center text-sm text-slate-600" style={{ height: INVOICE_HEIGHT }}>
                  Preparando documento...
                </div>
              )}
            </div>
          )
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-slate-300 p-6 text-center text-slate-600">
            <p>No hay datos para mostrar.</p>
            <button
              type="button"
              onClick={handleNavigateToLiquidaciones}
              className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-700 transition hover:border-slate-400"
            >
              Ver listado
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default TravelPackageInvoicePreview;
