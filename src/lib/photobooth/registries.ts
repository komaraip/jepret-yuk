import type {
  ArEffect,
  FilterAdjustments,
  FilterPreset,
  LayoutTemplate,
  OutputSize,
  ThemePack,
} from "./types";

const base: FilterAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  warmth: 0,
  sepia: 0,
  grayscale: 0,
  hue: 0,
  grain: 0,
  vignette: 0,
};

const f = (
  id: string,
  name: string,
  category: FilterPreset["category"],
  description: string,
  adjustments: Partial<FilterAdjustments>,
): FilterPreset => ({
  id,
  name,
  category,
  description,
  adjustments: { ...base, ...adjustments },
});

export const filterPresets: FilterPreset[] = [
  f("natural-soft", "Soft Daylight", "Natural", "Clean light and gentle skin tones.", { brightness: 106, contrast: 96, saturation: 104 }),
  f("natural-clean", "Clean Glow", "Natural", "Balanced, bright, and crisp.", { brightness: 103, contrast: 103, saturation: 103 }),
  f("natural-air", "Airy Window", "Natural", "Pale highlights and light color.", { brightness: 112, contrast: 92, saturation: 96 }),
  f("natural-peach", "Peach Skin", "Natural", "Subtle warmth for portraits.", { brightness: 104, warmth: 12, saturation: 103 }),
  f("natural-crisp", "Crisp Cotton", "Natural", "Clearer edges and neutral color.", { contrast: 110, saturation: 98 }),
  f("natural-muted", "Muted Cream", "Natural", "Low contrast with soft color.", { brightness: 104, contrast: 88, saturation: 88 }),
  f("romantic-rose", "Rose Crush", "Romantic", "Pink glow with low contrast.", { brightness: 107, contrast: 92, saturation: 112, warmth: 14, hue: -5 }),
  f("romantic-date", "Date Night", "Romantic", "Warm highlights and rich shadows.", { brightness: 99, contrast: 112, saturation: 112, warmth: 20, vignette: 18 }),
  f("romantic-lace", "Lace Blush", "Romantic", "Pastel rose and delicate fade.", { brightness: 111, contrast: 86, saturation: 108, warmth: 16, vignette: 8 }),
  f("romantic-candle", "Candle Kiss", "Romantic", "Golden warmth for evening shots.", { brightness: 102, contrast: 105, saturation: 106, warmth: 30, sepia: 10 }),
  f("romantic-valentine", "Valentine Pop", "Romantic", "Candy pinks and lively reds.", { contrast: 108, saturation: 126, warmth: 10, hue: -8 }),
  f("romantic-dream", "Dream Letter", "Romantic", "Milky glow with soft rose.", { brightness: 115, contrast: 82, saturation: 98, warmth: 18, vignette: 10 }),
  f("cute-bubblegum", "Bubblegum", "Cute", "Bright pink candy color.", { brightness: 110, contrast: 96, saturation: 132, warmth: 8, hue: -14 }),
  f("cute-mochi", "Mochi Soft", "Cute", "Low contrast and plush color.", { brightness: 114, contrast: 82, saturation: 106, warmth: 6 }),
  f("cute-kawaii", "Kawaii Pop", "Cute", "Playful contrast and high color.", { brightness: 108, contrast: 112, saturation: 138, hue: 8 }),
  f("cute-sherbet", "Sherbet", "Cute", "Pastel warmth with soft blues.", { brightness: 109, contrast: 90, saturation: 116, warmth: 4, hue: 12 }),
  f("cute-lollipop", "Lollipop", "Cute", "Sweet saturated tones.", { brightness: 106, contrast: 104, saturation: 145, warmth: 12 }),
  f("cute-cotton", "Cotton Candy", "Cute", "Bright, pale, and dreamy.", { brightness: 118, contrast: 80, saturation: 112, warmth: -2 }),
  f("film-kodachrome", "Kodachrome", "Film", "Strong reds and film contrast.", { contrast: 116, saturation: 116, warmth: 10, grain: 12 }),
  f("film-portra", "Portra Peach", "Film", "Warm portrait film look.", { brightness: 103, contrast: 96, saturation: 106, warmth: 22, grain: 8 }),
  f("film-cinema", "Cinema Still", "Film", "Teal shadows and warm skin.", { contrast: 118, saturation: 104, warmth: 8, hue: 10, vignette: 20, grain: 10 }),
  f("film-disposable", "Disposable", "Film", "Flashy, gritty, and nostalgic.", { brightness: 106, contrast: 124, saturation: 118, warmth: 18, grain: 24, vignette: 16 }),
  f("film-bleach", "Bleach Bypass", "Film", "Muted color with hard contrast.", { contrast: 132, saturation: 62, grain: 16, vignette: 18 }),
  f("film-slide", "Slide Film", "Film", "Dense color and cool shadows.", { brightness: 98, contrast: 122, saturation: 126, warmth: -8, grain: 8 }),
  f("vintage-polaroid", "Polaroid", "Vintage", "Creamy instant-photo fade.", { brightness: 107, contrast: 88, saturation: 84, warmth: 20, sepia: 12, vignette: 10 }),
  f("vintage-sepia", "Sepia Smile", "Vintage", "Soft brown nostalgia.", { brightness: 102, contrast: 92, saturation: 82, warmth: 28, sepia: 42, grain: 10 }),
  f("vintage-faded", "Faded Album", "Vintage", "Washed color and paper warmth.", { brightness: 110, contrast: 78, saturation: 72, warmth: 14, grain: 8 }),
  f("vintage-70s", "Seventies", "Vintage", "Warm yellows and retro fade.", { brightness: 104, contrast: 95, saturation: 98, warmth: 34, sepia: 18, hue: 8 }),
  f("vintage-90s", "90s Flash", "Vintage", "Cool flash with fine grain.", { brightness: 106, contrast: 115, saturation: 92, warmth: -10, grain: 18 }),
  f("vintage-postcard", "Old Postcard", "Vintage", "Soft contrast and edge fade.", { brightness: 106, contrast: 82, saturation: 76, warmth: 24, sepia: 24, vignette: 18 }),
  f("dreamy-cloud", "Cloud Nine", "Dreamy", "Bright haze and low contrast.", { brightness: 118, contrast: 76, saturation: 94, warmth: 4, vignette: 5 }),
  f("dreamy-lavender", "Lavender Haze", "Dreamy", "Cool lavender tint.", { brightness: 111, contrast: 86, saturation: 102, warmth: -8, hue: 18 }),
  f("dreamy-glimmer", "Glimmer", "Dreamy", "Sparkly highlights and gentle color.", { brightness: 116, contrast: 88, saturation: 112, warmth: 10, vignette: 8 }),
  f("dreamy-milk", "Milk Tea", "Dreamy", "Creamy warm softness.", { brightness: 112, contrast: 84, saturation: 92, warmth: 22, sepia: 8 }),
  f("dreamy-blue", "Blue Hour", "Dreamy", "Cool, calm, and soft.", { brightness: 105, contrast: 90, saturation: 92, warmth: -22, hue: 12, vignette: 10 }),
  f("dreamy-pastel", "Pastel Bloom", "Dreamy", "Bright pastel color wash.", { brightness: 114, contrast: 82, saturation: 120, warmth: 8, hue: -6 }),
  f("mono-classic", "Classic B/W", "Monochrome", "Balanced black and white.", { contrast: 110, grayscale: 100, grain: 6 }),
  f("mono-soft", "Soft Mono", "Monochrome", "Gentle gray portrait look.", { brightness: 108, contrast: 88, grayscale: 100 }),
  f("mono-noir", "Noir", "Monochrome", "Deep shadows and hard contrast.", { brightness: 96, contrast: 142, grayscale: 100, vignette: 24, grain: 12 }),
  f("mono-silver", "Silver Gelatin", "Monochrome", "Crisp grayscale with grain.", { contrast: 118, grayscale: 100, grain: 18 }),
  f("mono-charcoal", "Charcoal", "Monochrome", "Dense and moody black and white.", { brightness: 92, contrast: 126, grayscale: 100, vignette: 28 }),
  f("mono-pearl", "Pearl Gray", "Monochrome", "Light gray and soft highlights.", { brightness: 114, contrast: 82, grayscale: 100 }),
  f("party-neon", "Neon Pop", "Party/Night", "Bright neon color and contrast.", { brightness: 103, contrast: 128, saturation: 150, hue: 24, vignette: 18 }),
  f("party-club", "Club Flash", "Party/Night", "Flashy night-out color.", { brightness: 108, contrast: 136, saturation: 122, warmth: -8, grain: 14 }),
  f("party-disco", "Disco Pink", "Party/Night", "Pink-purple party light.", { brightness: 105, contrast: 118, saturation: 140, hue: -18, vignette: 20 }),
  f("party-midnight", "Midnight", "Party/Night", "Cool shadows and deep edges.", { brightness: 92, contrast: 125, saturation: 104, warmth: -20, vignette: 34 }),
  f("party-firework", "Firework", "Party/Night", "Bright pops and strong color.", { brightness: 106, contrast: 124, saturation: 148, warmth: 12, grain: 12 }),
  f("party-arcade", "Arcade Glow", "Party/Night", "Retro neon and punch.", { brightness: 104, contrast: 130, saturation: 136, hue: 32, vignette: 16 }),
];

