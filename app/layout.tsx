import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import Shell from "@/components/Shell";
import { I18nProvider } from "@/lib/i18n/provider";
import { HTML_LANG, LANG_COOKIE, isLang } from "@/lib/i18n/langs";

export const metadata: Metadata = {
  title: "LabLens Bio — your 24/7 health guide",
  description: "Describe a health problem or upload any report and get a clear, research-backed answer: what it could be, what may help, and everything about any medicine or supplement. Free, in English, हिन्दी and বাংলা.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
  appleWebApp: { capable: true, title: "LabLens Bio", statusBarStyle: "default" },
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
