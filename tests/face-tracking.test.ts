import { describe, expect, it } from "vitest";
import {
  mapTrackedFaceToCover,
  mirrorTrackedFace,
  smoothTrackedFaces,
} from "../src/lib/photobooth/face-tracking";
import type { TrackedFace } from "../src/lib/photobooth/types";

const face: TrackedFace = {
  centerX: 0.25,
  centerY: 0.42,
  width: 0.3,
  height: 0.44,
  rotation: 0.2,
  yaw: -0.4,
};

describe("face tracking transforms", () => {
  it("mirrors the face pose with the selfie preview", () => {
    expect(mirrorTrackedFace(face)).toEqual({
      ...face,
      centerX: 0.75,
      rotation: -0.2,
      yaw: 0.4,
    });
  });

  it("smooths movement without changing the detected face count", () => {
    const next = { ...face, centerX: 0.45, centerY: 0.52, rotation: 0.4 };
    const result = smoothTrackedFaces([face], [next], 0.5);
    expect(result).toHaveLength(1);
    expect(result[0].centerX).toBeCloseTo(0.35);
    expect(result[0].centerY).toBeCloseTo(0.47);
    expect(result[0].rotation).toBeCloseTo(0.3);
  });

  it("does not blend faces that jump to a different subject", () => {
    const next = { ...face, centerX: 0.8 };
    expect(smoothTrackedFaces([face], [next], 0.5)).toEqual([next]);
  });

  it("maps source landmarks through the live video's object-fit cover crop", () => {
    const mapped = mapTrackedFaceToCover(face, 1920, 1080, 1000, 1000);
    expect(mapped.centerX).toBeCloseTo(0.0556, 3);
    expect(mapped.centerY).toBeCloseTo(face.centerY);
    expect(mapped.width).toBeCloseTo(0.5333, 3);
    expect(mapped.height).toBeCloseTo(face.height);
  });
});
