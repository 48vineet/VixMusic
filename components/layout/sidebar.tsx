"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const mainLinks = [
  { href: "/", label: "Home" },
  { href: "/search", label: "Search" },
  { href: "/explore", label: "Explore" },
  { href: "/charts", label: "Charts" },
  { href: "/new-releases", label: "New Releases" },
  { href: "/moods", label: "Moods & Genres" },
];

const libraryLinks = [
  { href: "/library", label: "Library" },
  { href: "/stats", label: "Stats" },
  { href: "/import", label: "Spotify Import" },
  { href: "/settings", label: "Settings" },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden w-64 shrink-0 border-r border-white/10 bg-[var(--color-surface)] p-6 md:block">
      <Link href="/" className="mb-8 block text-xl font-semibold tracking-tight text-white">
        ArchiveTune
      </Link>
      <nav className="space-y-1">
        {mainLinks.map((link) => {
          const active = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`block rounded-xl px-4 py-2.5 text-sm transition ${
                active
                  ? "bg-[var(--color-accent)] text-white"
                  : "text-white/70 hover:bg-white/5 hover:text-white"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-6 border-t border-white/10 pt-4">
        <p className="mb-2 px-4 text-xs font-medium uppercase tracking-wider text-white/40">Your Music</p>
        <nav className="space-y-1">
          {libraryLinks.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`block rounded-xl px-4 py-2.5 text-sm transition ${
                  active
                    ? "bg-[var(--color-accent)] text-white"
                    : "text-white/70 hover:bg-white/5 hover:text-white"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
