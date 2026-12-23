import type { Metadata } from "next";
import Link from "next/link";
import Player from "@/components/Player";
import { LANGUAGES } from "@/lib/languages";
import { SAMPLE } from "@/lib/sample";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const ABILITIES = [
  [
    "Keeps the screenshots that matter",
    "Your browser compares frames as you record and keeps the moments the screen changed. The video itself is never uploaded.",
  ],
  [
    "Writes the steps and finds the button",
    "AI reads the screenshots with your narration, writes each step with the exact button name, and puts the red ring where to click.",
  ],
  [
    "Removes private details for good",
    "It points out emails, phone numbers and keys it notices. Drag over anything else. The pixels are replaced, so nothing sits underneath to recover.",
  ],
  [
    "Stays up to date",
    "When a screen changes, edit the guide you already published. The link, the embed and the preview all show the new version.",
  ],
];

const OUTPUTS = [
  ["Link", "A fast page with a preview card, a step-by-step walkthrough and a “did this help?” question."],
  ["Embed", "Paste one line of code to put the walkthrough in a help centre, wiki or course."],
  ["Narrated video", "An MP4 that zooms in on each click, with captions and an AI voice in the guide's language."],
  ["PDF, HTML or Markdown", "For printing, archiving, or the docs you already have."],
];

export default function Home() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4">
      <section className="grid items-center gap-10 py-12 lg:grid-cols-[5fr_7fr] lg:py-20">
        <div>
          <h1 className="text-5xl leading-[1.02] font-extrabold tracking-tight sm:text-6xl">Show it once. Share the guide.</h1>
          <p className="mt-6 max-w-lg text-lg text-muted">
            Record your screen while you explain a task. StepCast turns it into a step-by-step guide with screenshots, ready
            to edit, translate and share.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/studio" className="btn-primary px-5 py-3 text-base">
              Record a guide
            </Link>
            <Link href="/example" className="btn px-5 py-3 text-base">
              Read the example
            </Link>
          </div>
          <p className="mt-4 text-sm text-faint">Free, with no account needed. Recording works in desktop browsers.</p>
        </div>
        <Player guide={SAMPLE} />
      </section>

      <section className="border-t border-line py-14">
        <h2 className="max-w-2xl text-3xl font-bold tracking-tight">Less time on screenshots, more on explaining</h2>
        <dl className="mt-8 grid gap-x-12 gap-y-8 sm:grid-cols-2">
          {ABILITIES.map(([t, d]) => (
            <div key={t}>
              <dt className="text-lg font-bold">{t}</dt>
              <dd className="mt-1 max-w-prose text-muted">{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="border-t border-line py-14 lg:grid lg:grid-cols-[5fr_7fr] lg:gap-10">
        <h2 className="text-3xl font-bold tracking-tight">Speak one language, publish in another</h2>
        <div>
          <p className="mt-4 text-muted lg:mt-0">
            Narrate and write in any of {LANGUAGES.length} languages, then translate a finished guide without recording it
            again.
          </p>
          <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-lg">
            {LANGUAGES.map((l) => (
              <li key={l.code} lang={l.code} dir={l.rtl ? "rtl" : undefined}>
                {l.native}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-line py-14 lg:grid lg:grid-cols-[5fr_7fr] lg:gap-10">
        <h2 className="text-3xl font-bold tracking-tight">Put it where people ask</h2>
        <dl className="mt-6 divide-y divide-line lg:mt-0">
          {OUTPUTS.map(([t, d]) => (
            <div key={t} className="py-4 first:pt-0 sm:grid sm:grid-cols-[12rem_1fr] sm:gap-6">
              <dt className="font-bold">{t}</dt>
              <dd className="text-muted">{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-xl bg-brand px-6 py-12 text-on-brand sm:px-12">
        <h2 className="text-3xl font-bold tracking-tight">What do people keep asking you?</h2>
        <p className="mt-2 max-w-xl">Record the answer now. The next person gets a link.</p>
        <Link href="/studio" className="btn mt-6 px-5 py-3 text-base">
          Record a guide
        </Link>
      </section>
    </div>
  );
}
