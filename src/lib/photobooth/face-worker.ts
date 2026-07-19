import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

self.onmessage = async (event: MessageEvent<{ type: "load" }>) => {
  if (event.data.type !== "load") {
    return;
  }

  try {
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm",
    );
    await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task",
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numFaces: 2,
    });
    self.postMessage({ type: "ready" });
  } catch {
    self.postMessage({ type: "fallback" });
  }
};
