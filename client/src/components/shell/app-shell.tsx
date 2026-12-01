"use client";

import { Suspense, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { LiveBridge } from "@/app/providers";
import { loadFacilityCanvas } from "@/components/viewer/load-canvas";
import { setSignedOutHandler } from "@/lib/http-backend";
import { useMe } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useSession } from "@/stores/session";
import { LogoMark } from "./logo";
import { MobileNav } from "./mobile-nav";
import { SidebarContent } from "./sidebar";
import { Topbar } from "./topbar";

const noopSubscribe = () => () => {};

/**
 * False on the server and during hydration, true afterwards. All operational data lives
 * in the browser (query cache, live stream), so data-driven UI renders only once hydrated —
 * otherwise a later-hydrating Suspense boundary sees a filled cache, mismatches the server
 * HTML and React rebuilds the whole subtree.
 */
export function useHydrated() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

function currentPath() {
  return `${window.location.pathname}${window.location.search}`;
}

/** Signed in + password current → render; otherwise route to /login or /change-password. */
function useAuthGate() {
  const router = useRouter();
  const qc = useQueryClient();
  const hydrated = useHydrated();
  const me = useMe();
  const setUser = useSession((s) => s.setUser);
  const user = useSession((s) => s.user);

  useEffect(() => {
    setSignedOutHandler(() => {
      qc.clear();
      useSession.getState().setUser(null);
      router.replace(`/login?next=${encodeURIComponent(currentPath())}`);
    });
    return () => setSignedOutHandler(null);
  }, [qc, router]);

  useEffect(() => {
    if (me.data) {
      if (me.data.must_change_password) {
        router.replace(`/change-password?next=${encodeURIComponent(currentPath())}`);
        return;
      }
      setUser(me.data);
    } else if (me.isError) {
      setUser(null);
      router.replace(`/login?next=${encodeURIComponent(currentPath())}`);
    }
  }, [me.data, me.isError, router, setUser]);

  return hydrated && !!me.data && !me.data.must_change_password && user?.user_id === me.data.user_id;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const ready = useAuthGate();

  // Warm the 3D viewer chunk in the background so the twin opens without a download wait.
  useEffect(() => {
    const warm = () => void loadFacilityCanvas();
    if ("requestIdleCallback" in window) window.requestIdleCallback(warm, { timeout: 1500 });
    else setTimeout(warm, 300);
  }, []);

  if (!ready) return <FullScreenLoader />;

  return (
    <div className="flex h-dvh overflow-hidden">
      <LiveBridge />
      <aside className="hidden w-[256px] shrink-0 border-r border-nav-line bg-nav lg:block">
        <Suspense>
          <SidebarContent />
        </Suspense>
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="animate-fade-in absolute inset-0 bg-[#060a13]/60" onClick={() => setDrawer(false)} />
          <div className="animate-fade-in absolute inset-y-0 left-0 w-[280px] max-w-[85vw] shadow-lg">
            <Suspense>
              <SidebarContent onNavigate={() => setDrawer(false)} onClose={() => setDrawer(false)} />
            </Suspense>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={<div className="h-16 shrink-0 border-b border-line bg-surface" />}>
          <Topbar onMenu={() => setDrawer(true)} />
        </Suspense>
        <main className="relative flex-1 overflow-y-auto pb-20 md:pb-0">{children}</main>
      </div>

      <Suspense>
        <MobileNav />
      </Suspense>
    </div>
  );
}

export function FullScreenLoader() {
  return (
    <div className="grid h-dvh place-items-center bg-canvas">
      <div className="flex flex-col items-center gap-4">
        <LogoMark className="h-11 w-11" />
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand border-r-transparent" aria-label="Loading" />
      </div>
    </div>
  );
}

export function PageContainer({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-[1480px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8", className)}>{children}</div>;
}
