import { describe, expect, it } from "vitest";
import { boxToHighlight, cleanBox, cleanHighlight, cleanImage, pct, text } from "@/lib/validate";

const JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";

describe("pct", () => {
  it("clamps finite numbers to 0-100", () => {
    expect(pct(42.5)).toBe(42.5);
    expect(pct(-3)).toBe(0);
    expect(pct(250)).toBe(100);
  });
  it("rejects anything that is not a finite number", () => {
    for (const v of ["50", NaN, Infinity, null, undefined, {}, [50]]) expect(pct(v)).toBeNull();
  });
});

describe("cleanHighlight", () => {
  it("keeps valid coordinates", () => {
    expect(cleanHighlight({ x: 90.2, y: 15.85 })).toEqual({ x: 90.2, y: 15.85 });
  });
  it("drops a CSS-injection payload in y (the original bug)", () => {
    expect(cleanHighlight({ x: 50, y: "0;position:fixed;inset:0;background:url(https://evil.example/x.png)" })).toBeNull();
  });
  it("drops missing or malformed highlights and strips extra keys", () => {
    expect(cleanHighlight(null)).toBeNull();
    expect(cleanHighlight("50,50")).toBeNull();
    expect(cleanHighlight({ x: 10 })).toBeNull();
    expect(cleanHighlight({ x: 10, y: 20, style: "color:red" })).toEqual({ x: 10, y: 20 });
  });
});

describe("cleanImage", () => {
  it("accepts raster data URLs", () => {
    expect(cleanImage(JPEG)).toBe(JPEG);
    expect(cleanImage("data:image/png;base64,iVBORw0KGgo=")).not.toBeNull();
    expect(cleanImage("data:image/webp;base64,UklGRg==")).not.toBeNull();
  });
  it("rejects SVG, other schemes and non-base64 payloads", () => {
    expect(cleanImage("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=")).toBeNull();
    expect(cleanImage("https://example.com/a.jpg")).toBeNull();
    expect(cleanImage('data:image/jpeg;base64,AAAA" onerror="alert(1)')).toBeNull();
    expect(cleanImage(42)).toBeNull();
  });
  it("rejects oversized images", () => {
    expect(cleanImage("data:image/jpeg;base64," + "A".repeat(1_600_000))).toBeNull();
  });
});

describe("text", () => {
  it("coerces and caps strings", () => {
    expect(text("hello", 3)).toBe("hel");
    expect(text(12, 10)).toBe("12");
    expect(text(null, 10)).toBe("");
    expect(text(undefined, 10)).toBe("");
    for (const odd of [{}, [], { toString: 1 }]) expect(text(odd)).toBe(""); // String() throws on the last one
  });
  it("leaves out what Postgres can't store: NUL, and half an emoji", () => {
    expect(text("caf\0e")).toBe("cafe");
    expect(text("ok 👍", 4)).toBe("ok \ufffd");
    expect(text("ok 👍")).toBe("ok 👍");
  });
});

describe("cleanBox / boxToHighlight", () => {
  it("converts a Gemini box (0-1000, [ymin, xmin, ymax, xmax]) to the centre in percent", () => {
    // The green "New" button of the synthetic test video: x 1100-1210 / 1280, y 90-138 / 720.
    const box = [125, 859, 192, 945];
    expect(boxToHighlight(box)).toEqual({ x: 90.2, y: 15.85 });
  });
  it("clamps coordinates into range", () => {
    expect(cleanBox([-20, 10, 50, 1200])).toEqual([0, 10, 50, 1000]);
  });
  it("rejects malformed, inverted or screen-sized boxes", () => {
    expect(cleanBox([1, 2, 3])).toBeNull();
    expect(cleanBox([100, 100, 50, 200])).toBeNull(); // ymax < ymin
    expect(cleanBox([0, 0, 1000, 1000])).toBeNull(); // whole screen is not a target
    expect(cleanBox(["1", 2, 3, 4])).toBeNull();
    expect(boxToHighlight(undefined)).toBeNull();
  });
});