export const layoutTemplates: LayoutTemplate[] = [
  { id: "strip-3-classic", name: "Classic 3 Strip", group: "Strip", width: 600, height: 1800, slots: [{ x: 0.08, y: 0.05, width: 0.84, height: 0.27 }, { x: 0.08, y: 0.365, width: 0.84, height: 0.27 }, { x: 0.08, y: 0.68, width: 0.84, height: 0.27 }] },
  { id: "strip-4-sweet", name: "Sweet 4 Strip", group: "Strip", width: 600, height: 1800, slots: [{ x: 0.08, y: 0.04, width: 0.84, height: 0.2 }, { x: 0.08, y: 0.28, width: 0.84, height: 0.2 }, { x: 0.08, y: 0.52, width: 0.84, height: 0.2 }, { x: 0.08, y: 0.76, width: 0.84, height: 0.2 }] },
  { id: "strip-2-tall", name: "Tall Duo", group: "Strip", width: 600, height: 1800, slots: [{ x: 0.08, y: 0.06, width: 0.84, height: 0.4 }, { x: 0.08, y: 0.54, width: 0.84, height: 0.4 }] },
  { id: "strip-4-tilt", name: "Tilted Strip", group: "Strip", width: 600, height: 1800, slots: [{ x: 0.1, y: 0.045, width: 0.8, height: 0.2, rotation: -2 }, { x: 0.1, y: 0.285, width: 0.8, height: 0.2, rotation: 2 }, { x: 0.1, y: 0.525, width: 0.8, height: 0.2, rotation: -2 }, { x: 0.1, y: 0.765, width: 0.8, height: 0.2, rotation: 2 }] },
  { id: "portrait-2-stack", name: "Portrait Duo", group: "Portrait 4x6", width: 1200, height: 1800, slots: [{ x: 0.07, y: 0.07, width: 0.86, height: 0.38 }, { x: 0.07, y: 0.55, width: 0.86, height: 0.38 }] },
  { id: "portrait-4-grid", name: "Portrait Grid", group: "Portrait 4x6", width: 1200, height: 1800, slots: [{ x: 0.06, y: 0.07, width: 0.41, height: 0.39 }, { x: 0.53, y: 0.07, width: 0.41, height: 0.39 }, { x: 0.06, y: 0.54, width: 0.41, height: 0.39 }, { x: 0.53, y: 0.54, width: 0.41, height: 0.39 }] },
  { id: "portrait-1-feature", name: "Feature Portrait", group: "Portrait 4x6", width: 1200, height: 1800, slots: [{ x: 0.08, y: 0.08, width: 0.84, height: 0.74 }] },
  { id: "portrait-3-party", name: "Party Stack", group: "Portrait 4x6", width: 1200, height: 1800, slots: [{ x: 0.07, y: 0.07, width: 0.86, height: 0.28 }, { x: 0.07, y: 0.39, width: 0.41, height: 0.45 }, { x: 0.52, y: 0.39, width: 0.41, height: 0.45 }] },
  { id: "landscape-2-wide", name: "Wide Duo", group: "Landscape 4x6", width: 1800, height: 1200, slots: [{ x: 0.05, y: 0.08, width: 0.42, height: 0.84 }, { x: 0.53, y: 0.08, width: 0.42, height: 0.84 }] },
  { id: "landscape-3-film", name: "Film Trio", group: "Landscape 4x6", width: 1800, height: 1200, slots: [{ x: 0.05, y: 0.08, width: 0.42, height: 0.38 }, { x: 0.53, y: 0.08, width: 0.42, height: 0.38 }, { x: 0.17, y: 0.54, width: 0.66, height: 0.38 }] },
  { id: "landscape-4-card", name: "Postcard Grid", group: "Landscape 4x6", width: 1800, height: 1200, slots: [{ x: 0.05, y: 0.08, width: 0.42, height: 0.38 }, { x: 0.53, y: 0.08, width: 0.42, height: 0.38 }, { x: 0.05, y: 0.54, width: 0.42, height: 0.38 }, { x: 0.53, y: 0.54, width: 0.42, height: 0.38 }] },
  { id: "square-1-clean", name: "Square Feature", group: "Square", width: 2048, height: 2048, slots: [{ x: 0.08, y: 0.08, width: 0.84, height: 0.72 }] },
  { id: "square-4-candy", name: "Candy Grid", group: "Square", width: 2048, height: 2048, slots: [{ x: 0.06, y: 0.08, width: 0.41, height: 0.37 }, { x: 0.53, y: 0.08, width: 0.41, height: 0.37 }, { x: 0.06, y: 0.53, width: 0.41, height: 0.37 }, { x: 0.53, y: 0.53, width: 0.41, height: 0.37 }] },
  { id: "square-3-pop", name: "Pop Trio", group: "Square", width: 2048, height: 2048, slots: [{ x: 0.07, y: 0.07, width: 0.86, height: 0.42 }, { x: 0.07, y: 0.57, width: 0.41, height: 0.36 }, { x: 0.52, y: 0.57, width: 0.41, height: 0.36 }] },
  { id: "story-2-cover", name: "Story Duo", group: "Story", width: 1080, height: 1920, slots: [{ x: 0.07, y: 0.06, width: 0.86, height: 0.43 }, { x: 0.07, y: 0.55, width: 0.86, height: 0.35 }] },
  { id: "story-4-reel", name: "Story Reel", group: "Story", width: 1080, height: 1920, slots: [{ x: 0.07, y: 0.05, width: 0.4, height: 0.24 }, { x: 0.53, y: 0.05, width: 0.4, height: 0.24 }, { x: 0.07, y: 0.34, width: 0.86, height: 0.25 }, { x: 0.07, y: 0.65, width: 0.86, height: 0.25 }] },
];

