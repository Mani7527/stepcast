"use client";

import NextLink from "next/link";
import { localPath } from "@/lib/i18n/config";
import { askForNewGuide } from "@/lib/new-guide";
import { useI18n } from "./I18n";

/** A link to one of our pages, in the language the site is in now. */
export default function Link({ href, ...rest }: Omit<React.ComponentProps<typeof NextLink>, "href"> & { href: string }) {
  return (
    <NextLink
      href={localPath(useI18n().lang, href)}
      onNavigate={href === "/studio" ? askForNewGuide : undefined}
      {...rest}
    />
  );
}
