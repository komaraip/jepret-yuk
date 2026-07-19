export const detectPixiRenderer = async () => {
  if (typeof window === "undefined") {
    return { supported: false, renderer: "server" };
  }

  try {
    const PIXI = await import("pixi.js");
    const app = new PIXI.Application();
    await app.init({
      width: 16,
      height: 16,
      backgroundAlpha: 0,
      preference: "webgl",
    });
    const rendererName = app.renderer.type === PIXI.RendererType.WEBGL ? "webgl" : "canvas";
    app.destroy();
    return { supported: true, renderer: rendererName };
  } catch {
    return { supported: false, renderer: "canvas-fallback" };
  }
};