export const themePacks: ThemePack[] = [
  { id: "date-night", name: "Date Night", accent: "#FF5FA2", secondary: "#35283D", pattern: "hearts", caption: "DATE NIGHT" },
  { id: "love-letter", name: "Love Letter", accent: "#FF7BAC", secondary: "#F8D9E8", pattern: "hearts", caption: "LOVE LETTER" },
  { id: "cherry-picnic", name: "Cherry Picnic", accent: "#E9476A", secondary: "#77DDB5", pattern: "dots", caption: "CHERRY PICNIC" },
  { id: "teddy-party", name: "Teddy Party", accent: "#B98262", secondary: "#FFD166", pattern: "dots", caption: "TEDDY PARTY" },
  { id: "besties", name: "Besties", accent: "#9B7EDE", secondary: "#72C7F5", pattern: "stars", caption: "BESTIES" },
  { id: "birthday", name: "Birthday", accent: "#FF8A3D", secondary: "#FFD166", pattern: "stars", caption: "BIRTHDAY" },
  { id: "rainbow", name: "Rainbow", accent: "#FF5FA2", secondary: "#72C7F5", pattern: "rainbow", caption: "RAINBOW" },
  { id: "arcade", name: "Arcade", accent: "#6D4BFF", secondary: "#00D4FF", pattern: "ticket", caption: "ARCADE" },
  { id: "movie-night", name: "Movie Night", accent: "#2E294E", secondary: "#FFD166", pattern: "ticket", caption: "MOVIE NIGHT" },
  { id: "y2k", name: "Y2K", accent: "#7C5CFF", secondary: "#FF5FA2", pattern: "stars", caption: "Y2K" },
  { id: "polaroid", name: "Polaroid", accent: "#EEE2D0", secondary: "#35283D", pattern: "minimal", caption: "POLAROID" },
  { id: "minimal", name: "Minimal", accent: "#35283D", secondary: "#FFF8F4", pattern: "minimal", caption: "JEPRETYUK" },
];

