"use client";

/**
 * Print the guide on this page, or save it as a PDF called `name`. Screenshots load as you scroll, so load them all
 * first. When some don't, `ask` decides whether to print without them.
 */
export async function printGuide(name: string, ask: (missing: number) => boolean) {
  // Pages you left stay in the document, hidden. Only what is shown gets printed.
  const images = [...document.querySelectorAll<HTMLImageElement>("article img")].filter((img) => img.getClientRects().length > 0);
  const failed = (img: HTMLImageElement) => img.complete && img.naturalWidth === 0;
  for (const img of images) {
    img.loading = "eager";
    if (failed(img)) img.src = img.currentSrc || img.src; // once more
  }
  const loaded = Promise.allSettled(images.map((img) => img.decode()));
  await Promise.race([loaded, new Promise((r) => setTimeout(r, 8000))]);
  const missing = images.filter((img) => !img.complete || failed(img)).length;
  if (missing > 0 && !ask(missing)) return;
  const { title } = document;
  document.title = name; // browsers suggest it as the name of the file
  window.print();
  document.title = title;
}
