import type { Metadata } from "next";
import Prose from "@/components/Prose";

export const metadata: Metadata = {
  title: "Terms",
  description: "The rules for using StepCast.",
  alternates: { canonical: "/terms" },
};

export default function Terms() {
  return (
    <Prose
      title="Terms"
      updated="23 December 2026"
      sections={[
        [
          "Your guides are yours",
          <p key="y">
            You keep all rights to what you make. By publishing a guide you let StepCast store it and show it to anyone who
            opens its link, until you delete it.
          </p>,
        ],
        [
          "What not to publish",
          <ul key="w">
            <li>Other people&apos;s private information, or screens you aren&apos;t allowed to share</li>
            <li>Anything illegal, hateful, or meant to deceive people, such as fake sign-in instructions</li>
            <li>Content that infringes someone else&apos;s rights</li>
          </ul>,
        ],
        [
          "Check what the AI writes",
          <p key="c">
            Steps, translations and privacy suggestions are made by AI and can be wrong or incomplete. Read a guide before you
            publish it.
          </p>,
        ],
        [
          "The service",
          <p key="s">
            StepCast is free and offered as it is, without guarantees. It has usage limits, can change or stop, and may remove
            guides that break these rules. Export anything you can&apos;t afford to lose.
          </p>,
        ],
        [
          "Report a guide",
          <p key="r">
            Open an issue on <a href="https://github.com/Mani7527/stepcast/issues">GitHub</a> with its link. Issues are public.
          </p>,
        ],
      ]}
    />
  );
}
