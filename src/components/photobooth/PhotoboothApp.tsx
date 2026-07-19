"use client";

import {
  Camera,
  Check,
  Download,
  Eraser,
  FlipHorizontal,
  ImagePlus,
  Link2,
  Loader2,
  Pause,
  Play,
  Redo2,
  RefreshCcw,
  Share2,
  Sparkles,
  Timer,
  Trash2,
  Type,
  Undo2,
  Upload,
  Wand2,
  ZoomIn,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import {
  cameraFilterPresets,
  drawCameraFilterOverlay,
  getCameraFilterById,
} from "@/lib/photobooth/camera-filters";
import {
  arEffects,
  defaultSession,
  filterPresets,
  getFilterById,
  getLayoutById,
  layoutTemplates,
  outputSizes,
  stickerAssets,
  themePacks,
} from "@/lib/photobooth/registries";
import {
  estimateLayerHit,
  exportBoothBlob,
  getFilterCategories,
  renderBoothToCanvas,
} from "@/lib/photobooth/canvas";
import { clearDraftSession, loadDraftSession, saveDraftSession } from "@/lib/photobooth/draft-store";
import { detectPixiRenderer } from "@/lib/photobooth/pixi-renderer";
import type { BoothSession, OutputFormat, SlotPhoto } from "@/lib/photobooth/types";

type Phase = "capture" | "edit" | "export";
type FacingMode = "user" | "environment";
type DragTarget = { type: "sticker" | "text"; id: string } | null;
type ArWorkerState = "idle" | "loading" | "ready" | "fallback";

const timers = [0, 3, 5, 10];
const stickerCategories = ["Love", "Cute", "Party", "Film", "Y2K", "Minimal"] as const;
const textColors = ["#FF5FA2", "#9B7EDE", "#35283D", "#72C7F5", "#FFD166", "#77DDB5"];
const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: string | HTMLElement,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          "expired-callback": () => void;
        },
      ) => string;
      reset: (id?: string) => void;
    };
  }
}

const cloneSession = (session: BoothSession): BoothSession => ({
  ...session,
  slots: session.slots.map((slot) => (slot ? { ...slot } : null)),
  stickers: session.stickers.map((layer) => ({ ...layer })),
  texts: session.texts.map((layer) => ({ ...layer })),
});

const withLayoutSlots = (session: BoothSession, layoutId = session.layoutId): BoothSession => {
  const layout = getLayoutById(layoutId);
  const slots = Array.from({ length: layout.slots.length }, (_, index) => session.slots[index] ?? null);
  return { ...session, layoutId, slots, updatedAt: Date.now() };
};

const createPhoto = (dataUrl: string, filterId?: string): SlotPhoto => ({
  id: crypto.randomUUID(),
  dataUrl,
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  filterId,
});

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

const drawHeart = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
) => {
  context.save();
  context.translate(x, y);
  context.rotate(-Math.PI / 4);
  context.fillStyle = color;
  context.beginPath();
  context.fillRect(-size * 0.5, -size * 0.1, size, size);
  context.arc(0, -size * 0.1, size * 0.5, Math.PI, 0);
  context.arc(size * 0.5, size * 0.4, size * 0.5, -Math.PI / 2, Math.PI / 2);
  context.fill();
  context.restore();
};

