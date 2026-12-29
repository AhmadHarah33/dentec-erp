import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic, Inter } from "next/font/google";
import "./globals.css";
import { dirFor } from "@/lib/i18n";
import { getI18n, getLocale } from "@/lib/i18n/server";
import { LocaleProvider } from "@/lib/i18n/context";
import { ToastProvider } from "@/components/ui/toast";

/**
 * IBM Plex Sans Arabic for Arabic, Inter for Latin, Turkish and every digit.
 *
 * `adjustFontFallback: false` on Inter is load-bearing: its generated fallback
 * is Arial, which has Arabic letters and would win over Plex.
 */
const inter = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
  display: "swap",
  adjustFontFallback: false,
});
const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-arabic",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: `${t("app.name")} — ${t("app.tagline")}`, description: t("auth.signInSubtitle") };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Lets the bottom bar extend under the phone's home indicator.
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();

  return (
    <html lang={locale} dir={dirFor(locale)} className={`${inter.variable} ${plexArabic.variable}`}>
      <body className="font-sans antialiased">
        <LocaleProvider locale={locale}>
          <ToastProvider>{children}</ToastProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
