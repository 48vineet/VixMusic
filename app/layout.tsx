import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";

import { PlayerBar } from "@/components/player/player-bar";
import { Sidebar } from "@/components/layout/sidebar";
import { DesktopSidePane } from "@/components/layout/desktop-side-pane";
import { DesktopPaneProvider } from "@/components/layout/desktop-pane-context";
import { LightRays } from "@/components/ui/light-rays";
import { NavSearchPill } from "@/components/layout/nav-search";
import { TopNav } from "@/components/layout/top-nav";
import { MobileMenuProvider } from "@/components/layout/mobile-menu-context";
import { LoginModalProvider } from "@/components/auth/login-modal-context";
import { LoginModal } from "@/components/auth/login-modal";
import { SIDEBAR_SCRIPT } from "@/lib/sidebar";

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
      // The script below may add data-sidebar before React starts
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: SIDEBAR_SCRIPT }} />
      </head>
      <body className="h-full bg-[var(--color-background)] text-[var(--color-foreground)]">
        <LoginModalProvider>
          <MobileMenuProvider>
            <DesktopPaneProvider>
              <div className="flex h-dvh flex-col overflow-hidden bg-[#09090b] md:gap-2 md:p-2">
                <div className="flex min-h-0 flex-1 gap-2">
                  <div className="relative flex min-w-0 flex-1 md:rounded-xl md:bg-[#101012]">
                  {/* Behind every page, so it stays put while content scrolls and carries on between pages */}
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden md:rounded-xl">
                    <LightRays className="absolute inset-0" raysColor="#c4b5fd" />
                  </div>
                  <Sidebar />
                  <div id="app-scroll" className="scrollbar-hidden relative flex min-w-0 flex-1 flex-col overflow-y-auto overscroll-y-contain md:rounded-xl">
                    <Suspense fallback={null}>
                      <TopNav />
                    </Suspense>
                    <main className="page-gutters flex-1 pb-28 pt-6 md:pt-[96px]">{children}</main>
                  </div>
                  {/* All float over the page: sidebar at the left, search top center from md (in TopNav below that), player bottom right */}
                  <NavSearchPill />
                  <PlayerBar />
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
