import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { materials, mergeStatic, type Kit } from "./kit";

const fakeKit = { isShared: () => false } as unknown as Kit;
const meshes = (o: THREE.Object3D) => { const out: THREE.Mesh[] = []; o.traverse((c) => (c as THREE.Mesh).isMesh && out.push(c as THREE.Mesh)); return out; };

describe("materials", () => {
  it("hands back one instance per recipe, so static parts can share a draw call", () => {
    const M = materials();
    expect(M.matte("#B9C8B0")).toBe(M.matte("#B9C8B0"));
    expect(M.matte("#B9C8B0")).not.toBe(M.matte("#B9C8B0", { roughness: 0.5 }));
    expect(M.vinyl("#4A66E8", {}, true)).not.toBe(M.vinyl("#4A66E8")); // a patched body material is never shared
  });
});

describe("mergeStatic", () => {
  it("bakes static meshes into one mesh per material, keeps moving parts, and keeps every triangle in place", () => {
    const M = materials();
    const cream = M.matte("#F4EFE7"), blush = M.matte("#EDB9AA");
    const group = new THREE.Group();
    const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), cream);
    a.position.set(2, 0, 0);
    const holder = new THREE.Group();
    holder.position.y = 3;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), cream);
    holder.add(b);
    const c = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), blush);
    const arm = new THREE.Group();
    const armMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), cream);
    arm.add(armMesh);
    group.add(a, holder, c, arm);
    const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
    const before = tris(a.geometry) + tris(b.geometry);

    mergeStatic(group, new Set<THREE.Object3D>([arm]), fakeKit);

    const all = meshes(group);
    expect(all).toHaveLength(3); // cream (a + b), blush (c), and the kept arm
    expect(arm.children[0]).toBe(armMesh);
    const merged = all.find((m) => m.material === cream && m !== armMesh)!;
    expect(tris(merged.geometry)).toBe(before);
    merged.geometry.computeBoundingBox();
    // a sat at x 2 (box to 2.5), b at y 3 (sphere to 3.5): both offsets are baked into the vertices
    expect(merged.geometry.boundingBox!.max.x).toBeCloseTo(2.5);
    expect(merged.geometry.boundingBox!.max.y).toBeCloseTo(3.5);
  });
});
