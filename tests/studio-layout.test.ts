import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");

describe("single-screen studio layout", () => {
  it("locks the document and studio shell to the viewport", () => {
    expect(css).toMatch(/html,\s*body\s*{[^}]*height:\s*100%/);
    expect(css).toMatch(/\.studio-shell\s*{[^}]*position:\s*fixed[^}]*inset:\s*0[^}]*height:\s*100dvh[^}]*overflow:\s*hidden/);
    expect(css).toMatch(/grid-template-rows:\s*64px minmax\(0, 1fr\) 82px/);
  });

  it("keeps long configuration inside the inspector", () => {
    expect(css).toMatch(/\.inspector-scroll\s*{[^}]*overflow-y:\s*auto/);
    expect(css).toMatch(/\.studio-tool-list\s*{[^}]*overflow-y:\s*auto/);
  });

  it("uses a viewport-bound bottom sheet on mobile", () => {
    expect(css).toMatch(/@media \(max-width:\s*900px\)/);
    expect(css).toMatch(/height:\s*min\(48dvh, 430px\)/);
    expect(css).toMatch(/\.studio-inspector\.is-open\s*{[^}]*transform:\s*translateY\(0\)/);
  });
});
