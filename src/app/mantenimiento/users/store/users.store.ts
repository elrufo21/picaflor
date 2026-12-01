import { create } from "zustand";

import { API_BASE_URL } from "@/shared/config/api";
import { apiRequest } from "@/shared/helpers/apiRequest";
import type { User } from "../../employees/store/employees.store";
import { showToast } from "@/components/ui/AppToast";
export type { User } from "../../employees/store/employees.store";

interface UsersState {
  users: User[];
  loading: boolean;

  fetchUsers: (estado?: "ACTIVO" | "INACTIVO" | "") => Promise<void>;
  addUser: (user: Omit<User, "UsuarioID">) => Promise<boolean>;
  updateUser: (id: number, data: Partial<User>) => Promise<boolean>;
  deleteUser: (id: number) => Promise<boolean>;
}

type UserPayloadInput = Partial<User> & {
  flag?: number;
};

const mapApiToUser = (item: any): User => {
  const tipoUsuario = String(item?.tipoUsuario ?? item?.TipoUsuario ?? "")
    .trim()
    .toUpperCase();
  const usuarioExterno = String(
    item?.usuarioExterno ?? item?.UsuarioExterno ?? item?.esExterno ?? "",
  )
    .trim()
    .toUpperCase();
  const isExternal =
    tipoUsuario === "EXTERNO" ||
    tipoUsuario === "USUARIO EXTERNO" ||
    usuarioExterno === "1" ||
    usuarioExterno === "TRUE" ||
    Number(item?.canalVentaId ?? item?.CanalVentaId ?? item?.idCanal ?? item?.IdCanal) > 0;

  return {
    UsuarioID: item?.usuarioID ?? item?.UsuarioID ?? item?.id ?? 0,
    PersonalId: item?.personalId ?? item?.PersonalId ?? item?.personalID ?? 0,
    AreaId: item?.areaId ?? item?.AreaId ?? "",
    TipoUsuario: isExternal ? "EXTERNO" : "INTERNO",
    UsuarioExterno: isExternal ? 1 : 0,
    CanalVentaId:
      item?.canalVentaId ?? item?.CanalVentaId ?? item?.idCanal ?? item?.IdCanal,
    CanalVentaNombre:
      item?.canalVentaNombre ??
      item?.CanalVentaNombre ??
      item?.canalNombre ??
      item?.CanalNombre ??
      "",
    Nombres: item?.nombres ?? item?.Nombres ?? "",
    Apellidos: item?.apellidos ?? item?.Apellidos ?? "",
    UsuarioAlias: item?.usuarioAlias ?? item?.UsuarioAlias ?? "",
    UsuarioClave: item?.usuarioClave ?? item?.UsuarioClave ?? "",
    UsuarioFechaReg: item?.usuarioFechaReg ?? item?.UsuarioFechaReg ?? "",
    UsuarioEstado: item?.usuarioEstado ?? item?.UsuarioEstado ?? "",
    UsuarioSerie: item?.usuarioSerie ?? item?.UsuarioSerie ?? "B001",
    EnviaBoleta: item?.enviaBoleta ?? item?.EnviaBoleta ?? 0,
    EnviarFactura: item?.enviarFactura ?? item?.EnviarFactura ?? 0,
    EnviaNC: item?.enviaNC ?? item?.EnviaNC ?? 0,
    EnviaND: item?.enviaND ?? item?.EnviaND ?? 0,
    Administrador: item?.administrador ?? item?.Administrador ?? 0,
    area: item?.area ?? item?.Area ?? "",
  };
};

const isAliasDuplicateResponse = (result: unknown) => {
  const status =
    (result as any)?.status ?? (result as any)?.response?.status ?? null;

  if (status === 409) return true;

  const rawMessage =
    typeof result === "string"
      ? result
      : (result as any)?.response?.data?.message ??
        (result as any)?.response?.data?.error ??
        (result as any)?.response?.data ??
        (result as any)?.message ??
        "";

  const message =
    typeof rawMessage === "string"
      ? rawMessage.toLowerCase()
      : String(rawMessage ?? "").toLowerCase();

  return message.includes("alias de usuario ya existe");
};

const extractApiMessage = (error: unknown) => {
  const payload =
    (error as any)?.response?.data ??
    (error as any)?.data ??
    (error as any)?.message ??
    error;

  if (typeof payload === "string") {
    const message = payload.trim();
    return message || null;
  }

  if (payload && typeof payload === "object") {
    const objectPayload = payload as Record<string, unknown>;
    const messageCandidate =
      objectPayload.message ?? objectPayload.error ?? objectPayload.title;
    if (typeof messageCandidate === "string" && messageCandidate.trim()) {
      return messageCandidate.trim();
    }
  }

  return null;
};

