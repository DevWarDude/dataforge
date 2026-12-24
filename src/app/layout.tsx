import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/providers/theme-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "DataForge — Private Data Analytics Workspace",
  description:
    "Import, explore, query, transform and visualize your data directly in your browser. A privacy-first analytics workspace with local storage and no account required.",
  applicationName: "DataForge",
  openGraph: {
    title: "DataForge — Private Data Analytics Workspace",
    description:
      "Turn raw datasets into meaningful insights. Explore, query and visualize data locally in your browser.",
    siteName: "DataForge",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "DataForge — Private Data Analytics Workspace",
    description: "Your data. Your browser. Your analytics workspace.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
