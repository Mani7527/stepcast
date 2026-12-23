import { notFound } from "next/navigation";

/** Every address without a page of its own, so "not found" keeps the site's header and language. */
export default function Missing() {
  notFound();
}
