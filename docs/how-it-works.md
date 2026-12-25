# How StepCast works

## At a glance

```
Browser                                                     Server (Next.js on Vercel)
screen ─► compare 320×180 thumbnails, keep changed screens
mic ───► live captions, with recorded audio as a fallback
          └─ up to 24 small screenshots + transcript ──────► /api/generate ─► Gemini (JSON schema)
editor ◄── steps, ring positions, private details ◄─────────┘
  ├─ rewrite or translate ─────────────────────────────────► /api/rewrite  ─► Gemini (text only)
  ├─ video: canvas ─► WebCodecs ─► MP4 ◄── voice ───────────  /api/voice    ─► Gemini speech
  └─ publish, update, delete ──────────────────────────────► /api/guides   ─► Supabase Postgres
reader ─► /g/[id] share page, /embed/[id] walkthrough
```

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
- **Private details:** the same request returns boxes around emails, phone numbers and keys it notices. They are only suggestions, shown to the author; hiding one replaces the pixels in the screenshot (`lib/redact.ts`).

## Narrated video

`lib/video.ts` draws each frame on a canvas and encodes it with WebCodecs, packed into an MP4 by [Mediabunny](https://mediabunny.dev). Rendering doesn't depend on real time or on the tab being in front: a 39-second video took 8 seconds, voice included, on a Mac. Each step lasts as long as its voice-over, and every scene's sound is padded to exactly its number of frames, so the two can't drift apart. A long step is read in pieces of about half a minute and joined, which keeps each request inside the AI's time limit and Vercel's 4.5 MB for one answer: Japanese takes about three times as long to say as the same number of English letters. Text is wrapped with `Intl.Segmenter`, because Japanese, Chinese and Thai have no spaces to break at.

## Languages of the app

The interface comes in nine languages, without a translation library. `lib/i18n/` has one file of texts per language, and a page sends the browser only the language it shows (4 to 6 KB compressed).

![The home page in Arabic, with the whole layout mirrored](screenshots/arabic.jpg)

- **Addresses:** English lives at `/studio`, the others at `/hi/studio`, `/ar/studio` and so on, all built ahead of time. Each has its own title, description and share card, and names the other versions with `hreflang` and in the sitemap, so that a search engine can offer people theirs. `proxy.ts` sends a visitor to the language their browser asks for. A language picked in the menu is remembered in a cookie for a year and comes first.
- **Guides keep their own language.** A shared link is the same for everyone. The buttons around the guide follow the reader; its text keeps the language and direction it was written in.
- **Right to left:** the layout says start and end instead of left and right, so Arabic mirrors without styles of its own. Screenshots, rings and hidden areas are not mirrored, because they are places in a picture.
- **Counting:** `Intl.PluralRules` picks the wording for a number. English needs two ("1 step", "2 steps"), Japanese one and Arabic up to six.
- **Errors:** the API answers with a code, such as `waitMinutes`, and the browser turns it into a sentence in the reader's language.
- **Nothing gets forgotten:** a missing text is a type error. A lost placeholder, a text left in English, or a help text that calls a button by another name fails a test. Text typed straight into a component fails lint.
- **To add a language,** add its code to `LOCALES` in `lib/i18n/config.ts`. The compiler then lists what else it needs.

## Unfinished guides

The editor saves as you work, in the browser's own database (IndexedDB): 0.6 s after the last change, and when you leave the page. Every guide has a draft of its own, so opening one never touches another, and unpublished changes to a published guide are a draft too. The list on the start page reads small records kept next to the drafts, because one draft can be many megabytes. If the browser refuses to save, the editor says so and stays open, and the browser asks before the tab is closed. Next.js keeps only the last few pages alive in the background, so such a guide is also kept outside its page, and is there again the next time the Studio opens.

One guide can still be open twice: in two tabs, or on a page that the Back button brings out again. So a draft names the editor that saved it, and an editor only writes over a draft that it has seen. Coming back to a tab with nothing unsaved in it shows the newer draft. With unsaved changes on both sides, the author chooses which one to keep.

Hiding a private detail replaces its pixels, but a picture that still shows it can come back: with Undo, with the public version, or in another tab. So the browser remembers, for each screenshot, which pictures there have been of it, which areas are covered in each, and what should be covered in all of them. Two tabs can hide different things in the same screenshot, and each is told what its own picture still shows. A picture is known by a fingerprint, and never kept itself. When one is back that shows something it shouldn't, the detail is pointed out again, and publishing and exporting ask first (`lib/hiding.ts`).

## Editing a published guide

Every published guide has a random 120-bit key. The browser makes it up and keeps it; the database stores only its SHA-256 hash. Updating or deleting needs that key, or the session of the account that owns the guide, and the check is part of the database query itself.

- **When the answer gets lost:** the key is in the draft before the guide is sent, and the server works out the guide's address from the key and a secret of its own. So sending the guide again, even after the browser was closed in between, leads to the same link instead of a second one, and a link that never reached its author can be taken back.
- **In another tab:** the browser's list of links also says where the draft of each was, and which version was published last. A tab that still has that draft open finds the link there, and goes on with it as a change to the published guide. With no changes of its own, it shows what is public now. Otherwise it keeps them, and the author is asked before anything public is replaced.
- **Deleted in "My guides":** an editor that still has the guide open goes on with it as a new guide and saves it, because that is the only copy left.
- **In another browser:** the private edit link carries the key after the `#`, a part of the address that browsers don't send to a server. Whoever has that link can edit or delete the guide.
- **In two places at once:** an update names the version it started from, and the database changes the guide only while that is still the public one. Otherwise the author chooses: look at the public version, use it, or replace it.
- **Screenshots** have addresses of their own. Each is read from the database without the rest of the guide, and a page reads the guide without its screenshots, which are nearly all of its size. Browsers keep them for a year, so an update gives them new addresses. An address also names its step, because an update can move steps while someone is reading.
- **Changes show at once:** a server keeps nothing of a guide in memory between requests, because an edit handled by one server can't reach the memory of the others.
- **A slow database** gets 10 seconds to answer (25 for a change), and then people are told to try again.

## Accounts

Sign-in uses OAuth with PKCE and a one-time state, without a library. The session is a signed, HTTP-only cookie holding a name, a picture and an account number; there is no user table, and no email address is requested. Sign-in buttons appear only when a provider's keys are set.

## Security and privacy

- Every API validates and caps its input, and the renderers check stored data again before it reaches HTML.
- A content security policy covers every page, and only the embed can be framed by other sites.
- Keys stay on the server. The database has row-level security with no policies, so its public key can read nothing.
- The limits on using the AI and on publishing are counted in Postgres, so they hold across all server instances. They store keyed hashes instead of IP addresses and account numbers, deleted daily once they run out.
- Published guides ask search engines not to index them. The [privacy page](https://stepcast.manikesh.online/privacy) says what is stored and sent.

## Limits

- Recordings are up to 5 minutes. Recording needs a desktop browser; live captions need Chrome or Edge.
- Video export needs a browser with WebCodecs: recent desktop Chrome, Edge or Safari.
- Checked in Chrome and in WebKit, Safari's engine. Firefox is untested.
- The app's eight translations were written with AI, and no native speaker has checked them yet. Corrections are welcome: each language is one file in `lib/i18n/`.
- Hiding something by hand needs a mouse or a finger. What the AI points out can be hidden from the keyboard.
- In ten minutes, one account or, without one, one network address can have 12 guides written, 30 texts rewritten and 80 pieces of voice-over made, and can publish or update 20 times. The free Gemini tier has daily limits of its own, the AI voice most of all.
- A free Supabase database has room for a few hundred guides. New ones are refused at 350 MB, so that it never fills up and existing links keep working.
- After a guide is deleted, cached screenshots can be served for up to 5 more minutes.
