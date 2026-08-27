"use client";

import {
  Camera,
  Check,
  Download,
  Eraser,
  FlipHorizontal,
  Frame,
  ImagePlus,
  LayoutGrid,
  Link2,
  Loader2,
  Palette,
  Play,
  Redo2,
  RefreshCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Sticker,
  Timer,
  Trash2,
  Type,
  Undo2,
  Upload,
  Wand2,
  ZoomIn,
} from "lucide-react";
import { clsx } from "clsx";
import { useMemo, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { cameraFilterPresets, getCameraFilterById } from "@/lib/photobooth/camera-filters";
import { getFilterCategories } from "@/lib/photobooth/canvas";
import {
  arEffects,
  filterPresets,
  getFilterById,
  layoutTemplates,
  outputSizes,
  stickerAssets,
  themePacks,
} from "@/lib/photobooth/registries";
import type { BoothSession, LayoutTemplate, OutputFormat, SlotPhoto } from "@/lib/photobooth/types";
import { InspectorPanel, StudioShell, StudioToolRail, type StudioToolId, type StudioToolItem } from "./StudioChrome";

type Phase = "capture" | "edit" | "export";
type LayerTarget = { type: "sticker" | "text"; id: string } | null;

const tools: StudioToolItem[] = [
  { id: "camera", label: "Camera", icon: Camera },
  { id: "ar", label: "Live AR", icon: Sparkles },
  { id: "layout", label: "Layouts", icon: LayoutGrid },
  { id: "filter", label: "Filters", icon: Wand2 },
  { id: "adjust", label: "Adjust", icon: SlidersHorizontal },
  { id: "frame", label: "Frames", icon: Frame },
  { id: "stickers", label: "Stickers", icon: Sticker },
  { id: "text", label: "Text", icon: Type },
  { id: "export", label: "Export", icon: Download },
];

const stickerCategories = ["Love", "Cute", "Party", "Film", "Y2K", "Minimal"] as const;
const textColors = ["#FF5FA2", "#9B7EDE", "#35283D", "#72C7F5", "#FFD166", "#77DDB5"];
const timers = [0, 3, 5, 10];

const inspectorCopy: Record<StudioToolId, { eyebrow: string; title: string; description: string }> = {
  camera: { eyebrow: "Capture setup", title: "Camera", description: "Choose your camera, timer, and live color look." },
  ar: { eyebrow: "Live magic", title: "AR Effects", description: "Add playful animated effects before you take the shot." },
  layout: { eyebrow: "Composition", title: "Layouts", description: "Pick a strip, portrait, landscape, square, or story layout." },
  filter: { eyebrow: "Photo mood", title: "Filters", description: "Style every photo together or give each slot its own look." },
  adjust: { eyebrow: "Fine tune", title: "Photo Adjust", description: "Crop the active photo with zoom and position controls." },
  frame: { eyebrow: "Candy border", title: "Frames", description: "Wrap your layout in one of twelve cheerful themes." },
  stickers: { eyebrow: "Decorate", title: "Stickers", description: "Add movable labels, icons, and playful accents." },
  text: { eyebrow: "Say something", title: "Text", description: "Place custom words on the canvas and choose a color." },
  export: { eyebrow: "Ready to keep", title: "Export", description: "Render, download, share, or create a temporary link." },
};

type PhotoboothStudioViewProps = {
  phase: Phase;
  activeTool: StudioToolId;
  inspectorOpen: boolean;
  session: BoothSession;
  layout: LayoutTemplate;
  selectedSlot: number;
  selectedPhoto: SlotPhoto | null;
  selectedLayer: LayerTarget;
  completedSlots: number;
  pastCount: number;
  futureCount: number;
  rendererStatus: string;
  draftStatus: string;
  shareStatus: string;
  cameraError: string | null;
  cameraReady: boolean;
  facingMode: "user" | "environment";
  countdown: number | null;
  cameraDevices: MediaDeviceInfo[];
  selectedCameraId: string;
  cameraFilterId: string;
  liveCameraFilter: ReturnType<typeof getCameraFilterById>;
  timerSeconds: number;
  displayedArState: string;
  textValue: string;
  exportSizeId: string;
  exportFormat: OutputFormat;
  exportUrl: string | null;
  exportBusy: boolean;
  turnstileSiteKey?: string;
  videoRef: RefObject<HTMLVideoElement | null>;
  cameraCanvasRef: RefObject<HTMLCanvasElement | null>;
  previewCanvasRef: RefObject<HTMLCanvasElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  renderArEffect: (effectId: string | null) => ReactNode;
  commitSession: (updater: (current: BoothSession) => BoothSession) => void;
  onPhaseChange: (phase: Phase) => void;
  onToolSelect: (tool: StudioToolId) => void;
  onCloseInspector: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onStartCamera: () => void;
  onCapture: () => void;
  onSwitchCamera: () => void;
  onUpload: (file: File | undefined) => void;
  onClearSlot: () => void;
  onCameraDeviceChange: (id: string) => void;
  onCameraFilterChange: (id: string) => void;
  onTimerChange: (seconds: number) => void;
  onArEffectChange: (id: string | null) => void;
  onSlotChange: (slot: number) => void;
  onLayoutChange: (id: string) => void;
  onFilterApply: (id: string) => void;
  onPhotoUpdate: (partial: Partial<SlotPhoto>) => void;
  onAddSticker: (id: string) => void;
  onTextValueChange: (value: string) => void;
  onAddText: () => void;
  onRemoveLayer: () => void;
  onPointerDown: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  onExportSizeChange: (id: string) => void;
  onExportFormatChange: (format: OutputFormat) => void;
  onPrepareExport: () => void;
  onDownload: () => void;
  onShareFile: () => void;
  onCreateLink: () => void;
};

export default function PhotoboothStudioView(props: PhotoboothStudioViewProps) {
  const {
    phase,
    activeTool,
    inspectorOpen,
    session,
    layout,
    selectedSlot,
    selectedPhoto,
    selectedLayer,
    completedSlots,
    pastCount,
    futureCount,
    rendererStatus,
    draftStatus,
    shareStatus,
    cameraError,
    cameraReady,
    facingMode,
    countdown,
    cameraDevices,
    selectedCameraId,
    cameraFilterId,
    liveCameraFilter,
    timerSeconds,
    displayedArState,
    textValue,
    exportSizeId,
    exportFormat,
    exportUrl,
    exportBusy,
    turnstileSiteKey,
    videoRef,
    cameraCanvasRef,
    previewCanvasRef,
    fileInputRef,
    renderArEffect,
    commitSession,
    onPhaseChange,
    onToolSelect,
    onCloseInspector,
    onUndo,
    onRedo,
    onReset,
    onStartCamera,
    onCapture,
    onSwitchCamera,
    onUpload,
    onClearSlot,
    onCameraDeviceChange,
    onCameraFilterChange,
    onTimerChange,
    onArEffectChange,
    onSlotChange,
    onLayoutChange,
    onFilterApply,
    onPhotoUpdate,
    onAddSticker,
    onTextValueChange,
    onAddText,
    onRemoveLayer,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onExportSizeChange,
    onExportFormatChange,
    onPrepareExport,
    onDownload,
    onShareFile,
    onCreateLink,
  } = props;

  const [layoutSearch, setLayoutSearch] = useState("");
  const [filterSearch, setFilterSearch] = useState("");
  const [stickerSearch, setStickerSearch] = useState("");
  const [selectedFilterCategory, setSelectedFilterCategory] = useState(filterPresets[0].category);
  const [selectedStickerCategory, setSelectedStickerCategory] = useState<(typeof stickerCategories)[number]>("Love");
  const filterCategories = useMemo(() => getFilterCategories(), []);
  const copy = inspectorCopy[activeTool];
  const activeFilterId = session.usePerSlotFilters && selectedPhoto?.filterId ? selectedPhoto.filterId : session.globalFilterId;
  const activeFilter = getFilterById(activeFilterId);

  const filteredLayouts = layoutTemplates.filter((item) => {
    const query = layoutSearch.trim().toLowerCase();
    return !query || `${item.name} ${item.group}`.toLowerCase().includes(query);
  });
  const filteredPhotoPresets = filterPresets.filter((preset) => {
    const query = filterSearch.trim().toLowerCase();
    return preset.category === selectedFilterCategory && (!query || `${preset.name} ${preset.description}`.toLowerCase().includes(query));
  });
  const filteredStickers = stickerAssets.filter((sticker) => {
    const query = stickerSearch.trim().toLowerCase();
    return sticker.category === selectedStickerCategory && (!query || `${sticker.name} ${sticker.text}`.toLowerCase().includes(query));
  });

  const renderSearch = (label: string, value: string, onChange: (value: string) => void) => (
    <label className="studio-search">
      <Search size={16} />
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={label} aria-label={label} />
    </label>
  );

  const renderInspectorContent = () => {
    if (activeTool === "camera") {
      return (
        <div className="inspector-stack">
          <label className="field-label">
            <span>Camera device</span>
            <select value={selectedCameraId} onChange={(event) => onCameraDeviceChange(event.target.value)}>
              <option value="">Default / MacBook camera</option>
              {cameraDevices.map((device, index) => (
                <option key={device.deviceId || index} value={device.deviceId}>
                  {device.label || `Camera ${index + 1}`}
                </option>
              ))}
            </select>
          </label>

          <div className="control-block">
            <div className="control-block-heading">
              <span>Countdown</span>
              <strong>{timerSeconds}s</strong>
            </div>
            <div className="segmented-grid four">
              {timers.map((value) => (
                <button key={value} type="button" className={clsx(timerSeconds === value && "is-selected")} onClick={() => onTimerChange(value)}>
                  {value}s
                </button>
              ))}
            </div>
          </div>

          <div className="control-block">
            <div className="control-block-heading">
              <span>Live color</span>
              <strong>{cameraFilterPresets.length} looks</strong>
            </div>
            <div className="choice-grid two">
              {cameraFilterPresets.map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  className={clsx("camera-look-card", cameraFilterId === filter.id && "is-selected")}
                  onClick={() => onCameraFilterChange(filter.id)}
                >
                  <span className={clsx("camera-look-swatch", `tone-${filter.overlay}`)} style={{ filter: filter.cssFilter }} />
                  <span>
                    <strong>{filter.name}</strong>
                    <small>{filter.category}</small>
                  </span>
                  {cameraFilterId === filter.id ? <Check size={16} /> : null}
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (activeTool === "ar") {
      return (
        <div className="inspector-stack">
          <div className="status-card">
            <span className={clsx("status-light", session.arEffectId && "is-live")} />
            <div>
              <strong>{session.arEffectId ? "AR is active" : "AR is off"}</strong>
              <span>Tracker: {displayedArState}</span>
            </div>
          </div>
          <div className="choice-grid two">
            <button type="button" onClick={() => onArEffectChange(null)} className={clsx("ar-choice", !session.arEffectId && "is-selected")}>
              <span className="ar-preview ar-off">OFF</span>
              <strong>No effect</strong>
            </button>
            {arEffects.map((effect, index) => (
              <button
                key={effect.id}
                type="button"
                onClick={() => onArEffectChange(effect.id)}
                className={clsx("ar-choice", session.arEffectId === effect.id && "is-selected")}
              >
                <span className={clsx("ar-preview", `ar-preview-${index % 4}`)}>
                  <Sparkles size={24} />
                </span>
                <strong>{effect.name}</strong>
                <small>{effect.anchors.join(" + ")}</small>
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (activeTool === "layout") {
      return (
        <div className="inspector-stack">
          {renderSearch("Search layouts", layoutSearch, setLayoutSearch)}
          <div className="choice-grid two">
            {filteredLayouts.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onLayoutChange(item.id)}
                className={clsx("layout-choice", session.layoutId === item.id && "is-selected")}
              >
                <span className="layout-miniature" style={{ aspectRatio: `${item.width} / ${item.height}` }}>
                  {item.slots.map((slot, index) => (
                    <span
                      key={index}
                      style={{
                        left: `${slot.x * 100}%`,
                        top: `${slot.y * 100}%`,
                        width: `${slot.width * 100}%`,
                        height: `${slot.height * 100}%`,
                      }}
                    />
                  ))}
                </span>
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.group}</small>
                </span>
                {session.layoutId === item.id ? <Check size={17} /> : null}
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (activeTool === "filter") {
      return (
        <div className="inspector-stack">
          <label className="toggle-row">
            <span>
              <strong>Per-slot filter</strong>
              <small>Style only photo {selectedSlot + 1}</small>
            </span>
            <input
              type="checkbox"
              checked={session.usePerSlotFilters}
              onChange={(event) => commitSession((current) => ({ ...current, usePerSlotFilters: event.target.checked }))}
            />
          </label>
          {renderSearch("Search filters", filterSearch, setFilterSearch)}
          <div className="chip-row" aria-label="Filter categories">
            {filterCategories.map((category) => (
              <button key={category} type="button" onClick={() => setSelectedFilterCategory(category)} className={clsx(selectedFilterCategory === category && "is-selected")}>
                {category}
              </button>
            ))}
          </div>
          <div className="choice-grid two">
            {filteredPhotoPresets.map((preset, index) => {
              const active = session.usePerSlotFilters && selectedPhoto ? selectedPhoto.filterId === preset.id : session.globalFilterId === preset.id;
              return (
                <button key={preset.id} type="button" onClick={() => onFilterApply(preset.id)} className={clsx("filter-choice", active && "is-selected")}>
                  <span className={clsx("filter-swatch", `filter-swatch-${index % 6}`)} />
                  <span>
                    <strong>{preset.name}</strong>
                    <small>{preset.description}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (activeTool === "adjust") {
      return (
        <div className="inspector-stack">
          <div className="status-card compact">
            <Palette size={20} />
            <div>
              <strong>{activeFilter.name}</strong>
              <span>Active on photo {selectedSlot + 1}</span>
            </div>
          </div>
          <div className="slider-card">
            <label>
              <span><ZoomIn size={17} /> Zoom <strong>{(selectedPhoto?.zoom ?? 1).toFixed(2)}×</strong></span>
              <input type="range" min="1" max="2.4" step="0.01" disabled={!selectedPhoto} value={selectedPhoto?.zoom ?? 1} onChange={(event) => onPhotoUpdate({ zoom: Number(event.target.value) })} />
            </label>
            <label>
              <span>Horizontal <strong>{Math.round((selectedPhoto?.offsetX ?? 0) * 100)}</strong></span>
              <input type="range" min="-1" max="1" step="0.01" disabled={!selectedPhoto} value={selectedPhoto?.offsetX ?? 0} onChange={(event) => onPhotoUpdate({ offsetX: Number(event.target.value) })} />
            </label>
            <label>
              <span>Vertical <strong>{Math.round((selectedPhoto?.offsetY ?? 0) * 100)}</strong></span>
              <input type="range" min="-1" max="1" step="0.01" disabled={!selectedPhoto} value={selectedPhoto?.offsetY ?? 0} onChange={(event) => onPhotoUpdate({ offsetY: Number(event.target.value) })} />
            </label>
          </div>
          {!selectedPhoto ? <p className="empty-note">Choose or capture a photo before adjusting it.</p> : null}
        </div>
      );
    }

    if (activeTool === "frame") {
      return (
        <div className="choice-grid two">
          {themePacks.map((theme) => (
            <button
              key={theme.id}
              type="button"
              onClick={() => commitSession((current) => ({ ...current, themeId: theme.id }))}
              className={clsx("frame-choice", session.themeId === theme.id && "is-selected")}
            >
              <span className="frame-swatch" style={{ background: `linear-gradient(135deg, ${theme.accent}, ${theme.secondary})` }}>
                <span>{theme.caption.slice(0, 2)}</span>
              </span>
              <span>
                <strong>{theme.name}</strong>
                <small>{theme.pattern}</small>
              </span>
              {session.themeId === theme.id ? <Check size={17} /> : null}
            </button>
          ))}
        </div>
      );
    }

    if (activeTool === "stickers") {
      return (
        <div className="inspector-stack">
          {renderSearch("Search stickers", stickerSearch, setStickerSearch)}
          <div className="chip-row">
            {stickerCategories.map((category) => (
              <button key={category} type="button" onClick={() => setSelectedStickerCategory(category)} className={clsx(selectedStickerCategory === category && "is-selected")}>
                {category}
              </button>
            ))}
          </div>
          <div className="sticker-grid">
            {filteredStickers.map((sticker) => (
              <button key={sticker.id} type="button" onClick={() => onAddSticker(sticker.id)} style={{ "--sticker-color": sticker.color } as CSSProperties}>
                <span>{sticker.text}</span>
                <small>{sticker.name}</small>
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (activeTool === "text") {
      return (
        <div className="inspector-stack">
          <label className="field-label">
            <span>New text layer</span>
            <input value={textValue} onChange={(event) => onTextValueChange(event.target.value)} maxLength={32} placeholder="Type something cute" />
          </label>
          <div className="button-row">
            <button type="button" className="button-primary" onClick={onAddText}><Type size={17} /> Add text</button>
            <button type="button" className="button-soft icon-only" onClick={onRemoveLayer} disabled={!selectedLayer} aria-label="Remove selected layer"><Eraser size={18} /></button>
          </div>
          <div className="control-block">
            <div className="control-block-heading"><span>Selected text color</span></div>
            <div className="color-row">
              {textColors.map((color) => (
                <button
                  key={color}
                  type="button"
                  style={{ backgroundColor: color }}
                  onClick={() => {
                    if (selectedLayer?.type !== "text") return;
                    commitSession((current) => ({
                      ...current,
                      texts: current.texts.map((layer) => (layer.id === selectedLayer.id ? { ...layer, color } : layer)),
                    }));
                  }}
                  aria-label={`Set text color ${color}`}
                />
              ))}
            </div>
          </div>
          <p className="empty-note">Drag a text or sticker directly on the canvas to reposition it.</p>
        </div>
      );
    }

    return (
      <div className="inspector-stack">
        <div className="export-summary">
          <span className="export-summary-art"><Download size={28} /></span>
          <div>
            <strong>{completedSlots}/{layout.slots.length} photos ready</strong>
            <span>{layout.name}</span>
          </div>
        </div>
        <label className="field-label">
          <span>Output size</span>
          <select value={exportSizeId} onChange={(event) => onExportSizeChange(event.target.value)}>
            {outputSizes.map((size) => <option key={size.id} value={size.id}>{size.label}</option>)}
          </select>
        </label>
        <label className="field-label">
          <span>File format</span>
          <select value={exportFormat} onChange={(event) => onExportFormatChange(event.target.value as OutputFormat)}>
            <option value="image/png">PNG — lossless</option>
            <option value="image/jpeg">JPEG — quality 0.92</option>
          </select>
        </label>
        <button type="button" className="button-dark full" onClick={onPrepareExport} disabled={exportBusy}>
          {exportBusy ? <Loader2 className="spin" size={18} /> : <Wand2 size={18} />} Render final photo
        </button>
        <div className="choice-grid two export-actions">
          <button type="button" className="button-primary" onClick={onDownload} disabled={exportBusy}><Download size={18} /> Download</button>
          <button type="button" className="button-mint" onClick={onShareFile} disabled={exportBusy}><Share2 size={18} /> Share file</button>
          <button type="button" className="button-lavender span-two" onClick={onCreateLink} disabled={exportBusy}><Link2 size={18} /> Public link</button>
        </div>
        {turnstileSiteKey ? <div id="turnstile-widget" className="turnstile-slot" /> : <p className="empty-note">Public links are disabled in local mode. Download and device sharing still work.</p>}
        {exportUrl ? <a className="latest-export" href={exportUrl} download={`jepretyuk.${exportFormat === "image/png" ? "png" : "jpg"}`}>Open latest export</a> : null}
      </div>
    );
  };

  const stageCanvas = (
    <canvas
      ref={previewCanvasRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      className="stage-canvas"
      style={{ aspectRatio: `${layout.width} / ${layout.height}` }}
      aria-label="Photobooth preview"
    />
  );

  return (
    <StudioShell
      inspectorOpen={inspectorOpen}
      onCloseInspector={onCloseInspector}
      header={
        <>
          <div className="studio-brand">
            <span className="studio-brand-mark"><Sparkles size={20} /></span>
            <span><strong>JepretYuk!</strong><small>Pastel photo studio</small></span>
          </div>
          <nav className="phase-switcher" aria-label="Photobooth phase">
            {(["capture", "edit", "export"] as const).map((item) => (
              <button key={item} type="button" onClick={() => onPhaseChange(item)} className={clsx(phase === item && "is-active")} aria-current={phase === item ? "step" : undefined}>
                <span>{item === "capture" ? "1" : item === "edit" ? "2" : "3"}</span>{item}
              </button>
            ))}
          </nav>
          <div className="studio-utilities">
            <span className="studio-status" title={rendererStatus}><span className="status-light is-live" /> <span className="status-copy">Ready</span></span>
            <span className="studio-status draft-status" title={draftStatus}><Check size={15} /> <span className="status-copy">Saved</span></span>
            <span className="utility-divider" />
            <button type="button" onClick={onUndo} disabled={!pastCount} aria-label="Undo" title="Undo"><Undo2 size={18} /></button>
            <button type="button" onClick={onRedo} disabled={!futureCount} aria-label="Redo" title="Redo"><Redo2 size={18} /></button>
            <button type="button" onClick={onReset} aria-label="Reset studio" title="Reset studio"><RefreshCcw size={18} /></button>
          </div>
        </>
      }
      tools={<StudioToolRail items={tools} activeTool={activeTool} onSelect={onToolSelect} />}
      stage={
        <div className="stage-shell">
          <div className="stage-topbar">
            <div><span>{phase === "capture" ? "Live booth" : phase === "edit" ? "Creative canvas" : "Final preview"}</span><strong>{layout.name}</strong></div>
            <span className="stage-progress"><b>{completedSlots}</b> / {layout.slots.length}</span>
          </div>

          <div className={clsx("stage-surface", phase === "capture" ? "is-camera" : "is-canvas")}>
            {phase === "capture" ? (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={clsx("stage-video", facingMode === "user" && "is-mirrored")}
                  style={{ filter: liveCameraFilter.cssFilter }}
                />
                <div aria-hidden="true" className={clsx("camera-filter-overlay", `camera-filter-${liveCameraFilter.overlay}`)} />
                {session.arEffectId && cameraReady ? <div className="stage-ar-layer">{renderArEffect(session.arEffectId)}</div> : null}
                {!cameraReady ? (
                  <div className="camera-empty-state">
                    <span className="camera-empty-icon"><Camera size={38} /></span>
                    <div><strong>Your camera, your moment.</strong><p>Start the camera when you are ready. Nothing is uploaded.</p></div>
                    <button type="button" className="button-primary" onClick={onStartCamera}><Play size={18} /> Start camera</button>
                    {cameraError ? <p className="camera-error">{cameraError}</p> : null}
                  </div>
                ) : null}
                {countdown ? <div className="countdown-layer"><span>{countdown}</span><small>Get ready!</small></div> : null}

                <div className="camera-badges">
                  <span><span className="status-light is-live" /> LIVE</span>
                  <span>{liveCameraFilter.name}</span>
                  {session.arEffectId ? <span><Sparkles size={14} /> AR ON</span> : null}
                </div>

                <div className="camera-actions">
                  <button type="button" className="stage-action secondary" onClick={onSwitchCamera} aria-label="Switch camera" title="Switch camera"><FlipHorizontal size={20} /></button>
                  <button type="button" className="capture-button" onClick={onCapture} disabled={!cameraReady || Boolean(countdown)} aria-label="Capture photo"><span><Camera size={24} /></span></button>
                  <button type="button" className="stage-action secondary" onClick={() => fileInputRef.current?.click()} aria-label="Upload photo" title="Upload photo"><Upload size={20} /></button>
                  <button type="button" className="stage-action warm" onClick={onClearSlot} aria-label="Retake current slot" title="Retake current slot"><Trash2 size={19} /></button>
                </div>
                <input ref={fileInputRef} type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(event) => void onUpload(event.target.files?.[0])} />

                <div className="mini-result-card">
                  <div><span>Live result</span><strong>{completedSlots}/{layout.slots.length}</strong></div>
                  <div className="mini-result-canvas">{stageCanvas}</div>
                </div>
              </>
            ) : (
              <div className="canvas-stage-wrap">
                <div className="canvas-glow" />
                {stageCanvas}
                {phase === "edit" ? <span className="canvas-help">Drag stickers and text directly on the canvas</span> : null}
              </div>
            )}
          </div>

          <div className={clsx("stage-toast", cameraError && "is-error")} role="status">
            <span>{cameraError ? "!" : "✓"}</span>{cameraError ?? shareStatus}
          </div>
          <canvas ref={cameraCanvasRef} className="sr-only" />
          <div aria-live="polite" className="sr-only">{countdown ? `${countdown}` : shareStatus}</div>
        </div>
      }
      inspector={
        <InspectorPanel eyebrow={copy.eyebrow} title={copy.title} description={copy.description} onClose={onCloseInspector}>
          {renderInspectorContent()}
        </InspectorPanel>
      }
      dock={
        <>
          <div className="dock-summary">
            <span className="dock-layout-icon"><LayoutGrid size={19} /></span>
            <span><small>Active layout</small><strong>{layout.name}</strong></span>
          </div>
          <div className="slot-filmstrip" aria-label="Photo slots">
            {session.slots.map((slot, index) => (
              <button key={`${layout.id}-${index}`} type="button" onClick={() => onSlotChange(index)} className={clsx("slot-thumb", selectedSlot === index && "is-selected", slot && "has-photo")} aria-label={`Select photo slot ${index + 1}`}>
                {slot ? <span className="slot-photo" style={{ backgroundImage: `url(${slot.dataUrl})` }} /> : <ImagePlus size={18} />}
                <b>{index + 1}</b>
              </button>
            ))}
          </div>
          <div className="dock-actions">
            {phase === "capture" ? (
              <>
                <span className="dock-timer"><Timer size={17} /> {timerSeconds}s</span>
                <button type="button" className="button-primary dock-primary" onClick={onCapture} disabled={!cameraReady || Boolean(countdown)}><Camera size={18} /> Capture</button>
              </>
            ) : phase === "edit" ? (
              <>
                <button type="button" className="button-soft" onClick={() => onToolSelect("camera")}><Camera size={17} /> Camera</button>
                <button type="button" className="button-primary dock-primary" onClick={() => onToolSelect("export")}><Download size={18} /> Export</button>
              </>
            ) : (
              <>
                <button type="button" className="button-soft" onClick={() => onPhaseChange("edit")}><Wand2 size={17} /> Edit</button>
                <button type="button" className="button-primary dock-primary" onClick={onDownload} disabled={exportBusy}><Download size={18} /> Download</button>
              </>
            )}
          </div>
        </>
      }
    />
  );
}
