"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { clsx } from "clsx";
import { drawCameraFilterOverlay, getCameraFilterById } from "@/lib/photobooth/camera-filters";
import {
  defaultSession,
  getLayoutById,
  outputSizes,
} from "@/lib/photobooth/registries";
import {
  exportBoothBlob,
  renderBoothToCanvas,
} from "@/lib/photobooth/canvas";
import { clearDraftSession, loadDraftSession, saveDraftSession } from "@/lib/photobooth/draft-store";
import {
  mapTrackedFaceToCover,
  mirrorTrackedFace,
  smoothTrackedFaces,
} from "@/lib/photobooth/face-tracking";
import { detectPixiRenderer } from "@/lib/photobooth/pixi-renderer";
import type { BoothSession, OutputFormat, SlotPhoto, TrackedFace } from "@/lib/photobooth/types";
import type { StudioToolId } from "./StudioChrome";
import PhotoboothStudioView from "./PhotoboothStudioView";

type Phase = "capture" | "edit" | "export";
type ArWorkerState = "idle" | "loading" | "ready" | "fallback";
type FaceWorkerResponse =
  | { type: "ready"; delegate: "GPU" | "CPU" }
  | { type: "faces"; faces: TrackedFace[]; timestamp: number }
  | { type: "fallback" };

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

