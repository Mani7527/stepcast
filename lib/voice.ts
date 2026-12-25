// AI voice-over for exported videos (Gemini text-to-speech). Always returns a WAV file.

import { AppError } from "./errors";
import { plainText } from "./format";

const MODELS = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview"];
export const VOICES = ["Kore", "Puck", "Aoede", "Charon"] as const;
export type Voice = (typeof VOICES)[number];

const WAV_HEADER = 44;
/** Wrap raw 16-bit little-endian PCM in a WAV header. */
export function pcmToWav(pcm: Buffer, rate: number, channels = 1): Buffer {
  const h = Buffer.alloc(WAV_HEADER);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(channels, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * channels * 2, 28);
  h.writeUInt16LE(channels * 2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

/** The models answer with either a WAV file or bare PCM ("audio/l16; rate=24000; channels=1"). Null for anything else, and for silence. */
export function toWav(mimeType: string, data: Buffer): Buffer | null {
  if (data.subarray(0, 4).toString("latin1") === "RIFF") return data.length > WAV_HEADER ? data : null;
  if (!/^audio\/l16/i.test(mimeType) || data.length === 0) return null;
  const num = (name: string, fallback: number) => Number(new RegExp(`${name}=(\\d+)`, "i").exec(mimeType)?.[1]) || fallback;
  return pcmToWav(data, num("rate", 24000), num("channels", 1));
}

/** Throws an AppError with status 429 when the AI voice is out of quota, 502 when it is worth trying again soon. */
export async function speak(input: string, voice: Voice, deadline: number): Promise<Buffer> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new AppError("noVoiceKey", { status: 400 });
  let limited = false;
  for (const model of MODELS) {
    const left = deadline - Date.now();
    if (left < 4_000) break;
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          // Only the words to speak: these models read instructions such as "in a friendly voice" out loud too.
          contents: [{ parts: [{ text: plainText(input) }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
          },
        }),
        signal: AbortSignal.timeout(Math.min(left, 20_000)),
      });
      if (!res.ok) {
        limited ||= res.status === 429;
        console.warn(`Voice model ${model}: ${res.status}`);
        continue;
      }
      const part = (await res.json())?.candidates?.[0]?.content?.parts?.find(
        (p: { inlineData?: { data?: string } }) => p?.inlineData?.data,
      )?.inlineData;
      const wav = part && toWav(String(part.mimeType), Buffer.from(part.data, "base64"));
      if (wav) return wav;
    } catch (e) {
      console.warn(`Voice model ${model}:`, (e as Error).message);
    }
  }
  throw limited ? new AppError("voiceLimit", { status: 429 }) : new AppError("voiceBusy", { status: 502 });
}
