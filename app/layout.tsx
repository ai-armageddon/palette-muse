import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Palette Muse - AI Color Palette Generator",
  description: "AI-powered palette generator with manual tweaking, export tools, and palette history.",
  metadataBase: new URL("https://jeremyboulerice.com"),
  openGraph: {
    title: "Palette Muse - AI Color Palette Generator",
    description:
      "AI-powered palette generator with manual tweaking, export tools, and palette history.",
    url: "https://jeremyboulerice.com/paletteMuse",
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
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
