import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import Shell from "@/components/Shell";
import { I18nProvider } from "@/lib/i18n/provider";
import { HTML_LANG, LANG_COOKIE, isLang } from "@/lib/i18n/langs";

export const metadata: Metadata = {
  title: "LabLens — understand your health",
  description: "Understand medical reports, check symptoms, track medicines and vitals, and keep an emergency card for your whole family. In English, हिन्दी and বাংলা.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
  appleWebApp: { capable: true, title: "LabLens", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  const lang = isLang(c) ? c : "en";
  return (
    <html lang={HTML_LANG[lang]}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* Hind and Hind Siliguri: one type family drawn for Latin, Devanagari and Bengali */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hind:wght@400;600;700&family=Hind+Siliguri:wght@400;600;700&display=swap" />
      </head>
      <body>
        <I18nProvider initial={lang}>
          <Shell>{children}</Shell>
        </I18nProvider>
      </body>
    </html>
  );
}
