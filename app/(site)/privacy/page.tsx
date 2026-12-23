import type { Metadata } from "next";
import Prose from "@/components/Prose";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What StepCast stores, what it sends to others, and how to delete it.",
  alternates: { canonical: "/privacy" },
};

export default function Privacy() {
  return (
    <Prose
      title="Privacy"
      updated="23 December 2026"
      sections={[
        [
          "While you record",
          <>
            <p>The recording stays in your browser. StepCast never uploads the video.</p>
            <p>
              To write the guide, up to 24 screenshots and your narration are sent through our server to Google&apos;s Gemini
              API. Our server passes them on and doesn&apos;t store them. Google handles them under the{" "}
              <a href="https://ai.google.dev/gemini-api/terms">Gemini API terms</a>, which for free use can include reviewing
              and learning from them. Don&apos;t record passwords or anything confidential.
            </p>
            <p>
              In Chrome and Edge, live captions use the browser&apos;s own speech recognition, which may send audio to Google
              or Microsoft.
            </p>
          </>,
        ],
        [
          "While you edit",
          <p key="e">
            Drafts are saved in your browser only. Rewriting, translating, and making a video with an AI voice send the
            guide&apos;s text to Gemini. Hiding an area replaces those pixels on your computer before anything is published.
          </p>,
        ],
        [
          "When you publish",
          <>
            <p>
              The guide&apos;s text and screenshots are stored in our database (Supabase) and served by our host (Vercel).
              Anyone who has the link can see them. We ask search engines not to list published guides. Your narration is not
              published.
            </p>
            <p>
              You can delete a guide from My guides at any time. Copies of its screenshots can stay in our delivery network
              for up to 5 minutes, and in the browsers of people who already opened it.
            </p>
          </>,
        ],
        [
          "When you read a guide",
          <p key="r">
            We count views and &ldquo;did this help?&rdquo; answers as totals. Nothing about who you are is stored with them,
            and there are no advertising or tracking cookies.
          </p>,
        ],
        [
          "If you sign in",
          <p key="s">
            We receive your name, picture and account number from Google or GitHub, not your email address or password. Your
            name and picture stay in a cookie in your browser for up to 60 days. Your account number is stored with the guides
            you publish, so they appear in your list.
          </p>,
        ],
        [
          "Preventing abuse",
          <p key="a">
            To limit how often the service can be used, we count requests against a scrambled form of your network address. Our
            host also keeps short-lived technical logs.
          </p>,
        ],
        [
          "Questions",
          <p key="q">
            Ask on <a href="https://github.com/Mani7527/stepcast/issues">GitHub</a>. Issues there are public, so leave out
            personal details.
          </p>,
        ],
      ]}
    />
  );
}
