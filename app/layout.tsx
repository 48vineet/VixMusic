import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";

import { PlayerBar } from "@/components/player/player-bar";
import { Sidebar } from "@/components/layout/sidebar";
import { TopNav } from "@/components/layout/top-nav";
import { MobileMenuProvider } from "@/components/layout/mobile-menu-context";
import { LoginModalProvider } from "@/components/auth/login-modal-context";
import { LoginModal } from "@/components/auth/login-modal";

import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ArchiveTune",
  description: "Ad-free ArchiveTune web listening experience",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} h-full antialiased`}
    >
      <body className="h-full bg-[var(--color-background)] text-[var(--color-foreground)]">
        <LoginModalProvider>
          <MobileMenuProvider>
            <div className="flex h-screen flex-col">
              <div className="flex min-h-0 flex-1">
                <Sidebar />
                <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
                  <Suspense fallback={null}>
                    <TopNav />
                  </Suspense>
                  <main className="flex-1 px-4 py-6 pb-28 md:px-6">{children}</main>
                </div>
              </div>
              <PlayerBar />
            </div>
            <LoginModal />
          </MobileMenuProvider>
        </LoginModalProvider>
      </body>
    </html>
  );
}
