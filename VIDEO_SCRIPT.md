# YouTube video script (~5–6 min)

**0:00 — Hook (15s)**
"Every time someone asks 'how do I do this?', you end up taking 20 screenshots, drawing red circles and writing a doc. What if you could just show it once? This is StepCast."

**0:15 — The startup (45s)**
- On screen: the Indexed.vc list, with Clueso highlighted (Series A, Oct 2026).
- "Clueso raised a Series A in October to turn screen recordings into documentation and videos."
- Problem: docs are slow to write and go out of date. Audience: support teams, PMs, trainers, teachers.
- Business model: B2B SaaS with a free tier and per-seat team plans, with AI usage as an upsell.

**1:00 — Open source I studied (30s)**
- Cap and Screenity (show the GitHub pages) for screen recording; the browser Web Speech API; Gemini for multimodal AI.
- "My version is original: frame detection runs in the browser, the AI circles the buttons for you, there's Hindi support, and you don't need a video server."

**1:30 — Live demo (2.5 min)**
1. Open https://stepcast-seven.vercel.app. Show the landing page and click **Record a guide**.
2. Hint: "How to create a GitHub repository". Narrate in English. Click **Start recording** and share a tab.
3. Do the task while talking. Point out the live captions and the key-screenshot counter.
4. Click **Stop & generate**. Show the steps Gemini wrote, with **bold** button names, and **the red rings Gemini placed on each button by itself**.
5. Edit a step, click a screenshot to move a ring, and reorder a step. Reload the page to show that **Resume editing** brings the draft back.
6. AI rewrite → **Translate to Hindi**, then **Undo**.
7. **Publish link**: open the share page and click **Save as PDF**. Paste the link into WhatsApp or Slack to show the **preview card**.
8. On the New guide page, show **Your published guides**, then **Delete** one, and show that the link stops working.

**4:00 — How it works (1 min)**
- Show the diagram in the README. Explain:
  - Change detection: a 320×180 grey signature every 0.5 s, on a Web Worker timer so it keeps pace while you're in another tab. Changed pixels are grouped into regions, and anything pointer-sized (6×8 px or smaller, measured) is ignored. A screen is kept once it settles. Areas that keep moving (a webcam bubble, a video) are left out, a large moving area counts as scrolling so the scrolled-to view is kept once you stop (the bubble stays left out), and a typed-in form is kept just before you press Enter. On a scripted test flow with a webcam bubble, it kept all 8 key screens; the previous version missed 2 and kept 4 duplicates while typing.
  - Why only ≤24 shrunk frames go to the AI: speed, cost, and the 4.5 MB serverless limit.
  - JSON-schema structured output, plus `box_2d` bounding boxes for auto-highlight.
  - Supabase storage, cached share pages and delete tokens.
- Show the code briefly: `lib/capture.ts` → `KeyFrameDetector`, `lib/gemini.ts` → the prompt and schema, and `npm test` running 85 tests (green CI badge).

**5:00 — Wrap-up (30s)**
- Limitations and next steps (accounts, narrated video export, editing published guides).
- Links: GitHub repo + live URL. "Thanks for watching!"
