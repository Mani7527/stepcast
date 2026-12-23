# Startup research

StepCast began as an entry for *Assignment 8: AI-Powered Startup Replication Challenge* (December 2026). This is the research behind it, as written then.

| | |
|---|---|
| **Inspiration** | **Clueso** (clueso.io) |
| **Funding** | Series A, **October 2026**; ~$11.9M total raised (source: Indexed.vc "Recently Funded AI Companies in India — Last 180 Days", updated 4 Dec 2026) |
| **What they do** | Turn screen recordings into polished product videos and step-by-step documentation |

## Problem statement
Teams that make software keep explaining the same things: how to set up a feature, how to raise a refund, how to use a new dashboard. Writing that documentation by hand is slow and boring. You take 15–30 screenshots, crop them, add arrows, write a caption for each and paste everything into a doc. Then you redo it when the UI changes. So help docs end up missing or out of date, and support tickets pile up.

## Target audience
- **Customer-support & success teams** writing help-center articles
- **Product managers / product marketers** documenting new releases
- **Trainers & HR / L&D** creating onboarding SOPs for internal tools
- **Teachers & creators** making tutorials (a big audience in India, often wanting Hindi output)

## Business model (category)
B2B SaaS. Typically there's a free tier with limited guides or exports, then paid per-seat plans for teams that add branding, custom domains, more AI minutes, translations and integrations (help centres, Notion, Confluence). AI usage (minutes processed, languages) is a natural metered upsell.
*(Check Clueso's own pricing page for exact tiers before quoting numbers.)*

## Open-source ecosystem studied
| Project | What I learnt / used |
|---|---|
| [Cap](https://github.com/CapSoftware/Cap) — open-source Loom alternative | How browser/desktop screen capture and sharing flows are structured |
| [Screenity](https://github.com/alyssaxuu/screenity) — open-source screen recorder extension | `getDisplayMedia` + `MediaRecorder` recording patterns, mic handling |
| Web Speech API / MediaRecorder (browser standards) | Live captions and audio capture without a server |
| [Gemini API](https://ai.google.dev) | Multimodal model that reads screenshots + text in one request, and returns bounding boxes for UI elements |

## How StepCast is different (original work, not a copy)
- **Key-frame detection runs in the browser:** a small change-detection algorithm decides which frames matter, so you never upload a heavy video. It's faster, cheaper and more private.
- **AI auto-highlight:** Gemini locates the button or field each step acts on, and StepCast draws the ring for you.
- **Built for India:** narrate in Hindi or English, and output in English, Hindi or Hinglish. One-click "Translate to Hindi".
- **Simple to run:** no video-processing server, no ffmpeg. It runs on the free tiers of Vercel and Supabase.
- **Exports are open formats:** Markdown, self-contained HTML, PDF and a public link.
