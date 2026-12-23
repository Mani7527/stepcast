// The example guide shown on the home page and at /example: how to make a guide with StepCast itself.
// The screenshots in public/sample are real ones of the app.

import type { Guide } from "./types";

export const SAMPLE: Guide = {
  title: "Make your first guide with StepCast",
  summary: "Record a task once, check what the AI wrote, and share it as a link.",
  transcript: "",
  createdAt: "2026-12-23T00:00:00.000Z",
  lang: "en-US",
  steps: [
    {
      id: "s1",
      title: "Start a new guide",
      description: "Choose **New guide** at the top of any page. You don't need an account.",
      image: "/sample/1.jpg",
      highlight: { x: 89.9, y: 4.1 },
    },
    {
      id: "s2",
      title: "Record the task",
      description:
        "Pick the language you'll speak and the language to write in, then choose **Start recording**. Do the task once while you explain it.",
      tip: "Already have a video? Choose **Upload a video** instead.",
      image: "/sample/2.jpg",
      highlight: { x: 32.3, y: 68.2 },
    },
    {
      id: "s3",
      title: "Check the steps",
      description:
        "Every sentence and screenshot can be changed. Click a screenshot to move the red ring, or choose **Hide private info** and drag over anything readers shouldn't see.",
      image: "/sample/3.jpg",
      highlight: { x: 26.9, y: 94.1 },
    },
    {
      id: "s4",
      title: "Translate it",
      description: "Open **Rewrite with AI** and pick a language to translate the whole guide. Button names stay as they appear on screen.",
      image: "/sample/4.jpg",
      highlight: { x: 38.7, y: 47.7 },
    },
    {
      id: "s5",
      title: "Share the link",
      description: "Choose **Publish link**. Anyone with the link can read the guide, and you can edit it later without changing the link.",
      image: "/sample/5.jpg",
      highlight: { x: 84.6, y: 16.9 },
    },
  ],
};
