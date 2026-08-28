export type DisplaySize = {
  width: number;
  height: number;
};

export type PhotoPlacement = DisplaySize & {
  x: number;
  y: number;
};

const positive = (value: number) => (Number.isFinite(value) && value > 0 ? value : 1);
const normalizedOffset = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(-1, value)) : 0);

/** Keeps a layout fully visible inside the available stage without changing its aspect ratio. */
export const calculateContainedSize = (
  containerWidth: number,
  containerHeight: number,
  contentWidth: number,
  contentHeight: number,
): DisplaySize => {
  const availableWidth = positive(containerWidth);
  const availableHeight = positive(containerHeight);
  const sourceWidth = positive(contentWidth);
  const sourceHeight = positive(contentHeight);
  const scale = Math.min(availableWidth / sourceWidth, availableHeight / sourceHeight);

  return {
    width: Math.max(1, sourceWidth * scale),
    height: Math.max(1, sourceHeight * scale),
  };
};

/**
 * Starts each photo in fit mode, so the complete image is visible at 1x.
 * Zoom remains relative to that fitted composition for intentional cropping.
 */
export const calculatePhotoPlacement = (
  imageWidth: number,
  imageHeight: number,
  frameWidth: number,
  frameHeight: number,
  zoom = 1,
  offsetX = 0,
  offsetY = 0,
): PhotoPlacement => {
  const sourceWidth = positive(imageWidth);
  const sourceHeight = positive(imageHeight);
  const targetWidth = positive(frameWidth);
  const targetHeight = positive(frameHeight);
  const safeZoom = Number.isFinite(zoom) ? Math.max(1, zoom) : 1;
  const scale = Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight) * safeZoom;
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;

  return {
    width,
    height,
    x: -width / 2 + normalizedOffset(offsetX) * targetWidth * 0.35,
    y: -height / 2 + normalizedOffset(offsetY) * targetHeight * 0.35,
  };
};

/** Covers a frame; used only as the soft backdrop behind a fitted photo. */
export const calculateCoverPlacement = (
  imageWidth: number,
  imageHeight: number,
  frameWidth: number,
  frameHeight: number,
): PhotoPlacement => {
  const sourceWidth = positive(imageWidth);
  const sourceHeight = positive(imageHeight);
  const targetWidth = positive(frameWidth);
  const targetHeight = positive(frameHeight);
  const scale = Math.max(targetWidth / sourceWidth, targetHeight / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;

  return { width, height, x: -width / 2, y: -height / 2 };
};
