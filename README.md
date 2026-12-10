# StepCast — show it once, get the guide

**StepCast turns a screen recording into an editable, shareable step-by-step guide using AI.**
Record your screen while you explain a task (in English or Hindi). StepCast keeps only the screenshots where the screen changes, and Gemini writes clear numbered steps from those screenshots plus your narration. You can edit the result, circle buttons, rewrite or translate it with AI, then publish a link or export it as PDF, Markdown or HTML.

- **Live demo:** https://stepcast.YOURDOMAIN.dev  <!-- TODO: replace -->
- **Video walkthrough:** https://youtu.be/XXXX  <!-- TODO: replace -->

> Built for *Assignment 8: AI-Powered Startup Replication Challenge*.

---

## 1. Startup research

| | |
|---|---|
| **Inspiration** | **Clueso** (clueso.io) |
| **Funding** | Series A, **October 2026**; ~$11.9M total raised (source: Indexed.vc "Recently Funded AI Companies in India — Last 180 Days", updated 4 Dec 2026) |
| **What they do** | Turn screen recordings into polished product videos and step-by-step documentation |

### Problem statement
Teams that make software keep explaining the same things: how to set up a feature, how to raise a refund, how to use a new dashboard. Writing that documentation by hand is slow and boring. You take 15–30 screenshots, crop them, add arrows, write a caption for each and paste everything into a doc. Then you redo it when the UI changes. So help docs end up missing or out of date, and support tickets pile up.

### Target audience
- **Customer-support & success teams** writing help-center articles
- **Product managers / product marketers** documenting new releases
- **Trainers & HR / L&D** creating onboarding SOPs for internal tools
- **Teachers & creators** making tutorials (a big audience in India, often wanting Hindi output)

### Business model (category)
B2B SaaS. Typically there's a free tier with limited guides or exports, then paid per-seat plans for teams that add branding, custom domains, more AI minutes, translations and integrations (help centres, Notion, Confluence). AI usage (minutes processed, languages) is a natural metered upsell.
*(Check Clueso's own pricing page for exact tiers before quoting numbers.)*

### Open-source ecosystem studied
| Project | What I learnt / used |
|---|---|
| [Cap](https://github.com/CapSoftware/Cap) — open-source Loom alternative | How browser/desktop screen capture and sharing flows are structured |
| [Screenity](https://github.com/alyssaxuu/screenity) — open-source screen recorder extension | `getDisplayMedia` + `MediaRecorder` recording patterns, mic handling |
| Web Speech API / MediaRecorder (browser standards) | Live captions and audio capture without a server |
| [Gemini API](https://ai.google.dev) | Multimodal model that reads screenshots + text in one request |

### How StepCast is different (original work, not a copy)
- **Key-frame detection runs in the browser:** a small perceptual-diff algorithm decides which frames matter, so you never upload a heavy video. It's faster, cheaper and more private.
- **Built for India:** narrate in Hindi or English, and output in English, Hindi or Hinglish. One-click "Translate to Hindi".
- **Simple to run:** no video-processing server, no ffmpeg. It runs on Vercel's free tier.
- **Exports are open formats:** Markdown, self-contained HTML, PDF and a public link.

---

## 2. Features
- 🎥 **Record** any tab or window (with optional mic narration and live captions), or **upload** an existing video
- 🧠 **Smart key frames:** keeps a screenshot only when the screen visibly changes (plus at least one every 8s)
- ✨ **AI guide writer:** Gemini writes a title, summary, transcript and 3–12 steps, with UI labels in **bold**
- ✏️ **Editor:** edit text, reorder or delete steps, add steps, swap screenshots, **click to add a highlight circle**
- 🪄 **AI rewrite:** simplify for beginners · make concise · add detail · translate to Hindi · fix grammar (with undo)
- 🔗 **Publish** a public share page · 🖨 **PDF** · ⬇ **Markdown / HTML** export
- 🧪 **Demo mode:** without an API key the whole flow still works with placeholder steps

## 3. How it works

```
Browser                                                     Server (Next.js route handlers)
───────                                                     ───────────────────────────────
getDisplayMedia ─► <video> ─► every 0.7s draw to 48×27 canvas
                               └─ grey-level diff ≥ 6 ? keep 1280px JPEG
mic ─► Web Speech API (live captions, timestamps)
     └► MediaRecorder (fallback audio)
Stop ─► pick ≤24 frames, shrink to 960px ──── POST /api/generate ──► Gemini (images + transcript)
                                                                     ◄─ JSON {title, steps[frameIndex…]}
Editor (React state) ── AI rewrite ────────── POST /api/rewrite  ──► Gemini (text only)
                    └─ Publish ────────────── POST /api/guides   ──► Supabase Postgres (jsonb)
/g/[id]  ◄──────────────────────────────────────────────────────── server-rendered share page
```

**Tech stack:** Next.js 16 (App Router, TypeScript) · Tailwind CSS 4 · Gemini API (REST, structured JSON output) · Supabase Postgres · Vercel

Key files:
- `lib/capture.ts`: frame sampler (change detection), video-file sampling, image shrinking
- `lib/gemini.ts`: prompts, JSON schemas, guide generation and rewrite
- `components/Studio.tsx`: recording, speech recognition and the processing pipeline
- `components/Editor.tsx`: the editor, AI rewrite, export and publish
- `app/g/[id]/page.tsx`: the public share page
- `lib/store.ts`: Supabase storage, with a local-file fallback for development

## 4. Run locally

```bash
npm install
cp .env.example .env.local   # add GEMINI_API_KEY (free: https://aistudio.google.com/apikey)
npm run dev                  # http://localhost:3000
```
Use **Chrome or Edge** on desktop for screen recording + live captions. Locally, published guides are saved to `.data/`.

## 5. Deploy (Vercel + Supabase)
1. **Supabase:** create a free project, open **SQL Editor** and run `supabase.sql`. Copy the **Project URL** and a **secret key** (`sb_secret_…`, or the legacy `service_role` key) from Project Settings → API Keys.
   - Troubleshooting: if **Publish link** says *permission denied*, run `supabase.sql` again — it contains the `grant select, insert … to service_role` line that new Supabase projects need. The URL may be pasted with or without `/rest/v1/`.
2. **Vercel:** go to **Add New → Project** and import this GitHub repo. Add these environment variables: `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`. Then deploy.
3. **Custom domain:** in Vercel go to Project → Settings → Domains, add `stepcast.yourname.dev`, and create the CNAME record it shows at your domain registrar.

## 6. Limitations & next steps
- Recordings are capped at 5 minutes, with up to 24 frames sent to the AI (to stay within serverless request limits).
- Live captions depend on the browser (Chrome/Edge). Other browsers fall back to sending audio or screenshots only.
- Next steps: user accounts and a guide library, AI auto-placing the highlight (bounding boxes), auto-generated narrated video, embeddable widget, team branding.

## 7. AI usage disclosure
I built this with AI coding assistants (Claude). I reviewed, tested, customised and debugged the code, and I can explain every part of it: the key-frame algorithm, the prompt and JSON-schema design, the size limits, and the storage fallback.
