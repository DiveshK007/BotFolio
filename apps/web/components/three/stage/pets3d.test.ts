import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import { dnaTraits } from "@/lib/dna";
import { createKit } from "./kit";
import { disposePet, makePet } from "./pets3d";

afterEach(() => vi.unstubAllGlobals());

it("keeps the same DNA and rig at both resolutions, and releases only pet-owned resources", () => {
  const gradient = { addColorStop() {} };
  const context = {
    createRadialGradient: () => gradient,
    createLinearGradient: () => gradient,
    beginPath() {}, ellipse() {}, arc() {}, fill() {}, fillRect() {},
  };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });

  const kit = createKit();
  const seed = "bot-12", hint = "Gold Guru";
  const detailed = makePet(kit, seed, hint, { version: 2 });
  const compact = makePet(kit, seed, hint, { version: 2, segments: 22 });
  const meshes = (root: THREE.Object3D) => {
    const result: THREE.Mesh[] = [];
    root.traverse((child) => { if (child instanceof THREE.Mesh) result.push(child); });
    return result;
  };
  const detailedMeshes = meshes(detailed.root);
  const compactMeshes = meshes(compact.root);
  const triangles = (parts: THREE.Mesh[]) => parts.reduce((total, { geometry }) => total + (geometry.index?.count ?? geometry.attributes.position.count) / 3, 0);

  expect(detailed.t).toEqual(dnaTraits(seed, hint, 2));
  expect(compact.t).toEqual(detailed.t);
  expect(detailedMeshes).toHaveLength(6);
  expect(compactMeshes).toHaveLength(detailedMeshes.length);
  expect(triangles(compactMeshes)).toBeLessThan(triangles(detailedMeshes));
  expect(compact.arms).toHaveLength(2);
  expect(compact.eyeSY).toEqual([1]);
  const bounds = new THREE.Box3().setFromObject(compact.hop);
  expect(new THREE.Box3().setFromObject(detailed.hop).max.y).toBeCloseTo(bounds.max.y);

  const parent = new THREE.Group().add(detailed.root, compact.root);
  const disposeEye = vi.spyOn(detailed.eTex, "dispose");
  const disposeSharedShadow = vi.spyOn(detailed.shadow.geometry, "dispose");
  disposePet(detailed, kit);
  disposePet(compact, kit);
  expect(parent.children).toHaveLength(0);
  expect(disposeEye).toHaveBeenCalledTimes(1);
  expect(disposeSharedShadow).toHaveBeenCalledTimes(0);
  kit.dispose();
  expect(disposeSharedShadow).toHaveBeenCalledTimes(1);
});
