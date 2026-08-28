"use client";

import {
  Camera,
  Check,
  Download,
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
  Trash2,
  Undo2,
  Wand2,
  ZoomIn,
} from "lucide-react";
import { clsx } from "clsx";
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { cameraFilterPresets, getCameraFilterById } from "@/lib/photobooth/camera-filters";
import { getFilterCategories } from "@/lib/photobooth/canvas";
import { calculateContainedSize, type DisplaySize } from "@/lib/photobooth/geometry";
import {
  arEffects,
  filterPresets,
  getFilterById,
  layoutTemplates,
  outputSizes,
  themePacks,
} from "@/lib/photobooth/registries";
import type { BoothSession, LayoutTemplate, OutputFormat, SlotPhoto } from "@/lib/photobooth/types";
import { InspectorPanel, StudioShell, StudioToolbar, type StudioToolId, type StudioToolItem } from "./StudioChrome";

type Phase = "capture" | "edit" | "export";

type ResponsiveBoothCanvasProps = {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  layout: LayoutTemplate;
  containerClassName: string;
  beforeCanvas?: ReactNode;
  afterCanvas?: ReactNode;
  selectedSlot?: number;
  slots?: Array<SlotPhoto | null>;
  onSlotSelect?: (slot: number) => void;
};

function ResponsiveBoothCanvas({
  canvasRef,
  layout,
  containerClassName,
  beforeCanvas,
  afterCanvas,
  selectedSlot,
  slots,
  onSlotSelect,
}: ResponsiveBoothCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [displaySize, setDisplaySize] = useState<DisplaySize | null>(null);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const measure = () => {
      const next = calculateContainedSize(host.clientWidth, host.clientHeight, layout.width, layout.height);
      setDisplaySize((current) => {
        if (current && Math.abs(current.width - next.width) < 0.5 && Math.abs(current.height - next.height) < 0.5) {
          return current;
        }
        return next;
      });
    };

    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [layout.height, layout.width]);

  const selectSlotAtPoint = (event: ReactMouseEvent<HTMLCanvasElement>) => {
    if (!onSlotSelect) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const pointX = (event.clientX - bounds.left) / bounds.width;
    const pointY = (event.clientY - bounds.top) / bounds.height;

    for (let index = layout.slots.length - 1; index >= 0; index -= 1) {
      const frame = layout.slots[index];
      const isInside = pointX >= frame.x
        && pointX <= frame.x + frame.width
        && pointY >= frame.y
        && pointY <= frame.y + frame.height;
      if (isInside && slots?.[index]) {
        onSlotSelect(index);
        return;
      }
    }
  };

  const selectSlotWithKeyboard = (event: ReactKeyboardEvent<HTMLCanvasElement>) => {
    if (!onSlotSelect || !slots) return;
    const availableSlots = slots.flatMap((photo, index) => photo ? [index] : []);
    if (!availableSlots.length) return;

    const currentIndex = availableSlots.indexOf(selectedSlot ?? -1);
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (nextIndex + 1) % availableSlots.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = ((nextIndex < 0 ? 0 : nextIndex) - 1 + availableSlots.length) % availableSlots.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = availableSlots.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    onSlotSelect(availableSlots[Math.max(0, nextIndex)]);
  };

  return (
    <div ref={hostRef} className={containerClassName}>
      {beforeCanvas}
      <canvas
        ref={canvasRef}
        className={clsx("stage-canvas", !displaySize && "is-measuring", onSlotSelect && "is-slot-selectable")}
        style={{
          aspectRatio: `${layout.width} / ${layout.height}`,
          width: displaySize ? `${displaySize.width}px` : undefined,
          height: displaySize ? `${displaySize.height}px` : undefined,
        }}
        aria-label={onSlotSelect ? `Photobooth preview. Photo ${selectedSlot! + 1} selected. Click a photo or use arrow keys to select another.` : "Photobooth preview"}
        tabIndex={onSlotSelect ? 0 : undefined}
        onClick={selectSlotAtPoint}
        onKeyDown={selectSlotWithKeyboard}
      />
      {afterCanvas}
    </div>
  );
}

type StudioChoiceCardProps = {
  selected: boolean;
  onClick: () => void;
  preview: ReactNode;
  title: string;
  subtitle: string;
};

