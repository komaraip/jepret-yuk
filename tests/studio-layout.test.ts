import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/components/photobooth/PhotoboothApp.tsx", import.meta.url), "utf8");
const view = readFileSync(new URL("../src/components/photobooth/PhotoboothStudioView.tsx", import.meta.url), "utf8");
const chrome = readFileSync(new URL("../src/components/photobooth/StudioChrome.tsx", import.meta.url), "utf8");

describe("single-screen studio layout", () => {
  it("locks the document and studio shell to the viewport", () => {
    expect(css).toMatch(/html,\s*body\s*{[^}]*height:\s*100%/);
    expect(css).toMatch(/\.studio-shell\s*{[^}]*position:\s*fixed[^}]*inset:\s*0[^}]*height:\s*100dvh[^}]*overflow:\s*hidden/);
    expect(css).toMatch(/grid-template-rows:\s*64px minmax\(0, 1fr\)/);
    expect(chrome).not.toContain("<footer");
    expect(css).not.toContain(".studio-dock");
  });

  it("keeps long configuration inside the inspector", () => {
    expect(css).toMatch(/\.inspector-scroll\s*{[^}]*overflow-y:\s*auto/);
    expect(css).toMatch(/\.studio-tool-list\s*{[^}]*overflow-x:\s*auto/);
  });

  it("uses a viewport-bound bottom sheet on mobile", () => {
    expect(css).toMatch(/@media \(max-width:\s*900px\)/);
    expect(css).toMatch(/height:\s*min\(48dvh, 430px\)/);
    expect(css).toMatch(/\.studio-inspector\.is-open\s*{[^}]*transform:\s*translateY\(0\)/);
  });

  it("requires the combined layout and frame setup before the camera", () => {
    expect(app).toMatch(/useState<StudioToolId>\("layout"\)/);
    expect(view.indexOf('{ id: "layout", label: "Layout & Frame"')).toBeLessThan(view.indexOf('{ id: "camera", label: "Camera"'));
    expect(app).toContain("const setupReady = layoutChosen && frameChosen");
    expect(view).toContain("Continue to Camera");
    expect(view).not.toContain('{ id: "frame", label: "Frames"');
    expect(chrome).not.toMatch(/\|\s*"frame"/);
  });

  it("combines filters and adjustments into one edit tool", () => {
    expect(view).toContain('{ id: "edit", label: "Edit"');
    expect(view).not.toContain('{ id: "filter", label: "Filters"');
    expect(view).not.toContain('{ id: "adjust", label: "Adjust"');
    expect(view).toContain('aria-label="Photo editing tools"');
    expect(chrome).not.toMatch(/\|\s*"filter"/);
    expect(chrome).not.toMatch(/\|\s*"adjust"/);
  });

  it("combines live color and AR effects inside the camera setup", () => {
    expect(view).not.toContain('{ id: "ar", label: "Live AR"');
    expect(chrome).not.toMatch(/\|\s*"ar"/);
    expect(view).toContain('useState<"color" | "ar">("color")');
    expect(view).toContain('aria-label="Live camera effects"');
    expect(view).toContain("Live Color");
    expect(view).toContain("AR Effects");
    expect(app).not.toContain('tool === "ar"');
  });

  it("uses one consistent card design for live color, AR, layout, and frame choices", () => {
    expect(view).not.toContain("AR is off");
    expect(view).not.toContain("Tracker:");
    expect(view.match(/<StudioChoiceCard/g)?.length).toBeGreaterThanOrEqual(5);
    expect(css).toContain(".studio-choice-card");
    expect(css).toContain(".studio-choice-preview");
  });

  it("moves camera direction controls into capture setup and mirrors the complete camera pipeline", () => {
    expect(view).not.toContain('aria-label="Switch camera"');
    expect(view).toContain("Mirror camera");
    expect(view).toContain('checked={mirrorCamera}');
    expect(view).toContain('mirrorCamera && "is-mirrored"');
    expect(app).not.toContain("const switchCamera");
    expect(app).toContain("mirrorCameraRef.current ? mirrorTrackedFace(face) : face");
    expect(app).toContain("if (mirrorCamera)");
  });

  it("keeps the live booth free from redundant live and sharing labels", () => {
    expect(view).not.toContain('status-light is-live" /> LIVE');
    expect(view).not.toContain("<span>{liveCameraFilter.name}</span>");
    expect(view).toContain("!showCameraStage || cameraError");
  });

  it("does not render a duplicate live-result preview in camera mode", () => {
    expect(view).not.toContain("Live result");
    expect(view).not.toContain("mini-result-card");
    expect(css).not.toContain(".mini-result-card");
    expect(css).not.toContain(".mini-result-canvas");
  });

  it("uses the creative canvas while choosing layout and frame", () => {
    expect(view).toContain('const showCameraStage = phase === "capture" && activeTool !== "layout"');
    expect(view).toContain('showCameraStage ? "is-camera" : "is-canvas"');
    expect(view).toContain("Layout and frame changes appear here instantly.");
  });

  it("keeps the header free from numbered phase steps", () => {
    expect(view).not.toContain("phase-switcher");
    expect(view).not.toContain('aria-label="Photobooth phase"');
    expect(css).not.toContain(".phase-switcher");
  });

  it("places the creative toolbar below the main stage", () => {
    expect(chrome).toContain('className="studio-toolbar"');
    expect(chrome.indexOf('className="studio-toolbar"')).toBeGreaterThan(chrome.indexOf('className="studio-stage"'));
    expect(chrome).toContain('className="studio-bottom-bar"');
    expect(css).toMatch(/\.studio-main\s*{[^}]*grid-template-rows:\s*minmax\(0, 1fr\) 66px/);
  });

  it("keeps photo selection and retake beside the bottom toolbar", () => {
    expect(chrome).toContain('className="studio-photo-card"');
    expect(view).not.toContain('className="camera-photo-tray"');
    expect(view).toContain('className="studio-photo-thumbnails"');
    expect(view).toContain('className="photo-retake-button"');
    expect(view).not.toContain("Delete & Retake");
    expect(view).toContain("<Trash2 size={18} />");
    expect(view).toContain("selectSlotAtPoint");
    expect(view).toContain('onSlotSelect={activeTool === "edit" ? onSlotChange : undefined}');
    expect(view).toContain("Click a photo on the canvas to edit it.");
  });

  it("removes photo upload from the studio", () => {
    expect(view).not.toContain("Upload photo");
    expect(view).not.toContain("fileInputRef");
    expect(view).not.toContain("onUpload");
    expect(app).not.toContain("handleUpload");
    expect(app).not.toContain("FileReader");
  });
});
