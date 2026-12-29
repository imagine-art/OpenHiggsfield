import { BRAND } from "@/lib/brand";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { THEME_COLORS } from "@/lib/theme-color";
import { Providers } from "./providers";
import "./globals.css";

const inter = localFont({ src: "../../public/fonts/kinetic/inter-tight.woff2", weight: "300 600", variable: "--font-inter" });
const geistMono = localFont({ src: "../../public/fonts/kinetic/geist-mono.woff2", weight: "400 600", variable: "--font-geist-mono" });

const TITLE = `${BRAND.name} · Image, video and film studio`;
const DESCRIPTION = BRAND.description;

export const metadata: Metadata = {
  title: { default: TITLE, template: `%s · ${BRAND.name}` },
  description: DESCRIPTION,
  openGraph: { siteName: BRAND.name, type: "website", title: TITLE, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export const viewport: Viewport = {
  // The page runs under the notch and home indicator; the bars pad themselves with the safe-area insets.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
