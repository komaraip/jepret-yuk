import type { TrackedFace } from "./types";

const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;

export const mirrorTrackedFace = (face: TrackedFace): TrackedFace => ({
  ...face,
  centerX: 1 - face.centerX,
  rotation: -face.rotation,
  yaw: -face.yaw,
});

export const mapTrackedFaceToCover = (
  face: TrackedFace,
  sourceWidth: number,
  sourceHeight: number,
  containerWidth: number,
  containerHeight: number,
): TrackedFace => {
  if (sourceWidth <= 0 || sourceHeight <= 0 || containerWidth <= 0 || containerHeight <= 0) {
    return face;
  }

  const scale = Math.max(containerWidth / sourceWidth, containerHeight / sourceHeight);
  const renderedWidth = sourceWidth * scale;
  const renderedHeight = sourceHeight * scale;
  const offsetX = (containerWidth - renderedWidth) / 2;
  const offsetY = (containerHeight - renderedHeight) / 2;

  return {
    ...face,
    centerX: (face.centerX * renderedWidth + offsetX) / containerWidth,
    centerY: (face.centerY * renderedHeight + offsetY) / containerHeight,
    width: (face.width * renderedWidth) / containerWidth,
    height: (face.height * renderedHeight) / containerHeight,
  };
};

export const smoothTrackedFaces = (
  previousFaces: TrackedFace[],
  nextFaces: TrackedFace[],
  amount = 0.42,
): TrackedFace[] => {
  const previous = [...previousFaces].sort((left, right) => left.centerX - right.centerX);
  const next = [...nextFaces].sort((left, right) => left.centerX - right.centerX);

  return next.map((face, index) => {
    const oldFace = previous[index];
    if (!oldFace || Math.abs(oldFace.centerX - face.centerX) > 0.28) {
      return face;
    }

    return {
      centerX: lerp(oldFace.centerX, face.centerX, amount),
      centerY: lerp(oldFace.centerY, face.centerY, amount),
      width: lerp(oldFace.width, face.width, amount),
      height: lerp(oldFace.height, face.height, amount),
      rotation: lerp(oldFace.rotation, face.rotation, amount),
      yaw: lerp(oldFace.yaw, face.yaw, amount),
    };
  });
};
