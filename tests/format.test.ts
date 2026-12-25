import { describe, expect, it } from "vitest";
import { embedCode, escapeHtml, inlineMd, plainText, slugify, toHtml, toMarkdown, withImageUrls } from "@/lib/format";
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
  it("leaves asterisks in code alone, and reads code in bold", () => {
    expect(inlineMd("`a**b` and `c**d`")).toBe("<code>a**b</code> and <code>c**d</code>");
    expect(inlineMd("**Run `npm i`**")).toBe("<strong>Run <code>npm i</code></strong>");
    expect(inlineMd("**a\nb**")).toBe("**a\nb**");
  });
  it("has the same text without marks for places HTML can't go", () => {
    expect(plainText("**Run `npm i`** for `a**b`")).toBe("Run npm i for a**b");
  });
  it("is quick with any text", () => {
    const start = performance.now();
    for (const s of ["`", "**`", "** `a` ", "**a`"]) inlineMd(s.repeat(3000));
    expect(performance.now() - start).toBeLessThan(1000);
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
  /** What a step's description becomes in the file. */
  const md = (description: string) => {
    const text = toMarkdown({ ...guide, steps: [{ id: "a", title: "T", description, image: null }] }, false);
    return text.slice(text.indexOf("Step 1: T") + 11, text.lastIndexOf("\n\n---"));
  };
  it("shows tags, backslashes and entities as they were typed", () => {
    expect(toMarkdown(guide, false)).toContain('# Create a repo \\<script>alert("x")\\</script>');
    expect(md("Open C:\\temp, type &lt; or `<b>\\n`, then **Save & close**")).toBe(
      "Open C:\\\\temp, type \\&lt; or `<b>\\n`, then **Save & close**",
    );
  });
  it("makes no list, heading, quote, link or italics of what is none on the page", () => {
    expect(md("- a\n# b\n> c\n1. d\n2024) e")).toBe("\\- a\\\n\\# b\\\n\\> c\\\n1\\. d\\\n2024\\) e");
    expect(md("2*3*4 _x_ snake_case [a](b) ~~c~~")).toBe("2\\*3\\*4 \\_x\\_ snake_case \\[a\\](b) \\~\\~c\\~\\~");
    expect(md("See https://x.test/a_b_?c=[1]")).toBe("See https://x.test/a_b_?c=[1]");
  });
  it("keeps line breaks, and bold where Markdown wouldn't see where it ends", () => {
    expect(md("a\nb\n\nc")).toBe("a\\\nb\n\nc");
    expect(md("**保存**を押す")).toBe("**保存**を押す");
    expect(md("**「保存」**を押す")).toBe("<b>「保存」</b>を押す");
    expect(md("** a** **b****c**")).toBe("<b> a</b> <b>b</b>**c**");
  });
  it("keeps titles and tips on one line", () => {
    const text = toMarkdown({ ...guide, title: "a\nb", steps: [{ id: "a", title: "c\n# d", description: "", tip: "e\n\nf", image: null }] }, false);
    expect(text).toContain("# a b\n");
    expect(text).toContain("## Step 1: c # d\n");
    expect(text).toContain("> 💡 e f\n");
  });
});

describe("toHtml", () => {
  const html = toHtml(guide);
  it("escapes the title, and the address of a picture", () => {
    expect(html).toContain("<title>Create a repo &lt;script&gt;");
    expect(html).not.toContain("<script>alert");
    const image = 'x" onerror="alert(1)';
    expect(toHtml({ ...guide, steps: [{ ...guide.steps[0], image }] })).toContain('src="x&quot; onerror=&quot;alert(1)"');
  });
  it("draws valid highlights and drops injected ones", () => {
    expect(html).toContain('style="left:90.2%;top:15.85%"');
    expect(html).toContain('src="data:image/jpeg;base64,BBBB"'); // step 2's image is rendered…
    expect(html).not.toContain("position:fixed"); // …but its injected highlight is not
    expect(html.match(/class="hl"/g)).toHaveLength(1);
  });
  it("shows marks in the heading, but not in the browser's tab", () => {
    const marked = toHtml({ ...guide, title: "Use **Save**" });
    expect(marked).toContain("<title>Use Save</title>");
    expect(marked).toContain("Use <strong>Save</strong></h1>");
  });
});

describe("published guides", () => {
  it("serves images by URL, with a new URL after an edit", () => {
    const g: Guide = { ...guide, steps: [{ id: "a&b", title: "", description: "", image: "data:image/jpeg;base64,AA==" }] };
    expect(withImageUrls(g, "abc123def0").steps[0].image).toBe("/g/abc123def0/img/0?v=0&s=a%26b");
    const edited = withImageUrls({ ...g, updatedAt: "2026-12-23T10:00:00.000Z" }, "abc123def0");
    expect(edited.steps[0].image).toBe(`/g/abc123def0/img/0?v=${Date.parse("2026-12-23T10:00:00.000Z")}&s=a%26b`);
  });
  it("escapes the title in embed code, and leaves out its marks", () => {
    expect(embedCode("https://x.test", "abc123def0", '"><script> **x**')).toContain('title="&quot;&gt;&lt;script&gt; x"');
  });
  it("marks right-to-left exports", () => {
    expect(toHtml({ ...guide, lang: "ar-SA" })).toContain('<html lang="ar-SA" dir="rtl">');
    expect(toHtml({ ...guide, lang: '"><script>' })).toContain('<html lang="en" dir="auto">');
  });
});
