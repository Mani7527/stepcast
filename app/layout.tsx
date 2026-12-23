import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import { siteUrl } from "@/lib/site";
import "./globals.css";

// Designed by the Braille Institute to keep similar letters apart: a good fit for instructions.
const atkinson = Atkinson_Hyperlegible_Next({ variable: "--font-atkinson", subsets: ["latin", "latin-ext"], adjustFontFallback: false });

const title = "StepCast: turn a screen recording into a step-by-step guide";
const description =
  "Record your screen once while you explain. StepCast picks the key screenshots and writes a guide you can edit, translate, share and export as a narrated video.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl() ?? "http://localhost:3000"),
  title: { default: title, template: "%s | StepCast" },
  description,
  applicationName: "StepCast",
  openGraph: { title, description, siteName: "StepCast", type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f6f4" },
    { media: "(prefers-color-scheme: dark)", color: "#0c1816" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${atkinson.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
