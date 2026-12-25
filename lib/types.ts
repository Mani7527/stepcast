// Shared data shapes for StepCast.

import type { Area } from "./redact";

/** A screenshot there is to choose from, as a JPEG data URL. */
export interface Picture {
  /** Seconds from the start of the recording. A published guide doesn't have that. */
  t?: number;
  dataUrl: string;
}

/** A screenshot captured from the recording. */
export interface Frame extends Picture {
  t: number;
  /** How much the screen changed from the previous key frame: decides which frames to keep when there are too many. */
  score?: number;
}

/** Optional highlight circle drawn over a step's screenshot (percent coords). */
export interface Highlight {
  x: number;
  y: number;
}

export interface Step {
  id: string;
  title: string;
  description: string;
  /** Optional pro-tip / warning line. */
  tip?: string;
  /** Screenshot for the step (JPEG data URL), or null for a text-only step. */
  image: string | null;
  highlight?: Highlight | null;
}

export interface Guide {
  title: string;
  summary: string;
  transcript: string;
  steps: Step[];
  createdAt: string;
  /** Set when a published guide has been changed since. Also busts cached screenshots. */
  updatedAt?: string;
  /** Language the guide is written in: a code from lib/languages.ts. */
  lang?: string;
}

/** A private detail in a screenshot, waiting for the author's decision. Never published. */
export interface Flag {
  /** The screenshot it is in, wherever that is used: the same data URL as in the steps and in `Work.frames`. */
  image: string;
  area: Area;
  /** What the AI says it is, in the language of the site. Empty when nobody said. */
  what: string;
  /** The author hid it and then took that back. */
  undone?: boolean;
}

/** Everything the editor changes, so that Undo and the autosave cover all of it. */
export interface Work {
  guide: Guide;
  /** The screenshots there are to choose from. */
  frames: Picture[];
  flags: Flag[];
}

/** The published guide that "Update link" changes. */
export interface Editing {
  id: string;
  /** Which version of it is in the editor: its `updatedAt`, or null when it was never updated. */
  base: string | null;
}

/** What the AI returns for a recording, before images are attached. */
export interface AiGuide {
  title: string;
  summary: string;
  transcript: string;
  steps: {
    frameIndex: number;
    title: string;
    description: string;
    tip?: string;
    /** Element the step acts on, in its screenshot: [ymin, xmin, ymax, xmax], each 0-1000. */
    box_2d?: number[] | null;
  }[];
  /** Private-looking details the AI noticed (emails, phone numbers…), for the author to review. */
  sensitive?: { frameIndex: number; box_2d: number[]; what: string }[];
}

export type RewriteMode = "simplify" | "concise" | "detailed" | "translate" | "fix";

/** How a published guide is doing. */
export interface GuideStats {
  views: number;
  helpful: number;
  unhelpful: number;
}

/** One row in the library: a published guide without its steps. */
export interface GuideListItem extends GuideStats {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string | null;
}
