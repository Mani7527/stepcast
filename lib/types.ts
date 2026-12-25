// Shared data shapes for StepCast.

/** A screenshot captured from the recording, as a JPEG data URL. */
export interface Frame {
  /** Seconds from the start of the recording. */
  t: number;
  dataUrl: string;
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
  /** Private details the AI spotted, waiting for the author's decision. Editor only: never published. */
  flags?: Flag[];
}

export interface Flag {
  stepId: string;
  /** Percent of the screenshot. */
  area: { x: number; y: number; w: number; h: number };
  /** What the AI says it is, in the language of the site. Empty when it didn't say. */
  what: string;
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