function StudioChoiceCard({ selected, onClick, preview, title, subtitle }: StudioChoiceCardProps) {
  return (
    <button
      type="button"
      className={clsx("studio-choice-card", selected && "is-selected")}
      onClick={onClick}
      aria-pressed={selected}
    >
      <span className="studio-choice-preview" aria-hidden="true">{preview}</span>
      <span className="studio-choice-copy">
        <strong>{title}</strong>
        <small>{subtitle}</small>
      </span>
      <span className="studio-choice-check" aria-hidden="true">{selected ? <Check size={16} /> : null}</span>
    </button>
  );
}

const tools: StudioToolItem[] = [
  { id: "layout", label: "Layout & Frame", icon: LayoutGrid },
  { id: "camera", label: "Camera", icon: Camera },
  { id: "edit", label: "Edit", icon: Wand2 },
  { id: "export", label: "Export", icon: Download },
];

const timers = [0, 3, 5, 10];

const inspectorCopy: Record<StudioToolId, { eyebrow: string; title: string; description: string }> = {
  camera: { eyebrow: "Capture setup", title: "Camera", description: "Choose your device and timer, then switch between live color and face-tracked AR." },
  layout: { eyebrow: "Booth setup", title: "Layout & Frame", description: "Choose both before continuing to Camera." },
  edit: { eyebrow: "Creative edit", title: "Edit Photos", description: "Apply filters, then fine-tune the active photo in one place." },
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
  layoutChosen: boolean;
  frameChosen: boolean;
  setupReady: boolean;
  completedSlots: number;
  pastCount: number;
  futureCount: number;
  rendererStatus: string;
  draftStatus: string;
  shareStatus: string;
  cameraError: string | null;
  cameraReady: boolean;
  mirrorCamera: boolean;
  countdown: number | null;
  cameraDevices: MediaDeviceInfo[];
  selectedCameraId: string;
  cameraFilterId: string;
  liveCameraFilter: ReturnType<typeof getCameraFilterById>;
  timerSeconds: number;
  displayedArState: string;
  trackedFaceCount: number;
  exportSizeId: string;
  exportFormat: OutputFormat;
  exportUrl: string | null;
  exportBusy: boolean;
  turnstileSiteKey?: string;
  videoRef: RefObject<HTMLVideoElement | null>;
  cameraCanvasRef: RefObject<HTMLCanvasElement | null>;
  previewCanvasRef: RefObject<HTMLCanvasElement | null>;
  renderArEffect: (effectId: string | null) => ReactNode;
  commitSession: (updater: (current: BoothSession) => BoothSession) => void;
  onToolSelect: (tool: StudioToolId) => void;
  onCloseInspector: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onStartCamera: () => void;
  onCapture: () => void;
  onClearSlot: () => void;
  onCameraDeviceChange: (id: string) => void;
  onMirrorCameraChange: (mirrored: boolean) => void;
  onCameraFilterChange: (id: string) => void;
  onTimerChange: (seconds: number) => void;
  onArEffectChange: (id: string | null) => void;
  onSlotChange: (slot: number) => void;
  onLayoutChange: (id: string) => void;
  onFrameChange: (id: string) => void;
  onFilterApply: (id: string) => void;
  onPhotoUpdate: (partial: Partial<SlotPhoto>) => void;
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
    layoutChosen,
    frameChosen,
    setupReady,
    completedSlots,
    pastCount,
    futureCount,
    rendererStatus,
    draftStatus,
    shareStatus,
    cameraError,
    cameraReady,
    mirrorCamera,
    countdown,
    cameraDevices,
    selectedCameraId,
    cameraFilterId,
    liveCameraFilter,
    timerSeconds,
    displayedArState,
    trackedFaceCount,
    exportSizeId,
    exportFormat,
    exportUrl,
    exportBusy,
    turnstileSiteKey,
    videoRef,
    cameraCanvasRef,
    previewCanvasRef,
    renderArEffect,
    commitSession,
    onToolSelect,
    onCloseInspector,
    onUndo,
    onRedo,
    onReset,
    onStartCamera,
    onCapture,
    onClearSlot,
    onCameraDeviceChange,
    onMirrorCameraChange,
    onCameraFilterChange,
    onTimerChange,
    onArEffectChange,
    onSlotChange,
    onLayoutChange,
    onFrameChange,
    onFilterApply,
    onPhotoUpdate,
    onExportSizeChange,
    onExportFormatChange,
    onPrepareExport,
    onDownload,
    onShareFile,
    onCreateLink,
  } = props;

  const [layoutSearch, setLayoutSearch] = useState("");
  const [filterSearch, setFilterSearch] = useState("");
  const [setupStep, setSetupStep] = useState<"layout" | "frame">("layout");
  const [cameraStep, setCameraStep] = useState<"color" | "ar">("color");
  const [editStep, setEditStep] = useState<"filter" | "adjust">("filter");
  const visibleSetupStep = layoutChosen ? setupStep : "layout";
  const [selectedFilterCategory, setSelectedFilterCategory] = useState(filterPresets[0].category);
  const filterCategories = useMemo(() => getFilterCategories(), []);
  const copy = inspectorCopy[activeTool];
  const activeFilterId = session.usePerSlotFilters && selectedPhoto?.filterId ? selectedPhoto.filterId : session.globalFilterId;
  const activeFilter = getFilterById(activeFilterId);
  const availableTools = useMemo(
    () => tools.map((tool) => (
      tool.id === "camera"
        ? { ...tool, disabled: !setupReady, disabledReason: !setupReady ? "Choose a layout and frame first" : undefined }
        : tool
    )),
    [setupReady],
  );
  const showCameraStage = phase === "capture" && activeTool !== "layout";

  const filteredLayouts = layoutTemplates.filter((item) => {
    const query = layoutSearch.trim().toLowerCase();
    return !query || `${item.name} ${item.group}`.toLowerCase().includes(query);
  });
  const filteredPhotoPresets = filterPresets.filter((preset) => {
    const query = filterSearch.trim().toLowerCase();
    return preset.category === selectedFilterCategory && (!query || `${preset.name} ${preset.description}`.toLowerCase().includes(query));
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
              <option value="">Default Camera</option>
              {cameraDevices.map((device, index) => (
                <option key={device.deviceId || index} value={device.deviceId}>
                  {device.label || `Camera ${index + 1}`}
                </option>
              ))}
            </select>
          </label>

          <label className="toggle-row mirror-camera-control">
            <span>
              <strong><FlipHorizontal size={16} /> Mirror camera</strong>
              <small>Preview, AR effects, and captured photo</small>
            </span>
            <input
              type="checkbox"
              checked={mirrorCamera}
              onChange={(event) => onMirrorCameraChange(event.target.checked)}
            />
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

          <div className="setup-step-switch camera-effect-tabs" role="tablist" aria-label="Live camera effects">
            <button type="button" role="tab" aria-selected={cameraStep === "color"} className={clsx(cameraStep === "color" && "is-selected")} onClick={() => setCameraStep("color")}>
              <Palette size={16} /> Live Color
            </button>
            <button type="button" role="tab" aria-selected={cameraStep === "ar"} className={clsx(cameraStep === "ar" && "is-selected")} onClick={() => setCameraStep("ar")}>
              <Sparkles size={16} /> AR Effects
            </button>
          </div>

          {cameraStep === "color" ? (
            <div className="control-block">
              <div className="control-block-heading">
                <span>Live color</span>
                <strong>{cameraFilterPresets.length} looks</strong>
              </div>
              <div className="choice-grid two">
                {cameraFilterPresets.map((filter) => (
                  <StudioChoiceCard
                    key={filter.id}
                    selected={cameraFilterId === filter.id}
                    onClick={() => onCameraFilterChange(filter.id)}
                    preview={<span className={clsx("camera-look-swatch", `tone-${filter.overlay}`)} style={{ filter: filter.cssFilter }} />}
                    title={filter.name}
                    subtitle={filter.category}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="control-block">
              <div className="control-block-heading">
                <span>AR effects</span>
                <strong>{arEffects.length} effects</strong>
              </div>
              <div className="choice-grid two">
                <StudioChoiceCard
                  selected={!session.arEffectId}
                  onClick={() => onArEffectChange(null)}
                  preview={<span className="ar-preview ar-off">OFF</span>}
                  title="No effect"
                  subtitle="Face tracking off"
                />
                {arEffects.map((effect, index) => (
                  <StudioChoiceCard
                    key={effect.id}
                    selected={session.arEffectId === effect.id}
                    onClick={() => onArEffectChange(effect.id)}
                    preview={<span className={clsx("ar-preview", `ar-preview-${index % 4}`)}>
                      <Sparkles size={24} />
                    </span>}
                    title={effect.name}
                    subtitle={effect.anchors.join(" + ")}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      );
    }

    if (activeTool === "layout") {
      return (
        <div className="inspector-stack">
          <div className="setup-step-switch" role="tablist" aria-label="Booth setup steps">
            <button type="button" role="tab" aria-selected={visibleSetupStep === "layout"} className={clsx(visibleSetupStep === "layout" && "is-selected", layoutChosen && "is-complete")} onClick={() => setSetupStep("layout")}>
              <span>1</span><LayoutGrid size={16} /> Layout {layoutChosen ? <Check size={15} /> : null}
            </button>
            <button type="button" role="tab" aria-selected={visibleSetupStep === "frame"} className={clsx(visibleSetupStep === "frame" && "is-selected", frameChosen && "is-complete")} onClick={() => setSetupStep("frame")}>
              <span>2</span><Frame size={16} /> Frame {frameChosen ? <Check size={15} /> : null}
            </button>
          </div>

          <button type="button" className="button-primary full" disabled={!setupReady} onClick={() => onToolSelect("camera")}>
            <Camera size={18} /> {setupReady ? "Continue to Camera" : "Choose layout and frame"}
          </button>

          {visibleSetupStep === "layout" ? (
            <>
              {renderSearch("Search layouts", layoutSearch, setLayoutSearch)}
              <div className="setup-section-heading"><LayoutGrid size={17} /><span><strong>Choose layout</strong><small>{layout.name}</small></span></div>
              <div className="choice-grid two">
                {filteredLayouts.map((item) => {
                  const miniatureSize = calculateContainedSize(40, 50, item.width, item.height);
                  return (
                    <StudioChoiceCard
                      key={item.id}
                      selected={session.layoutId === item.id}
                      onClick={() => {
                        onLayoutChange(item.id);
                        setSetupStep("frame");
                      }}
                      preview={(
                        <span className="layout-miniature" style={{ width: miniatureSize.width, height: miniatureSize.height }}>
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
                      )}
                      title={item.name}
                      subtitle={item.group}
                    />
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className="setup-section-heading"><Frame size={17} /><span><strong>Choose frame</strong><small>{themePacks.find((theme) => theme.id === session.themeId)?.name}</small></span></div>
              <div className="choice-grid two">
                {themePacks.map((theme) => (
                  <StudioChoiceCard
                    key={theme.id}
                    selected={session.themeId === theme.id}
                    onClick={() => onFrameChange(theme.id)}
                    preview={<span className="frame-swatch" style={{ background: `linear-gradient(135deg, ${theme.accent}, ${theme.secondary})` }}>
                      <span>{theme.caption.slice(0, 2)}</span>
                    </span>}
                    title={theme.name}
                    subtitle={theme.pattern}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      );
    }

    if (activeTool === "edit") {
      return (
        <div className="inspector-stack">
          <div className="setup-step-switch" role="tablist" aria-label="Photo editing tools">
            <button type="button" role="tab" aria-selected={editStep === "filter"} className={clsx(editStep === "filter" && "is-selected")} onClick={() => setEditStep("filter")}>
              <span>1</span><Wand2 size={16} /> Filter
            </button>
            <button type="button" role="tab" aria-selected={editStep === "adjust"} className={clsx(editStep === "adjust" && "is-selected")} onClick={() => setEditStep("adjust")}>
              <span>2</span><SlidersHorizontal size={16} /> Adjust
            </button>
          </div>

          {editStep === "filter" ? (
            <>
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
            </>
          ) : (
            <>
              <div className="status-card compact">
                <Palette size={20} />
                <div>
                  <strong>{activeFilter.name}</strong>
                  <span>Active on photo {selectedSlot + 1}</span>
                </div>
              </div>
              <div className="slider-card">
                <label>
                  <span><ZoomIn size={17} /> Zoom <strong>{(selectedPhoto?.zoom ?? 1) === 1 ? "Fit" : `${(selectedPhoto?.zoom ?? 1).toFixed(2)}x`}</strong></span>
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
              <button type="button" className="button-soft full" disabled={!selectedPhoto} onClick={() => onPhotoUpdate({ zoom: 1, offsetX: 0, offsetY: 0 })}>
                <RefreshCcw size={17} /> Fit whole photo
              </button>
              {!selectedPhoto ? <p className="empty-note">Choose or capture a photo before adjusting it.</p> : null}
            </>
          )}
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
      tools={<StudioToolbar items={availableTools} activeTool={activeTool} onSelect={onToolSelect} />}
      photos={
        <>
          <div className="studio-photo-card-heading">
            <strong>Photos</strong>
            <span>{completedSlots}/{layout.slots.length}</span>
          </div>
          <div className="studio-photo-thumbnails">
            {session.slots.map((slot, index) => (
              <button
                key={`${layout.id}-${index}`}
                type="button"
                onClick={() => onSlotChange(index)}
                className={clsx("slot-thumb", selectedSlot === index && "is-selected", slot && "has-photo")}
                aria-label={`Select photo slot ${index + 1}`}
              >
                {slot ? <span className="slot-photo" style={{ backgroundImage: `url(${slot.dataUrl})` }} /> : <ImagePlus size={17} />}
                <b>{index + 1}</b>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="photo-retake-button"
            onClick={onClearSlot}
            disabled={!selectedPhoto}
            aria-label={selectedPhoto ? `Delete photo ${selectedSlot + 1} and retake` : "Select a captured photo to delete and retake"}
            title={selectedPhoto ? `Delete photo ${selectedSlot + 1} and retake` : "Select a captured photo first"}
          >
            <Trash2 size={18} />
          </button>
        </>
      }
      stage={
        <div className="stage-shell">
          <div className="stage-topbar">
            <div><span>{activeTool === "layout" ? "Creative canvas" : phase === "capture" ? "Live booth" : phase === "edit" ? "Creative canvas" : "Final preview"}</span><strong>{layout.name}</strong></div>
            <span className="stage-progress"><b>{completedSlots}</b> / {layout.slots.length}</span>
          </div>

          <div className={clsx("stage-surface", showCameraStage ? "is-camera" : "is-canvas")}>
            {showCameraStage ? (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={clsx("stage-video", mirrorCamera && "is-mirrored")}
                  style={{ filter: liveCameraFilter.cssFilter }}
                />
                <div aria-hidden="true" className={clsx("camera-filter-overlay", `camera-filter-${liveCameraFilter.overlay}`)} />
                {session.arEffectId && cameraReady ? (
                  <div className="stage-ar-layer">
                    {renderArEffect(session.arEffectId)}
                    {trackedFaceCount === 0 ? (
                      <div className={clsx("face-scan-hint", displayedArState === "fallback" && "is-error")}>
                        <span className="face-scan-reticle" />
                        <strong>{displayedArState === "fallback" ? "Face tracker unavailable" : "Scanning your face…"}</strong>
                        <small>{displayedArState === "fallback" ? "Try reloading with an internet connection." : "Keep your head inside the frame."}</small>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {!cameraReady ? (
                  <div className="camera-empty-state">
                    <span className="camera-empty-icon"><Camera size={38} /></span>
                    <div>
                      <strong>Your camera, your moment.</strong>
                      <p>Start the camera when you are ready. Photos stay on this device.</p>
                    </div>
                    <button type="button" className="button-primary" onClick={onStartCamera}><Play size={18} /> Start camera</button>
                    {cameraError ? <p className="camera-error">{cameraError}</p> : null}
                  </div>
                ) : null}
                {countdown ? <div className="countdown-layer"><span>{countdown}</span><small>Get ready!</small></div> : null}

                {session.arEffectId ? (
                  <div className="camera-badges">
                    <span><Sparkles size={14} /> {trackedFaceCount ? `${trackedFaceCount} FACE` : "SCANNING"}</span>
                  </div>
                ) : null}

                <div className="camera-actions">
                  <button type="button" className="capture-button" onClick={onCapture} disabled={!cameraReady || Boolean(countdown)} aria-label="Capture photo"><span><Camera size={24} /></span></button>
                </div>
              </>
            ) : (
              <ResponsiveBoothCanvas
                canvasRef={previewCanvasRef}
                layout={layout}
                containerClassName="canvas-stage-wrap"
                beforeCanvas={<div className="canvas-glow" />}
                selectedSlot={selectedSlot}
                slots={session.slots}
                onSlotSelect={activeTool === "edit" ? onSlotChange : undefined}
                afterCanvas={activeTool === "layout"
                  ? <span className="canvas-help">Layout and frame changes appear here instantly.</span>
                  : phase === "edit"
                    ? <span className="canvas-help">Click a photo on the canvas to edit it.</span>
                    : null}
              />
            )}
          </div>

          {!showCameraStage || cameraError ? (
            <div className={clsx("stage-toast", cameraError && "is-error")} role="status">
              <span>{cameraError ? "!" : "✓"}</span>{cameraError ?? shareStatus}
            </div>
          ) : null}
          <canvas ref={cameraCanvasRef} className="sr-only" />
          <div aria-live="polite" className="sr-only">{countdown ? `${countdown}` : shareStatus}</div>
        </div>
      }
      inspector={
        <InspectorPanel eyebrow={copy.eyebrow} title={copy.title} description={copy.description} onClose={onCloseInspector}>
          {renderInspectorContent()}
        </InspectorPanel>
      }
    />
  );
}
