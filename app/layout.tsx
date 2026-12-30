import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { ClientProvider } from "./context/ClientContext";

const sans = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const display = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "How We Run Your Outbound, Step by Step | Bleed AI",
  description:
    "Ten steps, from the first sending domain to the weekly check: how we find your buyers, write to them by email and LinkedIn, and answer every email reply.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} bg-ink-950`}>
      <body className="bg-ink-950 text-white overflow-hidden antialiased">
        <ClientProvider>{children}</ClientProvider>
      </body>
    </html>
  );
}
