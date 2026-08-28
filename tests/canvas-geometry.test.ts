import { describe, expect, it } from "vitest";
import { calculateContainedSize, calculatePhotoPlacement } from "../src/lib/photobooth/geometry";
import { layoutTemplates } from "../src/lib/photobooth/registries";

describe("responsive photobooth canvas", () => {
  it("fits every layout completely inside desktop and mobile stages", () => {
    const stages = [
      { width: 850, height: 610 },
      { width: 540, height: 420 },
      { width: 343, height: 330 },
    ];

    for (const layout of layoutTemplates) {
      for (const stage of stages) {
        const size = calculateContainedSize(stage.width, stage.height, layout.width, layout.height);
        expect(size.width).toBeLessThanOrEqual(stage.width);
        expect(size.height).toBeLessThanOrEqual(stage.height);
        expect(size.width / size.height).toBeCloseTo(layout.width / layout.height, 8);
      }
    }
  });

  it("shows a complete landscape photo in a portrait frame at 1x", () => {
    const placement = calculatePhotoPlacement(1920, 1080, 500, 900, 1, 0, 0);
    expect(placement.width).toBeLessThanOrEqual(500 + Number.EPSILON * 500);
    expect(placement.height).toBeLessThanOrEqual(900 + Number.EPSILON * 900);
    expect(placement.x).toBeCloseTo(-placement.width / 2);
    expect(placement.y).toBeCloseTo(-placement.height / 2);
  });

  it("shows a complete portrait photo in a landscape frame at 1x", () => {
    const placement = calculatePhotoPlacement(1080, 1920, 900, 500, 1, 0, 0);
    expect(placement.width).toBeLessThanOrEqual(900 + Number.EPSILON * 900);
    expect(placement.height).toBeLessThanOrEqual(500 + Number.EPSILON * 500);
  });

  it("only crops closer after the user increases zoom", () => {
    const fitted = calculatePhotoPlacement(1920, 1080, 500, 900, 1, 0, 0);
    const zoomed = calculatePhotoPlacement(1920, 1080, 500, 900, 1.8, 0, 0);
    expect(zoomed.width).toBeCloseTo(fitted.width * 1.8);
    expect(zoomed.height).toBeCloseTo(fitted.height * 1.8);
  });
});
