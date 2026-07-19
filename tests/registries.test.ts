import { describe, expect, it } from "vitest";
import { cameraFilterPresets } from "../src/lib/photobooth/camera-filters";
import {
  arEffects,
  filterPresets,
  layoutTemplates,
  outputSizes,
  stickerAssets,
  themePacks,
} from "../src/lib/photobooth/registries";

const expectUniqueIds = (items: Array<{ id: string }>) => {
  expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
};

describe("photobooth registries", () => {
  it("keeps the planned catalog sizes", () => {
    expect(filterPresets).toHaveLength(48);
    expect(layoutTemplates).toHaveLength(16);
    expect(themePacks).toHaveLength(12);
    expect(stickerAssets.length).toBeGreaterThanOrEqual(60);
    expect(arEffects).toHaveLength(8);
    expect(cameraFilterPresets).toHaveLength(12);
  });

  it("uses unique ids", () => {
    expectUniqueIds(filterPresets);
    expectUniqueIds(layoutTemplates);
    expectUniqueIds(themePacks);
    expectUniqueIds(stickerAssets);
    expectUniqueIds(arEffects);
    expectUniqueIds(cameraFilterPresets);
  });

  it("keeps layout geometry inside the canvas", () => {
    for (const layout of layoutTemplates) {
      expect(layout.width).toBeGreaterThan(0);
      expect(layout.height).toBeGreaterThan(0);
      expect(layout.slots.length).toBeGreaterThan(0);

      for (const slot of layout.slots) {
        expect(slot.x).toBeGreaterThanOrEqual(0);
        expect(slot.y).toBeGreaterThanOrEqual(0);
        expect(slot.width).toBeGreaterThan(0);
        expect(slot.height).toBeGreaterThan(0);
        expect(slot.x + slot.width).toBeLessThanOrEqual(1);
        expect(slot.y + slot.height).toBeLessThanOrEqual(1);
      }
    }
  });

  it("locks the supported export sizes", () => {
    expect(outputSizes.map((size) => [size.width, size.height])).toEqual([
      [600, 1800],
      [1200, 1800],
      [1800, 1200],
      [2048, 2048],
      [1080, 1920],
    ]);
  });
});
