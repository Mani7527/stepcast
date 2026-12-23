// AI voice-over for exported videos (Gemini text-to-speech). Always returns a WAV file.

import { plainText } from "./format";

const MODELS = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview"];
export const VOICES = ["Kore", "Puck", "Aoede", "Charon"] as const;
export type Voice = (typeof VOICES)[number];

/** Wrap raw 16-bit little-endian PCM in a WAV header. */
export function pcmToWav(pcm: Buffer, rate: number, channels = 1): Buffer {
  const h = Buffer.alloc(44);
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

/** The models answer with either a WAV file or bare PCM ("audio/l16; rate=24000; channels=1"). */
export function toWav(mimeType: string, data: Buffer): Buffer | null {
  if (data.subarray(0, 4).toString("latin1") === "RIFF") return data;
  if (!/^audio\/l16/i.test(mimeType)) return null;
  const num = (name: string, fallback: number) => Number(new RegExp(`${name}=(\\d+)`, "i").exec(mimeType)?.[1]) || fallback;
  return pcmToWav(data, num("rate", 24000), num("channels", 1));
}

/** `status` is 429 when the AI voice is out of quota, 502 when it is worth trying again soon. */
export class VoiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function speak(input: string, voice: Voice, deadline: number): Promise<Buffer> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new VoiceError("AI voice needs GEMINI_API_KEY to be set.", 400);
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
  throw limited
    ? new VoiceError("The AI voice has reached its limit for now. Try again later, or make the video with captions only.", 429)
    : new VoiceError("The AI voice isn't answering. Try again in a minute, or make the video with captions only.", 502);
}
