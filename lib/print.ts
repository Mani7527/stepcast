"use client";

/** Print the guide on this page (or save it as a PDF). Screenshots load as you scroll, so load them all first. */
export async function printGuide() {
  const images = [...document.querySelectorAll<HTMLImageElement>("article img")];
  for (const img of images) img.loading = "eager";
  const loaded = Promise.allSettled(images.map((img) => img.decode()));
  await Promise.race([loaded, new Promise((r) => setTimeout(r, 8000))]);
  window.print();
}
