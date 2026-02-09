import type { Metadata } from "next";
import "./globals.css";
import { Source_Sans_3, Merriweather } from "next/font/google";

const sourceSans = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-body",
});

const merriweather = Merriweather({
  subsets: ["latin"],
  variable: "--font-fraunces",
  weight: ["300", "400", "700"],
});

export const metadata: Metadata = {
  title: "Palette Muse - AI Color Palette Generator",
  description: "AI-powered palette generator with manual tweaking, export tools, and palette history.",
  metadataBase: new URL("https://palettemuse.app"),
  openGraph: {
    title: "Palette Muse - AI Color Palette Generator",
    description:
      "AI-powered palette generator with manual tweaking, export tools, and palette history.",
    url: "https://palettemuse.app",
    siteName: "Palette Muse",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "Palette Muse",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Palette Muse - AI Color Palette Generator",
    description:
      "AI-powered palette generator with manual tweaking, export tools, and palette history.",
    images: ["/og.png"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${sourceSans.variable} ${merriweather.variable}`}>
      <body>{children}</body>
    </html>
  );
}
