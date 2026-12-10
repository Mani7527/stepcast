import Link from "next/link";

const FEATURES = [
  {
    title: "Record once, narrate naturally",
    body: "Share any tab or window and talk through the task in English or Hindi. Live captions show what StepCast hears.",
  },
  {
    title: "Smart key-frame detection",
    body: "Instead of uploading a heavy video, StepCast watches for visual changes in your browser and keeps only the screenshots that matter.",
  },
  {
    title: "AI writes the steps — and circles the button",
    body: "Gemini reads the screenshots plus your narration, writes clear numbered steps with the exact button labels in bold, and rings the element to click on each screenshot.",
  },
  {
    title: "Edit, highlight, rewrite",
    body: "Edit any text, reorder steps, swap screenshots, move a highlight with one click — or let AI simplify, shorten or translate to Hindi. Drafts autosave.",
  },
  {
    title: "Share anywhere",
    body: "Publish a link with a rich preview card, save as PDF, or export Markdown / HTML for your docs site, Notion or helpdesk.",
  },
  {
    title: "You stay in control",
    body: "Recording stays in your browser; only key screenshots and your narration go to Google's Gemini API to write the guide, so skip passwords and private data. Nothing is public until you publish, and you can delete a link any time.",
  },
];

export default function Home() {
  return (
    <div>
      <section className="mx-auto max-w-5xl px-4 pt-20 pb-16 text-center">
        <p className="mx-auto inline-block rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
          AI documentation from screen recordings
        </p>
        <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-bold tracking-tight text-zinc-900 sm:text-6xl">
          Show it once. <span className="text-indigo-600">Get the guide.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-zinc-600">
          Writing how-to docs by hand means dozens of screenshots, cropping and typing. With StepCast you just record your
          screen while you explain, and AI turns it into a polished step-by-step guide in under a minute.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link href="/studio" className="rounded-lg bg-indigo-600 px-6 py-3 font-medium text-white shadow-sm hover:bg-indigo-500">
            Record your first guide — free
          </Link>
          <a href="#how" className="rounded-lg border border-zinc-300 bg-white px-6 py-3 font-medium hover:bg-zinc-50">
            How it works
          </a>
        </div>
      </section>

      <section id="how" className="border-y border-zinc-200 bg-white">
        <div className="mx-auto grid max-w-5xl gap-8 px-4 py-16 sm:grid-cols-3">
          {[
            ["1", "Record", "Pick a tab or window and do the task while you talk."],
            ["2", "Generate", "StepCast picks key screenshots; AI writes the steps."],
            ["3", "Polish & share", "Edit, highlight, translate, then publish or export."],
          ].map(([n, t, b]) => (
            <div key={n}>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-indigo-600 font-semibold text-white">
                {n}
              </span>
              <h3 className="mt-3 text-lg font-semibold">{t}</h3>
              <p className="mt-1 text-zinc-600">{b}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-16">
        <h2 className="text-center text-3xl font-bold tracking-tight">Built for people who explain software</h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-zinc-600">
          Support teams, product managers, trainers, teachers and anyone who keeps answering &ldquo;how do I…?&rdquo;
        </p>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
              <h3 className="font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-zinc-600">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-zinc-200 py-8 text-center text-sm text-zinc-500">
        StepCast — a student project inspired by the screen-recording-to-docs category. Built with Next.js and Gemini.
      </footer>
    </div>
  );
}
