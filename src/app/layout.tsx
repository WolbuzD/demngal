import type { Metadata, Viewport } from "next";
import { Noto_Sans } from "next/font/google";
import { AppProvider } from "@/components/AppProvider";
import { ServiceWorker } from "@/components/ServiceWorker";
import "./globals.css";

// Noto Sans has every Pular letter (ɓ ɗ ŋ ɲ ƴ) in its latin-ext set.
const noto = Noto_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-noto", display: "swap" });

export const metadata: Metadata = {
  title: "Ɗemngal Pular",
  description: "Record your voice in Pular and help build AI for Guinean Pular.",
  applicationName: "Ɗemngal",
  appleWebApp: { capable: true, title: "Ɗemngal", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    // iPhone home-screen icon. Without this line iOS draws a plain letter instead of the logo.
    apple: [{ url: "/icons/apple-touch-icon-180.png", sizes: "180x180", type: "image/png" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0E5A3A",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" className={noto.variable}>
      <body className="font-sans antialiased">
        <AppProvider>{children}</AppProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
