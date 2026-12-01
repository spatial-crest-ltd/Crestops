"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { Euler, Matrix4, Quaternion, Vector3, type InstancedMesh } from "three";
import { GID } from "@/lib/mock/seed";
import { useElements } from "@/lib/queries";
import { Selectable, StatusMaterial } from "./scene-kit";

// Generated stand-in for the solar facility IFC model. Each object carries the
// GlobalId the backend seed uses, so selection → asset resolution is real.
// Illustrative layout only — not an engineering design.

const PANEL = "#1f4772";
const FRAME = "#c5ced9";
const CONCRETE = "#b9c0c8";
const CABINET = "#e4e9ef";
const DARK = "#3a4656";

export function PlaceholderScene({ dark }: { dark: boolean }) {
  const { data: elements = [] } = useElements();
  const label = useMemo(() => {
    const m = new Map(elements.map((e) => [e.global_id, e.asset_id ?? e.name]));
    return (gid: string) => m.get(gid);
  }, [elements]);

  return (
    <group>
      <Ground dark={dark} />
      <Fence />
      <Road />

      <PvBlock gid={GID.PVA} label={label(GID.PVA)} position={[-42, 0, -19]} />
      <PvBlock gid={GID.PVB} label={label(GID.PVB)} position={[-16, 0, -19]} />
      <PvBlock gid={GID.PVC} label={label(GID.PVC)} position={[-42, 0, 19]} />
      <PvBlock gid={GID.PVD} label={label(GID.PVD)} position={[-16, 0, 19]} />

      <Inverter gid={GID.INV1} label={label(GID.INV1)} position={[-42, 0, 2.2]} />
      <Inverter gid={GID.INV2} label={label(GID.INV2)} position={[-16, 0, 2.2]} />

      <Bess label={label(GID.BESS)} />
      <Transformer label={label(GID.TX)} />
      <Switchgear label={label(GID.SWG)} />
      <ControlBuilding label={label(GID.CTRL)} />
      <WeatherStation label={label(GID.WS)} />
    </group>
  );
}

function Ground({ dark }: { dark: boolean }) {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow position={[1, -0.02, 0]}>
        <planeGeometry args={[150, 104]} />
        <meshStandardMaterial color={dark ? "#3b4a45" : "#cdd8c6"} roughness={1} />
      </mesh>
      {/* gravel pad for the equipment yard */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow position={[33, 0, -6]}>
        <planeGeometry args={[52, 64]} />
        <meshStandardMaterial color={dark ? "#4a4f57" : "#d6d3cb"} roughness={1} />
      </mesh>
    </group>
  );
}

function PvBlock({ gid, label, position }: { gid: string; label?: string; position: [number, number, number] }) {
  const rows = 6;
  const pitch = 4.8;
  const length = 22;
  const depth = 3.2;
  const panels = useRef<InstancedMesh>(null);
  const frames = useRef<InstancedMesh>(null);
  const posts = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const m = new Matrix4();
    const q = new Quaternion().setFromEuler(new Euler(-0.3, 0, 0));
    const one = new Vector3(1, 1, 1);
    const postsPerRow = 6;
    for (let r = 0; r < rows; r++) {
      const z = (r - (rows - 1) / 2) * pitch;
      panels.current?.setMatrixAt(r, m.compose(new Vector3(0, 1.55, z), q, one));
      frames.current?.setMatrixAt(r, m.compose(new Vector3(0, 1.47, z), q, one));
      for (let p = 0; p < postsPerRow; p++) {
        const x = -length / 2 + 1 + (p * (length - 2)) / (postsPerRow - 1);
        posts.current?.setMatrixAt(r * postsPerRow + p, m.compose(new Vector3(x, 0.7, z), new Quaternion(), one));
      }
    }
    [panels, frames, posts].forEach((ref) => {
      if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
    });
  }, []);

  return (
    <Selectable gid={gid} label={label} footprint={[length, rows * pitch]} height={2.4} position={position}>
      <instancedMesh ref={panels} args={[undefined, undefined, rows]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.08, depth]} />
        <StatusMaterial color={PANEL} metalness={0.55} roughness={0.28} />
      </instancedMesh>
      <instancedMesh ref={frames} args={[undefined, undefined, rows]}>
        <boxGeometry args={[length + 0.2, 0.08, depth + 0.2]} />
        <StatusMaterial color={FRAME} metalness={0.6} roughness={0.4} />
      </instancedMesh>
      <instancedMesh ref={posts} args={[undefined, undefined, rows * 6]} castShadow>
        <boxGeometry args={[0.14, 1.4, 0.14]} />
        <meshStandardMaterial color="#8d97a3" metalness={0.5} roughness={0.5} />
      </instancedMesh>
    </Selectable>
  );
}

