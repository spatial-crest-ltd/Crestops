"use client";

import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { Color, type Group, type MeshStandardMaterial } from "three";
import { useViewer, type VisualState } from "@/stores/viewer";
import { labelOffsets, registry } from "./registry";

const GidContext = createContext<string | null>(null);

const EMISSIVE: Partial<Record<VisualState | "selected" | "hovered", string>> = {
  alarm: "#ff2a45",
  warning: "#ffa21a",
  maintenance: "#3b82f6",
  selected: "#14b8b0",
  hovered: "#7dd3d0",
};

export const BRAND = "#14b8b0";

/**
 * Wraps the meshes of one IFC element. Everything inside resolves to `gid` —
 * never to a mesh name or index.
 */
export function Selectable({
  gid,
  label,
  footprint,
  height,
  position,
  rotation,
  children,
}: {
  gid: string;
  label?: string;
  footprint: [number, number];
  height: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  children: ReactNode;
}) {
  const ref = useRef<Group>(null);
  const select = useViewer((s) => s.select);
  const hover = useViewer((s) => s.hover);
  const selected = useViewer((s) => s.selected === gid);

  useEffect(() => {
    const g = ref.current;
    if (g) registry.set(gid, g);
    if (label) labelOffsets.set(gid, [0, height + 1.2, 0]);
    return () => {
      registry.delete(gid);
      labelOffsets.delete(gid);
    };
  }, [gid, label, height]);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6) return; // was an orbit drag, not a pick
    select(gid);
  };

  return (
    <group
      ref={ref}
      position={position}
      rotation={rotation}
      userData={{ globalId: gid }}
      onClick={onClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        hover(gid);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        hover(null);
        document.body.style.cursor = "";
      }}
    >
      <GidContext.Provider value={gid}>{children}</GidContext.Provider>
      {selected && <SelectionFrame footprint={footprint} />}
    </group>
  );
}

function SelectionFrame({ footprint: [w, d] }: { footprint: [number, number] }) {
  const ref = useRef<MeshStandardMaterial>(null);
  const hw = w / 2 + 1.2;
  const hd = d / 2 + 1.2;
  const t = 0.22; // border thickness (m)
  // Border drawn with plain boxes, not drei <Line>: a line material would compile a new
  // shader program on first selection and stall the frame.
  const edges = useMemo(
    () =>
      [
        [0, -hd, hw * 2 + t, t],
        [0, hd, hw * 2 + t, t],
        [-hw, 0, t, hd * 2],
        [hw, 0, t, hd * 2],
      ] as Array<[number, number, number, number]>,
    [hw, hd],
  );
  useFrame(({ clock }) => {
    if (ref.current) ref.current.opacity = 0.16 + 0.08 * Math.sin(clock.elapsedTime * 2.5);
  });
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.04}>
        <planeGeometry args={[hw * 2, hd * 2]} />
        <meshStandardMaterial ref={ref} color={BRAND} transparent opacity={0.2} depthWrite={false} />
      </mesh>
      {edges.map(([x, z, sx, sz], i) => (
        <mesh key={i} position={[x, 0.07, z]}>
          <boxGeometry args={[sx, 0.04, sz]} />
          <meshStandardMaterial color={BRAND} emissive={BRAND} emissiveIntensity={0.6} />
        </mesh>
      ))}
    </group>
  );
}

/** Standard material that reflects the owning element's state (alarm pulse, selection glow, stale greying). */
export function StatusMaterial({
  color,
  metalness = 0.15,
  roughness = 0.65,
  opacity,
}: {
  color: string;
  metalness?: number;
  roughness?: number;
  opacity?: number;
}) {
  const gid = useContext(GidContext);
  const vis = useViewer((s) => (gid ? s.visual[gid] : undefined));
  const selected = useViewer((s) => gid !== null && s.selected === gid);
  const hovered = useViewer((s) => gid !== null && s.hovered === gid);
  const ref = useRef<MeshStandardMaterial>(null);

  const key = vis === "alarm" || vis === "warning" || vis === "maintenance" ? vis : selected ? "selected" : hovered ? "hovered" : null;
  const emissive = key ? EMISSIVE[key]! : "#000000";

  const base = useMemo(() => {
    if (vis !== "stale" && vis !== "offline") return color;
    const c = new Color(color);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    return c.setHSL(hsl.h, hsl.s * 0.15, Math.min(0.8, hsl.l * 1.1)).getStyle();
  }, [color, vis]);

  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    if (key === "alarm") m.emissiveIntensity = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 5));
    else if (key === "warning") m.emissiveIntensity = 0.38;
    else if (key === "maintenance") m.emissiveIntensity = 0.25;
    else if (key === "selected") m.emissiveIntensity = 0.3;
    else if (key === "hovered") m.emissiveIntensity = 0.18;
    else m.emissiveIntensity = 0;
  });

  return (
    <meshStandardMaterial
      ref={ref}
      color={base}
      emissive={emissive}
      metalness={metalness}
      roughness={roughness}
      transparent={opacity !== undefined}
      opacity={opacity ?? 1}
    />
  );
}
