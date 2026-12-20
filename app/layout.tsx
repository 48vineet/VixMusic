import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";

import { PlayerBar } from "@/components/player/player-bar";
import { Sidebar } from "@/components/layout/sidebar";
import { DesktopSidePane } from "@/components/layout/desktop-side-pane";
import { DesktopPaneProvider } from "@/components/layout/desktop-pane-context";
import { NavSearchPill } from "@/components/layout/nav-search";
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
  title: "VixMusic",
  description: "Ad-free VixMusic web listening experience",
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
            <DesktopPaneProvider>
              <div className="flex h-dvh flex-col overflow-hidden bg-[#09090b] md:gap-2 md:p-2">
                <div className="flex min-h-0 flex-1 gap-2">
                  <Sidebar />
                  <div className="relative flex min-w-0 flex-1">
                  <div className="scrollbar-hidden relative flex min-w-0 flex-1 flex-col overflow-y-auto overscroll-y-contain md:rounded-xl md:border md:border-white/[0.07] md:bg-[#101012]">
                    <Suspense fallback={null}>
                      <TopNav />
                    </Suspense>
                    <main className="flex-1 px-4 py-6 pb-28 md:px-6 md:pb-28 md:pt-[128px]">{children}</main>
                  </div>
                  {/* From md: two pills floating over the top of the page. Below md the player floats at the bottom and search is in TopNav. */}
                  <div className="contents md:absolute md:inset-x-4 md:top-4 md:z-20 md:mx-auto md:flex md:max-w-[1240px] md:gap-3">
                    <PlayerBar />
                    <NavSearchPill />
                  </div>
                  </div>
                  <DesktopSidePane />
                </div>
              </div>
            </DesktopPaneProvider>
            <LoginModal />
          </MobileMenuProvider>
        </LoginModalProvider>
      </body>
    </html>
  );
}
