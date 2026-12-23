/** Plain long-form page: a title and sections of text. */
export default function Prose({ title, updated, sections }: { title: string; updated: string; sections: [string, React.ReactNode][] }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-faint">Last updated {updated}</p>
      {sections.map(([heading, body]) => (
        <section key={heading} className="mt-8">
          <h2 className="text-xl font-bold">{heading}</h2>
          <div className="mt-2 space-y-3 text-muted [&_a]:text-brand [&_a]:underline [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:ps-5">{body}</div>
        </section>
      ))}
    </div>
  );
}
