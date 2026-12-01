"use client";

import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { CameraControls } from "@react-three/drei";
import { Box } from "lucide-react";
import { Box3, Vector3 } from "three";
import { useVisualStates } from "@/lib/hooks";
import { usePublishedModel } from "@/lib/queries";
import { isDarkActive } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { useViewer } from "@/stores/viewer";
import { PlaceholderScene } from "./placeholder-scene";
import { ModelErrorBoundary, ModelLayer } from "./model-layer";
import { registry, sceneView } from "./registry";
import { LabelProjector, SceneLabels } from "./scene-labels";

const HOME = { pos: [92, 96, 118] as const, target: [2, 0, 2] as const };

export default function FacilityCanvas() {
  const select = useViewer((s) => s.select);
  const dark = useSyncExternalStore(subscribeTheme, isDarkActive, () => false);
  // Hold rendering until shaders are compiled off the main thread — on Windows (ANGLE/D3D)
  // synchronous shader compilation otherwise freezes the page for a second or more.
  const [ready, setReady] = useState(false);
  // Published revision with processed geometry → real IFC model; otherwise the placeholder scene.
  const { geometryUrl, loaded } = usePublishedModel();

  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows="percentage"
        dpr={[1, 1.75]}
        frameloop={ready ? "always" : "never"}
        camera={{ position: [...HOME.pos], fov: 38, near: 0.5, far: 1200 }}
        onPointerMissed={(e) => e.type === "click" && select(null)}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          // Synchronous error checks force a GPU stall per program; keep them for development only.
          gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
        }}
        className={cn("transition-opacity duration-500", ready ? "opacity-100" : "opacity-0")}
      >
        <VisualSync />
        <hemisphereLight args={[dark ? "#9fb3d1" : "#f2f6ff", dark ? "#1a2230" : "#b7c2a8", dark ? 0.55 : 0.85]} />
        <ambientLight intensity={dark ? 0.15 : 0.25} />
        <directionalLight
          position={[60, 90, 40]}
          intensity={dark ? 1.4 : 2.1}
          castShadow
          shadow-mapSize={[1536, 1536]}
          shadow-camera-left={-90}
          shadow-camera-right={90}
          shadow-camera-top={70}
          shadow-camera-bottom={-70}
          shadow-bias={-0.0004}
        />
        <Controls />
        <LabelProjector />
        {loaded && (
          // Warmup sits inside the same boundary so it only runs once the geometry has arrived.
          <Suspense fallback={null}>
            {geometryUrl ? (
              <ModelErrorBoundary key={geometryUrl} fallback={<PlaceholderScene dark={dark} />}>
                <ModelLayer url={geometryUrl} dark={dark} />
              </ModelErrorBoundary>
            ) : (
              <PlaceholderScene dark={dark} />
            )}
            <Warmup onReady={() => setReady(true)} />
          </Suspense>
        )}
      </Canvas>
      {ready ? <SceneLabels /> : <SceneLoading label="Preparing 3D scene…" />}
    </div>
  );
}

export function SceneLoading({ label }: { label: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
      <div className="flex flex-col items-center gap-3 text-xs text-muted">
        <Box className="h-6 w-6 animate-pulse text-brand" />
        {label}
      </div>
    </div>
  );
}

/** Compiles every material in the scene asynchronously (KHR_parallel_shader_compile), then starts rendering. */
function Warmup({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera } = useThree();
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  });
  useEffect(() => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      onReadyRef.current();
    };
    // Effects run after siblings commit, so the scene is fully populated here.
    gl.compileAsync(scene, camera).then(finish, finish);
    const fallback = setTimeout(finish, 6000);
    return () => clearTimeout(fallback);
  }, [gl, scene, camera]);
  return null;
}

/** Pushes derived asset states into the viewer store, only when they change. */
function VisualSync() {
  const visual = useVisualStates();
  const setVisual = useViewer((s) => s.setVisual);
  useEffect(() => {
    const cur = useViewer.getState().visual;
    const keys = Object.keys(visual);
    if (keys.length !== Object.keys(cur).length || keys.some((k) => cur[k] !== visual[k])) setVisual(visual);
  }, [visual, setVisual]);
  return null;
}

function Controls() {
  const ref = useRef<CameraControls>(null);
  const focus = useViewer((s) => s.focus);

  useEffect(() => {
    if (ref.current) goHome(ref.current, false);
  }, []);

  useEffect(() => {
    const c = ref.current;
    if (!c || focus.nonce === 0) return;
    if (!focus.gid) {
      goHome(c, true);
      return;
    }
    const obj = registry.get(focus.gid);
    if (!obj) return;
    const box = new Box3().setFromObject(obj);
    const center = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    const dist = Math.max(30, Math.max(size.x, size.z) * 1.6);
    const dir = new Vector3(0.75, 0.7, 1).normalize().multiplyScalar(dist);
    c.setLookAt(center.x + dir.x, center.y + dir.y, center.z + dir.z, center.x, center.y, center.z, true);
  }, [focus]);

  return (
    <CameraControls
      ref={ref}
      makeDefault
      minDistance={8}
      maxPolarAngle={Math.PI / 2.15}
      smoothTime={0.35}
    />
  );
}

/** Placeholder scene: fixed framing. IFC model: frame its bounds and scale the zoom limits to it. */
function goHome(c: CameraControls, animate: boolean) {
  const b = sceneView.bounds;
  if (!b) {
    c.maxDistance = 240;
    c.setLookAt(...HOME.pos, ...HOME.target, animate);
    return;
  }
  const dist = b.radius * 2.6;
  const dir = new Vector3(0.62, 0.58, 0.78).normalize().multiplyScalar(dist);
  const [x, y, z] = b.center;
  c.maxDistance = Math.max(240, dist * 2.5);
  c.setLookAt(x + dir.x, y + dir.y, z + dir.z, x, y, z, animate);
}

function subscribeTheme(cb: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", cb);
  window.addEventListener("crestops-theme", cb);
  return () => {
    mq.removeEventListener("change", cb);
    window.removeEventListener("crestops-theme", cb);
  };
}