const drawBird = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  tilt: number,
) => {
  context.save();
  context.translate(x, y);
  context.rotate(tilt);
  context.fillStyle = color;
  context.strokeStyle = "#35283D";
  context.lineWidth = Math.max(2, size * 0.06);
  context.beginPath();
  context.ellipse(0, 0, size * 0.42, size * 0.24, 0, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.beginPath();
  context.ellipse(size * 0.34, -size * 0.1, size * 0.18, size * 0.16, 0, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.beginPath();
  context.moveTo(-size * 0.12, -size * 0.08);
  context.quadraticCurveTo(-size * 0.58, -size * 0.5, -size * 0.82, -size * 0.02);
  context.quadraticCurveTo(-size * 0.38, -size * 0.1, -size * 0.1, size * 0.12);
  context.fill();
  context.stroke();
  context.fillStyle = "#FFD166";
  context.beginPath();
  context.moveTo(size * 0.5, -size * 0.1);
  context.lineTo(size * 0.76, 0);
  context.lineTo(size * 0.5, size * 0.1);
  context.closePath();
  context.fill();
  context.stroke();
  context.restore();
};

const captureFrameWithAr = (
  video: HTMLVideoElement,
  facingMode: FacingMode,
  arEffectId: string | null,
  cameraFilterId: string,
) => {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }

  const cameraFilter = getCameraFilterById(cameraFilterId);
  context.save();
  context.filter = cameraFilter.canvasFilter;
  if (facingMode === "user") {
    context.translate(canvas.width, 0);
    context.scale(-1, 1);
  }
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  context.filter = "none";
  context.restore();
  drawCameraFilterOverlay(context, canvas.width, canvas.height, cameraFilter);

  if (arEffectId) {
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.39;
    const faceWidth = canvas.width * 0.3;
    context.save();
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineWidth = Math.max(3, canvas.width * 0.006);
    context.strokeStyle = "#35283D";
    context.fillStyle = "#FF5FA2";

    if (arEffectId === "heart-crown" || arEffectId === "love-halo") {
      context.font = `800 ${Math.round(faceWidth * 0.16)}px Fredoka, Arial`;
      ["LOVE", "XOXO", "LOVE"].forEach((label, index) => {
        context.fillStyle = index === 1 ? "#FFD166" : "#FF5FA2";
        context.fillText(label, cx + (index - 1) * faceWidth * 0.34, cy - faceWidth * 0.42);
      });
      drawHeart(context, cx - faceWidth * 0.5, cy - faceWidth * 0.28, faceWidth * 0.13, "#FF5FA2");
      drawHeart(context, cx + faceWidth * 0.5, cy - faceWidth * 0.28, faceWidth * 0.13, "#FF5FA2");
      if (arEffectId === "love-halo") {
        drawHeart(context, cx, cy - faceWidth * 0.58, faceWidth * 0.16, "#FF7BAC");
        drawHeart(context, cx - faceWidth * 0.25, cy - faceWidth * 0.62, faceWidth * 0.1, "#FFD166");
        drawHeart(context, cx + faceWidth * 0.25, cy - faceWidth * 0.62, faceWidth * 0.1, "#FFD166");
      }
    }

    if (arEffectId === "flutter-birds") {
      drawBird(context, cx - faceWidth * 0.42, cy - faceWidth * 0.48, faceWidth * 0.24, "#72C7F5", -0.18);
      drawBird(context, cx, cy - faceWidth * 0.66, faceWidth * 0.2, "#FFD166", 0.08);
      drawBird(context, cx + faceWidth * 0.42, cy - faceWidth * 0.46, faceWidth * 0.23, "#FF5FA2", 0.16);
    }

    if (arEffectId === "blush-hearts") {
      context.font = `800 ${Math.round(faceWidth * 0.12)}px Fredoka, Arial`;
      context.fillStyle = "#FF7BAC";
      context.fillText("LOVE", cx - faceWidth * 0.32, cy + faceWidth * 0.24);
      context.fillText("LOVE", cx + faceWidth * 0.32, cy + faceWidth * 0.24);
    }

    if (arEffectId === "cat-ears" || arEffectId === "bunny-ears" || arEffectId === "teddy-ears") {
      const tall = arEffectId === "bunny-ears";
      context.fillStyle = arEffectId === "teddy-ears" ? "#B98262" : "#FFF8F4";
      [-1, 1].forEach((side) => {
        context.beginPath();
        context.ellipse(
          cx + side * faceWidth * 0.33,
          cy - faceWidth * 0.46,
          faceWidth * 0.12,
          tall ? faceWidth * 0.36 : faceWidth * 0.2,
          side * 0.18,
          0,
          Math.PI * 2,
        );
        context.fill();
        context.stroke();
      });
    }

    if (arEffectId === "heart-glasses") {
      context.strokeStyle = "#FF5FA2";
      context.lineWidth = Math.max(5, canvas.width * 0.01);
      [-1, 1].forEach((side) => {
        context.beginPath();
        context.roundRect(cx + side * faceWidth * 0.18 - faceWidth * 0.15, cy - faceWidth * 0.03, faceWidth * 0.3, faceWidth * 0.18, faceWidth * 0.06);
        context.stroke();
      });
      context.beginPath();
      context.moveTo(cx - faceWidth * 0.03, cy + faceWidth * 0.05);
      context.lineTo(cx + faceWidth * 0.03, cy + faceWidth * 0.05);
      context.stroke();
    }

    context.restore();
  }

  return canvas.toDataURL("image/jpeg", 0.92);
};

const renderLiveArEffect = (effectId: string | null) => {
  if (!effectId) {
    return null;
  }

  if (effectId === "heart-crown" || effectId === "love-halo") {
    return (
      <div className={clsx("live-ar live-ar-love", effectId === "love-halo" && "live-ar-love-halo")}>
        <span className="live-love-tag tag-left">LOVE</span>
        <span className="live-love-tag tag-center">XOXO</span>
        <span className="live-love-tag tag-right">LOVE</span>
        <span className="live-heart heart-left" />
        <span className="live-heart heart-top" />
        <span className="live-heart heart-right" />
      </div>
    );
  }

  if (effectId === "flutter-birds") {
    return (
      <div className="live-ar live-ar-birds">
        <span className="live-bird bird-left">
          <span />
        </span>
        <span className="live-bird bird-center">
          <span />
        </span>
        <span className="live-bird bird-right">
          <span />
        </span>
      </div>
    );
  }

  if (effectId === "blush-hearts") {
    return (
      <div className="live-ar live-ar-blush">
        <span className="live-heart blush-left" />
        <span className="live-heart blush-right" />
      </div>
    );
  }

  if (effectId === "cat-ears" || effectId === "bunny-ears" || effectId === "teddy-ears") {
    return (
      <div className={clsx("live-ar live-ar-ears", `live-ar-${effectId}`)}>
        <span className="live-ear ear-left" />
        <span className="live-ear ear-right" />
      </div>
    );
  }

  if (effectId === "heart-glasses") {
    return (
      <div className="live-ar live-ar-glasses">
        <span className="glass glass-left" />
        <span className="glass glass-right" />
      </div>
    );
  }

  return null;
};

export default function PhotoboothApp() {
  const [phase, setPhase] = useState<Phase>("capture");
  const [session, setSession] = useState<BoothSession>(() => defaultSession());
  const [past, setPast] = useState<BoothSession[]>([]);
  const [future, setFuture] = useState<BoothSession[]>([]);
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [selectedFilterCategory, setSelectedFilterCategory] = useState(filterPresets[0].category);
  const [selectedStickerCategory, setSelectedStickerCategory] = useState<(typeof stickerCategories)[number]>("Love");
  const [selectedLayer, setSelectedLayer] = useState<DragTarget>(null);
  const [textValue, setTextValue] = useState("JepretYuk!");
  const [timerSeconds, setTimerSeconds] = useState(3);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [facingMode, setFacingMode] = useState<FacingMode>("user");
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState("");
  const [cameraFilterId, setCameraFilterId] = useState("beauty-glow");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const [draftStatus, setDraftStatus] = useState("Draft saved locally for 24 hours.");
  const [rendererStatus, setRendererStatus] = useState("Checking renderer");
  const [arWorkerState, setArWorkerState] = useState<ArWorkerState>("idle");
  const [exportSizeId, setExportSizeId] = useState("portrait-4x6");
  const [exportFormat, setExportFormat] = useState<OutputFormat>("image/png");
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [shareStatus, setShareStatus] = useState("Local file sharing is available after export.");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileWidgetId, setTurnstileWidgetId] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const dragRef = useRef<DragTarget>(null);
  const arWorkerRef = useRef<Worker | null>(null);

  const layout = useMemo(() => getLayoutById(session.layoutId), [session.layoutId]);
  const selectedPhoto = session.slots[selectedSlot];
  const selectedOutputSize = outputSizes.find((size) => size.id === exportSizeId) ?? outputSizes[1];
  const completedSlots = session.slots.filter(Boolean).length;
  const displayedArState = session.arEffectId ? (arWorkerState === "idle" ? "loading" : arWorkerState) : "idle";
  const filterCategories = useMemo(() => getFilterCategories(), []);
  const activeFilterId = session.usePerSlotFilters && selectedPhoto?.filterId ? selectedPhoto.filterId : session.globalFilterId;
  const activeFilter = getFilterById(activeFilterId);
  const liveCameraFilter = getCameraFilterById(cameraFilterId);
  const filteredStickers = stickerAssets.filter((sticker) => sticker.category === selectedStickerCategory);

  const commitSession = useCallback((updater: (current: BoothSession) => BoothSession) => {
    setSession((current) => {
      const previous = cloneSession(current);
      const next = updater(previous);
      setPast((items) => [...items.slice(-24), cloneSession(current)]);
      setFuture([]);
      return { ...next, updatedAt: Date.now() };
    });
  }, []);

  const undo = () => {
    setPast((items) => {
      const previous = items.at(-1);
      if (!previous) {
        return items;
      }

      setFuture((futureItems) => [cloneSession(session), ...futureItems.slice(0, 24)]);
      setSession(previous);
      return items.slice(0, -1);
    });
  };

  const redo = () => {
    setFuture((items) => {
      const next = items[0];
      if (!next) {
        return items;
      }

      setPast((pastItems) => [...pastItems.slice(-24), cloneSession(session)]);
      setSession(next);
      return items.slice(1);
    });
  };

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraReady(false);
  }, []);

  const refreshCameraDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) {
      return;
    }

    const devices = await navigator.mediaDevices.enumerateDevices();
    setCameraDevices(devices.filter((device) => device.kind === "videoinput"));
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    stopCamera();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera is not available in this browser.");
      return;
    }

    try {
      const videoConstraint: MediaTrackConstraints = selectedCameraId
        ? {
            deviceId: { exact: selectedCameraId },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          }
        : {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          };
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: videoConstraint,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      await refreshCameraDevices();
      setCameraReady(true);
      setPhase("capture");
    } catch {
      setCameraError("Camera permission was denied or no camera was found.");
    }
  }, [facingMode, refreshCameraDevices, selectedCameraId, stopCamera]);

  const switchCamera = async () => {
    if (cameraDevices.length > 1) {
      const currentIndex = cameraDevices.findIndex((device) => device.deviceId === selectedCameraId);
      const next = cameraDevices[(currentIndex + 1 + cameraDevices.length) % cameraDevices.length];
      setSelectedCameraId(next.deviceId);
      return;
    }

    setSelectedCameraId("");
    setFacingMode((mode) => (mode === "user" ? "environment" : "user"));
  };

  useEffect(() => {
    if (streamRef.current) {
      void startCamera();
    }
  }, [facingMode, selectedCameraId, startCamera]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  useEffect(() => {
    let mounted = true;
    void loadDraftSession().then((draft) => {
      if (!mounted) {
        return;
      }

      if (draft) {
        const normalized = withLayoutSlots(draft);
        setSession(normalized);
        setSelectedSlot((slot) => Math.min(slot, normalized.slots.length - 1));
        setDraftStatus("Draft restored from this browser.");
      }
      setDraftReady(true);
    });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!draftReady) {
      return;
    }

    const handle = window.setTimeout(() => {
      saveDraftSession(session)
        .then(() => setDraftStatus("Draft saved locally for 24 hours."))
        .catch(() => setDraftStatus("Draft could not be saved in this browser."));
    }, 650);

    return () => window.clearTimeout(handle);
  }, [draftReady, session]);

  useEffect(() => {
    let active = true;
    void detectPixiRenderer().then((result) => {
      if (active) {
        setRendererStatus(result.supported ? `PixiJS ${result.renderer}` : "Canvas fallback");
      }
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!session.arEffectId) {
      arWorkerRef.current?.terminate();
      arWorkerRef.current = null;
      return;
    }

    const worker = new Worker(new URL("../../lib/photobooth/face-worker.ts", import.meta.url), { type: "module" });
    arWorkerRef.current = worker;
    worker.onmessage = (event: MessageEvent<{ type: "ready" | "fallback" }>) => {
      setArWorkerState(event.data.type === "ready" ? "ready" : "fallback");
    };
    worker.onerror = () => setArWorkerState("fallback");
    worker.postMessage({ type: "load" });

    return () => {
      worker.terminate();
      if (arWorkerRef.current === worker) {
        arWorkerRef.current = null;
      }
    };
  }, [session.arEffectId]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) {
      return;
    }

    let cancelled = false;
    void renderBoothToCanvas(canvas, session, { selectedSlot }).catch(() => {
      if (!cancelled) {
        setShareStatus("Preview could not render one of the images.");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [session, selectedSlot]);

  useEffect(() => {
    if (!turnstileSiteKey || turnstileWidgetId) {
      return;
    }

    const renderTurnstile = () => {
      if (!window.turnstile || turnstileWidgetId) {
        return;
      }

      const container = document.getElementById("turnstile-widget");
      if (!container) {
        return;
      }

      const id = window.turnstile.render(container, {
        sitekey: turnstileSiteKey,
        callback: setTurnstileToken,
        "expired-callback": () => setTurnstileToken(null),
      });
      setTurnstileWidgetId(id);
    };

    if (window.turnstile) {
      renderTurnstile();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = renderTurnstile;
    document.head.appendChild(script);
  }, [turnstileWidgetId]);

  const runCountdown = useCallback(async () => {
    if (timerSeconds === 0) {
      return true;
    }

    for (let value = timerSeconds; value > 0; value -= 1) {
      setCountdown(value);
      await new Promise<void>((resolve) => {
        const wait = () => {
          if (document.hidden) {
            window.setTimeout(wait, 200);
            return;
          }
          window.setTimeout(resolve, 1000);
        };
        wait();
      });
    }

    setCountdown(null);
    return true;
  }, [timerSeconds]);

  const capturePhoto = async () => {
    const video = videoRef.current;
    if (!video || !cameraReady || !video.videoWidth) {
      setCameraError("Start the camera before capture.");
      return;
    }

    await runCountdown();
    const dataUrl = captureFrameWithAr(video, facingMode, session.arEffectId, cameraFilterId);
    if (!dataUrl) {
      setCameraError("Capture failed.");
      return;
    }

    commitSession((current) => {
      const slots = [...current.slots];
      slots[selectedSlot] = createPhoto(dataUrl, current.globalFilterId);
      return { ...current, slots };
    });
    setSelectedSlot((slot) => Math.min(slot + 1, layout.slots.length - 1));
    setPhase(completedSlots + 1 >= layout.slots.length ? "edit" : "capture");
  };

  const handleUpload = async (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) {
      setCameraError("Choose a PNG or JPEG image.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      commitSession((current) => {
        const slots = [...current.slots];
        slots[selectedSlot] = createPhoto(String(reader.result), current.globalFilterId);
        return { ...current, slots };
      });
      setPhase("edit");
    };
    reader.readAsDataURL(file);
  };

  const updateSelectedPhoto = (partial: Partial<SlotPhoto>) => {
    commitSession((current) => {
      const slots = [...current.slots];
      const photo = slots[selectedSlot];
      if (!photo) {
        return current;
      }
      slots[selectedSlot] = { ...photo, ...partial };
      return { ...current, slots };
    });
  };

  const applyFilterPreset = (presetId: string) => {
    commitSession((current) => {
      if (!current.usePerSlotFilters) {
        return { ...current, globalFilterId: presetId };
      }

      const slots = [...current.slots];
      const photo = slots[selectedSlot];
      if (!photo) {
        return { ...current, globalFilterId: presetId };
      }

      slots[selectedSlot] = { ...photo, filterId: presetId };
      return { ...current, globalFilterId: presetId, slots };
    });
  };

  const setLayout = (layoutId: string) => {
    commitSession((current) => withLayoutSlots(current, layoutId));
    setSelectedSlot(0);
  };

  const addSticker = (stickerId: string) => {
    const id = crypto.randomUUID();
    commitSession((current) => ({
      ...current,
      stickers: [
        ...current.stickers,
        { id, stickerId, x: 0.5, y: 0.5, size: 0.12, rotation: 0 },
      ],
    }));
    setSelectedLayer({ type: "sticker", id });
  };

  const addText = () => {
    const value = textValue.trim();
    if (!value) {
      return;
    }

    const id = crypto.randomUUID();
    commitSession((current) => ({
      ...current,
      texts: [
        ...current.texts,
        { id, text: value.slice(0, 32), x: 0.5, y: 0.16, size: 0.052, color: "#FF5FA2", rotation: 0 },
      ],
    }));
    setSelectedLayer({ type: "text", id });
  };

  const removeSelectedLayer = () => {
    if (!selectedLayer) {
      return;
    }

    commitSession((current) => ({
      ...current,
      stickers: selectedLayer.type === "sticker" ? current.stickers.filter((item) => item.id !== selectedLayer.id) : current.stickers,
      texts: selectedLayer.type === "text" ? current.texts.filter((item) => item.id !== selectedLayer.id) : current.texts,
    }));
    setSelectedLayer(null);
  };

  const clearSlot = () => {
    commitSession((current) => {
      const slots = [...current.slots];
      slots[selectedSlot] = null;
      return { ...current, slots };
    });
    setPhase("capture");
  };

  const resetAll = async () => {
    stopCamera();
    await clearDraftSession();
    const next = defaultSession();
    setSession(next);
    setPast([]);
    setFuture([]);
    setSelectedSlot(0);
    setSelectedLayer(null);
    setExportUrl(null);
    setPhase("capture");
  };

  const prepareExport = async () => {
    setExportBusy(true);
    setShareStatus("Preparing export.");
    try {
      const blob = await exportBoothBlob(session, selectedOutputSize, exportFormat);
      if (exportUrl) {
        URL.revokeObjectURL(exportUrl);
      }
      const url = URL.createObjectURL(blob);
      setExportUrl(url);
      setShareStatus("Export is ready.");
      setPhase("export");
      return blob;
    } catch {
      setShareStatus("Export failed.");
      return null;
    } finally {
      setExportBusy(false);
    }
  };

  const downloadExport = async () => {
    const blob = await prepareExport();
    if (blob) {
      downloadBlob(blob, `jepretyuk-${Date.now()}.${exportFormat === "image/png" ? "png" : "jpg"}`);
    }
  };

  const shareLocalFile = async () => {
    const blob = await prepareExport();
    if (!blob) {
      return;
    }

    const file = new File([blob], `jepretyuk-${Date.now()}.${exportFormat === "image/png" ? "png" : "jpg"}`, {
      type: exportFormat,
    });

    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "JepretYuk! photo" });
      setShareStatus("Shared through this device.");
      return;
    }

    downloadBlob(blob, file.name);
    setShareStatus("File sharing is not supported here, so the image was downloaded.");
  };

  const createHostedLink = async () => {
    if (!turnstileSiteKey) {
      setShareStatus("Public links are disabled in local mode.");
      return;
    }

    const blob = await prepareExport();
    if (!blob) {
      return;
    }

    const formData = new FormData();
    formData.set("image", blob, `jepretyuk.${exportFormat === "image/png" ? "png" : "jpg"}`);
    formData.set("width", String(selectedOutputSize.width));
    formData.set("height", String(selectedOutputSize.height));
    formData.set("turnstileToken", turnstileToken ?? "");

    const response = await fetch("/api/shares", { method: "POST", body: formData });
    const body = (await response.json()) as { shareUrl?: string; error?: { message: string } };

    if (!response.ok || !body.shareUrl) {
      setShareStatus(body.error?.message ?? "Public link could not be created.");
      window.turnstile?.reset(turnstileWidgetId ?? undefined);
      setTurnstileToken(null);
      return;
    }

    await navigator.clipboard?.writeText(body.shareUrl);
    setShareStatus("Public link copied to clipboard.");
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const hit = estimateLayerHit(session, x, y);
    dragRef.current = hit;
    setSelectedLayer(hit);
    if (hit) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const target = dragRef.current;
    if (!target) {
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const x = clamp((event.clientX - rect.left) / rect.width, 0.03, 0.97);
    const y = clamp((event.clientY - rect.top) / rect.height, 0.03, 0.97);

    setSession((current) => ({
      ...current,
      stickers: target.type === "sticker" ? current.stickers.map((layer) => (layer.id === target.id ? { ...layer, x, y } : layer)) : current.stickers,
      texts: target.type === "text" ? current.texts.map((layer) => (layer.id === target.id ? { ...layer, x, y } : layer)) : current.texts,
      updatedAt: Date.now(),
    }));
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer capture may already be released by the browser.
    }
  };

  return (
    <main className="min-h-screen bg-[#FFF8F4] text-[#35283D]">
      <div aria-live="polite" className="sr-only">
        {countdown ? `${countdown}` : shareStatus}
      </div>

      <header className="border-b border-[#F2DCE7] bg-white/82 backdrop-blur">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div>
            <h1 className="font-heading text-3xl font-extrabold leading-none text-[#FF5FA2] sm:text-4xl">JepretYuk!</h1>
            <p className="text-sm font-semibold text-[#6B5B73]">Pastel photobooth studio</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#6B5B73]">
            <span className="rounded-[8px] border border-[#F2DCE7] bg-[#FFF8F4] px-3 py-2">{rendererStatus}</span>
            <span className="rounded-[8px] border border-[#F2DCE7] bg-[#FFF8F4] px-3 py-2">{draftStatus}</span>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1480px] gap-4 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_420px] sm:px-6">
        <section className="grid gap-4">
          <div className="overflow-hidden rounded-[8px] border border-[#F2DCE7] bg-white shadow-[0_16px_50px_rgba(53,40,61,0.10)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F2DCE7] px-3 py-3">
              <div className="flex gap-2">
                {(["capture", "edit", "export"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setPhase(item)}
                    className={clsx(
                      "h-11 rounded-[8px] px-4 text-sm font-extrabold capitalize transition",
                      phase === item ? "bg-[#35283D] text-white" : "bg-[#FFF8F4] text-[#6B5B73] hover:bg-[#FCE8F1]",
                    )}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={undo}
                  disabled={!past.length}
                  className="grid h-11 w-11 place-items-center rounded-[8px] bg-[#FFF8F4] text-[#35283D] transition hover:bg-[#FCE8F1] disabled:opacity-35"
                  aria-label="Undo"
                  title="Undo"
                >
                  <Undo2 size={18} />
                </button>
                <button
                  type="button"
                  onClick={redo}
                  disabled={!future.length}
                  className="grid h-11 w-11 place-items-center rounded-[8px] bg-[#FFF8F4] text-[#35283D] transition hover:bg-[#FCE8F1] disabled:opacity-35"
                  aria-label="Redo"
                  title="Redo"
                >
                  <Redo2 size={18} />
                </button>
                <button
                  type="button"
                  onClick={resetAll}
                  className="grid h-11 w-11 place-items-center rounded-[8px] bg-[#FFF8F4] text-[#35283D] transition hover:bg-[#FCE8F1]"
                  aria-label="Reset"
                  title="Reset"
                >
                  <RefreshCcw size={18} />
                </button>
              </div>
            </div>

            <div className="grid gap-4 p-3 xl:grid-cols-[minmax(280px,0.9fr)_minmax(320px,1.1fr)]">
              <div className="grid gap-3">
                <div className="relative aspect-video overflow-hidden rounded-[8px] bg-[#35283D]">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className={clsx("h-full w-full object-cover", facingMode === "user" && "-scale-x-100")}
                    style={{ filter: liveCameraFilter.cssFilter }}
                  />
                  <div
                    aria-hidden="true"
                    className={clsx("camera-filter-overlay", `camera-filter-${liveCameraFilter.overlay}`)}
                  />
                  {!cameraReady && (
                    <div className="absolute inset-0 grid place-items-center bg-[#35283D] px-5 text-center text-white">
                      <div className="grid gap-4">
                        <Camera className="mx-auto" size={46} />
                        <button
                          type="button"
                          onClick={startCamera}
                          className="mx-auto inline-flex h-12 items-center gap-2 rounded-[8px] bg-[#FF5FA2] px-5 text-sm font-extrabold text-white"
                        >
                          <Play size={18} />
                          Start Camera
                        </button>
                        {cameraError && <p className="max-w-sm text-sm font-semibold text-[#FFD166]">{cameraError}</p>}
                      </div>
                    </div>
                  )}
                  {countdown && (
                    <div className="absolute inset-0 grid place-items-center bg-[#35283D]/45">
                      <span className="font-heading text-8xl font-extrabold text-white">{countdown}</span>
                    </div>
                  )}
                  {session.arEffectId && cameraReady && (
                    <div className="pointer-events-none absolute inset-0">{renderLiveArEffect(session.arEffectId)}</div>
                  )}
                </div>

                <canvas ref={cameraCanvasRef} className="hidden" />

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <button
                    type="button"
                    onClick={capturePhoto}
                    disabled={!cameraReady || Boolean(countdown)}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-[8px] bg-[#FF5FA2] px-3 text-sm font-extrabold text-white disabled:opacity-45"
                  >
                    {countdown ? <Pause size={18} /> : <Camera size={18} />}
                    Capture
                  </button>
                  <button
                    type="button"
                    onClick={switchCamera}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-[8px] bg-[#9B7EDE] px-3 text-sm font-extrabold text-white"
                  >
                    <FlipHorizontal size={18} />
                    Switch
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-[8px] bg-[#72C7F5] px-3 text-sm font-extrabold text-[#35283D]"
                  >
                    <Upload size={18} />
                    Upload
                  </button>
                  <button
                    type="button"
                    onClick={clearSlot}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-[8px] bg-[#FFD166] px-3 text-sm font-extrabold text-[#35283D]"
                  >
                    <Trash2 size={18} />
                    Retake
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg"
                    className="hidden"
                    onChange={(event) => void handleUpload(event.target.files?.[0])}
                  />
                </div>

                <div className="grid gap-3 rounded-[8px] border border-[#F2DCE7] bg-[#FFF8F4] p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-heading text-xl font-extrabold">Camera Filters</h2>
                      <p className="text-xs font-bold text-[#6B5B73]">Live: {liveCameraFilter.name}</p>
                    </div>
                    <span className="rounded-[8px] bg-white px-3 py-2 text-xs font-extrabold text-[#FF5FA2]">
                      {cameraFilterPresets.length} live
                    </span>
                  </div>

                  <select
                    value={selectedCameraId}
                    onChange={(event) => setSelectedCameraId(event.target.value)}
                    className="h-12 rounded-[8px] border border-[#F2DCE7] bg-white px-3 text-sm font-bold outline-none focus:border-[#FF5FA2]"
                    aria-label="Camera device"
                  >
                    <option value="">Default / MacBook camera</option>
                    {cameraDevices.map((device, index) => (
                      <option key={device.deviceId || index} value={device.deviceId}>
                        {device.label || `Camera ${index + 1}`}
                      </option>
                    ))}
                  </select>

                  <div className="grid max-h-56 grid-cols-2 gap-2 overflow-auto pr-1">
                    {cameraFilterPresets.map((filter) => (
                      <button
                        key={filter.id}
                        type="button"
                        onClick={() => setCameraFilterId(filter.id)}
                        className={clsx(
                          "min-h-16 rounded-[8px] border p-2 text-left transition",
                          cameraFilterId === filter.id
                            ? "border-[#FF5FA2] bg-white text-[#FF5FA2]"
                            : "border-white bg-white/70 text-[#35283D] hover:bg-white",
                        )}
                      >
                        <span className="block text-sm font-extrabold">{filter.name}</span>
                        <span className="block text-xs font-bold text-[#6B5B73]">{filter.category}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {timers.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setTimerSeconds(value)}
                      className={clsx(
                        "inline-flex h-11 items-center justify-center gap-1 rounded-[8px] text-sm font-extrabold",
                        timerSeconds === value ? "bg-[#35283D] text-white" : "bg-[#FFF8F4] text-[#6B5B73]",
                      )}
                    >
                      <Timer size={15} />
                      {value}s
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {session.slots.map((slot, index) => (
                    <button
                      key={`${layout.id}-${index}`}
                      type="button"
                      onClick={() => setSelectedSlot(index)}
                      className={clsx(
                        "h-16 rounded-[8px] border text-sm font-extrabold transition",
                        selectedSlot === index ? "border-[#FF5FA2] bg-[#FCE8F1] text-[#FF5FA2]" : "border-[#F2DCE7] bg-[#FFF8F4] text-[#6B5B73]",
                      )}
                    >
                      {slot ? <Check className="mx-auto mb-1" size={16} /> : <ImagePlus className="mx-auto mb-1" size={16} />}
                      {index + 1}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid content-start gap-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-extrabold uppercase text-[#9B7EDE]">Canvas</p>
                    <h2 className="font-heading text-2xl font-extrabold">{layout.name}</h2>
                  </div>
                  <span className="rounded-[8px] bg-[#FCE8F1] px-3 py-2 text-sm font-extrabold text-[#FF5FA2]">
                    {completedSlots}/{layout.slots.length}
                  </span>
                </div>

                <div className="grid place-items-center rounded-[8px] bg-[#FFF8F4] p-3">
                  <canvas
                    ref={previewCanvasRef}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    className="max-h-[74vh] w-auto max-w-full touch-none rounded-[8px] shadow-[0_14px_44px_rgba(53,40,61,0.18)]"
                    style={{ aspectRatio: `${layout.width} / ${layout.height}` }}
                    aria-label="Photobooth preview"
                  />
                </div>
              </div>
            </div>
          </div>

          <section className="grid gap-3 rounded-[8px] border border-[#F2DCE7] bg-white p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading text-2xl font-extrabold">Export</h2>
              <span className="text-sm font-semibold text-[#6B5B73]">{shareStatus}</span>
            </div>
            <div className="grid gap-3 md:grid-cols-[1fr_180px_170px]">
              <select
                value={exportSizeId}
                onChange={(event) => setExportSizeId(event.target.value)}
                className="h-12 rounded-[8px] border border-[#F2DCE7] bg-[#FFF8F4] px-3 text-sm font-bold outline-none focus:border-[#FF5FA2]"
                aria-label="Export size"
              >
                {outputSizes.map((size) => (
                  <option key={size.id} value={size.id}>
                    {size.label}
                  </option>
                ))}
              </select>
              <select
                value={exportFormat}
                onChange={(event) => setExportFormat(event.target.value as OutputFormat)}
                className="h-12 rounded-[8px] border border-[#F2DCE7] bg-[#FFF8F4] px-3 text-sm font-bold outline-none focus:border-[#FF5FA2]"
                aria-label="Export format"
              >
                <option value="image/png">PNG</option>
                <option value="image/jpeg">JPEG 0.92</option>
              </select>
              <button
                type="button"
                onClick={prepareExport}
                disabled={exportBusy}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-[8px] bg-[#35283D] px-4 text-sm font-extrabold text-white disabled:opacity-45"
              >
                {exportBusy ? <Loader2 className="animate-spin" size={18} /> : <Wand2 size={18} />}
                Render
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={downloadExport}
                disabled={exportBusy}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-[8px] bg-[#FF5FA2] px-4 text-sm font-extrabold text-white disabled:opacity-45"
              >
                <Download size={18} />
                Download
              </button>
              <button
                type="button"
                onClick={shareLocalFile}
                disabled={exportBusy}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-[8px] bg-[#77DDB5] px-4 text-sm font-extrabold text-[#35283D] disabled:opacity-45"
              >
                <Share2 size={18} />
                Share File
              </button>
              <button
                type="button"
                onClick={createHostedLink}
                disabled={exportBusy}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-[8px] bg-[#9B7EDE] px-4 text-sm font-extrabold text-white disabled:opacity-45"
              >
                <Link2 size={18} />
                Public Link
              </button>
            </div>
            {turnstileSiteKey && <div id="turnstile-widget" className="min-h-[65px]" />}
            {exportUrl && (
              <a
                href={exportUrl}
                download={`jepretyuk.${exportFormat === "image/png" ? "png" : "jpg"}`}
                className="text-sm font-extrabold text-[#FF5FA2] underline"
              >
                Open latest export
              </a>
            )}
          </section>
        </section>

        <aside className="grid content-start gap-4">
          <section className="rounded-[8px] border border-[#F2DCE7] bg-white p-3">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-heading text-xl font-extrabold">Layouts</h2>
              <span className="text-xs font-bold text-[#6B5B73]">{layoutTemplates.length} total</span>
            </div>
            <div className="grid max-h-80 gap-2 overflow-auto pr-1">
              {layoutTemplates.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLayout(item.id)}
                  className={clsx(
                    "grid min-h-16 grid-cols-[54px_1fr] items-center gap-3 rounded-[8px] border p-2 text-left transition",
                    session.layoutId === item.id ? "border-[#FF5FA2] bg-[#FCE8F1]" : "border-[#F2DCE7] bg-[#FFF8F4] hover:bg-[#FCE8F1]",
                  )}
                >
                  <span className="relative block h-12 rounded-[6px] bg-white">
                    {item.slots.map((slot, index) => (
                      <span
                        key={index}
                        className="absolute rounded-[3px] bg-[#FF5FA2]/60"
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
                    <span className="block text-sm font-extrabold">{item.name}</span>
                    <span className="block text-xs font-bold text-[#6B5B73]">{item.group}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-[8px] border border-[#F2DCE7] bg-white p-3">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-heading text-xl font-extrabold">Photo Filters</h2>
              <span className="text-xs font-bold text-[#6B5B73]">{filterPresets.length} total</span>
            </div>
            <label className="mb-3 flex items-center gap-2 text-sm font-bold text-[#6B5B73]">
              <input
                type="checkbox"
                checked={session.usePerSlotFilters}
                onChange={(event) => commitSession((current) => ({ ...current, usePerSlotFilters: event.target.checked }))}
                className="h-5 w-5 accent-[#FF5FA2]"
              />
              Per-slot filter
            </label>
            <div className="mb-3 grid grid-cols-2 gap-2">
              {filterCategories.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedFilterCategory(category)}
                  className={clsx(
                    "min-h-11 rounded-[8px] px-2 text-xs font-extrabold",
                    selectedFilterCategory === category ? "bg-[#35283D] text-white" : "bg-[#FFF8F4] text-[#6B5B73]",
                  )}
                >
                  {category}
                </button>
              ))}
            </div>
            <div className="grid max-h-72 grid-cols-2 gap-2 overflow-auto pr-1">
              {filterPresets
                .filter((preset) => preset.category === selectedFilterCategory)
                .map((preset) => {
                  const active = session.usePerSlotFilters && selectedPhoto ? selectedPhoto.filterId === preset.id : session.globalFilterId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyFilterPreset(preset.id)}
                      className={clsx(
                        "min-h-16 rounded-[8px] border p-2 text-left transition",
                        active ? "border-[#FF5FA2] bg-[#FCE8F1]" : "border-[#F2DCE7] bg-[#FFF8F4] hover:bg-[#FCE8F1]",
                      )}
                    >
                      <span className="block text-sm font-extrabold">{preset.name}</span>
                      <span className="block text-xs font-semibold text-[#6B5B73]">{preset.description}</span>
                    </button>
                  );
                })}
            </div>
          </section>

          <section className="rounded-[8px] border border-[#F2DCE7] bg-white p-3">
            <h2 className="mb-3 font-heading text-xl font-extrabold">Photo Adjust</h2>
            <div className="grid gap-3">
              <label className="grid gap-1 text-sm font-bold text-[#6B5B73]">
                <span className="inline-flex items-center gap-2">
                  <ZoomIn size={16} />
                  Zoom
                </span>
                <input
                  type="range"
                  min="1"
                  max="2.4"
                  step="0.01"
                  disabled={!selectedPhoto}
                  value={selectedPhoto?.zoom ?? 1}
                  onChange={(event) => updateSelectedPhoto({ zoom: Number(event.target.value) })}
                  className="accent-[#FF5FA2]"
                />
              </label>
              <label className="grid gap-1 text-sm font-bold text-[#6B5B73]">
                X
                <input
                  type="range"
                  min="-1"
                  max="1"
                  step="0.01"
                  disabled={!selectedPhoto}
                  value={selectedPhoto?.offsetX ?? 0}
                  onChange={(event) => updateSelectedPhoto({ offsetX: Number(event.target.value) })}
                  className="accent-[#9B7EDE]"
                />
              </label>
              <label className="grid gap-1 text-sm font-bold text-[#6B5B73]">
                Y
                <input
                  type="range"
                  min="-1"
                  max="1"
                  step="0.01"
                  disabled={!selectedPhoto}
                  value={selectedPhoto?.offsetY ?? 0}
                  onChange={(event) => updateSelectedPhoto({ offsetY: Number(event.target.value) })}
                  className="accent-[#72C7F5]"
                />
              </label>
              <p className="text-xs font-bold text-[#6B5B73]">Active: {activeFilter.name}</p>
            </div>
          </section>

          <section className="rounded-[8px] border border-[#F2DCE7] bg-white p-3">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-heading text-xl font-extrabold">Frames</h2>
              <span className="text-xs font-bold text-[#6B5B73]">{themePacks.length} packs</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {themePacks.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => commitSession((current) => ({ ...current, themeId: theme.id }))}
                  className={clsx(
                    "min-h-14 rounded-[8px] border p-2 text-left text-sm font-extrabold transition",
                    session.themeId === theme.id ? "border-[#FF5FA2] bg-[#FCE8F1]" : "border-[#F2DCE7] bg-[#FFF8F4]",
                  )}
                >
                  <span className="mb-1 block h-2 rounded-[4px]" style={{ background: `linear-gradient(90deg, ${theme.accent}, ${theme.secondary})` }} />
                  {theme.name}
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-[8px] border border-[#F2DCE7] bg-white p-3">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-heading text-xl font-extrabold">Stickers</h2>
              <span className="text-xs font-bold text-[#6B5B73]">{stickerAssets.length} assets</span>
            </div>
            <div className="mb-3 grid grid-cols-3 gap-2">
              {stickerCategories.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedStickerCategory(category)}
                  className={clsx(
                    "h-11 rounded-[8px] text-xs font-extrabold",
                    selectedStickerCategory === category ? "bg-[#35283D] text-white" : "bg-[#FFF8F4] text-[#6B5B73]",
                  )}
                >
                  {category}
                </button>
              ))}
            </div>
            <div className="grid max-h-44 grid-cols-3 gap-2 overflow-auto pr-1">
              {filteredStickers.map((sticker) => (
                <button
                  key={sticker.id}
                  type="button"
                  onClick={() => addSticker(sticker.id)}
                  className="min-h-14 rounded-[8px] border border-[#F2DCE7] px-2 text-xs font-extrabold text-white"
                  style={{ backgroundColor: sticker.color }}
                >
                  {sticker.text}
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-[8px] border border-[#F2DCE7] bg-white p-3">
            <h2 className="mb-3 font-heading text-xl font-extrabold">Text</h2>
            <div className="grid gap-2">
              <input
                value={textValue}
                onChange={(event) => setTextValue(event.target.value)}
                maxLength={32}
                className="h-12 rounded-[8px] border border-[#F2DCE7] bg-[#FFF8F4] px-3 text-sm font-bold outline-none focus:border-[#FF5FA2]"
                aria-label="Text layer"
              />
              <div className="grid grid-cols-[1fr_44px] gap-2">
                <button
                  type="button"
                  onClick={addText}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-[8px] bg-[#FF5FA2] px-4 text-sm font-extrabold text-white"
                >
                  <Type size={17} />
                  Add Text
                </button>
                <button
                  type="button"
                  onClick={removeSelectedLayer}
                  disabled={!selectedLayer}
                  className="grid h-11 place-items-center rounded-[8px] bg-[#FFF8F4] text-[#35283D] disabled:opacity-35"
                  aria-label="Remove selected layer"
                  title="Remove selected layer"
                >
                  <Eraser size={17} />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {textColors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => {
                      if (selectedLayer?.type !== "text") {
                        return;
                      }
                      commitSession((current) => ({
                        ...current,
                        texts: current.texts.map((layer) => (layer.id === selectedLayer.id ? { ...layer, color } : layer)),
                      }));
                    }}
                    className="h-11 w-11 rounded-[8px] border border-[#F2DCE7]"
                    style={{ backgroundColor: color }}
                    aria-label={`Set text color ${color}`}
                    title={`Set text color ${color}`}
                  />
                ))}
              </div>
            </div>
          </section>

          <section className="rounded-[8px] border border-[#F2DCE7] bg-white p-3">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-heading text-xl font-extrabold">AR</h2>
              <span className="text-xs font-bold text-[#6B5B73]">{displayedArState}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setArWorkerState("idle");
                  commitSession((current) => ({ ...current, arEffectId: null }));
                }}
                className={clsx("h-12 rounded-[8px] text-sm font-extrabold", !session.arEffectId ? "bg-[#35283D] text-white" : "bg-[#FFF8F4] text-[#6B5B73]")}
              >
                Off
              </button>
              {arEffects.map((effect) => (
                <button
                  key={effect.id}
                  type="button"
                  onClick={() => {
                    setArWorkerState("loading");
                    commitSession((current) => ({ ...current, arEffectId: effect.id }));
                  }}
                  className={clsx(
                    "min-h-12 rounded-[8px] px-2 text-sm font-extrabold",
                    session.arEffectId === effect.id ? "bg-[#9B7EDE] text-white" : "bg-[#FFF8F4] text-[#6B5B73]",
                  )}
                >
                  <Sparkles className="mx-auto mb-1" size={16} />
                  {effect.name}
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}
