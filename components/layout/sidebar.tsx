"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Home,
  Compass,
  TrendingUp,
  Disc3,
  Sparkles,
  Library,
  BarChart3,
  Download,
  Settings,
  LogOut,
  LogIn,
  X,
  Music2,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { useMobileMenu } from "./mobile-menu-context";

const mainLinks = [
  { href: "/", label: "Home", icon: Home },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/charts", label: "Charts", icon: TrendingUp },
  { href: "/new-releases", label: "New Releases", icon: Disc3 },
  { href: "/moods", label: "Moods & Genres", icon: Sparkles },
];

const libraryLinks = [
  { href: "/library", label: "Library", icon: Library },
  { href: "/stats", label: "Stats", icon: BarChart3 },
  { href: "/import", label: "Spotify Import", icon: Download },
  { href: "/settings", label: "Settings", icon: Settings },
];

interface UserInfo {
  name: string;
  picture: string;
  email: string;
}

function useCurrentUser() {
  const [user, setUser] = useState<UserInfo | null | undefined>(undefined);
  const pathname = usePathname();

  const refetch = useCallback(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data: { user: UserInfo | null }) => setUser(data.user))
      .catch(() => setUser(null));
  }, []);

  useEffect(() => { refetch(); }, [pathname, refetch]);

  return { user, setUser };
}

/* ── Shared nav content (used by both desktop and mobile) ── */

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user, setUser } = useCurrentUser();

  async function handleLogout() {
    setUser(null); // clear immediately — no waiting for network
    await fetch("/api/auth/logout", { method: "POST" });
  }

  return (
    <div className="flex flex-col px-4 py-5">
      {/* Logo — text only */}
      <Link href="/" onClick={onNavigate} className="mb-7 px-3 text-xl font-semibold tracking-tight text-white">
        VixMusic
      </Link>

      {/* Main nav */}
      <nav className="space-y-0.5">
        {mainLinks.map((link) => {
          const active = pathname === link.href;
          const Icon = link.icon;
          return (
            <Link
              key={link.href}
              href={link.href}
              onClick={onNavigate}
              className={`flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors duration-150 ${
                active
                  ? "bg-white/[0.07] text-white"
                  : "text-white/45 hover:bg-white/[0.04] hover:text-white/75"
              }`}
            >
              <Icon size={18} strokeWidth={active ? 2 : 1.5} className={active ? "text-white/90" : "text-white/30"} />
              {link.label}
            </Link>
          );
        })}
      </nav>

      {/* Divider */}
      <div className="mx-3 my-4 h-px bg-white/[0.06]" />

      {/* Library section */}
      <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-white/20">
        Your Music
      </p>
      <nav className="space-y-0.5">
        {libraryLinks.map((link) => {
          const active = pathname === link.href;
          const Icon = link.icon;
          return (
            <Link
              key={link.href}
              href={link.href}
              onClick={onNavigate}
              className={`flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors duration-150 ${
                active
                  ? "bg-white/[0.07] text-white"
                  : "text-white/45 hover:bg-white/[0.04] hover:text-white/75"
              }`}
            >
              <Icon size={18} strokeWidth={active ? 2 : 1.5} className={active ? "text-white/90" : "text-white/30"} />
              {link.label}
            </Link>
          );
        })}
      </nav>

      {/* Account */}
      <div className="mt-5">
        <div className="mx-3 mb-3 h-px bg-white/[0.06]" />
        {user === undefined ? (
          <div className="flex items-center gap-3 px-3 py-2">
            <div className="h-8 w-8 animate-pulse rounded-full bg-white/[0.06]" />
            <div className="space-y-1.5">
              <div className="h-3 w-20 animate-pulse rounded bg-white/[0.06]" />
              <div className="h-2 w-28 animate-pulse rounded bg-white/[0.04]" />
            </div>
          </div>
        ) : user ? (
          <div className="flex items-center gap-3 px-3 py-2">
            {user.picture ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={user.picture} alt={user.name} className="h-8 w-8 rounded-full object-cover" />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-accent)] text-xs font-bold text-white">
                {user.name[0]?.toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-white/90">{user.name}</p>
              <p className="truncate text-[11px] text-white/30">{user.email}</p>
            </div>
            <button
              onClick={handleLogout}
              title="Sign out"
              className="shrink-0 rounded-lg p-1.5 text-white/20 transition-colors duration-150 hover:bg-white/[0.04] hover:text-white/50"
            >
              <LogOut size={15} strokeWidth={1.5} />
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            onClick={onNavigate}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium text-white/40 transition-colors duration-150 hover:bg-white/[0.04] hover:text-white/65"
          >
            <LogIn size={18} strokeWidth={1.5} />
            Sign in to sync
          </Link>
        )}
      </div>
    </div>
  );
}

