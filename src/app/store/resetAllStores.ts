import { useLayoutStore } from "@/app/layout/layoutStore";
import { useDialogStore } from "@/app/store/dialogStore";
import { usePackageStore } from "@/app/fullday/store/fulldayStore";
import { useMaintenanceStore } from "@/app/mantenimiento/store/maintenance.store";
import { useUsersStore } from "@/app/mantenimiento/users/store/users.store";
import { useEmployeesStore } from "@/app/mantenimiento/employees/store/employees.store";
import { useClientsStore } from "@/app/mantenimiento/clients/store/clients.store";
import { useModulePermissionsStore } from "@/app/auth/store/modulePermissions.store";
import { useSubmodulePermissionsStore } from "@/app/auth/store/submodulePermissions.store";
import { resolveUserModuleActionPermissions } from "@/app/auth/moduleActionPermissions";
import { SUBMODULE_OPTIONS } from "@/app/auth/submoduleCatalog";
import { queryClient } from "@/shared/queryClient";
import { getTodayDateInputValue } from "@/shared/helpers/formatDate";

const getDefaultPackageDate = () => getTodayDateInputValue();

const defaultSubmoduleActionPermissions = () =>
  SUBMODULE_OPTIONS.reduce(
    (acc, item) => {
      acc[item.code] = {
        read: false,
        create: false,
        edit: false,
        delete: false,
      };
      return acc;
    },
    {} as Record<
      string,
      { read: boolean; create: boolean; edit: boolean; delete: boolean }
    >,
  );

export const resetAllStores = () => {
  useLayoutStore.setState({ isSidebarOpen: false });
  useDialogStore.setState({ isOpen: false, payload: {}, config: null });
  usePackageStore.setState({
    packages: [],
    listado: [],
    selectedFullDayName: "",
    servicios: null,
    loading: false,
    listadoLoading: false,
    error: null,
    date: getDefaultPackageDate(),
  });
  useMaintenanceStore.setState({
    categories: [],
    areas: [],
    computers: [],
    providers: [],
    holidays: [],
    bankEntities: [],
    loading: false,
  });
  useUsersStore.setState({ users: [], loading: false });
  useEmployeesStore.setState({ employees: [], loading: false });
  useClientsStore.setState({ clients: [], loading: false });
  useModulePermissionsStore.setState({
    allowedModules: [],
    moduleActions: resolveUserModuleActionPermissions(null, []),
    loaded: false,
  });
  useSubmodulePermissionsStore.setState({
    allowedSubmodules: [],
    submoduleActions: defaultSubmoduleActionPermissions(),
    permissionsVersion: null,
    loaded: false,
  });
  queryClient.clear();
};
