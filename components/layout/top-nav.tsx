"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { NavSearchMobile, NavSearchProvider } from "@/components/layout/nav-search";
import { Compass, Home as HomeIcon, Library, Menu, Settings2 } from "lucide-react";
import { useMobileMenu } from "@/components/layout/mobile-menu-context";

const mobileLinks = [
  { href: "/", label: "Home", icon: HomeIcon },
  { href: "/library", label: "Library", icon: Library },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/settings", label: "Settings", icon: Settings2 },
];

export function TopNav() {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const { isOpen, open } = useMobileMenu();

  return (
    <header
      className={`${isHome ? "absolute inset-x-0 top-0" : "sticky top-0"} z-20 px-4 py-3 md:hidden`}
    >
      <div className={`pointer-events-none absolute inset-0 md:hidden ${isHome ? "bg-gradient-to-b from-black/45 to-transparent" : "bg-[var(--color-background)]/55 backdrop-blur-xl"}`} />

      <div className="relative mx-auto flex w-full max-w-2xl items-center justify-between gap-1 md:hidden">
        <div className="-ml-2 flex shrink-0 items-center">
          <button
            type="button"
            onClick={open}
            aria-label="Open menu"
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            className="flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/[0.06]"
          >
            <Menu size={20} strokeWidth={1.9} aria-hidden="true" />
          </button>
          <Link href="/" className="ml-0.5 text-[17px] font-semibold tracking-tight text-white">
            Vix<span className="text-[var(--color-accent-soft)]">Music</span>
          </Link>
        </div>

        <nav aria-label="Main navigation" className="flex shrink-0 items-center gap-0 md:hidden">
          {mobileLinks.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                aria-label={label}
                aria-current={active ? "page" : undefined}
                title={label}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${active ? "bg-white/[0.14] text-white" : "text-white/65 hover:bg-white/[0.06] hover:text-white"}`}
              >
                <Icon size={20} strokeWidth={active ? 2.1 : 1.9} aria-hidden="true" />
              </Link>
            );
          })}
          <NavSearchProvider>
            <NavSearchMobile />
          </NavSearchProvider>
        </nav>
      </div>
    </header>
  );
}
