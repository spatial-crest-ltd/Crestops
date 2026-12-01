"use client";

import { Component, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { Box3, Mesh, MeshStandardMaterial, Vector3, type Material, type Object3D } from "three";
import { useViewer } from "@/stores/viewer";
import { labelOffsets, registry, sceneView } from "./registry";

// Renders the published IFC revision's GLB (produced server-side by IfcOpenShell).
// glTF node names are IFC GlobalIds — that is the only identity the viewer relies on.

const GUID = /^[0-9A-Za-z_$]{22}$/;

const EMISSIVE: Record<string, string> = {
  alarm: "#ff2a45",
  warning: "#ffa21a",
  maintenance: "#3b82f6",
  selected: "#14b8b0",
  hovered: "#7dd3d0",
};

interface Prepared {
  root: Object3D;
  offset: [number, number, number];
  elements: Map<string, Object3D>;
  materials: Map<string, MeshStandardMaterial[]>;
  size: Vector3;
}

/** Imperative three.js update, kept outside the component (frame-loop mutation, not React state). */
function applyHighlight(mats: MeshStandardMaterial[], color: string, intensity: number) {
  for (const m of mats) {
    m.emissive.set(color);
    m.emissiveIntensity = intensity;
  }
}

function gidOf(obj: Object3D | null): string | null {
  for (let o = obj; o; o = o.parent) if (typeof o.userData.globalId === "string") return o.userData.globalId;
  return null;
}

function prepare(source: Object3D): Prepared {
  const root = source.clone(true); // cached glTF scene stays pristine
  const elements = new Map<string, Object3D>();
  const materials = new Map<string, MeshStandardMaterial[]>();

  root.traverse((node) => {
    if (GUID.test(node.name)) {
      node.userData.globalId = node.name;
      elements.set(node.name, node);
    }
  });
  for (const [gid, node] of elements) {
    const mats: MeshStandardMaterial[] = [];
    node.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.castShadow = true;
      o.receiveShadow = true;
      // Per-element material copies so highlighting one element never tints another.
      const clone = (m: Material) => {
        const c = m.clone();
        if (c instanceof MeshStandardMaterial) mats.push(c);
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(clone) : clone(o.material);
    });
    materials.set(gid, mats);
  }

  // Real models are often georeferenced far from the origin: centre on X/Z and sit on Y = 0.
  const box = new Box3().setFromObject(root);
  const center = box.getCenter(new Vector3());
  return { root, offset: [-center.x, -box.min.y, -center.z], elements, materials, size: box.getSize(new Vector3()) };
}

export function ModelLayer({ url, dark }: { url: string; dark: boolean }) {
  // The geometry endpoint requires the session cookie (API is same-site, different port).
  const { scene } = useGLTF(url, false, false, (loader) => loader.setWithCredentials(true));
  const model = useMemo(() => prepare(scene), [scene]);
  const group = useRef<Object3D>(null);
  const select = useViewer((s) => s.select);
  const hover = useViewer((s) => s.hover);
  const lastKey = useRef(new Map<string, string>());
  // three.js materials are mutated every frame; reach them through a ref, not the memoised value.
  const materials = useRef<Map<string, MeshStandardMaterial[]>>(new Map());

  useLayoutEffect(() => {
    materials.current = model.materials;
    lastKey.current.clear();
  }, [model]);

  useLayoutEffect(() => {
    group.current?.updateWorldMatrix(true, true);
    const top = new Vector3();
    const origin = new Vector3();
    for (const [gid, node] of model.elements) {
      registry.set(gid, node);
      const b = new Box3().setFromObject(node);
      if (b.isEmpty()) continue; // e.g. storeys: identity only, no geometry
      b.getCenter(top);
      top.y = b.max.y + 1.2;
      node.getWorldPosition(origin);
      labelOffsets.set(gid, [top.x - origin.x, top.y - origin.y, top.z - origin.z]);
    }
    const radius = Math.max(model.size.x, model.size.z, model.size.y * 2) / 2;
    sceneView.bounds = { center: [0, model.size.y / 2, 0], radius: Math.max(radius, 10) };
    useViewer.getState().focusOn(null); // frame the whole model
    return () => {
      for (const gid of model.elements.keys()) {
        registry.delete(gid);
        labelOffsets.delete(gid);
      }
      sceneView.bounds = null;
    };
  }, [model]);

  // Drive per-element highlight from the viewer store without re-rendering React.
  useFrame(({ clock }) => {
    const { visual, selected, hovered } = useViewer.getState();
    for (const [gid, mats] of materials.current) {
      const vis = visual[gid];
      const key =
        vis === "alarm" || vis === "warning" || vis === "maintenance" ? vis : selected === gid ? "selected" : hovered === gid ? "hovered" : "";
      const pulsing = key === "alarm";
      if (!pulsing && lastKey.current.get(gid) === key) continue;
      lastKey.current.set(gid, key);
      const intensity = !key
        ? 0
        : pulsing
          ? 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 5))
          : { warning: 0.38, maintenance: 0.25, selected: 0.3, hovered: 0.18 }[key] ?? 0;
      applyHighlight(mats, key ? EMISSIVE[key] : "#000000", intensity);
    }
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6) return;
    const gid = gidOf(e.object);
    if (gid) select(gid);
  };

  const groundSize = Math.max(model.size.x, model.size.z) * 1.6 + 20;

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02} receiveShadow>
        <planeGeometry args={[groundSize, groundSize]} />
        <meshStandardMaterial color={dark ? "#3b4a45" : "#cdd8c6"} roughness={1} />
      </mesh>
      <group ref={group} position={model.offset}>
        <primitive
          object={model.root}
          onClick={onClick}
          onPointerOver={(e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            const gid = gidOf(e.object);
            if (gid) {
              hover(gid);
              document.body.style.cursor = "pointer";
            }
          }}
          onPointerOut={() => {
            hover(null);
            document.body.style.cursor = "";
          }}
        />
      </group>
    </group>
  );
}

/** If the GLB fails to load, fall back (to the placeholder scene) instead of taking the viewer down. */
export class ModelErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("IFC model geometry failed to load; showing placeholder scene.", error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

