"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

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

interface UserInfo {
  name: string;
  picture: string;
  email: string;
}

function useCurrentUser() {
  const [user, setUser] = useState<UserInfo | null | undefined>(undefined); // undefined = loading
  const pathname = usePathname();

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data: { user: UserInfo | null }) => setUser(data.user))
      .catch(() => setUser(null));
  // Re-fetch on every navigation so the avatar appears immediately after login/logout
  }, [pathname]);

  return user;
}

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const user = useCurrentUser();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.refresh();
  }

  return (
    <aside className="hidden w-64 shrink-0 border-r border-white/10 bg-[var(--color-surface)] p-6 md:flex md:flex-col">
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

      {/* ── Account section ── */}
      <div className="mt-auto border-t border-white/10 pt-4">
        {user === undefined ? (
          /* loading skeleton */
          <div className="flex items-center gap-3 rounded-xl px-2 py-2">
            <div className="h-8 w-8 animate-pulse rounded-full bg-white/10" />
            <div className="h-3 w-24 animate-pulse rounded bg-white/10" />
          </div>
        ) : user ? (
          /* logged in */
          <div className="flex items-center gap-3 rounded-xl px-2 py-2">
            {user.picture ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={user.picture} alt={user.name} className="h-8 w-8 rounded-full object-cover" />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-accent)] text-xs font-bold text-white">
                {user.name[0]?.toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{user.name}</p>
              <p className="truncate text-xs text-white/40">{user.email}</p>
            </div>
            <button
              onClick={handleLogout}
              title="Sign out"
              className="shrink-0 rounded-lg p-1.5 text-white/40 hover:bg-white/10 hover:text-white"
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                <path d="M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5-5-5zm-15 0H9V5H2a2 2 0 00-2 2v14a2 2 0 002 2h7v-2H2V7z" />
              </svg>
            </button>
          </div>
        ) : (
          /* not logged in */
          <Link
            href="/login"
            className="flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm text-white/60 hover:bg-white/5 hover:text-white"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
              <path d="M11 7L9.6 8.4l2.6 2.6H2v2h10.2l-2.6 2.6L11 17l5-5-5-5zm9 12h-8v2h8c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-8v2h8v14z" />
            </svg>
            Sign in with YouTube
          </Link>
        )}
      </div>
    </aside>
  );
}