function Inverter({ gid, label, position }: { gid: string; label?: string; position: [number, number, number] }) {
  return (
    <Selectable gid={gid} label={label} footprint={[7, 4.4]} height={3} position={position}>
      <mesh position-y={0.15} receiveShadow castShadow>
        <boxGeometry args={[7, 0.3, 4.4]} />
        <meshStandardMaterial color={CONCRETE} roughness={0.95} />
      </mesh>
      <mesh position={[0, 1.6, 0]} castShadow>
        <boxGeometry args={[5, 2.6, 2]} />
        <StatusMaterial color={CABINET} metalness={0.2} roughness={0.5} />
      </mesh>
      {[-1.6, -0.55, 0.55, 1.6].map((x) => (
        <mesh key={x} position={[x, 1.75, 1.01]}>
          <boxGeometry args={[0.8, 1.6, 0.02]} />
          <meshStandardMaterial color="#c7d0da" />
        </mesh>
      ))}
      <mesh position={[0, 2.62, 1.02]}>
        <boxGeometry args={[4.6, 0.22, 0.02]} />
        <meshStandardMaterial color="#14b8b0" emissive="#14b8b0" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[2.9, 1.0, 0]} castShadow>
        <boxGeometry args={[0.8, 1.7, 1.4]} />
        <StatusMaterial color={DARK} />
      </mesh>
    </Selectable>
  );
}

function Bess({ label }: { label?: string }) {
  return (
    <Selectable gid={GID.BESS} label={label} footprint={[13, 9]} height={3.3} position={[24, 0, -21]}>
      <mesh position-y={0.12} receiveShadow>
        <boxGeometry args={[14, 0.24, 10]} />
        <meshStandardMaterial color={CONCRETE} roughness={0.95} />
      </mesh>
      {[-2.4, 2.4].map((z) => (
        <group key={z} position={[0, 0, z]}>
          <mesh position-y={1.55} castShadow receiveShadow>
            <boxGeometry args={[12, 2.6, 2.5]} />
            <StatusMaterial color="#eef1f4" roughness={0.45} />
          </mesh>
          <mesh position={[0, 2.2, z > 0 ? 1.26 : -1.26]}>
            <boxGeometry args={[11.6, 0.18, 0.02]} />
            <meshStandardMaterial color="#14b8b0" />
          </mesh>
          {[-3.5, 0, 3.5].map((x) => (
            <mesh key={x} position={[x, 1.4, z > 0 ? 1.26 : -1.26]}>
              <boxGeometry args={[2.6, 1.9, 0.02]} />
              <meshStandardMaterial color="#d3dae2" />
            </mesh>
          ))}
          <mesh position={[-6.45, 1.6, 0]} castShadow>
            <boxGeometry args={[0.8, 1.4, 1.6]} />
            <StatusMaterial color="#9aa6b4" />
          </mesh>
        </group>
      ))}
    </Selectable>
  );
}

function Transformer({ label }: { label?: string }) {
  return (
    <Selectable gid={GID.TX} label={label} footprint={[7, 6]} height={5.4} position={[48, 0, -4]}>
      <mesh position-y={0.2} receiveShadow>
        <boxGeometry args={[8, 0.4, 7]} />
        <meshStandardMaterial color={CONCRETE} roughness={0.95} />
      </mesh>
      <mesh position-y={2.1} castShadow>
        <boxGeometry args={[3.6, 3.4, 2.8]} />
        <StatusMaterial color="#d9c48e" metalness={0.25} roughness={0.55} />
      </mesh>
      {[-1, 1].map((s) =>
        [-0.9, -0.3, 0.3, 0.9].map((z) => (
          <mesh key={`${s}${z}`} position={[s * 2.05, 2, z]} castShadow>
            <boxGeometry args={[0.5, 2.6, 0.12]} />
            <StatusMaterial color="#c9b47c" />
          </mesh>
        )),
      )}
      {[-1, 0, 1].map((x) => (
        <mesh key={x} position={[x, 4.4, 0]} castShadow>
          <cylinderGeometry args={[0.14, 0.2, 1.4, 12]} />
          <meshStandardMaterial color="#8a6a3c" />
        </mesh>
      ))}
      {/* gantry */}
      {[-3, 3].map((z) => (
        <mesh key={z} position={[2.8, 3.2, z]} castShadow>
          <boxGeometry args={[0.3, 6.4, 0.3]} />
          <meshStandardMaterial color="#7d8794" metalness={0.6} />
        </mesh>
      ))}
      <mesh position={[2.8, 6.3, 0]}>
        <boxGeometry args={[0.3, 0.3, 6.3]} />
        <meshStandardMaterial color="#7d8794" metalness={0.6} />
      </mesh>
    </Selectable>
  );
}

