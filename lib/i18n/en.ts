// Every English text of the site. The translations sit next to this file and must have exactly the same shape.
//
// {name}              filled in by the code
// <link>words</link>  words that become a link, or bold
// one / other         wordings for one and for several; other languages may have more (see format.ts)

import type { Plural } from "./format";

export const en = {
  /** Sent to the browser with every page. */
  ui: {
    common: {
      language: "Language",
      close: "Close",
      cancel: "Cancel",
      edit: "Edit",
      delete: "Delete",
      tryAgain: "Try again",
      copyLink: "Copy link",
      copyFailed: "Couldn't copy automatically. Select the link and copy it.",
      copyEditLink: "Copy private edit link",
      editLinkCopied:
        "Private edit link copied. Anyone who has it can change or delete this guide, so keep it to yourself.",
      editLinkNotCopied:
        "Couldn't copy automatically. Select this private edit link and copy it. Anyone who has it can change or delete this guide, so keep it to yourself:",
      newGuide: "New guide",
      myGuides: "My guides",
      untitled: "Untitled guide",
      screenshot: "Screenshot for step {n}",
      editNamed: 'Edit "{title}"',
      deleteNamed: 'Delete "{title}"',
      confirmDelete: 'Delete "{title}"? This deletes the guide for good, and its link stops working for everyone.',
      forgets: "If you don't visit StepCast for a week, this browser can delete what it saved.",
    },
    account: {
      signIn: "Sign in",
      signOut: "Sign out",
      menu: "Account: {name}",
    },
    guide: {
      steps: { one: "{n} step", other: "{n} steps" },
      published: "{steps}, published {date}",
      updated: "{steps}, updated {date}",
      failed: "Couldn't load this guide",
      failedText: "Something went wrong on our side. Please try again in a moment.",
      home: "Home",
    },
    player: {
      /** What this control is, for screen readers. */
      role: "walkthrough",
      noScreenshot: "This step has no screenshot.",
      play: "Play",
      pause: "Pause",
      replay: "Replay",
      readAloud: "Read aloud",
      stopReading: "Stop reading",
      position: "{n} of {total}",
      back: "Back",
      next: "Next",
      noVoice: "This device has no voice for {language}.",
      voiceFailed: "The voice isn't working right now.",
    },
    reactions: {
      question: "Did this guide help?",
      yes: "Yes",
      no: "No",
      thanks: "Thanks for your answer.",
    },
    share: {
      open: "Walk me through it",
      walkthrough: "Walkthrough",
      pdf: "Save as PDF",
      loadingPdf: "Loading screenshots…",
      copied: "Link copied",
      missing: {
        one: "{n} screenshot hasn't loaded. Make the PDF without it?",
        other: "{n} screenshots haven't loaded. Make the PDF without them?",
      },
    },
    video: {
      title: "Export as video",
      intro:
        "Each step becomes a scene that zooms in on what to click, with captions. The video is made on your computer; for the voice, the step text is sent to Google Gemini.",
      voice: "Voice",
      kore: "Kore (clear, firm)",
      aoede: "Aoede (light, relaxed)",
      puck: "Puck (upbeat)",
      charon: "Charon (deep, informative)",
      silent: "No voice, captions only",
      /** What is happening now, with a percentage. */
      progress: "{doing}: {percent}",
      starting: "Starting",
      recording: "Recording the voice-over",
      making: "Making the video",
      ready: "Your video is ready.",
      make: "Make video",
      download: "Download video",
    },
    library: {
      signInFailed: "Signing in didn't work. Try again.",
      signInCancelled: "Sign-in was cancelled.",
      signInWhy: "Sign in to keep your guides on every device. You don't need an account to publish.",
      continueWith: "Continue with {provider}",
      loading: "Loading your guides…",
      emptyTitle: "Nothing published yet",
      emptyText: "Guides you publish are listed here, so you can edit them or take them down.",
      toAdd: {
        one: "This browser has {n} guide that isn't in your account yet.",
        other: "This browser has {n} guides that aren't in your account yet.",
      },
      add: "Add to my account",
      added: { one: "Added {n} guide to your account.", other: "Added {n} guides to your account." },
      nothingToAdd: "Nothing to add: those guides were deleted, or they are in another account.",
      deleted: 'Deleted "{title}". Its link no longer works.',
      published: "Published {date}",
      updated: "Updated {date}",
      views: "Views",
      helpful: "Helpful",
      noAnswers: "No answers",
      /** Share of readers a guide helped: "83% of 12" */
      share: "{percent} of {n}",
    },
    /** Guides published without an account, remembered by this browser. */
    published: {
      title: "Published guides in this browser",
      deleting: "Deleting…",
      deleted:
        'Deleted "{title}". Its link no longer works. Copies of its screenshots can stay cached for up to 5 minutes, and in the browsers of people who already opened it.',
      remove: "Remove from this list (doesn't take the link down)",
      removeNamed: 'Remove "{title}" from this list',
      copyEditNamed: 'Copy private edit link for "{title}"',
      confirmRemove:
        'Remove "{title}" from this list? This doesn\'t take its link down, and this browser forgets its delete key. After that, only its private edit link lets you change or delete it.',
      removed: 'Removed "{title}" from this list. This doesn\'t take its link down.',
      note:
        "This list is saved in this browser only, with the keys that let you edit or delete each link. If you clear this site's data, only a guide's private edit link still lets you do that. “Delete” takes a link down; ✕ only removes it from this list.",
    },
    studio: {
      intro:
        "Share a tab or window, do the task once while explaining it out loud, then hit stop. StepCast picks the key screenshots and writes the guide.",
      topic: "What are you showing? (optional)",
      topicExample: "e.g. Create a GitHub repository",
      speak: "I'll narrate in",
      write: "Write the guide in",
      narrate: "Record my voice narration",
      captions: "(live captions need Chrome or Edge)",
      start: "Start recording",
      or: "or",
      upload: "Upload a video",
      note: "Up to 5 minutes. The recording stays in your browser; key screenshots and your narration are sent to Google Gemini to write the guide, so don't record passwords or private data.",
      earlier: "Looking for something you made before? <link>Open My guides</link>",
      recording: "Recording",
      /** Under a big number. */
      captured: { one: "key screenshot captured", other: "key screenshots captured" },
      talk: "Start talking. Your words appear here.",
      audioOnly: "Recording audio…",
      stop: "Stop and write the guide",
      tip: "Tip: switch to the shared tab and do your task. Come back here to stop.",
      opening: "Opening your guide…",
      reading: "Reading your video…",
      finding: "Finding the key moments in your video…",
      preparing: { one: "Preparing {n} key screenshot…", other: "Preparing {n} key screenshots…" },
      writing: "Writing your guide…",
      retry: {
        one: "Your recording is still here ({n} screenshot). You can try again without recording it again.",
        other: "Your recording is still here ({n} screenshots). You can try again without recording it again.",
      },
      discardRecording: "Discard recording",
      continue: "Continue where you left off",
      unfinished: "{steps}, not published yet. Last edited {date}.",
      unpublished: "{steps}, with changes that aren't published yet. Last edited {date}.",
      showAll: "Show all {n}",
      kept: "These guides are saved only in this browser.",
      resume: "Resume editing",
      discard: "Discard",
      resumeNamed: 'Resume editing "{title}"',
      discardNamed: 'Discard "{title}"',
      confirmDrop: 'Discard "{title}"? It was never published, so this can\'t be undone.',
      confirmDropChanges: 'Discard your changes to "{title}"? The published link stays as it is.',
      confirmStop: "Stop editing this guide? Changes since your last update are lost; the published link stays as it is.",
      confirmDiscard: "Discard this guide and start a new recording? Publish or export it first if you want to keep it.",
      confirmReplace: "Start a new guide? Your last recording, which isn't a guide yet, will be discarded.",
      notKept: "This browser couldn't save your changes. Publish or export the guide before you leave this page.",
      demo: "Demo mode: no <code>GEMINI_API_KEY</code> is set on the server, so these steps are placeholders.",
    },
    editor: {
      heading: "Edit guide",
      preview: "Preview",
      back: "Back to editing",
      undo: "Undo",
      redo: "Redo",
      rewrite: "Rewrite with AI",
      simplify: "Simplify for beginners",
      concise: "Make concise",
      detailed: "Add detail",
      fix: "Fix grammar",
      translate: "Translate to",
      chooseLanguage: "Choose a language",
      translateNow: "Translate",
      export: "Export",
      exportVideo: "Video with voice (MP4)",
      exportHtml: "Web page (HTML)",
      startOver: "Start over",
      publish: "Publish link",
      publishNew: "Publish as new link",
      update: "Update link",
      rewriting: "Rewriting with AI…",
      translating: "Translating…",
      rewritten: "Done. Use Undo if you preferred it before.",
      publishing: "Publishing…",
      updating: "Updating…",
      hiding: "Hiding…",
      hidden: "Hidden. Those pixels are gone from the screenshot, not just covered.",
      hideFailed: "Couldn't change that screenshot. Remove it, or pick another one.",
      flags: {
        one: "<b>{n} private detail may be visible:</b> {details}. It's outlined on the screenshots below. The AI can miss some, so check yourself too.",
        other:
          "<b>{n} private details may be visible:</b> {details}. They're outlined on the screenshots below. The AI can miss some, so check yourself too.",
      },
      privateDetail: "private detail",
      hiddenBefore: "something you had hidden",
      hideAll: "Hide all",
      keepAll: "They're fine",
      confirmFlags: {
        one: "{n} private detail may still be visible in the screenshots. Continue anyway?",
        other: "{n} private details may still be visible in the screenshots. Continue anyway?",
      },
      published: "Published.",
      publishedCopied: "Published. The link is copied.",
      updated: "Updated.",
      updatedCopied: "Updated. The link is copied.",
      copyEmbed: "Copy embed code",
      embedCopied: "Embed code copied. Paste it into your site's HTML.",
      embedNotCopied: "Couldn't copy automatically. Select this code and copy it:",
      anyone: "Anyone with the link can view it.",
      canChange: "To change it or take it down later, open My guides in this browser or use its private edit link.",
      inAccount: "To change it or take it down later, open My guides.",
      keyNotSaved:
        "This browser couldn't store the key that lets you change or delete this link later. Copy the private edit link and keep it somewhere safe.",
      noKey:
        "This link can't be changed or deleted later: the site's database needs an update (site owner: re-run supabase.sql).",
      changed: "You've edited the guide since publishing. Choose Update link to share the latest version.",
      unpublished: "These are your changes from {date}. They aren't published yet.",
      seePublic: "See the public version",
      usePublic: "Use the public version",
      usingPublic: "This is the public version. Use Undo to get your own back.",
      useNewer: "Use the newer version",
      replace: "Replace it with mine",
      title: "Guide title",
      summary: "Summary",
      hint: "Put **two asterisks** around button names to make them bold. Click a screenshot to move its red ring, or use the arrow keys.",
      drag: "Drag to reorder",
      stepTitle: "Title of step {n}",
      stepText: "Description of step {n}",
      stepTip: "Tip for step {n}",
      describe: "Describe this step…",
      addTip: "Add a tip (optional)",
      moveUp: "Move up",
      moveDown: "Move down",
      moveUpStep: "Move up step {n}",
      moveDownStep: "Move down step {n}",
      deleteStep: "Delete step {n}",
      moveRing: "Screenshot for step {n}. Use the arrow keys to move the red ring.",
      changeScreenshot: "Change screenshot",
      addScreenshot: "Add screenshot",
      removeScreenshot: "Remove screenshot",
      removeRing: "Remove ring",
      hide: "Hide private info",
      doneHiding: "Done hiding",
      hideHint: "Drag over a name, email or number on the screenshot to remove it.",
      addBelow: "Add step below",
      addStep: "Add a step",
      newStep: "New step",
      transcript: "Narration transcript",
    },
    /** What went wrong. The names are the codes our API answers with. */
    errors: {
      unknown: "Something went wrong. Please try again.",
      offline: "Couldn't reach StepCast. Check your connection and try again.",
      server: { other: "Server error ({n}). Please try again in a moment." },
      waitMinutes: {
        one: "Too many requests. Wait {n} minute, then try again.",
        other: "Too many requests. Wait {n} minutes, then try again.",
      },
      waitSeconds: {
        one: "Too many requests. Wait {n} second, then try again.",
        other: "Too many requests. Wait {n} seconds, then try again.",
      },
      badRequest: "That request wasn't valid. Reload the page and try again.",
      // Recording
      cantRecord:
        "Screen recording isn't supported in this browser. Use desktop Chrome, Edge, Firefox or Safari, or upload a video instead.",
      sharingStopped: "Screen sharing stopped before the recording began. Start again when you're ready.",
      screenBlocked:
        "Your computer didn't let this browser record the screen. On a Mac, allow it in System Settings, under Privacy & Security, then restart the browser.",
      micBlocked: "The microphone is blocked, so this recording has no narration.",
      noPicture: "Couldn't show the shared screen. Start again.",
      noScreenshots: "No screenshots were captured. Try recording for a few seconds longer.",
      videoFormat: "This video format can't be read by your browser.",
      // AI
      aiBusy: "The AI service is busy right now. Please try again in a minute.",
      aiEmpty: "The AI returned nothing. It may have refused what is on the screen.",
      aiRefused: "The AI service couldn't process this. Try again with a shorter recording.",
      aiMixedUp: "The AI lost track of the steps. Please try again.",
      aiNoSteps: "The AI found no steps in this recording. Try again, or record for longer.",
      noAiKey: "Rewriting with AI needs GEMINI_API_KEY to be set on the server.",
      chooseLanguage: "Choose a language to translate to.",
      // Video export
      cantMakeVideo: "This browser can't make video files. Use a recent desktop Chrome, Edge or Safari.",
      cantAddSound: "This browser can't add sound to a video. Choose “No voice, captions only”.",
      noVoiceKey: "The AI voice needs GEMINI_API_KEY to be set on the server.",
      nothingToRead: "There's nothing to read out.",
      voiceLimit: "The AI voice has reached its limit for now. Try again later, or make the video with captions only.",
      voiceBusy: "The AI voice isn't answering. Try again in a minute, or make the video with captions only.",
      // Guides
      emptyGuide: "The guide is empty. Add a title and at least one step.",
      titleTooLong: { other: "The title is too long. Use up to {n} characters." },
      summaryTooLong: { other: "The summary is too long. Use up to {n} characters." },
      stepTooLong: { other: "Step {n} is too long. Shorten its title, description or tip." },
      tooManySteps: { other: "That's too many steps. A guide can have up to {n}." },
      tooLarge: "This guide is too large to publish. Remove some screenshots and try again.",
      notFound: "Guide not found.",
      notYours: "Guide not found, or it was published from another browser or account.",
      changedElsewhere: "This guide was changed somewhere else after you opened it.",
      cantLoad: "Couldn't load the guide. Try again in a moment.",
      cantSave: "Couldn't save the guide. Try again in a moment.",
      storageFull: "Storage is full, so guides can't be saved right now.",
      storageSetup: "This site's guide storage isn't set up correctly. If you run this site, its server log says what to fix.",
      // Accounts
      signInFirst: "Sign in to use your library.",
      noProvider: "This sign-in option isn't available.",
    },
  },

  /** Used on the server only. */
  pages: {
    site: {
      title: "StepCast: turn a screen recording into a step-by-step guide",
      description:
        "Record your screen once while you explain. StepCast picks the key screenshots and writes a guide you can edit, translate, share and export as a narrated video.",
      skip: "Skip to content",
      nav: "Main",
      example: "Example",
      tagline: "StepCast. Show it once, share the guide.",
      privacy: "Privacy",
      terms: "Terms",
      source: "Source code",
    },
    home: {
      title: "Show it once. Share the guide.",
      intro:
        "Record your screen while you explain a task. StepCast turns it into a step-by-step guide with screenshots, ready to edit, translate and share.",
      record: "Record a guide",
      example: "Read the example",
      free: "Free, with no account needed. Recording works in desktop browsers.",
      abilitiesTitle: "Less time on screenshots, more on explaining",
      abilities: [
        {
          title: "Keeps the screenshots that matter",
          text: "Your browser compares frames as you record and keeps the moments the screen changed. The video itself is never uploaded.",
        },
        {
          title: "Writes the steps and finds the button",
          text: "AI reads the screenshots with your narration, writes each step with the exact button name, and puts the red ring where to click.",
        },
        {
          title: "Removes private details for good",
          text: "It points out emails, phone numbers and keys it notices. Drag over anything else. The pixels are replaced, so nothing sits underneath to recover.",
        },
        {
          title: "Stays up to date",
          text: "When a screen changes, edit the guide you already published. The link, the embed and the preview all show the new version.",
        },
      ],
      languagesTitle: "Speak one language, publish in another",
      languages: {
        other: "Narrate and write in any of {n} languages, then translate a finished guide without recording it again.",
      },
      outputsTitle: "Put it where people ask",
      outputs: [
        { title: "Link", text: "A fast page with a preview card, a step-by-step walkthrough and a “did this help?” question." },
        { title: "Embed", text: "Paste one line of code to put the walkthrough in a help centre, wiki or course." },
        { title: "Narrated video", text: "An MP4 that zooms in on each click, with captions and an AI voice in the guide's language." },
        { title: "PDF, HTML or Markdown", text: "For printing, archiving, or the docs you already have." },
      ],
      closingTitle: "What do people keep asking you?",
      closing: "Record the answer now. The next person gets a link.",
    },
    /** The preview card of the home page, on social networks. */
    card: {
      alt: "StepCast: show it once, share the guide",
      line1: "Show it once.",
      line2: "Share the guide.",
      text: "Turn a screen recording into a step-by-step guide",
    },
    example: { title: "Example guide", description: "What a published StepCast guide looks like." },
    studio: { description: "Record your screen or upload a video, and get an editable step-by-step guide." },
    notFound: {
      title: "Page not found",
      text: "There's nothing at this address.",
      home: "Go to the home page",
    },
    guide: {
      notFoundTitle: "Guide not found",
      notFound: "This guide isn't here",
      notFoundText: "The link may be mistyped, or the person who published it has deleted it.",
      make: "Make your own guide",
      what: "What is StepCast?",
      madeWith: "Made with <link>StepCast</link>",
      cardAlt: "Preview of a step-by-step guide made with StepCast",
    },
    embed: {
      title: "Guide",
      open: "Open the full guide in StepCast",
      notFoundText: "The person who published it may have deleted it.",
    },
    updated: "Last updated {date}",
    privacy: {
      title: "Privacy",
      description: "What StepCast stores, what it sends to others, and how to delete it.",
      sections: [
        {
          title: "While you record",
          text: [
            "The recording stays in your browser. StepCast never uploads the video.",
            "To write the guide, up to 24 screenshots and your narration are sent through our server to Google's Gemini API. Our server passes them on and doesn't store them. Google handles them under the <gemini>Gemini API terms</gemini>, which for free use can include reviewing and learning from them. Don't record passwords or anything confidential.",
            "In Chrome and Edge, live captions use the browser's own speech recognition, which may send audio to Google or Microsoft.",
          ],
        },
        {
          title: "While you edit",
          text: [
            "Drafts are saved in your browser only. Rewriting, translating, and making a video with an AI voice send the guide's text to Gemini. Hiding an area replaces those pixels on your computer before anything is published.",
          ],
        },
        {
          title: "When you publish",
          text: [
            "The guide's text and screenshots are stored in our database (Supabase) and served by our host (Vercel). Anyone who has the link can see them. We ask search engines not to list published guides. Your narration is not published.",
            "You can delete a guide from My guides at any time. If you give someone its private edit link, they can change or delete it too. Copies of its screenshots can stay in our delivery network for up to 5 minutes, and in the browsers of people who already opened it.",
          ],
        },
        {
          title: "When you read a guide",
          text: [
            "We count views and “did this help?” answers as totals. Nothing about who you are is stored with them, and there are no advertising or tracking cookies.",
          ],
        },
        {
          title: "If you choose a language",
          text: ["The language you pick for the site stays in a cookie in your browser for up to a year. It holds nothing else."],
        },
        {
          title: "If you sign in",
          text: [
            "We receive your name, picture and account number from Google or GitHub, not your email address or password. Your name and picture stay in a cookie in your browser for up to 60 days. Your account number is stored with the guides you publish, so they appear in your list.",
          ],
        },
        {
          title: "Preventing abuse",
          text: [
            "To limit how often the service can be used, we count requests against a form of your network address, or of your account number when you're signed in, that is scrambled with a secret key, and delete those counts within about a day. Our host also keeps short-lived technical logs.",
          ],
        },
        {
          title: "Questions",
          text: ["Ask on <issues>GitHub</issues>. Issues there are public, so leave out personal details."],
        },
      ],
    },
    terms: {
      title: "Terms",
      description: "The rules for using StepCast.",
      sections: [
        {
          title: "Your guides are yours",
          text: [
            "You keep all rights to what you make. By publishing a guide you let StepCast store it and show it to anyone who opens its link, until you delete it.",
          ],
        },
        {
          title: "What not to publish",
          list: [
            "Other people's private information, or screens you aren't allowed to share",
            "Anything illegal, hateful, or meant to deceive people, such as fake sign-in instructions",
            "Content that infringes someone else's rights",
          ],
        },
        {
          title: "Check what the AI writes",
          text: [
            "Steps, translations and privacy suggestions are made by AI and can be wrong or incomplete. Read a guide before you publish it.",
          ],
        },
        {
          title: "The service",
          text: [
            "StepCast is free and offered as it is, without guarantees. It has usage limits, can change or stop, and may remove guides that break these rules. Export anything you can't afford to lose.",
          ],
        },
        {
          title: "Report a guide",
          text: ["Open an issue on <issues>GitHub</issues> with its link. Issues are public."],
        },
      ],
    },
    /** The example guide. Its screenshots show StepCast in the same language, so the bold names must match the buttons. */
    sample: {
      title: "Make your first guide with StepCast",
      summary: "Record a task once, check what the AI wrote, and share it as a link.",
      steps: [
        {
          title: "Start a new guide",
          text: "Choose **New guide** at the top of any page. You don't need an account.",
        },
        {
          title: "Record the task",
          text: "Pick the language you'll speak and the language to write in, then choose **Start recording**. Do the task once while you explain it.",
          tip: "Already have a video? Choose **Upload a video** instead.",
        },
        {
          title: "Check the steps",
          text: "Every sentence and screenshot can be changed. Click a screenshot to move the red ring, or choose **Hide private info** and drag over anything readers shouldn't see.",
        },
        {
          title: "Translate it",
          text: "Open **Rewrite with AI**, pick a language and choose **Translate** to translate the whole guide. Button names stay as they appear on screen.",
        },
        {
          title: "Share the link",
          text: "Choose **Publish link**. Anyone with the link can read the guide, and you can edit it later without changing the link.",
        },
      ],
    },
    /** What the AI would write, on a server without an AI key. */
    demo: {
      title: "Demo guide (add GEMINI_API_KEY for real AI)",
      summary: "This placeholder shows how a generated guide looks. Set GEMINI_API_KEY to generate real steps.",
      step: "Step {n}: describe the action",
      text: "Gemini will describe exactly what was clicked here, using the **labels** visible on screen.",
      tip: "You can edit every step, swap screenshots and click an image to add a highlight.",
    },
  },
} as const;

export default en;

export type English = typeof en;

/** The same shape in other words. Leaving a text out, or adding one, is a type error. */
type Translated<T> = T extends string ? string : T extends { other: string } ? Plural : { readonly [K in keyof T]: Translated<T[K]> };

export type Dictionary = Translated<English>;
