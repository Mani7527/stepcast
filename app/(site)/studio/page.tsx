import type { Metadata } from "next";
import Studio from "@/components/Studio";

export const metadata: Metadata = {
  title: "New guide",
  description: "Record your screen or upload a video, and get an editable step-by-step guide.",
  alternates: { canonical: "/studio" },
};

export default function StudioPage() {
  return <Studio />;
}
