import type { Object3D } from "three";

/** GlobalId → scene object. Selection, focus and highlight all work through this map. */
export const registry = new Map<string, Object3D>();

/** GlobalId → label anchor, as an offset from the object's world position (metres). */
export const labelOffsets = new Map<string, [number, number, number]>();

/** GlobalId → DOM label element, positioned every frame by the canvas projector. */
export const labelElements = new Map<string, HTMLElement>();

/** Bounds of the loaded model (null = placeholder scene, which has a fixed home view). */
export const sceneView: { bounds: { center: [number, number, number]; radius: number } | null } = { bounds: null };