function Switchgear({ label }: { label?: string }) {
  return (
    <Selectable gid={GID.SWG} label={label} footprint={[7, 3.4]} height={2.8} position={[48, 0, 10]}>
      <mesh position-y={0.15} receiveShadow>
        <boxGeometry args={[7.4, 0.3, 3.6]} />
        <meshStandardMaterial color={CONCRETE} roughness={0.95} />
      </mesh>
      <mesh position-y={1.45} castShadow>
        <boxGeometry args={[6.4, 2.3, 2]} />
        <StatusMaterial color="#aab4c0" metalness={0.35} roughness={0.5} />
      </mesh>
      {[-2.4, -0.8, 0.8, 2.4].map((x) => (
        <mesh key={x} position={[x, 1.5, 1.01]}>
          <boxGeometry args={[1.4, 1.9, 0.02]} />
          <meshStandardMaterial color="#c2cad4" />
        </mesh>
      ))}
    </Selectable>
  );
}

function ControlBuilding({ label }: { label?: string }) {
  return (
    <Selectable gid={GID.CTRL} label={label} footprint={[14, 9]} height={4.6} position={[24, 0, 16]}>
      <mesh position-y={2.1} castShadow receiveShadow>
        <boxGeometry args={[14, 4.2, 9]} />
        <StatusMaterial color="#e9ecef" roughness={0.8} />
      </mesh>
      <mesh position-y={4.3}>
        <boxGeometry args={[14.6, 0.25, 9.6]} />
        <StatusMaterial color="#8994a2" />
      </mesh>
      {[-4.5, -1.5, 1.5, 4.5].map((x) => (
        <mesh key={x} position={[x, 2.5, 4.51]}>
          <boxGeometry args={[1.8, 1.2, 0.02]} />
          <meshStandardMaterial color="#5f7c99" metalness={0.6} roughness={0.2} />
        </mesh>
      ))}
      <mesh position={[6, 1.2, 4.51]}>
        <boxGeometry args={[1.2, 2.3, 0.02]} />
        <meshStandardMaterial color="#4a5563" />
      </mesh>
    </Selectable>
  );
}

function WeatherStation({ label }: { label?: string }) {
  return (
    <Selectable gid={GID.WS} label={label} footprint={[2.4, 2.4]} height={6.6} position={[12, 0, -33]}>
      <mesh position-y={3} castShadow>
        <cylinderGeometry args={[0.09, 0.12, 6, 10]} />
        <StatusMaterial color="#8d97a3" metalness={0.6} />
      </mesh>
      <mesh position={[0, 5.6, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.05, 0.05, 2.4, 8]} />
        <StatusMaterial color="#8d97a3" />
      </mesh>
      <mesh position={[1.1, 5.8, 0]}>
        <sphereGeometry args={[0.28, 16, 12]} />
        <StatusMaterial color="#e6a93a" metalness={0.2} roughness={0.4} />
      </mesh>
      <mesh position={[-1.1, 5.85, 0]}>
        <coneGeometry args={[0.25, 0.4, 10]} />
        <StatusMaterial color="#e9edf1" />
      </mesh>
      <mesh position={[0, 1.2, 0.2]} castShadow>
        <boxGeometry args={[0.6, 0.8, 0.3]} />
        <StatusMaterial color={CABINET} />
      </mesh>
    </Selectable>
  );
}

function Fence() {
  const [x0, x1, z0, z1] = [-60, 62, -42, 42];
  const h = 2.2;
  const sides: Array<[number, number, number, number]> = [
    [(x0 + x1) / 2, z0, x1 - x0, 0.06],
    [(x0 + x1) / 2, z1, x1 - x0, 0.06],
    [x0, 0, 0.06, z1 - z0],
    [x1, 0, 0.06, z1 - z0],
  ];
  return (
    <Selectable gid={GID.FENCE} footprint={[x1 - x0, z1 - z0]} height={h}>
      {sides.map(([x, z, w, d], i) => (
        <mesh key={i} position={[x, h / 2, z]}>
          <boxGeometry args={[w, h, d]} />
          <StatusMaterial color="#7c8794" opacity={0.45} />
        </mesh>
      ))}
    </Selectable>
  );
}

function Road() {
  const segments: Array<[number, number, number, number]> = [
    [5, 0, 5, 82], // spine
    [-25.5, -2.6, 61, 3], // array aisle
    [24, 4.5, 38, 4], // to substation
  ];
  return (
    <Selectable gid={GID.ROAD} footprint={[5, 82]} height={0.1}>
      {segments.map(([x, z, w, d], i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[x, 0.01, z]} receiveShadow>
          <planeGeometry args={[w, d]} />
          <StatusMaterial color="#c9b993" roughness={1} />
        </mesh>
      ))}
    </Selectable>
  );
}
