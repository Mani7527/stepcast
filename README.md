# StepCast

[![CI](https://github.com/Mani7527/stepcast/actions/workflows/ci.yml/badge.svg)](https://github.com/Mani7527/stepcast/actions/workflows/ci.yml)

**Show a task once, and get a step-by-step guide you can share.**

StepCast turns a screen recording into a written guide. Record your screen while you explain how to do something. StepCast picks the screenshots that matter, and AI writes the steps and marks where to click. You check the guide, hide anything private and share it with a link.

It's for anyone who keeps explaining the same thing, whether to customers, new colleagues or students.

**Try it: [stepcast.manikesh.online](https://stepcast.manikesh.online)** (free, no account needed). You can also open [an example guide](https://stepcast.manikesh.online/example) or watch [a video of the first version](https://youtu.be/vmmhWS6k_P0).

![The StepCast editor: a step with its screenshot, a red ring around the name to click, and the email addresses and phone numbers marked as private details](docs/screenshots/editor.jpg)

## How to use it

1. **Record.** Share your screen and talk through the task, or upload a video. The video never leaves your browser: only key screenshots and your narration go to the AI.
2. **Check.** Edit the text, swap screenshots and move the red rings. StepCast points out the email addresses, phone numbers and secret keys it finds in them, and hides them with one click.
3. **Share.** Publish a link, put the guide on your own website, or export it as a video with an AI voice, a PDF, a web page or Markdown.

## What else it does

- **Languages:** talk in one language and get the guide in another. StepCast writes guides in 26 languages, and the app itself comes in 9, including Hindi, Arabic and Japanese.
- **Walkthrough:** readers can play a guide step by step, with a zoom on what to click, or have it read aloud.
- **Updates:** change a guide after publishing it, and the link stays the same.
- **Feedback:** see how often a guide was opened and whether it helped, without tracking cookies.
- **Accessibility:** the editor and the walkthrough work from the keyboard, and every page passes automated WCAG 2.2 AA checks.

| Walkthrough | On a phone, in dark mode |
|---|---|
| ![The walkthrough, zoomed in on the button to click](docs/screenshots/walkthrough.jpg) | ![The home page on a phone in dark mode](docs/screenshots/phone.jpg) |

## Good to know

- Recordings can be up to 5 minutes long and need a desktop browser. Finished guides open on phones, too.
- The AI can miss a private detail, so look at every screenshot before you publish.
- StepCast is tested in Chrome and in WebKit, Safari's engine. Firefox is untested.
- AI translated the app, and no native speaker has checked the translations yet.

The other limits are in [How StepCast works](docs/how-it-works.md#limits).

## Built with

Next.js 16, React 19, TypeScript, Tailwind CSS 4, Google Gemini and Supabase Postgres, hosted on Vercel. The browser itself finds the key moments in a recording and makes the video. **[How StepCast works](docs/how-it-works.md)** explains the interesting parts, including security and privacy.

## Run it locally

```bash
npm install
cp .env.example .env.local   # add GEMINI_API_KEY (free: https://aistudio.google.com/apikey)
npm run dev                  # http://localhost:3000
```

Without a key, everything works with placeholder steps. Without Supabase, guides are saved in `.data/`.

```bash
npm test && npm run lint && npm run typecheck
```

GitHub Actions runs those and a production build on every pull request and every push to `main`. To put your own copy online, follow [the deployment guide](docs/deploy.md).

## Background

StepCast started as a study of Clueso for a startup replication assignment: [the research](docs/startup-research.md).

## AI usage disclosure
I built this with an AI coding assistant (Claude Code). I reviewed, tested, customised and debugged the code, and I can explain every part of it: the key-frame algorithm, the prompt and JSON-schema design, auto-highlight, the size and time limits, and the storage design.
