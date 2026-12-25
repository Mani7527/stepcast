import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import { I18nProvider } from "@/components/I18n";
import { LOCALES } from "@/lib/i18n/config";
import { getI18n } from "@/lib/i18n/server";
import { siteUrl } from "@/lib/site";
import "../globals.css";

// Designed by the Braille Institute to keep similar letters apart: a good fit for instructions.
const atkinson = Atkinson_Hyperlegible_Next({ variable: "--font-atkinson", subsets: ["latin", "latin-ext"], adjustFontFallback: false });

export const generateStaticParams = () => LOCALES.map((lang) => ({ lang }));

export async function generateMetadata(): Promise<Metadata> {
  const { lang, pages } = await getI18n();
  const { title, description } = pages.site;
  const images = [{ url: `/${lang}/opengraph-image`, width: 1200, height: 630, type: "image/png", alt: pages.card.alt }];
  return {
    metadataBase: new URL(siteUrl() ?? "http://localhost:3000"),
    title: { default: title, template: "%s | StepCast" },
    description,
    applicationName: "StepCast",
    openGraph: { title, description, siteName: "StepCast", type: "website", images },
    twitter: { card: "summary_large_image", title, description },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f6f4" },
    { media: "(prefers-color-scheme: dark)", color: "#0c1816" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const { lang, dir, ui } = await getI18n();
  return (
    <html lang={lang} dir={dir} className={`${atkinson.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <I18nProvider lang={lang} texts={ui}>
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
