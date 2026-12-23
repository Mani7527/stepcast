import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getI18n } from "@/lib/i18n/server";

export const instant = false; // there is nothing to show at once

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getI18n()).pages.notFound.title });

/** Every address without a page of its own, so "not found" keeps the site's header and language. */
export default function Missing() {
  notFound();
}
