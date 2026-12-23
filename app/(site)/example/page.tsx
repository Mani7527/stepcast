import type { Metadata } from "next";
import GuideView from "@/components/GuideView";
import ShareBar from "@/components/ShareBar";
import { SAMPLE } from "@/lib/sample";

export const metadata: Metadata = {
  title: "Example guide",
  description: "What a published StepCast guide looks like.",
  alternates: { canonical: "/example" },
};

export default function Example() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      <div className="mb-10">
        <ShareBar guide={SAMPLE} />
      </div>
      <GuideView guide={SAMPLE} />
    </div>
  );
}
