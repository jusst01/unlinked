import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const APP_TITLE = "Unlinked — Private Payments, Stealth Invoices & Blind Refunds on BNB Chain";
const APP_DESC =
  "Send, receive via Stealth Links, and issue 0% fee Blind Refunds on BNB Smart Chain Mainnet without exposing either wallet. Built on Hinkal Protocol for everyday users, businesses, and permanent-identity AI agents.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "https://unlinked-eta.vercel.app"),
  title: APP_TITLE,
  description: APP_DESC,
  openGraph: {
    title: APP_TITLE,
    description: APP_DESC,
    type: "website",
    siteName: "Unlinked",
  },
  twitter: {
    card: "summary_large_image",
    title: APP_TITLE,
    description: APP_DESC,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-paper font-sans text-ink antialiased">
        <SiteHeader />
        <main className="mx-auto w-full max-w-6xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
