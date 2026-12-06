import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "katex/dist/katex.min.css";
import { siteCopy } from "@/content/siteCopy";
import { getConfiguredSiteOrigin } from "@/lib/notes/metadata";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteOrigin = getConfiguredSiteOrigin();

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: siteCopy.metadata.title,
  description: siteCopy.metadata.description,
  openGraph: {
    type: "website",
    locale: "zh_CN",
    siteName: siteCopy.metadata.title,
    title: siteCopy.metadata.title,
    description: siteCopy.metadata.description,
    images: [
      {
        url: "/api/og",
        width: 1200,
        height: 630,
        alt: siteCopy.metadata.title,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: siteCopy.metadata.title,
    description: siteCopy.metadata.description,
    images: ["/api/og"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang={siteCopy.metadata.language}
      translate="no"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} notranslate h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