/* ── Desktop sidebar ── */

export function Sidebar() {
  return (
    <>
      <DesktopRail />

      {/* Mobile — overlay */}
      <MobileSidebar />
    </>
  );
}

function DesktopRail() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(true);
  const { user } = useCurrentUser();
  const links = [...mainLinks, ...libraryLinks];

  return (
    <aside className={`hidden shrink-0 transition-[width] duration-300 ease-out md:flex md:flex-col ${collapsed ? "md:w-[60px]" : "md:w-[216px]"}`}>
      <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-white/[0.07] bg-[#101012] p-2">
        <div className={`flex items-center gap-2 ${collapsed ? "flex-col" : "justify-between"}`}>
          <Link href="/" aria-label="VixMusic home" title="VixMusic" className={`flex h-9 min-w-0 items-center gap-2 text-white ${collapsed ? "justify-center" : "px-1"}`}>
            <Music2 size={19} strokeWidth={2} className="shrink-0 text-[var(--color-accent-soft)]" />
            {!collapsed && <span className="truncate text-[15px] font-semibold tracking-tight">VixMusic</span>}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
            title={collapsed ? "Expand navigation" : "Collapse navigation"}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white/85"
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        <div className="my-3 h-px shrink-0 bg-white/[0.07]" />

        <nav aria-label="Main navigation" className="flex min-h-0 flex-col gap-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {links.map(({ href, label, icon: Icon }, index) => {
            const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
            const showSection = index === mainLinks.length;
            return (
              <div key={href}>
                {showSection && <div className="my-2 h-px bg-white/[0.07]" />}
                <Link
                  href={href}
                  aria-label={label}
                  title={collapsed ? label : undefined}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-10 items-center gap-3 rounded-[10px] px-2.5 text-[13px] font-medium transition-colors ${collapsed ? "justify-center px-0" : ""} ${active ? "bg-white/[0.09] text-white" : "text-white/48 hover:bg-white/[0.05] hover:text-white/80"}`}
                >
                  <Icon size={18} strokeWidth={active ? 2 : 1.7} className={`shrink-0 ${active ? "text-white" : "text-white/45"}`} />
                  {!collapsed && <span className="truncate">{label}</span>}
                </Link>
              </div>
            );
          })}
        </nav>

        <div className="mt-auto border-t border-white/[0.07] pt-2">
          {user ? (
            <Link href="/settings" aria-label={user.name} title={collapsed ? user.name : undefined} className={`flex min-h-10 items-center gap-2.5 rounded-[10px] px-1.5 text-white/70 hover:bg-white/[0.05] ${collapsed ? "justify-center" : ""}`}>
              {user.picture ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={user.picture} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-xs font-semibold text-white/85">{user.name[0]?.toUpperCase()}</span>
              )}
              {!collapsed && <span className="truncate text-xs">{user.name}</span>}
            </Link>
          ) : (
            <Link href="/login" aria-label="Sign in" title={collapsed ? "Sign in" : undefined} className={`flex h-10 items-center gap-3 rounded-[10px] px-2.5 text-[13px] text-white/50 hover:bg-white/[0.05] hover:text-white/85 ${collapsed ? "justify-center px-0" : ""}`}>
              <LogIn size={18} className="shrink-0" />
              {!collapsed && <span>Sign in</span>}
            </Link>
          )}
        </div>
      </div>
    </aside>
  );
}

/* ── Mobile overlay sidebar ── */

function MobileSidebar() {
  const { isOpen, close } = useMobileMenu();
  const pathname = usePathname();

  // Close on route change
  useEffect(() => {
    close();
  }, [pathname, close]);

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity duration-200 md:hidden ${
          isOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={close}
      />

      {/* Drawer */}
      <div
        className={`fixed top-0 left-0 z-50 h-full w-64 bg-[var(--color-background)] transition-transform duration-250 ease-out md:hidden ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Close button */}
        <button
          onClick={close}
          className="absolute top-4 right-4 rounded-lg p-1.5 text-white/30 transition-colors duration-150 hover:text-white/60"
          aria-label="Close menu"
        >
          <X size={18} strokeWidth={1.5} />
        </button>

        <SidebarContent onNavigate={close} />
      </div>
    </>
  );
}
