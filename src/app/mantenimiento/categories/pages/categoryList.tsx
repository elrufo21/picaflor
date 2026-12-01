import { useCallback, useEffect, useMemo, useRef } from "react";
import { createColumnHelper } from "@tanstack/react-table";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { showToast } from "@/components/ui/AppToast";
import DndTable from "@/components/dataTabla/DndTable";
import { useMaintenanceStore } from "@/app/mantenimiento/store/maintenance.store";
import { useCategoriesQuery } from "../hooks/useCategoriesQuery";
import type { Category } from "@/app/mantenimiento/types/maintenance";
import { useDialogStore } from "@/app/store/dialogStore";
import MaintenancePageFrame from "../../components/MaintenancePageFrame";
import CategoryForm from "../components/CategoryForm";
import { useMaintenanceAccessResolver } from "../../permissions/hooks/useMaintenanceAccessResolver";

const resolveCategoryId = (item?: Partial<Category>) =>
  Number(item?.id ?? item?.idSubLinea ?? 0);

const CategoryList = () => {
  const openDialog = useDialogStore((s) => s.openDialog);
  const resolveAccess = useMaintenanceAccessResolver();
  const access = resolveAccess("maintenance.categories");
  const { categories, fetchCategories, addCategory, updateCategory, deleteCategory } =
    useMaintenanceStore();
  const submitCategoryRef = useRef<(() => Promise<boolean>) | null>(null);

  useCategoriesQuery();

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const openCategoryModal = useCallback(
    (mode: "create" | "edit", category?: Category) => {
      if (mode === "create" && !access.create) return;
      if (mode === "edit" && !access.edit) return;
      openDialog({
        title: mode === "create" ? "Crear categoria" : "Editar categoria",
        description:
          mode === "create"
            ? "Registra una nueva categoria y su codigo SUNAT."
            : "Actualiza la categoria seleccionada.",
        size: "xl",
        confirmLabel: mode === "create" ? "Crear" : "Guardar",
        dangerLabel: mode === "edit" && access.delete ? "Eliminar" : undefined,
        onConfirm: async () => {
          const submitForm = submitCategoryRef.current;
          if (typeof submitForm !== "function") return false;
          return submitForm();
        },
        onDanger:
          mode === "edit" && access.delete
            ? async () => {
                const id = resolveCategoryId(category);
                if (!id) return false;
                openDialog({
                  title: "Eliminar categoria",
                  size: "sm",
                  confirmLabel: "Eliminar",
                  cancelLabel: "Cancelar",
                  onConfirm: async () => {
                    const ok = await deleteCategory(id);
                    if (!ok) {
                      showToast({ title: "Error", description: "No se pudo eliminar la categoria", type: "error" });
                      return false;
                    }
                    showToast({ title: "Exito", description: "Categoria eliminada", type: "success" });
                    await fetchCategories();
                    return true;
                  },
                  content: () => (
                    <p className="text-sm text-slate-700">
                      Estas seguro de eliminar esta categoria?
                      <br />
                      Esta accion no se puede deshacer.
                    </p>
                  ),
                });
                return false;
              }
            : undefined,
        content: () => (
          <CategoryForm
            mode={mode}
            initialData={category}
            hideHeaderActions
            onRegisterSubmit={(submit) => {
              submitCategoryRef.current = submit;
            }}
            onSave={async (data) => {
              const nombreSublinea = String(data.nombreSublinea ?? "").trim();
              if (!nombreSublinea) {
                showToast({ title: "Error", description: "Ingrese el nombre de la categoria", type: "error" });
                return false;
              }

              if (mode === "create") {
                const ok = await addCategory({
                  nombreSublinea,
                  codigoSunat: data.codigoSunat ?? "",
                });
                if (!ok) {
                  showToast({ title: "Error", description: "Ya existe esa categoria", type: "error" });
                  return false;
                }
                showToast({ title: "Exito", description: "Categoria creada correctamente", type: "success" });
                await fetchCategories();
                return true;
              }

              const id = resolveCategoryId(category);
              if (!id) return false;
              const ok = await updateCategory(id, {
                ...data,
                nombreSublinea,
              });
              if (!ok) {
                showToast({ title: "Error", description: "Ya existe esa categoria", type: "error" });
                return false;
              }
              showToast({ title: "Exito", description: "Categoria actualizada", type: "success" });
              await fetchCategories();
              return true;
            }}
            onNew={() => {}}
          />
        ),
      });
    },
    [
      access.create,
      access.delete,
      access.edit,
      openDialog,
      addCategory,
      updateCategory,
      deleteCategory,
      fetchCategories,
    ],
  );

  const columnHelper = createColumnHelper<Category>();
  const columns = useMemo(
    () => [
      columnHelper.accessor("nombreSublinea", {
        header: "Categoria",
        cell: (info) => info.getValue(),
      }),
      columnHelper.accessor("codigoSunat", {
        header: "Codigo SUNAT",
        cell: (info) => info.getValue(),
      }),
      columnHelper.display({
        id: "acciones",
        header: "Acciones",
        cell: ({ row }) => {
          const id = resolveCategoryId(row.original);
          return (
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={!access.edit}
                onClick={() => openCategoryModal("edit", row.original)}
                className="text-blue-600 hover:text-blue-800 disabled:cursor-not-allowed disabled:opacity-40"
                title="Editar"
              >
                <Pencil className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!access.delete) return;
                  if (!id) return;
                  openDialog({
                    title: "Eliminar categoria",
                    size: "sm",
                    confirmLabel: "Eliminar",
                    cancelLabel: "Cancelar",
                    onConfirm: async () => {
                      const ok = await deleteCategory(id);
                      if (!ok) {
                        showToast({ title: "Error", description: "No se pudo eliminar la categoria", type: "error" });
                        return false;
                      }
                      showToast({ title: "Exito", description: "Categoria eliminada", type: "success" });
                      await fetchCategories();
                      return true;
                    },
                    content: () => (
                      <p className="text-sm text-slate-700">
                        Estas seguro de eliminar esta categoria?
                        <br />
                        Esta accion no se puede deshacer.
                      </p>
                    ),
                  });
                }}
                disabled={!access.delete}
                className="text-red-600 hover:text-red-800 disabled:cursor-not-allowed disabled:opacity-40"
                title="Eliminar"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          );
        },
      }),
    ],
    [
      access.delete,
      access.edit,
      columnHelper,
      openDialog,
      openCategoryModal,
      deleteCategory,
      fetchCategories,
    ],
  );

  return (
    <MaintenancePageFrame
      title="Categorias"
      description="Gestiona categorias y codigos SUNAT desde un solo lugar."
    >
      <DndTable
        data={categories}
        columns={columns}
        enableDateFilter={false}
        headerAction={
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8612A] text-white shadow-sm transition-colors hover:bg-[#d55320]"
            disabled={!access.create}
            onClick={() => openCategoryModal("create")}
            title="Nueva categoria"
            aria-label="Nueva categoria"
          >
            <Plus className="h-5 w-5" />
          </button>
        }
      />
    </MaintenancePageFrame>
  );
};

export default CategoryList;
