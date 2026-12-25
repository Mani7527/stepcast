import { AppError } from "@/lib/errors";
import { sharedRateLimit } from "@/lib/ratelimit";
import { fail, failWith } from "@/lib/respond";
import { text } from "@/lib/validate";
import { speak, VOICES } from "@/lib/voice";

export const maxDuration = 60;

/** Read one step aloud for a video export. Returns a WAV file. */
export async function POST(req: Request) {
  const deadline = Date.now() + 52_000;
  const limited = await sharedRateLimit(req, "voice", 80, 10 * 60_000);
  if (limited) return limited;
  const body = await req.json().catch(() => null);
  const input = text(body?.text, 1200).trim();
  if (!input) return fail("nothingToRead", 400);
  try {
    const wav = await speak(input, VOICES.find((v) => v === body.voice) ?? "Kore", deadline);
    return new Response(new Uint8Array(wav), { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } });
  } catch (e) {
    return failWith(e, (e instanceof AppError && e.status) || 502);
  }
}
