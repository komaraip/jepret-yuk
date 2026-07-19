import {
  filterPresets,
  getFilterById,
  getLayoutById,
  getStickerById,
  getThemeById,
} from "./registries";
import type {
  BoothSession,
  FilterPreset,
  FilterAdjustments,
  FrameGeometry,
  OutputFormat,
  OutputSize,
  SlotPhoto,
} from "./types";

type RenderOptions = {
  target?: OutputSize;
  selectedSlot?: number;
};

const imageCache = new Map<string, Promise<HTMLImageElement>>();

const loadImage = (src: string) => {
  const cached = imageCache.get(src);
  if (cached) {
    return cached;
  }

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Image failed to load"));
    image.src = src;
  });

  imageCache.set(src, promise);
  return promise;
};

export const createCanvas = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

export const filterToCss = (adjustments: FilterAdjustments) =>
  [
    `brightness(${adjustments.brightness}%)`,
    `contrast(${adjustments.contrast}%)`,
    `saturate(${adjustments.saturation}%)`,
    `sepia(${adjustments.sepia}%)`,
    `grayscale(${adjustments.grayscale}%)`,
    `hue-rotate(${adjustments.hue}deg)`,
  ].join(" ");

const drawRoundedRect = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) => {
  const maxRadius = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + maxRadius, y);
  context.arcTo(x + width, y, x + width, y + height, maxRadius);
  context.arcTo(x + width, y + height, x, y + height, maxRadius);
  context.arcTo(x, y + height, x, y, maxRadius);
  context.arcTo(x, y, x + width, y, maxRadius);
  context.closePath();
};

