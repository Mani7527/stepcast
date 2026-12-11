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
}

export type RewriteMode = "simplify" | "concise" | "detailed" | "hindi" | "fix";
