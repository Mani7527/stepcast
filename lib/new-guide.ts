"use client";
// Next.js keeps the Studio as you left it while you visit other pages, so it can still have a guide open when you
// come back. That is right for the browser's Back button, but not for a link that says "New guide": this tells the two apart.

const EVENT = "stepcast:new-guide";
let asked = false;

/** Somebody followed a link to start a new guide. */
export function askForNewGuide() {
  asked = true;
  window.dispatchEvent(new Event(EVENT));
}

/** Calls `start` for each request, including one made just before. Returns a function that stops listening. */
export function onNewGuide(start: () => void): () => void {
  const answer = () => {
    if (!asked) return;
    asked = false;
    start();
  };
  answer();
  window.addEventListener(EVENT, answer);
  return () => window.removeEventListener(EVENT, answer);
}
