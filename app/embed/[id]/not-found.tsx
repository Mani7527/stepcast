/** Shown inside someone else's page, so no site header or links. */
export default function EmbedNotFound() {
  return (
    <main className="grid h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="text-xl font-bold">This guide isn&apos;t here</h1>
        <p className="mt-2 text-muted">The person who published it may have deleted it.</p>
      </div>
    </main>
  );
}
