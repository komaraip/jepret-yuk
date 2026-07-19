import type { CameraFilterPreset } from "./types";

export const cameraFilterPresets: CameraFilterPreset[] = [
  {
    id: "beauty-glow",
    name: "Beauty Glow",
    category: "Beauty",
    description: "Soft bright skin with gentle contrast.",
    cssFilter: "brightness(116%) contrast(94%) saturate(118%) blur(0.18px)",
    canvasFilter: "brightness(116%) contrast(94%) saturate(118%) blur(0.18px)",
    overlay: "beauty",
  },
  {
    id: "rosy-blush",
    name: "Rosy Blush",
    category: "Beauty",
    description: "Pink blush and warm portrait color.",
    cssFilter: "brightness(112%) contrast(96%) saturate(132%) hue-rotate(-8deg)",
    canvasFilter: "brightness(112%) contrast(96%) saturate(132%) hue-rotate(-8deg)",
    overlay: "blush",
  },
  {
    id: "k-drama-soft",
    name: "K-Drama Soft",
    category: "Beauty",
    description: "Clean, bright, soft highlight look.",
    cssFilter: "brightness(122%) contrast(86%) saturate(108%) blur(0.28px)",
    canvasFilter: "brightness(122%) contrast(86%) saturate(108%) blur(0.28px)",
    overlay: "soft-light",
  },
  {
    id: "idol-pop",
    name: "Idol Pop",
    category: "Beauty",
    description: "High color selfie look with clear highlights.",
    cssFilter: "brightness(110%) contrast(112%) saturate(158%) hue-rotate(6deg)",
    canvasFilter: "brightness(110%) contrast(112%) saturate(158%) hue-rotate(6deg)",
    overlay: "sparkle",
  },
  {
    id: "neon-party",
    name: "Neon Party",
    category: "Trend",
    description: "Neon purple and cyan party light.",
    cssFilter: "brightness(104%) contrast(128%) saturate(180%) hue-rotate(18deg)",
    canvasFilter: "brightness(104%) contrast(128%) saturate(180%) hue-rotate(18deg)",
    overlay: "neon",
  },
  {
    id: "rgb-glitch",
    name: "RGB Glitch",
    category: "Trend",
    description: "Digital glitch scanline effect.",
    cssFilter: "brightness(102%) contrast(132%) saturate(170%) hue-rotate(26deg)",
    canvasFilter: "brightness(102%) contrast(132%) saturate(170%) hue-rotate(26deg)",
    overlay: "glitch",
  },
  {
    id: "y2k-flash",
    name: "Y2K Flash",
    category: "Trend",
    description: "Glossy flash with candy color.",
    cssFilter: "brightness(118%) contrast(118%) saturate(150%) hue-rotate(-12deg)",
    canvasFilter: "brightness(118%) contrast(118%) saturate(150%) hue-rotate(-12deg)",
    overlay: "y2k",
  },
  {
    id: "dream-sparkle",
    name: "Dream Sparkle",
    category: "Cute",
    description: "Soft pastel haze and sparkle points.",
    cssFilter: "brightness(120%) contrast(82%) saturate(122%)",
    canvasFilter: "brightness(120%) contrast(82%) saturate(122%)",
    overlay: "sparkle",
  },
  {
    id: "cotton-candy",
    name: "Cotton Candy",
    category: "Cute",
    description: "Pink and blue pastel camera tone.",
    cssFilter: "brightness(114%) contrast(88%) saturate(136%) hue-rotate(-18deg)",
    canvasFilter: "brightness(114%) contrast(88%) saturate(136%) hue-rotate(-18deg)",
    overlay: "cotton",
  },
  {
    id: "vhs-date",
    name: "VHS Date",
    category: "Film",
    description: "Retro video tape lines and warm fade.",
    cssFilter: "brightness(102%) contrast(112%) saturate(82%) sepia(22%)",
    canvasFilter: "brightness(102%) contrast(112%) saturate(82%) sepia(22%)",
    overlay: "vhs",
  },
  {
    id: "cinema-crush",
    name: "Cinema Crush",
    category: "Film",
    description: "Moody film color with rich shadows.",
    cssFilter: "brightness(96%) contrast(132%) saturate(116%) sepia(10%)",
    canvasFilter: "brightness(96%) contrast(132%) saturate(116%) sepia(10%)",
    overlay: "cinema",
  },
  {
    id: "mono-drama",
    name: "Mono Drama",
    category: "Film",
    description: "Black and white high contrast camera look.",
    cssFilter: "grayscale(100%) brightness(102%) contrast(138%)",
    canvasFilter: "grayscale(100%) brightness(102%) contrast(138%)",
    overlay: "vignette",
  },
];

