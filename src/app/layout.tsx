import type { Metadata, Viewport } from "next";
import { Manrope, Space_Grotesk } from "next/font/google";
import "./globals.css";

// Polices auto-hébergées par next/font : Manrope pour le texte, Space Grotesk pour les chiffres.
const manrope = Manrope({ subsets: ["latin"], variable: "--font-mr", display: "swap" });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-sg", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Friyday", template: "%s · Friyday" },
  description: "Mon assistant perso : agenda, mails, trajets TPG, écoles.",
  applicationName: "Friyday",
  appleWebApp: { capable: true, title: "Friyday", statusBarStyle: "default" },
  robots: { index: false, follow: false },
  icons: {
    icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }],
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#EDEBE6" },
    { media: "(prefers-color-scheme: dark)", color: "#141312" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr-CH" className={`${manrope.variable} ${spaceGrotesk.variable}`}>
      <body>{children}</body>
    </html>
  );
}
