// @vitest-environment happy-dom
// Parts of a shared guide's page: the day it was published, and the picture that apps show with its link.

import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import Day from "@/components/Day";
import GuideCard from "@/components/GuideCard";
import type { Guide } from "@/lib/types";
import { arrive, close, pause, until } from "./page";

afterEach(() => {
  close();
  vi.unstubAllEnvs();
});

describe("Day", () => {
  it("is the reader's own, as soon as the page works", async () => {
    vi.stubEnv("TZ", "Pacific/Auckland");
    const day = <Day at="2026-12-23T20:00:00Z" lang="en" />;
    expect(renderToString(day)).toContain(">23 December 2026<");
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    arrive(day, (page) => expect(page.textContent).toBe("23 December 2026"));
    await until(() => document.body.textContent === "24 December 2026");
    expect(document.querySelector("time")!.dateTime).toBe("2026-12-23T20:00:00Z");
    expect(warn).not.toHaveBeenCalled();
  });

  it("is there as well in a browser that can't find out where it is", async () => {
    vi.stubEnv("TZ", "Etc/Unknown"); // which is what Chrome says then
    arrive(<Day at="2026-12-23T20:00:00Z" lang="en" />, () => {});
    await pause();
    expect(document.body.textContent).toBe("23 December 2026");
  });
});

describe("GuideCard", () => {
  /** The start of a PNG file of this size, which is all that the card reads before it is drawn. */
  const png = (w: number, h: number) => {
    const head = Buffer.alloc(33);
    head.write("\x89PNG\r\n\x1a\n\0\0\0\rIHDR", "latin1");
    head.writeUInt32BE(w, 16);
    head.writeUInt32BE(h, 20);
    return `data:image/png;base64,${head.toString("base64")}`;
  };
  const card = (image: string | null, title = "Save a file") => {
    const guide: Guide = { title, summary: "", transcript: "", createdAt: "", steps: [{ id: "a", title: "", description: "", image }] };
    return renderToStaticMarkup(<GuideCard guide={guide} />);
  };

  it("shows the first screenshot next to the title, and leaves out one that would take up the server's memory", () => {
    expect(card(png(1920, 1080))).toMatch(/Save a file.*<img /);
    expect(card(png(5000, 3000))).toContain("<img ");
    for (const image of [png(30_000, 30_000), png(1, 60_000_000), "data:image/png;base64,AAAA", null]) {
      expect(card(image)).toContain("Save a file");
      expect(card(image)).not.toContain("<img ");
    }
  });

  it("has no title in letters that its font doesn't know", () => {
    expect(card(png(1920, 1080), "फ़ाइल सेव करें")).not.toContain("फ़ाइल");
    expect(card(png(1920, 1080), "Größe ändern")).toContain("Größe ändern");
  });
});