export const getCameraFilterById = (id: string) =>
  cameraFilterPresets.find((filter) => filter.id === id) ?? cameraFilterPresets[0];

export const drawCameraFilterOverlay = (
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  filter: CameraFilterPreset,
) => {
  context.save();

  if (filter.overlay === "beauty" || filter.overlay === "soft-light") {
    const gradient = context.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, "rgba(255, 248, 244, 0.18)");
    gradient.addColorStop(0.5, "rgba(255, 95, 162, 0.08)");
    gradient.addColorStop(1, "rgba(114, 199, 245, 0.12)");
    context.globalCompositeOperation = "screen";
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  }

  if (filter.overlay === "blush" || filter.overlay === "cotton") {
    context.globalCompositeOperation = "soft-light";
    context.fillStyle = "rgba(255, 95, 162, 0.22)";
    context.beginPath();
    context.ellipse(width * 0.28, height * 0.58, width * 0.2, height * 0.16, -0.15, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "rgba(114, 199, 245, 0.16)";
    context.beginPath();
    context.ellipse(width * 0.74, height * 0.32, width * 0.22, height * 0.2, 0.2, 0, Math.PI * 2);
    context.fill();
  }

  if (filter.overlay === "sparkle" || filter.overlay === "y2k") {
    context.globalCompositeOperation = "screen";
    context.fillStyle = "rgba(255, 255, 255, 0.72)";
    for (let index = 0; index < 26; index += 1) {
      const x = ((index * 149) % width) + width * 0.02;
      const y = ((index * 83) % height) + height * 0.02;
      const size = 2 + (index % 5);
      context.fillRect(x - size, y, size * 2, 1.5);
      context.fillRect(x, y - size, 1.5, size * 2);
    }
  }

  if (filter.overlay === "neon") {
    const gradient = context.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, "rgba(155, 126, 222, 0.34)");
    gradient.addColorStop(0.48, "rgba(255, 95, 162, 0.14)");
    gradient.addColorStop(1, "rgba(114, 199, 245, 0.34)");
    context.globalCompositeOperation = "screen";
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  }

  if (filter.overlay === "glitch") {
    context.globalCompositeOperation = "screen";
    context.fillStyle = "rgba(255, 95, 162, 0.24)";
    context.fillRect(0, height * 0.22, width, height * 0.03);
    context.fillStyle = "rgba(114, 199, 245, 0.24)";
    context.fillRect(0, height * 0.58, width, height * 0.025);
    context.globalCompositeOperation = "source-over";
    context.fillStyle = "rgba(255, 255, 255, 0.1)";
    for (let y = 0; y < height; y += 12) {
      context.fillRect(0, y, width, 1);
    }
  }

  if (filter.overlay === "vhs") {
    context.globalCompositeOperation = "source-over";
    context.fillStyle = "rgba(53, 40, 61, 0.12)";
    for (let y = 0; y < height; y += 8) {
      context.fillRect(0, y, width, 1);
    }
    context.fillStyle = "rgba(255, 209, 102, 0.08)";
    context.fillRect(0, 0, width, height);
  }

  if (filter.overlay === "cinema" || filter.overlay === "vignette") {
    const vignette = context.createRadialGradient(width / 2, height / 2, width * 0.18, width / 2, height / 2, width * 0.75);
    vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
    vignette.addColorStop(1, "rgba(53, 40, 61, 0.36)");
    context.globalCompositeOperation = "source-over";
    context.fillStyle = vignette;
    context.fillRect(0, 0, width, height);
  }

  context.restore();
};
