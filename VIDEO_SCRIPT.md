# YouTube video script (~5–6 min)

**0:00 — Hook (15s)**
"Every time someone asks 'how do I do this?', you end up taking 20 screenshots and writing a doc. What if you could just show it once? This is StepCast."

**0:15 — The startup (45s)**
- On screen: the Indexed.vc list, with Clueso highlighted (Series A, Oct 2026).
- "Clueso raised a Series A in October to turn screen recordings into documentation and videos."
- Problem: docs are slow to write and go out of date. Audience: support teams, PMs, trainers, teachers.
- Business model: B2B SaaS with a free tier and per-seat team plans, with AI usage as an upsell.

**1:00 — Open source I studied (30s)**
- Cap and Screenity (show the GitHub pages) for screen recording; the browser Web Speech API; Gemini for multimodal AI.
- "My version is original: frame detection runs in the browser, there's Hindi support, and you don't need a video server."

**1:30 — Live demo (2.5 min)**
1. Open `stepcast.<yourdomain>`. Show the landing page and click **Record a guide**.
2. Hint: "How to create a GitHub repository". Narrate in English. Click **Start recording** and share a tab.
3. Do the task while talking. Point out the live captions and the key-screenshot counter.
4. Click **Stop & generate**. Show the steps Gemini wrote, with **bold** button names.
5. Edit a step, click a screenshot to add the red highlight, reorder a step.
6. AI rewrite → **Translate to Hindi**, then **Undo**.
7. **Publish link**: open the share page, then click **Save as PDF**.

**4:00 — How it works (1 min)**
- Show the diagram in the README. Explain the 48×27 grey-scale diff, why only ≤24 shrunk frames go to the AI (speed, cost, the 4.5 MB serverless limit), the JSON-schema structured output, and Supabase storage.
- Show the code briefly: `lib/capture.ts` → `FrameSampler.sample`, and `lib/gemini.ts` → the prompt.

**5:00 — Wrap-up (30s)**
- Limitations and next steps (accounts, AI auto-highlight, narrated video export).
- Links: GitHub repo + live URL. "Thanks for watching!"