const drawPattern = (
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme: ReturnType<typeof getThemeById>,
) => {
  context.save();
  context.globalAlpha = 0.26;
  context.fillStyle = theme.secondary;
  const step = Math.max(36, Math.round(Math.min(width, height) * 0.045));

  if (theme.pattern === "minimal") {
    context.globalAlpha = 0.12;
    context.fillRect(width * 0.06, height * 0.04, width * 0.88, Math.max(2, height * 0.003));
    context.fillRect(width * 0.06, height * 0.955, width * 0.88, Math.max(2, height * 0.003));
  }

  if (theme.pattern === "dots") {
    for (let y = step; y < height; y += step * 1.7) {
      for (let x = step; x < width; x += step * 1.7) {
        context.beginPath();
        context.arc(x, y, step * 0.12, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  if (theme.pattern === "hearts" || theme.pattern === "stars") {
    context.font = `${Math.round(step * 0.42)}px Fredoka, Arial, sans-serif`;
    for (let y = step; y < height; y += step * 2) {
      for (let x = step; x < width; x += step * 2) {
        context.fillText(theme.pattern === "hearts" ? "LOVE" : "STAR", x, y);
      }
    }
  }

  if (theme.pattern === "rainbow") {
    const bands = ["#FF5FA2", "#FFD166", "#77DDB5", "#72C7F5", "#9B7EDE"];
    bands.forEach((color, index) => {
      context.strokeStyle = color;
      context.lineWidth = Math.max(6, width * 0.012);
      context.beginPath();
      context.arc(width * 0.5, height * 0.98, width * (0.36 + index * 0.035), Math.PI, Math.PI * 2);
      context.stroke();
    });
  }

  if (theme.pattern === "ticket") {
    context.strokeStyle = theme.secondary;
    context.lineWidth = Math.max(2, width * 0.004);
    context.setLineDash([width * 0.015, width * 0.015]);
    context.strokeRect(width * 0.035, height * 0.035, width * 0.93, height * 0.93);
  }

  context.restore();
};

const drawPhoto = async (
  context: CanvasRenderingContext2D,
  photo: SlotPhoto,
  frame: FrameGeometry,
  canvasWidth: number,
  canvasHeight: number,
  filter: FilterAdjustments,
) => {
  const image = await loadImage(photo.dataUrl);
  const x = frame.x * canvasWidth;
  const y = frame.y * canvasHeight;
  const width = frame.width * canvasWidth;
  const height = frame.height * canvasHeight;
  const rotation = ((frame.rotation ?? 0) * Math.PI) / 180;

  context.save();
  context.translate(x + width / 2, y + height / 2);
  context.rotate(rotation);
  drawRoundedRect(context, -width / 2, -height / 2, width, height, Math.min(width, height) * 0.035);
  context.clip();

  const baseScale = Math.max(width / image.width, height / image.height) * photo.zoom;
  const drawWidth = image.width * baseScale;
  const drawHeight = image.height * baseScale;
  const dx = -drawWidth / 2 + photo.offsetX * width * 0.35;
  const dy = -drawHeight / 2 + photo.offsetY * height * 0.35;

  context.filter = filterToCss(filter);
  context.drawImage(image, dx, dy, drawWidth, drawHeight);
  context.filter = "none";
  context.restore();
};

const drawGrain = (context: CanvasRenderingContext2D, width: number, height: number, amount: number) => {
  if (amount <= 0) {
    return;
  }

  const count = Math.round((width * height * amount) / 28000);
  context.save();
  context.globalAlpha = Math.min(0.18, amount / 130);
  for (let index = 0; index < count; index += 1) {
    const shade = 120 + Math.round(Math.random() * 120);
    context.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
    context.fillRect(Math.random() * width, Math.random() * height, 1.2, 1.2);
  }
  context.restore();
};

const drawVignette = (context: CanvasRenderingContext2D, width: number, height: number, amount: number) => {
  if (amount <= 0) {
    return;
  }

  const gradient = context.createRadialGradient(width / 2, height / 2, width * 0.15, width / 2, height / 2, width * 0.72);
  gradient.addColorStop(0, "rgba(0, 0, 0, 0)");
  gradient.addColorStop(1, `rgba(53, 40, 61, ${Math.min(0.44, amount / 100)})`);
  context.save();
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  context.restore();
};

const drawWarmth = (context: CanvasRenderingContext2D, width: number, height: number, warmth: number) => {
  if (warmth === 0) {
    return;
  }

  context.save();
  context.globalCompositeOperation = "soft-light";
  context.globalAlpha = Math.min(0.28, Math.abs(warmth) / 120);
  context.fillStyle = warmth > 0 ? "#FFD166" : "#72C7F5";
  context.fillRect(0, 0, width, height);
  context.restore();
};

const drawSticker = (
  context: CanvasRenderingContext2D,
  stickerId: string,
  x: number,
  y: number,
  size: number,
  rotation: number,
  canvasWidth: number,
  canvasHeight: number,
) => {
  const sticker = getStickerById(stickerId);
  const px = x * canvasWidth;
  const py = y * canvasHeight;
  const baseSize = size * Math.min(canvasWidth, canvasHeight);

  context.save();
  context.translate(px, py);
  context.rotate((rotation * Math.PI) / 180);
  context.fillStyle = sticker.color;
  context.strokeStyle = "#35283D";
  context.lineWidth = Math.max(2, baseSize * 0.035);
  drawRoundedRect(context, -baseSize * 0.58, -baseSize * 0.32, baseSize * 1.16, baseSize * 0.64, baseSize * 0.2);
  context.fill();
  context.stroke();
  context.fillStyle = "#FFF8F4";
  context.font = `800 ${Math.max(12, baseSize * 0.22)}px Fredoka, Arial, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(sticker.text, 0, 0);
  context.restore();
};

export const renderBoothToCanvas = async (
  canvas: HTMLCanvasElement,
  session: BoothSession,
  options: RenderOptions = {},
) => {
  const layout = getLayoutById(session.layoutId);
  const theme = getThemeById(session.themeId);
  const target = options.target ?? { id: layout.id, label: layout.name, width: layout.width, height: layout.height };
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Canvas is not available");
  }

  canvas.width = target.width;
  canvas.height = target.height;
  context.clearRect(0, 0, target.width, target.height);
  context.fillStyle = "#FFF8F4";
  context.fillRect(0, 0, target.width, target.height);
  drawPattern(context, target.width, target.height, theme);

  context.save();
  context.fillStyle = theme.accent;
  context.globalAlpha = 0.14;
  context.fillRect(0, 0, target.width, Math.max(22, target.height * 0.018));
  context.fillRect(0, target.height - Math.max(22, target.height * 0.018), target.width, Math.max(22, target.height * 0.018));
  context.restore();

  for (let index = 0; index < layout.slots.length; index += 1) {
    const frame = layout.slots[index];
    const x = frame.x * target.width;
    const y = frame.y * target.height;
    const width = frame.width * target.width;
    const height = frame.height * target.height;
    const photo = session.slots[index];
    context.save();
    context.strokeStyle = options.selectedSlot === index ? "#FF5FA2" : theme.accent;
    context.lineWidth = options.selectedSlot === index ? Math.max(6, target.width * 0.006) : Math.max(4, target.width * 0.004);
    drawRoundedRect(context, x, y, width, height, Math.min(width, height) * 0.035);
    context.fillStyle = "#FFFFFF";
    context.fill();
    context.stroke();
    context.restore();

    if (photo) {
      const filter = session.usePerSlotFilters && photo.filterId ? getFilterById(photo.filterId) : getFilterById(session.globalFilterId);
      await drawPhoto(context, photo, frame, target.width, target.height, filter.adjustments);
      drawWarmth(context, target.width, target.height, filter.adjustments.warmth);
      drawGrain(context, target.width, target.height, filter.adjustments.grain);
      drawVignette(context, target.width, target.height, filter.adjustments.vignette);
    } else {
      context.save();
      context.fillStyle = "#9B7EDE";
      context.globalAlpha = 0.16;
      drawRoundedRect(context, x, y, width, height, Math.min(width, height) * 0.035);
      context.fill();
      context.restore();
    }
  }

  context.save();
  context.fillStyle = theme.accent;
  context.font = `800 ${Math.max(18, target.width * 0.035)}px Fredoka, Arial, sans-serif`;
  context.textAlign = "center";
  context.fillText(theme.caption, target.width / 2, target.height * 0.975);
  context.restore();

  for (const layer of session.stickers) {
    drawSticker(context, layer.stickerId, layer.x, layer.y, layer.size, layer.rotation, target.width, target.height);
  }

  for (const layer of session.texts) {
    context.save();
    context.translate(layer.x * target.width, layer.y * target.height);
    context.rotate((layer.rotation * Math.PI) / 180);
    context.fillStyle = layer.color;
    context.strokeStyle = "#FFF8F4";
    context.lineWidth = Math.max(2, layer.size * 0.06);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `800 ${layer.size * Math.min(target.width, target.height)}px Fredoka, Arial, sans-serif`;
    context.strokeText(layer.text, 0, 0);
    context.fillText(layer.text, 0, 0);
    context.restore();
  }

  return canvas;
};

export const exportBoothBlob = async (
  session: BoothSession,
  target: OutputSize,
  format: OutputFormat,
) => {
  const canvas = createCanvas(target.width, target.height);
  await renderBoothToCanvas(canvas, session, { target });

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Export failed"));
          return;
        }
        resolve(blob);
      },
      format,
      format === "image/jpeg" ? 0.92 : undefined,
    );
  });
};

export const getFilterCategories = () =>
  filterPresets.reduce<FilterPreset["category"][]>((categories, preset) => {
    if (!categories.includes(preset.category)) {
      categories.push(preset.category);
    }
    return categories;
  }, []);

export const estimateLayerHit = (
  session: BoothSession,
  x: number,
  y: number,
) => {
  for (let index = session.stickers.length - 1; index >= 0; index -= 1) {
    const layer = session.stickers[index];
    const distance = Math.hypot(layer.x - x, layer.y - y);
    if (distance <= layer.size * 0.7) {
      return { type: "sticker" as const, id: layer.id };
    }
  }

  for (let index = session.texts.length - 1; index >= 0; index -= 1) {
    const layer = session.texts[index];
    if (Math.abs(layer.x - x) <= layer.size * 3 && Math.abs(layer.y - y) <= layer.size) {
      return { type: "text" as const, id: layer.id };
    }
  }

  return null;
};