const drawTrackedArEffect = (
  context: CanvasRenderingContext2D,
  effectId: string,
  face: TrackedFace,
  canvasWidth: number,
  canvasHeight: number,
) => {
  const faceWidth = clamp(face.width * canvasWidth * 1.55, canvasWidth * 0.08, canvasWidth * 0.82);
  const centerX = face.centerX * canvasWidth;
  const centerY = (face.centerY - face.height * 0.08) * canvasHeight;

  context.save();
  context.translate(centerX, centerY);
  context.rotate(face.rotation);
  context.scale(1 - Math.abs(face.yaw) * 0.08, 1);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineWidth = Math.max(3, canvasWidth * 0.006);
  context.strokeStyle = "#35283D";
  context.fillStyle = "#FF5FA2";

  if (effectId === "heart-crown" || effectId === "love-halo") {
    context.font = `800 ${Math.round(faceWidth * 0.16)}px Fredoka, Arial`;
    ["LOVE", "XOXO", "LOVE"].forEach((label, index) => {
      context.fillStyle = index === 1 ? "#FFD166" : "#FF5FA2";
      context.fillText(label, (index - 1) * faceWidth * 0.34, -faceWidth * 0.42);
    });
    drawHeart(context, -faceWidth * 0.5, -faceWidth * 0.28, faceWidth * 0.13, "#FF5FA2");
    drawHeart(context, faceWidth * 0.5, -faceWidth * 0.28, faceWidth * 0.13, "#FF5FA2");
    if (effectId === "love-halo") {
      drawHeart(context, 0, -faceWidth * 0.58, faceWidth * 0.16, "#FF7BAC");
      drawHeart(context, -faceWidth * 0.25, -faceWidth * 0.62, faceWidth * 0.1, "#FFD166");
      drawHeart(context, faceWidth * 0.25, -faceWidth * 0.62, faceWidth * 0.1, "#FFD166");
    }
  }

  if (effectId === "flutter-birds") {
    drawBird(context, -faceWidth * 0.42, -faceWidth * 0.48, faceWidth * 0.24, "#72C7F5", -0.18);
    drawBird(context, 0, -faceWidth * 0.66, faceWidth * 0.2, "#FFD166", 0.08);
    drawBird(context, faceWidth * 0.42, -faceWidth * 0.46, faceWidth * 0.23, "#FF5FA2", 0.16);
  }

  if (effectId === "blush-hearts") {
    context.font = `800 ${Math.round(faceWidth * 0.12)}px Fredoka, Arial`;
    context.fillStyle = "#FF7BAC";
    context.fillText("LOVE", -faceWidth * 0.32, faceWidth * 0.24);
    context.fillText("LOVE", faceWidth * 0.32, faceWidth * 0.24);
  }

  if (effectId === "cat-ears" || effectId === "bunny-ears" || effectId === "teddy-ears") {
    const tall = effectId === "bunny-ears";
    context.fillStyle = effectId === "teddy-ears" ? "#B98262" : "#FFF8F4";
    [-1, 1].forEach((side) => {
      context.beginPath();
      context.ellipse(
        side * faceWidth * 0.33,
        -faceWidth * 0.46,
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

  if (effectId === "heart-glasses") {
    context.strokeStyle = "#FF5FA2";
    context.lineWidth = Math.max(5, canvasWidth * 0.01);
    [-1, 1].forEach((side) => {
      context.beginPath();
      context.roundRect(
        side * faceWidth * 0.18 - faceWidth * 0.15,
        -faceWidth * 0.03,
        faceWidth * 0.3,
        faceWidth * 0.18,
        faceWidth * 0.06,
      );
      context.stroke();
    });
    context.beginPath();
    context.moveTo(-faceWidth * 0.03, faceWidth * 0.05);
    context.lineTo(faceWidth * 0.03, faceWidth * 0.05);
    context.stroke();
  }

  context.restore();
};

const captureFrameWithAr = (
  video: HTMLVideoElement,
  mirrorCamera: boolean,
  arEffectId: string | null,
  cameraFilterId: string,
  trackedFaces: TrackedFace[],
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
  if (mirrorCamera) {
    context.translate(canvas.width, 0);
    context.scale(-1, 1);
  }
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  context.filter = "none";
  context.restore();
  drawCameraFilterOverlay(context, canvas.width, canvas.height, cameraFilter);

  if (arEffectId && trackedFaces.length) {
    trackedFaces.slice(0, 2).forEach((face) => {
      drawTrackedArEffect(context, arEffectId, face, canvas.width, canvas.height);
    });
  }

  return canvas.toDataURL("image/jpeg", 0.92);
};

const renderArDecoration = (effectId: string | null) => {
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

const renderLiveArEffect = (effectId: string | null, trackedFaces: TrackedFace[]) => {
  if (!effectId) {
    return null;
  }

  return trackedFaces.slice(0, 2).map((face, index) => {
    const width = clamp(face.width * 1.55, 0.12, 0.82);
    const height = clamp(face.height * 1.48, 0.18, 0.94);
    const style = {
      left: `${clamp(face.centerX + face.yaw * face.width * 0.025) * 100}%`,
      top: `${clamp(face.centerY - face.height * 0.08) * 100}%`,
      width: `${width * 100}%`,
      height: `${height * 100}%`,
      "--face-roll": `${face.rotation}rad`,
      "--face-yaw": `${face.yaw * 14}deg`,
    } as CSSProperties;

    return (
      <div key={index} className="tracked-face-effect" style={style}>
        {renderArDecoration(effectId)}
      </div>
    );
  });
};

export default function PhotoboothApp() {
  const [phase, setPhase] = useState<Phase>("capture");
  const [activeTool, setActiveTool] = useState<StudioToolId>("layout");
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [session, setSession] = useState<BoothSession>(() => defaultSession());
  const [past, setPast] = useState<BoothSession[]>([]);
  const [future, setFuture] = useState<BoothSession[]>([]);
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [layoutChosen, setLayoutChosen] = useState(false);
  const [frameChosen, setFrameChosen] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(3);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [mirrorCamera, setMirrorCamera] = useState(true);
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState("");
  const [cameraFilterId, setCameraFilterId] = useState("beauty-glow");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const [draftStatus, setDraftStatus] = useState("Draft saved locally for 24 hours.");
  const [rendererStatus, setRendererStatus] = useState("Checking renderer");
  const [arWorkerState, setArWorkerState] = useState<ArWorkerState>("idle");
  const [trackedFaces, setTrackedFaces] = useState<TrackedFace[]>([]);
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
  const streamRef = useRef<MediaStream | null>(null);
  const arWorkerRef = useRef<Worker | null>(null);
  const arFramePendingRef = useRef(false);
  const trackedFacesRef = useRef<TrackedFace[]>([]);
  const mirrorCameraRef = useRef(mirrorCamera);

  const layout = useMemo(() => getLayoutById(session.layoutId), [session.layoutId]);
  const selectedPhoto = session.slots[selectedSlot];
  const selectedOutputSize = outputSizes.find((size) => size.id === exportSizeId) ?? outputSizes[1];
  const completedSlots = session.slots.filter(Boolean).length;
  const displayedArState = session.arEffectId ? (arWorkerState === "idle" ? "loading" : arWorkerState) : "idle";
  const liveCameraFilter = getCameraFilterById(cameraFilterId);
  const setupReady = layoutChosen && frameChosen;

  const activateTool = useCallback((tool: StudioToolId) => {
    if (tool === "camera" && !setupReady) {
      setActiveTool("layout");
      setPhase("capture");
      setInspectorOpen(true);
      setShareStatus("Choose both a layout and a frame before opening the camera.");
      return;
    }

    setActiveTool(tool);
    setInspectorOpen(true);
    if (tool === "camera") {
      setPhase("capture");
      return;
    }
    if (tool === "export") {
      setPhase("export");
      return;
    }
    setPhase("edit");
  }, [setupReady]);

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
    arFramePendingRef.current = false;
    trackedFacesRef.current = [];
    setTrackedFaces([]);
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
    if (!setupReady) {
      setActiveTool("layout");
      setInspectorOpen(true);
      setShareStatus("Choose both a layout and a frame before opening the camera.");
      return;
    }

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
            facingMode: { ideal: "user" },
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
  }, [refreshCameraDevices, selectedCameraId, setupReady, stopCamera]);

  useEffect(() => {
    if (streamRef.current) {
      void startCamera();
    }
  }, [selectedCameraId, startCamera]);

  useEffect(() => {
    mirrorCameraRef.current = mirrorCamera;
  }, [mirrorCamera]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setInspectorOpen(false);
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, []);

  useEffect(() => {
    const compactViewport = window.matchMedia("(max-width: 900px)");
    const closeForCompactViewport = (event?: MediaQueryListEvent) => {
      if (event?.matches ?? compactViewport.matches) {
        setInspectorOpen(false);
      }
    };
    closeForCompactViewport();
    compactViewport.addEventListener("change", closeForCompactViewport);
    return () => compactViewport.removeEventListener("change", closeForCompactViewport);
  }, []);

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
      arFramePendingRef.current = false;
      trackedFacesRef.current = [];
      return;
    }

    const worker = new Worker(new URL("../../lib/photobooth/face-worker.ts", import.meta.url), { type: "module" });
    arWorkerRef.current = worker;
    worker.onmessage = (event: MessageEvent<FaceWorkerResponse>) => {
      if (event.data.type === "ready") {
        setArWorkerState("ready");
        return;
      }
      if (event.data.type === "fallback") {
        arFramePendingRef.current = false;
        setArWorkerState("fallback");
        return;
      }

      arFramePendingRef.current = false;
      const sourceFaces = event.data.faces.map((face) =>
        mirrorCameraRef.current ? mirrorTrackedFace(face) : face,
      );
      const nextSourceFaces = smoothTrackedFaces(trackedFacesRef.current, sourceFaces);
      trackedFacesRef.current = nextSourceFaces;

      const video = videoRef.current;
      if (!video) {
        setTrackedFaces(nextSourceFaces);
        return;
      }
      const bounds = video.getBoundingClientRect();
      setTrackedFaces(
        nextSourceFaces.map((face) =>
          mapTrackedFaceToCover(
            face,
            video.videoWidth,
            video.videoHeight,
            bounds.width,
            bounds.height,
          ),
        ),
      );
    };
    worker.onerror = () => {
      arFramePendingRef.current = false;
      setArWorkerState("fallback");
    };
    worker.postMessage({ type: "load" });

    return () => {
      worker.terminate();
      arFramePendingRef.current = false;
      trackedFacesRef.current = [];
      if (arWorkerRef.current === worker) {
        arWorkerRef.current = null;
      }
    };
  }, [session.arEffectId]);

  useEffect(() => {
    if (!session.arEffectId || !cameraReady || arWorkerState !== "ready") {
      return;
    }

    let cancelled = false;
    let animationFrame = 0;
    let lastDetectionAt = 0;

    const detectFace = (timestamp: number) => {
      if (cancelled) {
        return;
      }

      const video = videoRef.current;
      const worker = arWorkerRef.current;
      if (
        video &&
        worker &&
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        video.videoWidth > 0 &&
        timestamp - lastDetectionAt >= 80 &&
        !arFramePendingRef.current
      ) {
        lastDetectionAt = timestamp;
        arFramePendingRef.current = true;
        void createImageBitmap(video)
          .then((bitmap) => {
            if (cancelled || arWorkerRef.current !== worker) {
              bitmap.close();
              arFramePendingRef.current = false;
              return;
            }
            worker.postMessage({ type: "frame", bitmap, timestamp }, [bitmap]);
          })
          .catch(() => {
            arFramePendingRef.current = false;
          });
      }

      animationFrame = window.requestAnimationFrame(detectFace);
    };

    animationFrame = window.requestAnimationFrame(detectFace);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(animationFrame);
      arFramePendingRef.current = false;
    };
  }, [arWorkerState, cameraReady, session.arEffectId]);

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
  }, [phase, session, selectedSlot]);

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
  }, [activeTool, turnstileWidgetId]);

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
    const dataUrl = captureFrameWithAr(
      video,
      mirrorCamera,
      session.arEffectId,
      cameraFilterId,
      trackedFacesRef.current,
    );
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
    if (completedSlots + 1 >= layout.slots.length) {
      setPhase("edit");
      setActiveTool("edit");
    } else {
      setPhase("capture");
    }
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
    setLayoutChosen(true);
  };

  const setFrame = (themeId: string) => {
    commitSession((current) => ({ ...current, themeId }));
    setFrameChosen(true);
  };

  const clearSlot = () => {
    commitSession((current) => {
      const slots = [...current.slots];
      slots[selectedSlot] = null;
      return { ...current, slots };
    });
    setPhase("capture");
    setActiveTool("camera");
  };

  const resetAll = async () => {
    stopCamera();
    await clearDraftSession();
    const next = defaultSession();
    setSession(next);
    setPast([]);
    setFuture([]);
    setSelectedSlot(0);
    setLayoutChosen(false);
    setFrameChosen(false);
    setExportUrl(null);
    setPhase("capture");
    setActiveTool("layout");
    setInspectorOpen(true);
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
      setActiveTool("export");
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

  return (
    <PhotoboothStudioView
      phase={phase}
      activeTool={activeTool}
      inspectorOpen={inspectorOpen}
      session={session}
      layout={layout}
      selectedSlot={selectedSlot}
      selectedPhoto={selectedPhoto}
      layoutChosen={layoutChosen}
      frameChosen={frameChosen}
      setupReady={setupReady}
      completedSlots={completedSlots}
      pastCount={past.length}
      futureCount={future.length}
      rendererStatus={rendererStatus}
      draftStatus={draftStatus}
      shareStatus={shareStatus}
      cameraError={cameraError}
      cameraReady={cameraReady}
      mirrorCamera={mirrorCamera}
      countdown={countdown}
      cameraDevices={cameraDevices}
      selectedCameraId={selectedCameraId}
      cameraFilterId={cameraFilterId}
      liveCameraFilter={liveCameraFilter}
      timerSeconds={timerSeconds}
      displayedArState={displayedArState}
      trackedFaceCount={trackedFaces.length}
      exportSizeId={exportSizeId}
      exportFormat={exportFormat}
      exportUrl={exportUrl}
      exportBusy={exportBusy}
      turnstileSiteKey={turnstileSiteKey}
      videoRef={videoRef}
      cameraCanvasRef={cameraCanvasRef}
      previewCanvasRef={previewCanvasRef}
      renderArEffect={(effectId) => renderLiveArEffect(effectId, trackedFaces)}
      commitSession={commitSession}
      onToolSelect={activateTool}
      onCloseInspector={() => setInspectorOpen(false)}
      onUndo={undo}
      onRedo={redo}
      onReset={() => void resetAll()}
      onStartCamera={() => void startCamera()}
      onCapture={() => void capturePhoto()}
      onClearSlot={clearSlot}
      onCameraDeviceChange={setSelectedCameraId}
      onMirrorCameraChange={setMirrorCamera}
      onCameraFilterChange={setCameraFilterId}
      onTimerChange={setTimerSeconds}
      onArEffectChange={(effectId) => {
        setArWorkerState(effectId ? "loading" : "idle");
        trackedFacesRef.current = [];
        setTrackedFaces([]);
        commitSession((current) => ({ ...current, arEffectId: effectId }));
      }}
      onSlotChange={setSelectedSlot}
      onLayoutChange={setLayout}
      onFrameChange={setFrame}
      onFilterApply={applyFilterPreset}
      onPhotoUpdate={updateSelectedPhoto}
      onExportSizeChange={setExportSizeId}
      onExportFormatChange={setExportFormat}
      onPrepareExport={() => void prepareExport()}
      onDownload={() => void downloadExport()}
      onShareFile={() => void shareLocalFile()}
      onCreateLink={() => void createHostedLink()}
    />
  );
}
