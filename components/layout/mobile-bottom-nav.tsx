"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Home, Library, Search, Settings2 } from "lucide-react";

const links = [
  { href: "/", label: "Home", icon: Home },
  { href: "/search", label: "Search", icon: Search },
  { href: "/library", label: "Library", icon: Library },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/settings", label: "Settings", icon: Settings2 },
];

export function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-[25] px-[14px] pb-[max(10px,env(safe-area-inset-bottom))] pt-2 md:hidden">
      <div className="mx-auto grid h-[60px] max-w-md grid-cols-5 items-center rounded-full border border-white/[0.08] bg-[#151517]/85 p-1.5 shadow-[0_12px_40px_rgba(0,0,0,.55)] backdrop-blur-2xl">
        {links.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              className={`flex h-full items-center justify-center rounded-full transition-colors ${active ? "bg-white/[0.13] text-white" : "text-white/45"}`}
            >
              <Icon size={21} strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
