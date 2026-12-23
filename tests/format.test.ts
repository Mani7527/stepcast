import { describe, expect, it } from "vitest";
import { embedCode, escapeHtml, inlineMd, slugify, toHtml, toMarkdown, withImageUrls } from "@/lib/format";
import type { Guide } from "@/lib/types";

const guide: Guide = {
  title: 'Create a repo <script>alert("x")</script>',
  summary: "Make a **new** repository.",
  transcript: "",
  createdAt: "2026-12-11T00:00:00.000Z",
  steps: [
    {
      id: "a",
      title: "Click **New**",
      description: "Use the green `New` button.",
      tip: "It's at the top right.",
      image: "data:image/jpeg;base64,AAAA",
      highlight: { x: 90.2, y: 15.85 },
    },
    {
      id: "b",
      title: "Type a name",
      description: "Anything you like.",
      image: "data:image/jpeg;base64,BBBB",
      // Stored data from before validation existed must still render safely.
      highlight: { x: 1, y: "0;position:fixed" } as unknown as { x: number; y: number },
    },
  ],
};

describe("escapeHtml / inlineMd", () => {
  it("escapes all HTML special characters", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
  it("renders bold and code after escaping, so markup can't be injected", () => {
    expect(inlineMd("Click **Save** then `npm i`")).toBe("Click <strong>Save</strong> then <code>npm i</code>");
    expect(inlineMd("**<img src=x onerror=alert(1)>**")).toBe("<strong>&lt;img src=x onerror=alert(1)&gt;</strong>");
  });
});

describe("slugify", () => {
  it("makes file-name-safe slugs", () => {
    expect(slugify("How to: Create a Repo!")).toBe("how-to-create-a-repo");
    expect(slugify("रिपॉजिटरी बनाएं")).toBe("रिपॉजिटरी-बनाएं");
    expect(slugify("../../?!")).toBe("guide");
    expect(slugify("x".repeat(100))).toHaveLength(60);
  });
});

describe("toMarkdown", () => {
  it("numbers steps, includes tips, and images only when asked", () => {
    const md = toMarkdown(guide, true);
    expect(md).toContain("## Step 1: Click **New**");
    expect(md).toContain("> 💡 It's at the top right.");
    expect(md).toContain("![Step 1](data:image/jpeg;base64,AAAA)");
    expect(toMarkdown(guide, false)).not.toContain("data:image");
    expect(md).toContain("_Made with StepCast_");
  });
  it("shows tags, backslashes and entities as they were typed", () => {
    const step = { id: "a", title: "Add a <div>", description: "Open C:\\temp, type &lt; or `<b>\\n`, then **Save & close**", image: null };
    const md = toMarkdown({ ...guide, steps: [{ ...step, tip: "Not <br>" }] }, false);
    expect(md).toContain('# Create a repo \\<script>alert("x")\\</script>');
    expect(md).toContain("## Step 1: Add a \\<div>");
    expect(md).toContain("Open C:\\\\temp, type \\&lt; or `<b>\\n`, then **Save & close**");
    expect(md).toContain("> 💡 Not \\<br>");
  });
});

describe("toHtml", () => {
  const html = toHtml(guide);
  it("escapes the title", () => {
    expect(html).toContain("<title>Create a repo &lt;script&gt;");
    expect(html).not.toContain("<script>alert");
  });
  it("draws valid highlights and drops injected ones", () => {
    expect(html).toContain('style="left:90.2%;top:15.85%"');
    expect(html).toContain('src="data:image/jpeg;base64,BBBB"'); // step 2's image is rendered…
    expect(html).not.toContain("position:fixed"); // …but its injected highlight is not
    expect(html.match(/class="hl"/g)).toHaveLength(1);
  });
});

describe("published guides", () => {
  it("serves images by URL, with a new URL after an edit", () => {
    const g: Guide = { ...guide, steps: [{ id: "a&b", title: "", description: "", image: "data:image/jpeg;base64,AA==" }] };
    expect(withImageUrls(g, "abc123def0").steps[0].image).toBe("/g/abc123def0/img/0?v=0&s=a%26b");
    const edited = withImageUrls({ ...g, updatedAt: "2026-12-23T10:00:00.000Z" }, "abc123def0");
    expect(edited.steps[0].image).toBe(`/g/abc123def0/img/0?v=${Date.parse("2026-12-23T10:00:00.000Z")}&s=a%26b`);
  });
  it("escapes the title in embed code", () => {
    expect(embedCode("https://x.test", "abc123def0", '"><script>')).toContain('title="&quot;&gt;&lt;script&gt;"');
  });
  it("marks right-to-left exports", () => {
    expect(toHtml({ ...guide, lang: "ar-SA" })).toContain('<html lang="ar-SA" dir="rtl">');
    expect(toHtml({ ...guide, lang: '"><script>' })).toContain('<html lang="en" dir="auto">');
  });
});
