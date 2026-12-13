import { describe, expect, it } from "vitest";
import { DOMAINS, LLI_COPY } from "../src/lli/content";
import { LINKS, STARS, restingMap } from "../src/lli/constellation";
import { createGalaxy } from "../src/lli/galaxy";
import { LliPresentation } from "../src/lli/LliPresentation";

describe("LLI constellation", () => {
  it("connects eight bilingual domains to a distinct human anchor", () => {
    expect(DOMAINS).toHaveLength(8);
    expect(new Set(DOMAINS.map(d => d.id)).size).toBe(8);
    expect(Object.keys(STARS)).toEqual([...DOMAINS.map(d => d.id), "human"]);
    for (const { id, en, th } of DOMAINS) {
      expect(LINKS.some(link => link.some(end => end === id))).toBe(true);
      expect(en[1]).not.toBe(th[1]);
    }
    expect(LLI_COPY.en.definition).toContain("preserves meaningful human agency");
    expect(LLI_COPY.th.definition).toContain("อำนาจในการกำหนดชีวิตของมนุษย์");
  });

  it("recreates the seeded starfield and disposes all buffers, materials and noise", () => {
    const first = createGalaxy();
    const second = createGalaxy();
    expect(first.field.geometry.attributes.position.array.slice(0, 120))
      .toEqual(second.field.geometry.attributes.position.array.slice(0, 120));
    const released = new Set();
    for (const layer of [first.field, ...first.galaxy.children]) {
      if (!("geometry" in layer && "material" in layer)) continue;
      const { geometry, material } = layer as typeof first.field;
      for (const resource of [geometry, material, material.uniforms.grain?.value]) {
        resource?.addEventListener("dispose", () => released.add(resource));
      }
    }
    first.dispose();
    expect(released.size).toBe(7);
    second.dispose();
  });

  it("interrupts travel from its current pose and returns to the fallback projection", () => {
    const scene = new LliPresentation();
    const map = { x: 600, y: 120, width: 760, height: 660 };
    const frame = (time: number, selected?: keyof typeof STARS) => scene.update(time, 1440, 900, 1, map, selected, false);
    expect(frame(0)).toBe(false);
    const before = scene.inspection.camera;
    expect(frame(1, "engineering")).toBe(true);
    frame(380, "engineering");
    const during = scene.inspection.camera;
    expect(during).not.toEqual(before);
    frame(380, "health");
    expect(scene.inspection.camera).toEqual(during);
    expect(frame(1200, "health")).toBe(false);
    frame(1250);
    expect(frame(2200)).toBe(false);
    expect(scene.inspection.camera).toEqual(before);
    const rest = restingMap();
    for (const id of Object.keys(rest) as (keyof typeof rest)[]) {
      expect(scene.projection[id].x).toBeCloseTo(rest[id].x, 6);
      expect(scene.projection[id].y).toBeCloseTo(rest[id].y, 6);
    }
    scene.dispose();
    expect(scene.scene.children).toHaveLength(0);
  });

  it("keeps every star reachable after focusing in either orientation", () => {
    const scene = new LliPresentation();
    for (const [width, height] of [[375, 290], [390, 371], [456, 296], [778, 684]]) {
      const map = { x: 0, y: 0, width, height };
      for (const id of Object.keys(STARS) as (keyof typeof STARS)[]) {
        scene.update(0, width, height, 1, map, id, false);
        expect(scene.update(900, width, height, 1, map, id, false)).toBe(false);
        for (const { x, y } of Object.values(scene.projection)) {
          expect(x).toBeGreaterThan(.095);
          expect(x).toBeLessThan(.905);
          expect(y).toBeGreaterThan(.03);
          expect(y).toBeLessThan(.94);
        }
      }
    }
    scene.dispose();
  });
});
