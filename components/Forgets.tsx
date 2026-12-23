"use client";

import { useSyncExternalStore } from "react";
import { useI18n } from "./I18n";

const never = () => () => {};
/** Safari and all browsers on an iPhone or iPad delete what a site saved after a week of use without a visit to it, unless it was added to the Home Screen. */
const forgets = () => navigator.vendor.startsWith("Apple") && !matchMedia("(display-mode: standalone)").matches;

/** A sentence that goes after "saved in this browser", where that may not last. */
export default function Forgets() {
  const { t } = useI18n();
  return useSyncExternalStore(never, forgets, () => false) ? ` ${t.common.forgets}` : null;
}
