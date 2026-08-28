import { FaceLandmarker, FilesetResolver, type NormalizedLandmark } from "@mediapipe/tasks-vision";
import type { TrackedFace } from "./types";

type WorkerRequest =
  | { type: "load" }
  | { type: "frame"; bitmap: ImageBitmap; timestamp: number };

type WorkerResponse =
  | { type: "ready"; delegate: "GPU" | "CPU" }
  | { type: "faces"; faces: TrackedFace[]; timestamp: number }
  | { type: "fallback" };

let faceLandmarker: FaceLandmarker | null = null;
let loadingPromise: Promise<void> | null = null;

const point = (landmarks: NormalizedLandmark[], index: number) => landmarks[index];
const distance = (left: NormalizedLandmark, right: NormalizedLandmark) =>
  Math.hypot(right.x - left.x, right.y - left.y);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const createTrackedFace = (
  landmarks: NormalizedLandmark[],
  imageWidth: number,
  imageHeight: number,
): TrackedFace | null => {
  const forehead = point(landmarks, 10);
  const chin = point(landmarks, 152);
  const leftTemple = point(landmarks, 234);
  const rightTemple = point(landmarks, 454);
  const leftEye = point(landmarks, 33);
  const rightEye = point(landmarks, 263);
  const nose = point(landmarks, 1);

  if (!forehead || !chin || !leftTemple || !rightTemple || !leftEye || !rightEye || !nose) {
    return null;
  }

  const width = distance(leftTemple, rightTemple);
  const height = distance(forehead, chin);
  if (width < 0.04 || height < 0.06) {
    return null;
  }

  const centerX = (leftTemple.x + rightTemple.x) / 2;
  const centerY = (forehead.y + chin.y) / 2;
  const rotation = Math.atan2(
    (rightEye.y - leftEye.y) * imageHeight,
    (rightEye.x - leftEye.x) * imageWidth,
  );
  const yaw = clamp((nose.x - centerX) / Math.max(width * 0.2, 0.001), -1, 1);

  return {
    centerX: clamp(centerX, 0, 1),
    centerY: clamp(centerY, 0, 1),
    width: clamp(width, 0.04, 0.8),
    height: clamp(height, 0.06, 0.92),
    rotation,
    yaw,
  };
};

const createLandmarker = async () => {
  const vision = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm",
  );
  const baseOptions = {
    modelAssetPath:
      "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task",
  };
  const trackingOptions = {
    runningMode: "VIDEO" as const,
    numFaces: 2,
    minFaceDetectionConfidence: 0.45,
    minFacePresenceConfidence: 0.45,
    minTrackingConfidence: 0.45,
  };

  try {
    faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { ...baseOptions, delegate: "GPU" },
      ...trackingOptions,
    });
    self.postMessage({ type: "ready", delegate: "GPU" } satisfies WorkerResponse);
  } catch {
    faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { ...baseOptions, delegate: "CPU" },
      ...trackingOptions,
    });
    self.postMessage({ type: "ready", delegate: "CPU" } satisfies WorkerResponse);
  }
};

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  if (event.data.type === "load") {
    loadingPromise ??= createLandmarker().catch(() => {
      faceLandmarker = null;
      self.postMessage({ type: "fallback" } satisfies WorkerResponse);
    });
    await loadingPromise;
    return;
  }

  const { bitmap, timestamp } = event.data;
  try {
    if (!faceLandmarker) {
      self.postMessage({ type: "faces", faces: [], timestamp } satisfies WorkerResponse);
      return;
    }

    const result = faceLandmarker.detectForVideo(bitmap, timestamp);
    const faces = result.faceLandmarks
      .map((landmarks) => createTrackedFace(landmarks, bitmap.width, bitmap.height))
      .filter((face): face is TrackedFace => Boolean(face));
    self.postMessage({ type: "faces", faces, timestamp } satisfies WorkerResponse);
  } catch {
    self.postMessage({ type: "faces", faces: [], timestamp } satisfies WorkerResponse);
  } finally {
    bitmap.close();
  }
};
