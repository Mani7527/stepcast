import { saveGuide } from "@/lib/store";
import type { Guide } from "@/lib/types";

export async function POST(req: Request) {
  const g = (await req.json().catch(() => null)) as Guide | null;
  if (!g || typeof g.title !== "string" || !Array.isArray(g.steps) || g.steps.length === 0) {
    return Response.json({ error: "Guide is empty" }, { status: 400 });
  }
  const guide: Guide = {
    title: g.title.slice(0, 200),
    summary: String(g.summary ?? "").slice(0, 1000),
    transcript: String(g.transcript ?? "").slice(0, 20000),
    createdAt: new Date().toISOString(),
    steps: g.steps.slice(0, 60).map((s, i) => ({
      id: String(s.id ?? i),
      title: String(s.title ?? "").slice(0, 300),
      description: String(s.description ?? "").slice(0, 3000),
      tip: s.tip ? String(s.tip).slice(0, 1000) : undefined,
      image: typeof s.image === "string" && s.image.startsWith("data:image/") ? s.image : null,
      highlight: s.highlight && typeof s.highlight.x === "number" ? { x: s.highlight.x, y: s.highlight.y } : null,
    })),
  };
  try {
    const id = await saveGuide(guide);
    return Response.json({ id });
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
