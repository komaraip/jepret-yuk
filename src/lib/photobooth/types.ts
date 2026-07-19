export type FilterCategory =
  | "Natural"
  | "Romantic"
  | "Cute"
  | "Film"
  | "Vintage"
  | "Dreamy"
  | "Monochrome"
  | "Party/Night";

export type FilterAdjustments = {
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  sepia: number;
  grayscale: number;
  hue: number;
  grain: number;
  vignette: number;
};

export type FilterPreset = {
  id: string;
  name: string;
  category: FilterCategory;
  description: string;
  adjustments: FilterAdjustments;
};

export type FrameGeometry = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
};

export type LayoutTemplate = {
  id: string;
  name: string;
  group: "Strip" | "Portrait 4x6" | "Landscape 4x6" | "Square" | "Story";
  width: number;
  height: number;
  slots: FrameGeometry[];
};

export type ThemePack = {
  id: string;
  name: string;
  accent: string;
  secondary: string;
  pattern: "hearts" | "dots" | "stars" | "ticket" | "rainbow" | "minimal";
  caption: string;
};

export type StickerAsset = {
  id: string;
  name: string;
  category: "Love" | "Cute" | "Party" | "Film" | "Y2K" | "Minimal";
  color: string;
  text: string;
};

export type ArEffect = {
  id: string;
  name: string;
  maxFaces: 2;
  anchors: Array<"forehead" | "cheeks" | "ears" | "eyes">;
};

export type CameraFilterOverlay =
  | "beauty"
  | "blush"
  | "cinema"
  | "cotton"
  | "glitch"
  | "neon"
  | "soft-light"
  | "sparkle"
  | "vhs"
  | "vignette"
  | "y2k";

export type CameraFilterPreset = {
  id: string;
  name: string;
  category: "Beauty" | "Trend" | "Cute" | "Film";
  description: string;
  cssFilter: string;
  canvasFilter: string;
  overlay: CameraFilterOverlay;
};

export type OutputFormat = "image/png" | "image/jpeg";

export type OutputSize = {
  id: string;
  label: string;
  width: number;
  height: number;
};

export type SlotPhoto = {
  id: string;
  dataUrl: string;
  zoom: number;
  offsetX: number;
  offsetY: number;
  filterId?: string;
};

export type StickerLayer = {
  id: string;
  stickerId: string;
  x: number;
  y: number;
  size: number;
  rotation: number;
};

export type TextLayer = {
  id: string;
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
  rotation: number;
};

export type BoothSession = {
  layoutId: string;
  themeId: string;
  globalFilterId: string;
  usePerSlotFilters: boolean;
  slots: Array<SlotPhoto | null>;
  stickers: StickerLayer[];
  texts: TextLayer[];
  arEffectId: string | null;
  updatedAt: number;
};