export const arEffects: ArEffect[] = [
  { id: "heart-crown", name: "Heart Crown", maxFaces: 2, anchors: ["forehead"] },
  { id: "love-halo", name: "Love Halo", maxFaces: 2, anchors: ["forehead"] },
  { id: "flutter-birds", name: "Flutter Birds", maxFaces: 2, anchors: ["forehead"] },
  { id: "blush-hearts", name: "Blush Hearts", maxFaces: 2, anchors: ["cheeks"] },
  { id: "cat-ears", name: "Cat Ears", maxFaces: 2, anchors: ["ears"] },
  { id: "bunny-ears", name: "Bunny Ears", maxFaces: 2, anchors: ["ears"] },
  { id: "heart-glasses", name: "Heart Glasses", maxFaces: 2, anchors: ["eyes"] },
  { id: "teddy-ears", name: "Teddy Ears", maxFaces: 2, anchors: ["ears"] },
];

export const outputSizes: OutputSize[] = [
  { id: "strip-small", label: "600 x 1800", width: 600, height: 1800 },
  { id: "portrait-4x6", label: "1200 x 1800", width: 1200, height: 1800 },
  { id: "landscape-4x6", label: "1800 x 1200", width: 1800, height: 1200 },
  { id: "square", label: "2048 x 2048", width: 2048, height: 2048 },
  { id: "story", label: "1080 x 1920", width: 1080, height: 1920 },
];

export const defaultSession = (): import("./types").BoothSession => {
  const layout = layoutTemplates[1];

  return {
    layoutId: layout.id,
    themeId: "date-night",
    globalFilterId: "natural-soft",
    usePerSlotFilters: false,
    slots: Array.from({ length: layout.slots.length }, () => null),
    arEffectId: null,
    updatedAt: Date.now(),
  };
};

export const getFilterById = (id: string) => filterPresets.find((item) => item.id === id) ?? filterPresets[0];
export const getLayoutById = (id: string) => layoutTemplates.find((item) => item.id === id) ?? layoutTemplates[0];
export const getThemeById = (id: string) => themePacks.find((item) => item.id === id) ?? themePacks[0];
