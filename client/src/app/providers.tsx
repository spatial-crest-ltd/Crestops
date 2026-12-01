"use client";

import { useEffect, useState, type ReactNode } from "react";
import { MutationCache, QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, X } from "lucide-react";
import { api } from "@/lib/api";
import { queue } from "@/lib/offline-queue";
import { useLive } from "@/stores/live";
import { useToasts } from "@/stores/toast";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } },
        // Server-side rules (roles, state machine, validation) surface as a toast, never silently.
        // Forms that show errors inline opt out with meta.silent; 401s are handled by the auth redirect.
        mutationCache: new MutationCache({
          onError: (err, _v, _c, mutation) => {
            if (mutation.meta?.silent || (err as { status?: number }).status === 401) return;
            useToasts.getState().push("error", err instanceof Error ? err.message : "Request failed");
          },
        }),
      }),
  );
  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster />
    </QueryClientProvider>
  );
}

/**
 * Hydrates live state over REST, then applies stream deltas — refresh-safe by design.
 * Mounted by the authenticated app shell only (the stream and API require a session).
 */
export function LiveBridge() {
  const qc = useQueryClient();

  useEffect(() => {
    useLive.getState().tickClock();
    const clock = setInterval(() => useLive.getState().tickClock(), 1000);

    let cancelled = false;
    let wasDisconnected = false;
    const backend = api();

    const hydrate = () =>
      Promise.all([backend.getLatest(), backend.getHistory()])
        .then(([latest, history]) => {
          if (!cancelled) useLive.getState().hydrate(latest, history);
        })
        .catch(() => {
          /* stream status already shows offline */
        });
    hydrate();

    const unsubscribe = backend.subscribe(
      (msg) => {
        if (msg.type === "reading") useLive.getState().push(msg.reading);
        else msg.keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      },
      (status) => {
        useLive.getState().setConnection(status);
        if (status === "offline") wasDisconnected = true;
        if (status === "live" && wasDisconnected) {
          // Anything may have changed while we were away: refetch records and backfill readings.
          wasDisconnected = false;
          hydrate();
          qc.invalidateQueries();
          queue.flush();
        }
      },
    );

    const onOnline = () => queue.flush();
    if (navigator.onLine) queue.flush();
    window.addEventListener("online", onOnline);

    return () => {
      cancelled = true;
      clearInterval(clock);
      unsubscribe();
      window.removeEventListener("online", onOnline);
    };
  }, [qc]);

  return null;
}

function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="alert"
          className="animate-slide-up pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border border-alarm/30 bg-surface px-4 py-3 text-sm text-ink shadow-lg"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-alarm" />
          <p className="flex-1 leading-relaxed">{t.message}</p>
          <button onClick={() => dismiss(t.id)} className="text-subtle hover:text-ink" aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
