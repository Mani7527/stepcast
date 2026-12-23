import { getScreenshot } from "@/lib/store";

// Serves one step's screenshot as a real image file, so the share page stays a few KB and
// screenshots are cached: by browsers for a year (an edited guide gets new addresses, see withImageUrls) and by the CDN
// for 5 minutes (a deleted guide's screenshots must stop being served soon; revalidateTag can't purge
// CDN copies of a plain route handler).

const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,/;

export async function GET(req: Request, ctx: RouteContext<"/g/[id]/img/[n]">) {
  const { id, n } = await ctx.params;
  if (!/^\d{1,2}$/.test(n)) return new Response("Not found", { status: 404 });

  let image: string | null;
  try {
    image = await getScreenshot(id, Number(n), new URL(req.url).searchParams.get("s"));
  } catch (e) {
    console.error(e);
    return new Response("Guide storage is unavailable", { status: 503, headers: { "Retry-After": "60" } });
  }
  // Only raster formats from an allowlist: never echo another stored type (e.g. SVG, which can carry script).
  const m = image ? DATA_URL.exec(image) : null;
  if (!image || !m) return new Response("Not found", { status: 404 });

  return new Response(Buffer.from(image.slice(m[0].length), "base64"), {
    headers: {
      "Content-Type": m[1],
      "Cache-Control": "public, max-age=31536000, s-maxage=300, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
