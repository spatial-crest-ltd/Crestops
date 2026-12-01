import { create } from "zustand";
import type { Role, User } from "@/types/api";

interface SessionState {
  /** Signed-in user (from /auth/me). Null while signed out or not yet known. */
  user: User | null;
  setUser: (u: User | null) => void;
}

export const useSession = create<SessionState>((set) => ({
  user: null,
  setUser: (user) => set({ user }),
}));

/** For components inside the authenticated shell, which only renders once the user is known. */
export function useUser(): User {
  const user = useSession((s) => s.user);
  if (!user) throw new Error("useUser() used outside the authenticated app shell");
  return user;
}

// Mirrors server/app/permissions.py — the server enforces, the UI only hides what would be refused.
const PERMISSIONS = {
  review: ["supervisor", "proprietor"],
  assign: ["operator", "supervisor", "proprietor"],
  execute: ["technician", "supervisor", "proprietor"],
  close: ["supervisor", "proprietor"],
  manageModels: ["supervisor", "proprietor"],
  manageTeam: ["proprietor"], // staff list & account admin
  resetDemo: ["supervisor", "proprietor"],
} as const satisfies Record<string, readonly Role[]>;

const has = (u: User, action: keyof typeof PERMISSIONS) => (PERMISSIONS[action] as readonly Role[]).includes(u.role);

export const can = {
  review: (u: User) => has(u, "review"),
  assign: (u: User) => has(u, "assign"),
  /** Technicians may only start/complete work assigned to them. */
  execute: (u: User, assignee?: string | null) => has(u, "execute") && (u.role !== "technician" || assignee === u.name),
  close: (u: User) => has(u, "close"),
  manageModels: (u: User) => has(u, "manageModels"),
  manageTeam: (u: User) => has(u, "manageTeam"),
  resetDemo: (u: User) => has(u, "resetDemo"),
  /** Which roles this user may create, edit or reset. */
  manageableRoles: (u: User): Role[] =>
    u.role === "proprietor" ? ["proprietor", "supervisor", "operator", "technician"] : [],
};

/** Roles that can receive a work order. */
export const ASSIGNABLE_ROLES: Role[] = ["technician", "supervisor"];

export const ROLE_LABEL: Record<Role, string> = {
  proprietor: "Proprietor",
  supervisor: "Supervisor",
  operator: "Operator",
  technician: "Technician",
};
