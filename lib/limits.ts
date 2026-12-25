// How big a guide can get. What goes over is refused by the server with a message, because cutting a text short without a
// word would lose someone's work. The editor itself only stops at the last step.

import { AppError } from "./errors";
import type { Step } from "./types";

export const LIMITS = {
  title: 200,
  summary: 1000,
  steps: 60,
  stepTitle: 300,
  description: 3000,
  tip: 1000,
};

/** How many guides a browser can show the keys of in one request. */
export const KEYS_AT_ONCE = 50;

type StepText = Pick<Step, "title" | "description" | "tip">;

/** What is too long or too many in a guide, or null. */
export function overLimit(g: { title: string; summary: string; steps: StepText[] }): AppError | null {
  if (g.title.length > LIMITS.title) return new AppError("titleTooLong", { n: LIMITS.title });
  if (g.summary.length > LIMITS.summary) return new AppError("summaryTooLong", { n: LIMITS.summary });
  if (g.steps.length > LIMITS.steps) return new AppError("tooManySteps", { n: LIMITS.steps });
  const long = g.steps.findIndex(
    (s) => s.title.length > LIMITS.stepTitle || s.description.length > LIMITS.description || (s.tip ?? "").length > LIMITS.tip,
  );
  return long < 0 ? null : new AppError("stepTooLong", { n: long + 1 });
}
