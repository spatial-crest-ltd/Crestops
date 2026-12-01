"use client";

import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import { useElements } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useViewer } from "@/stores/viewer";
import { labelElements, labelOffsets, registry } from "./registry";

// Element labels are plain DOM in the main React tree (no per-label React roots).
// LabelProjector runs inside the Canvas and moves them to each element's screen position.

const v = new Vector3();

export function LabelProjector() {
  useFrame(({ camera, size }) => {
    for (const [gid, el] of labelElements) {
      const obj = registry.get(gid);
      const off = labelOffsets.get(gid);
      if (!obj || !off) {
        el.style.visibility = "hidden"; // element not in the current model (or has no geometry)
        continue;
      }
      obj.getWorldPosition(v);
      v.x += off[0];
      v.y += off[1];
      v.z += off[2];
      v.project(camera);
      if (v.z > 1) {
        el.style.visibility = "hidden"; // behind the camera
        continue;
      }
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      el.style.visibility = "";
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }
  });
  return null;
}

export function SceneLabels() {
  const { data: elements = [] } = useElements();
  // Managed assets and buildings only — a real IFC model has thousands of components.
  const labelled = useMemo(() => elements.filter((e) => e.asset_id || e.ifc_class === "IfcBuilding"), [elements]);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {labelled.map((e) => (
        <Label key={e.global_id} gid={e.global_id} text={e.asset_id ?? e.name} />
      ))}
    </div>
  );
}

function Label({ gid, text }: { gid: string; text: string }) {
  const show = useViewer((s) => s.showLabels);
  const vis = useViewer((s) => s.visual[gid]);
  const selected = useViewer((s) => s.selected === gid);
  const select = useViewer((s) => s.select);
  const urgent = vis === "alarm" || vis === "warning";

  return (
    <button
      ref={(el) => {
        if (el) labelElements.set(gid, el);
        return () => {
          labelElements.delete(gid);
        };
      }}
      onClick={() => select(gid)}
      hidden={!(show || urgent || selected)}
      style={{ visibility: "hidden" }}
      className={cn(
        "pointer-events-auto absolute top-0 left-0 flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold whitespace-nowrap shadow-md backdrop-blur will-change-transform",
        vis === "alarm"
          ? "z-20 border-transparent bg-[#e0364d] text-white"
          : vis === "warning"
            ? "z-20 border-transparent bg-[#d98a0b] text-white"
            : selected
              ? "z-10 border-transparent bg-[#0e9f9a] text-white"
              : "border-[#d5dde7] bg-white/90 text-[#0d1727]",
      )}
    >
      {urgent && <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-white text-white" />}
      {text}
    </button>
  );
}
