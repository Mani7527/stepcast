# StepCast — show it once, get the guide

[![CI](https://github.com/Mani7527/stepcast/actions/workflows/ci.yml/badge.svg)](https://github.com/Mani7527/stepcast/actions/workflows/ci.yml)

**StepCast turns a screen recording into an editable, shareable step-by-step guide using AI.**
Record your screen while you explain a task (in English or Hindi). StepCast keeps only the screenshots where the screen changes. Gemini writes clear numbered steps from those screenshots plus your narration, **and circles the button to click on every screenshot**. You can edit the result, rewrite or translate it with AI, then publish a link or export it as PDF, Markdown or HTML.

- **Live demo:** https://stepcast.YOURDOMAIN.dev  <!-- TODO: replace -->
- **Video walkthrough:** https://youtu.be/XXXX  <!-- TODO: replace -->

> Built for *Assignment 8: AI-Powered Startup Replication Challenge*.

![The StepCast editor right after AI generation: numbered steps with the clicked element ringed automatically](docs/screenshots/editor.png)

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
| [Gemini API](https://ai.google.dev) | Multimodal model that reads screenshots + text in one request, and returns bounding boxes for UI elements |

### How StepCast is different (original work, not a copy)
- **Key-frame detection runs in the browser:** a small change-detection algorithm decides which frames matter, so you never upload a heavy video. It's faster, cheaper and more private.
- **AI auto-highlight:** Gemini locates the button or field each step acts on, and StepCast draws the ring for you.
- **Built for India:** narrate in Hindi or English, and output in English, Hindi or Hinglish. One-click "Translate to Hindi".
- **Simple to run:** no video-processing server, no ffmpeg. It runs on the free tiers of Vercel and Supabase.
- **Exports are open formats:** Markdown, self-contained HTML, PDF and a public link.

---

## 2. Features
- 🎥 **Record** any tab or window (with optional mic narration and live captions), or **upload** an existing video
- 🧠 **Smart key frames:** keeps a screenshot once the screen has changed *and settled*, so you get each new page, menu or dialog but no half-loaded pages or every-keystroke duplicates. It ignores the mouse pointer, a webcam bubble or a playing video, keeps the scrolled-to view once you stop scrolling, and keeps what you typed even if you press Enter straight away (unless it is very short)
- ✨ **AI guide writer:** Gemini writes a title, summary, transcript and 3–12 steps, with UI labels in **bold**
- 🎯 **AI auto-highlight:** each step's screenshot gets a ring around the element to click or fill in
- ✏️ **Editor:** edit text, reorder, delete or add steps, swap screenshots, click to move a highlight. **Drafts autosave**, so a reload never loses work
- 🪄 **AI rewrite:** simplify for beginners · make concise · add detail · translate to Hindi · fix grammar (with undo)
- 🔗 **Publish** a fast public share page with a **link-preview card** · 🖨 **PDF** · ⬇ **Markdown / HTML** export
- 🗂 **Your published guides:** a list in your browser, with **Delete** to take a link down
- 🧪 **Demo mode:** without an API key the whole flow still works with placeholder steps

| Public share page | Link-preview card (WhatsApp, Slack, LinkedIn, X) |
|---|---|
| ![Share page](docs/screenshots/share-page.png) | ![Preview card](docs/screenshots/preview-card.png) |

## 3. How it works

```
Browser                                                       Server (Next.js route handlers)
───────                                                       ───────────────────────────────
getDisplayMedia ─► <video> ─► every 0.5 s (Worker timer): 320×180 grey signature
                               ├─ ignore pointer-sized changes and areas that keep moving
                               └─ changed since the last kept frame and settled ─► keep a 1280px JPEG
                                  (a screen with unsaved edits is kept just before it's left)
mic ─► Web Speech API (live captions with timestamps)
     └► MediaRecorder (fallback audio)
Stop ─► pick ≤24 frames (biggest changes first), shrink to 960px ─ POST /api/generate ─► Gemini
                                                                   ◄─ JSON {title, steps[frameIndex, box_2d]}
        box_2d [ymin,xmin,ymax,xmax] 0–1000 ─► ring at the box centre
Editor (autosaved to IndexedDB) ─ AI rewrite ─ POST /api/rewrite ─► Gemini (text only)
                                └ Publish ──── POST /api/guides  ─► Supabase Postgres (jsonb)
/g/[id] share page (a few KB) · /g/[id]/img/[n] cached screenshots · /g/[id]/opengraph-image preview card
```

**The key-frame detector, in detail** (`lib/capture.ts`)
- **Signature:** each sample is shrunk to a 320×180 grey thumbnail with high-quality smoothing. A pixel has *changed* when its grey level moves by more than 28, and changed pixels are grouped into regions (the letters of a word join up).
- **Pointer-proof:** a region no bigger than 6×8 px is ignored. I measured real UI changes in Chrome on 1280–2560 px wide screens at 1×–2× scaling: the mouse pointer, moved or nudged, spans at most 6×5 px, while a typed 8-letter word spans 6–12 (narrowest on a 2560 px wide screen at 1×), a toggle 6–11 and a tooltip or menu 20+.
- **Settled:** a new page counts as settled when nothing bigger than the pointer changed since the previous sample. An edit within a page counts as settled when nothing changed *next to it*, so typing gives one screenshot, not one per keystroke.
- **Leaving a screen:** when a new page starts to appear, the previous sample is kept first if it held a small change that never settled (you type a name and press Enter at once, or click an item in a small menu and the next page starts to appear while the menu is still showing).
- **Moving areas:** pixels that changed in at least 4 of the last 16 samples (a video, a webcam bubble, a spinner, a blinking caret) are left out, so the rest of the screen can still settle.
- **Scrolling:** when over 15% of the screen is moving, it counts as scrolling. Everything is compared except what was already moving (a webcam bubble, a video that has been playing for a few seconds, also where the page scrolled it to), so the scrolled-to view is kept as soon as you stop (a column of text a fifth of the screen wide is enough), and one screenshot is kept per 8 s of continuous change. Motion that never covers 40% of the screen and lasts more than 10 s is a video after all, so it is left out again; motion that has covered 40% (a page scroll) is compared until it covers less than 25%, but for at most 8 s after it last covered 40%.
- **Background tab:** while you record another tab, this one is in the background, where Chrome slows normal timers to once a second. Sampling therefore runs on a Web Worker timer.
- **Too many frames:** the AI gets the first and last screenshot, then the biggest changes (new pages before small edits).
- **Measured end to end:** the real Studio recorded a scripted 21-second flow in Chrome, with a webcam-style bubble and a wandering pointer the whole time. The flow was: home → a menu open for 0.9 s → a new form → type a name and tick a box → create → toast → dialog. The detector kept exactly the 8 key screens, both live and from the uploaded WebM. The previous version (160×90 thumbnails, ≥16 changed pixels) missed the menu and the new form, and kept 4 duplicates while typing.

**The AI part, in detail**
- **One multimodal request:** the screenshots go in chronological order, each labelled `Screenshot i (t=12.3s)`, together with the timestamped live transcript. Gemini matches what you *said* to what you *showed*.
- **Structured output:** a JSON schema forces `{title, summary, transcript, steps[{frameIndex, title, description, tip?, box_2d?}]}`, so there's no fragile text parsing. Every field is validated server-side: frame indexes are clamped, and boxes are dropped if they are malformed, inverted or cover most of the screen.
- **Auto-highlight:** `box_2d` uses Gemini's native object-detection format (`[ymin, xmin, ymax, xmax]`, normalised to 0–1000). Its centre becomes the ring position. The prompt asks for the screenshot *before* each click, so the target is still visible. On a synthetic test recording, all four rings landed within 0.1% of the true button centres.
- **Rewrite without hallucinating:** rewrite prompts say that the model can't see the screen, must not invent UI details, and must keep `**labels**` intact.
- **Reliability:** a model fallback chain (for retired models, 429s and 503s), per-model timeouts, and one time budget per request that stays under Vercel's function limit. If Gemini rejects a browser audio format, the request is retried without audio. If generation still fails (a rate limit, a busy AI), the recording stays in the page and **Try again** re-runs only the AI step.

**Tech stack:** Next.js 16 (App Router, Cache Components, TypeScript) · React 19 · Tailwind CSS 4 · Gemini API (REST, structured JSON output) · Supabase Postgres · Vercel · Vitest

Key files:
- `lib/capture.ts`: key-frame detector (pointer-proof change regions, settling, moving-area mask), Worker-timed sampling, video-file sampling, frame ranking
- `lib/gemini.ts`: prompts, JSON schemas, model fallback, guide generation and rewrite
- `lib/validate.ts`: input cleaning shared by the API and the renderers (highlights, images, boxes)
- `components/Studio.tsx`: recording, speech recognition, the processing pipeline, draft autosave
- `components/Editor.tsx`: the editor, AI rewrite, export and publish
- `app/g/[id]/`: the public share page, its image route and its preview card
- `lib/store.ts`: Supabase storage (with delete tokens), with a local-file fallback for development
- `tests/`: unit tests

## 4. Run locally

```bash
npm install
cp .env.example .env.local   # add GEMINI_API_KEY (free: https://aistudio.google.com/apikey)
npm run dev                  # http://localhost:3000
```
Use **Chrome or Edge** on desktop for screen recording + live captions. Locally, published guides are saved to `.data/` unless Supabase is configured.

### Tests
```bash
npm test            # 84 unit tests (Vitest), ~1 s
npm run lint
npm run typecheck
```
The tests cover validation and injection defences, the key-frame detector (pointer, typing, webcam bubble, playing video, page and column scrolling, also with a bubble or a video on screen, quick menus, half-loaded pages), the Gemini fallback chain, storage and delete tokens, the published-guides list, rate limiting and the publish API. GitHub Actions runs lint, typecheck, tests and a production build on every push.

## 5. Deploy (Vercel + Supabase)
1. **Supabase:** create a free project, open **SQL Editor** and run `supabase.sql`. It is safe to run again, so re-run it after pulling updates (it adds delete support and a storage guard). Copy the **Project URL** and a **secret key** (`sb_secret_…`, or the legacy `service_role` key) from Project Settings → API Keys.
   - *Permission denied* when publishing → run `supabase.sql` again (new projects need its `grant` line), and check that you copied the **secret** key, not the publishable one. StepCast detects the publishable key and tells you.
   - Free projects **pause after about 7 days without activity**. The included Vercel cron (`vercel.json` → `/api/keepalive`, daily) prevents that. If a project did pause, click **Restore** in the Supabase dashboard.
2. **Vercel:** go to **Add New → Project** and import this GitHub repo. Add `GEMINI_API_KEY`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, optionally `CRON_SECRET` (any random string; Vercel sends it with the cron call), then deploy.
3. **Custom domain:** in Vercel go to Project → Settings → Domains, add `stepcast.yourname.dev`, and create the CNAME record it shows at your registrar. Then set `NEXT_PUBLIC_SITE_URL=https://stepcast.yourname.dev` and redeploy, so share links and preview cards use your domain. (Until then they use Vercel's production domain automatically. Preview-deployment URLs sit behind Vercel's login.)

## 6. Security, privacy & reliability
- **Untrusted input everywhere:** every API validates and caps its input. Highlights must be finite percentages, images must be base64 JPEG/PNG/WebP, and body sizes are capped. The renderers re-validate too, so even old stored data can't inject CSS or markup (covered by tests).
- **Secrets stay on the server:** the Gemini key goes in a request header, never in a URL. Supabase has row-level security on with no policies, so the public key can read nothing. The server uses the secret key.
- **Delete tokens:** publishing returns a random 120-bit token that only your browser keeps. The database stores its SHA-256 hash.
- **Abuse limits:** per-IP rate limits on every API, and a database trigger that refuses new guides past ~350 MB, so the free database can't be filled. (To free space after deleting old guides, run `vacuum full public.guides;` in the SQL Editor.)
- **Cheap to serve:** share pages are a few KB. Screenshots and preview cards are cached by browsers and, for 5 minutes, by the CDN.
- **Privacy:** recording happens in your browser, and only the chosen screenshots and your narration go to Google's Gemini API. A published guide doesn't store your narration, only its steps and screenshots. On the free tier Google may use API data to improve its products, so don't record passwords or private data, or use a paid key.

## 7. Limitations & next steps
- Recordings are capped at 5 minutes, with up to 24 frames sent to the AI (to stay within serverless request limits).
- Live captions depend on the browser (Chrome/Edge). Other browsers fall back to sending audio, or screenshots only.
- Rate limits are counted per server instance (best effort). For production, use Vercel Firewall or a shared store.
- After you delete a guide, the CDN can still serve copies of its screenshots and preview card for up to 5 minutes, and browsers that already loaded them keep their own copies.
- Delete keys live only in the browser that published the guide. If you clear that site's data, you can't delete those links yourself any more; the site owner can still remove them in Supabase.
- In production, a missing guide's page shows "This guide isn't here" with a `noindex` tag but HTTP status 200, not 404. Next.js streams the page shell before it knows the guide is missing.
- Key frames, where the detector can miss a step:
  - A checkbox or radio tick, or a short entry, is too small to tell apart from the mouse pointer: up to about 4 characters on a 1280 px wide or Retina screen, about 5 at 1920×1080 and up to 8 at 2560×1440 (14 px text, 100% scaling). It gets no screenshot of its own and appears only if a later screenshot of the same screen is kept, so it is missed if your next action opens a new page or ends the recording.
  - A menu or tooltip shown for less than about 1 s may be missed. Clicking an item in a small menu that opens a new page still keeps the menu if the new page starts to appear while the menu is showing; a menu that closes on click before a slower page appears can be missed.
  - For about 12 s after a video or animation covering 15–40% of the screen starts playing (or resumes after a pause of several seconds), only one screenshot per 8 s is kept. If you scroll during that time, this can go on until about 15 s after the scroll; the same can happen for several seconds after a scroll that moves a playing video by more than half its height. Scrolling a narrow area (a column or a list) slowly, or for more than about 10 s at a stretch, can lose the scrolled-to view.
- Next steps: user accounts and a team guide library, narrated video export (like Clueso's product videos), editing a published guide in place, an embeddable widget, team branding.

## 8. AI usage disclosure
I built this with an AI coding assistant (Claude Code). I reviewed, tested, customised and debugged the code, and I can explain every part of it: the key-frame algorithm, the prompt and JSON-schema design, auto-highlight, the size and time limits, and the storage design.
