# How StepCast works

## Key-frame detector

In `lib/capture.ts`.

- **Signature:** each sample is shrunk to a 320×180 grey thumbnail with high-quality smoothing. A pixel has *changed* when its grey level moves by more than 28, and changed pixels are grouped into regions (the letters of a word join up).
- **Pointer-proof:** a region no bigger than 6×8 px is ignored. I measured real UI changes in Chrome on 1280–2560 px wide screens at 1×–2× scaling: the mouse pointer, moved or nudged, spans at most 6×5 px, while a typed 8-letter word spans 6–12 (narrowest on a 2560 px wide screen at 1×), a toggle 6–11 and a tooltip or menu 20+.
- **Settled:** a new page counts as settled when nothing bigger than the pointer changed since the previous sample. An edit within a page counts as settled when nothing changed *next to it*, so typing gives one screenshot, not one per keystroke.
- **Leaving a screen:** when a new page starts to appear, the previous sample is kept first if it held a small change that never settled (you type a name and press Enter at once, or click an item in a small menu and the next page starts to appear while the menu is still showing).
- **Moving areas:** pixels that changed in at least 4 of the last 16 samples (a video, a webcam bubble, a spinner, a blinking caret) are left out, so the rest of the screen can still settle.
- **Scrolling:** when over 15% of the screen is moving, it counts as scrolling. Everything is compared except what was already moving (a webcam bubble, a video that has been playing for a few seconds), so the scrolled-to view is kept as soon as you stop (a column of text a fifth of the screen wide is enough), and one screenshot is kept per 8 s of continuous change. Motion that never covers 40% of the screen and lasts more than 10 s is a video after all, so it is left out again; motion that has covered 40% (a page scroll) is compared until it covers less than 25%, but for at most 8 s after it last covered 40%.
- **Background tab:** while you record another tab, this one is in the background, where Chrome slows normal timers to once a second. Sampling therefore runs on a Web Worker timer.
- **Too many frames:** the AI gets the first and last screenshot, then the biggest changes (new pages before small edits).
- **Measured end to end:** the real Studio recorded a scripted 21-second flow in Chrome, with a webcam-style bubble and a wandering pointer the whole time. The flow was: home → a menu open for 0.9 s → a new form → type a name and tick a box → create → toast → dialog. The detector kept exactly the 8 key screens, both live and from the uploaded WebM. The previous version (160×90 thumbnails, ≥16 changed pixels) missed the menu and the new form, and kept 4 duplicates while typing.

### Where it can miss a step

- A checkbox or radio tick, or a short entry, is too small to tell apart from the mouse pointer: up to about 4 characters on a 1280 px wide or Retina screen, about 5 at 1920×1080 and up to 8 at 2560×1440 (14 px text, 100% scaling). It gets no screenshot of its own and appears only if a later screenshot of the same screen is kept, so it is missed if your next action opens a new page or ends the recording.
- A menu or tooltip shown for less than about 1 s may be missed. Clicking an item in a small menu that opens a new page still keeps the menu if the new page starts to appear while the menu is showing; a menu that closes on click before a slower page appears can be missed.
- For about 12 s after a video or animation covering 15–40% of the screen starts playing (or resumes after a pause of several seconds), only one screenshot per 8 s is kept. If you scroll during that time, this can go on until about 15 s after the scroll; the same can happen for several seconds after a scroll that moves a playing video. Scrolling a narrow area (a column or a list) slowly, or scrolling for more than about 10 s at a stretch, can lose the scrolled-to view.

## Writing the guide

- **One multimodal request:** the screenshots go in chronological order, each labelled `Screenshot i (t=12.3s)`, together with the timestamped live transcript. Gemini matches what you *said* to what you *showed*.
- **Structured output:** a JSON schema forces `{title, summary, transcript, steps[{frameIndex, title, description, tip?, box_2d?}]}`, so there's no fragile text parsing. Every field is validated server-side: frame indexes are clamped, and boxes are dropped if they are malformed, inverted or cover most of the screen.
- **Auto-highlight:** `box_2d` uses Gemini's native object-detection format (`[ymin, xmin, ymax, xmax]`, normalised to 0–1000). Its centre becomes the ring position. The prompt asks for the screenshot *before* each click, so the target is still visible. In a check with three made-up apps (11 clicks, repeated three times with `gemini-3.5-flash-lite`, December 2026), all 33 rings were on the element their step names, with a median distance of 1.3 px from its centre on a 1280 px screen.
- **Rewrite without hallucinating:** rewrite prompts say that the model can't see the screen, must not invent UI details, and must keep `**labels**` intact.
- **Reliability:** a model fallback chain (for retired models, 429s and 503s), per-model timeouts, and one time budget per request that stays under Vercel's function limit. When every model is overloaded, it goes round again while there is time. If Gemini rejects a browser audio format, the request is retried without audio. If generation still fails (a rate limit, a busy AI), the recording stays in the page and **Try again** re-runs only the AI step.
- **Private details:** the same request returns boxes around emails, phone numbers and keys it notices. They are only suggestions, shown to the author; accepting one replaces the pixels in the screenshot (`lib/redact.ts`).

## Narrated video

`lib/video.ts` draws each frame on a canvas and encodes it with WebCodecs, packed into an MP4 by [Mediabunny](https://mediabunny.dev). Rendering doesn't depend on real time or on the tab being in front: a 39-second video took 8 seconds, voice included, on a Mac. Each step lasts as long as its voice-over, and every scene's sound is padded to exactly its number of frames, so the two can't drift apart. A long step is read in pieces of about half a minute and joined, which keeps each request inside the AI's time limit and Vercel's 4.5 MB for one answer: Japanese takes about three times as long to say as the same number of English letters. Text is wrapped with `Intl.Segmenter`, because Japanese, Chinese and Thai have no spaces to break at.

## Editing a published guide

Publishing returns a random 120-bit token that only the browser keeps; the database stores its SHA-256 hash. Updating or deleting needs that token, or the session of the account that owns the guide, and the check is part of the database query itself. Screenshots are cached by browsers for a year, so an update gives them new addresses.

## Accounts

Sign-in uses OAuth with PKCE and a one-time state, without a library. The session is a signed, HTTP-only cookie holding a name, a picture and an account number; there is no user table, and no email address is requested. Sign-in buttons appear only when a provider's keys are set.