const mapUserToApiPayload = (user: UserPayloadInput) => ({
  usuarioID: user.UsuarioID ?? 0,
  personalId: user.PersonalId ?? 0,
  areaId: user.AreaId ?? user.areaId ?? "",
  tipoUsuario: user.TipoUsuario ?? "",
  canalVentaId: user.CanalVentaId ?? "",
  canalVentaNombre: user.CanalVentaNombre ?? "",
  nombres: user.Nombres ?? "",
  apellidos: user.Apellidos ?? "",
  usuarioAlias: user.UsuarioAlias ?? "",
  usuarioClave: user.UsuarioClave ?? "",
  usuarioFechaReg: user.UsuarioFechaReg ?? new Date().toISOString(),
  usuarioEstado: user.UsuarioEstado ?? "ACTIVO",
  flag: Number(user.flag ?? 0),
});

export const useUsersStore = create<UsersState>((set, get) => ({
  users: [],
  loading: false,

  fetchUsers: async (estado = "ACTIVO") => {
    set({ loading: true });

    try {
      const query =
        estado && estado.trim() !== ""
          ? `?estado=${encodeURIComponent(estado)}`
          : "";
      const response = await apiRequest<any[]>({
        url: `${API_BASE_URL}/UsuariosCrud/list${query}`,
        method: "GET",
        fallback: [],
      });

      const parsed = Array.isArray(response) ? response : [];
      set({ users: parsed.map(mapApiToUser) });
    } catch (err) {
      console.error("Error loading users", err);
    } finally {
      set({ loading: false });
    }
  },

  addUser: async (newUser) => {
    try {
      const payload = mapUserToApiPayload({ ...newUser, UsuarioID: 0 });

      const created = await apiRequest<any>({
        url: `${API_BASE_URL}/UsuariosCrud/register`,
        method: "POST",
        data: payload,
        config: {
          headers: {
            Accept: "text/plain",
            "Content-Type": "application/json",
          },
        },
      });

      if (isAliasDuplicateResponse(created)) {
        showToast({ title: "Error", description: "El alias de usuario ya existe.", type: "error" });
        return false;
      }

      if (created === null || created === false) {
        return false;
      }

      await get().fetchUsers();
      return true;
    } catch (err) {
      if (isAliasDuplicateResponse(err)) {
        showToast({ title: "Error", description: "El alias de usuario ya existe.", type: "error" });
        return false;
      }
      const message = extractApiMessage(err);
      if (message) {
        showToast({ title: "Error", description: message, type: "error" });
      }
      console.error("Error creating user", err);
      return false;
    }
  },

  updateUser: async (id, data) => {
    try {
      const payload = mapUserToApiPayload({ ...data, UsuarioID: id });

      const updated = await apiRequest<any>({
        url: `${API_BASE_URL}/UsuariosCrud/${id}`,
        method: "PUT",
        data: payload,
        config: {
          headers: {
            Accept: "*/*",
            "Content-Type": "application/json",
          },
        },
      });

      if (isAliasDuplicateResponse(updated)) {
        showToast({ title: "Error", description: "El alias de usuario ya existe.", type: "error" });
        return false;
      }

      if (updated === null || updated === false) {
        return false;
      }

      await get().fetchUsers();
      return true;
    } catch (err) {
      if (isAliasDuplicateResponse(err)) {
        showToast({ title: "Error", description: "El alias de usuario ya existe.", type: "error" });
        return false;
      }
      const message = extractApiMessage(err);
      if (message) {
        showToast({ title: "Error", description: message, type: "error" });
      }
      console.error("Error updating user", err);
      return false;
    }
  },

  deleteUser: async (id) => {
    try {
      const result = await apiRequest({
        url: `${API_BASE_URL}/UsuariosCrud/${id}`,
        method: "DELETE",
        config: {
          headers: {
            Accept: "*/*",
          },
        },
        fallback: null,
      });

      if (result === false) {
        return false;
      }

      set((state) => ({
        users: state.users.filter((u) => String(u.UsuarioID) !== String(id)),
      }));

      return true;
    } catch (err) {
      console.error("Error deleting user", err);
      return false;
    }
  },
}));
