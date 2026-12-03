import type { Metadata, Viewport } from "next";
import { Inter, Montserrat, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { getSettings } from "@/lib/settings";
import { getLocale } from "@/i18n/server";
import { publicEnv } from "@/lib/env";

const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-space-grotesk", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-montserrat", display: "swap", weight: ["500", "700", "800"] });

const FONT_VAR = { "space-grotesk": "--font-space-grotesk", inter: "--font-inter", montserrat: "--font-montserrat" } as const;

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    metadataBase: new URL(publicEnv.siteUrl),
    title: { default: `${s.brand.name} — ${s.brand.tagline}`, template: `%s — ${s.brand.name}` },
    description: `${s.brand.tagline} ${s.brand.secondaryTagline}`,
    applicationName: s.brand.name,
    openGraph: { siteName: s.brand.name, type: "website" },
    twitter: { card: "summary_large_image" },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const s = await getSettings();
  return { themeColor: s.colors.background, width: "device-width", initialScale: 1, viewportFit: "cover" };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [s, locale] = await Promise.all([getSettings(), getLocale()]);
  // Values are validated hex colours / enum font keys (settings-schema), so this CSS cannot be injected into.
  const vars = `:root{--af-bg:${s.colors.background};--af-surface:${s.colors.surface};--af-fg:${s.colors.text};--af-muted:${s.colors.muted};--af-accent:${s.colors.accent};--af-display:var(${FONT_VAR[s.fonts.display]}),system-ui,sans-serif;--af-body:var(${FONT_VAR[s.fonts.body]}),system-ui,sans-serif}`;
  return (
    <html lang={locale} className={`${spaceGrotesk.variable} ${inter.variable} ${montserrat.variable}`}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: vars }} />
      </head>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
