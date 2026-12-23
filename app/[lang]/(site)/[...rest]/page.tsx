import { notFound } from "next/navigation";

export const instant = false; // there is nothing to show at once

/** Every address without a page of its own, so "not found" keeps the site's header and language. */
export default function Missing() {
  notFound();
}
