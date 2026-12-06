import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex",
  display: "swap",
});

const sans = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space",
  display: "swap",
});

export const metadata: Metadata = {
  title: "EMA Rank — Research de alineación EMA en Bybit",
  description:
    "Ranking interactivo de perpetuos de Bybit por rachas sostenidas de alineación de EMAs configurables, con temporalidad y ventana ajustables.",
  applicationName: "EMA Rank",
  robots: { index: true, follow: true },
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#070a0b",
  colorScheme: "dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={`${sans.variable} ${mono.variable}`}>
      <body className="font-sans antialiased">
        <div className="flex min-h-screen flex-col">
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <footer className="mt-16 border-t border-line">
            <div className="shell flex flex-col gap-2 py-6 text-[11px] text-dim sm:flex-row sm:items-center sm:justify-between">
              <p className="font-mono uppercase tracking-[0.14em]">
                EMA Rank · investigación, no señal de inversión
              </p>
              <p className="font-mono uppercase tracking-[0.14em]">
                Datos Bybit · velas configurables · UTC
              </p>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
