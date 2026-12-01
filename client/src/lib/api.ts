// Single entry point for backend access.
//   NEXT_PUBLIC_API_MODE=http (default) → FastAPI at NEXT_PUBLIC_API_URL, or <page host>:8000
//   NEXT_PUBLIC_API_MODE=mock           → in-browser mock backend (no server needed)

import type { Backend } from "./backend";
import { HttpBackend } from "./http-backend";
import { MockBackend } from "./mock/backend";

export type Api = Backend;

export const API_MODE = process.env.NEXT_PUBLIC_API_MODE === "mock" ? "mock" : "http";

let instance: Api | null = null;

export function api(): Api {
  if (typeof window === "undefined") {
    throw new Error("api() is browser-only; call it from queries, effects or handlers.");
  }
  instance ??= API_MODE === "mock" ? new MockBackend() : new HttpBackend(process.env.NEXT_PUBLIC_API_URL);
  return instance;
}
