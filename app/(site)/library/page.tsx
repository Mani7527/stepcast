import type { Metadata } from "next";
import Library from "@/components/Library";

export const metadata: Metadata = { title: "My guides", robots: { index: false } };

export default function LibraryPage() {
  return <Library />;
}
