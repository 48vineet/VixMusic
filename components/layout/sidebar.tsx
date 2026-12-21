"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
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
import { Dock, DockItem } from "@/components/ui/dock";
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

const MAX_ITEM_SIZE = 40;
const MIN_ITEM_SIZE = 22;

/** Item size that lets the whole dock fit its panel, magnified items included. */
function useDockItemSize() {
  const panelRef = useRef<HTMLDivElement>(null);
  const [itemSize, setItemSize] = useState(MAX_ITEM_SIZE);

  useEffect(() => {
    if (!panelRef.current) return;
    const observer = new ResizeObserver(([entry]) => {
      // About 200px of logo, toggle, dividers and gaps; the 2.5 is room to grow
      const itemCount = mainLinks.length + libraryLinks.length + 1;
      const size = Math.floor((entry.contentRect.height - 200) / (itemCount + 2.5));
      setItemSize(Math.min(Math.max(size, MIN_ITEM_SIZE), MAX_ITEM_SIZE));
    });
    observer.observe(panelRef.current);
    return () => observer.disconnect();
  }, []);

  return { panelRef, itemSize };
}

interface RailLinkProps {
  href: string;
  label: string;
  collapsed: boolean;
  active?: boolean;
  children: ReactNode;
}

function RailLink({ href, label, collapsed, active = false, children }: RailLinkProps) {
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`group flex w-full items-center gap-3 rounded-full text-[13px] font-medium transition-colors focus-visible:outline-none ${active ? "text-white" : "text-white/55 hover:text-white"}`}
    >
      <DockItem label={collapsed ? label : undefined}>
        <span
          className={`flex h-full w-full items-center justify-center overflow-hidden rounded-full transition-colors group-focus-visible:ring-2 group-focus-visible:ring-white/60 ${active ? "bg-neutral-600" : "bg-neutral-800 group-hover:bg-neutral-700"}`}
        >
          {children}
        </span>
      </DockItem>
      {!collapsed && <span className="truncate">{label}</span>}
    </Link>
  );
}

function DesktopRail() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(true);
  const { user } = useCurrentUser();
  const { panelRef, itemSize } = useDockItemSize();
  const links = [...mainLinks, ...libraryLinks];

  return (
    // Above the page, because magnified items and labels reach over it
    <aside className={`relative z-30 hidden shrink-0 transition-[width] duration-300 ease-out md:flex md:flex-col ${collapsed ? "md:w-[60px]" : "md:w-[216px]"}`}>
      <div ref={panelRef} className="flex h-full min-h-0 flex-col rounded-2xl bg-neutral-900 px-2.5 py-2">
        <div className={`flex shrink-0 items-center gap-2 ${collapsed ? "flex-col" : "justify-between"}`}>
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

        {/* The margin keeps shrunken items centered in the rail */}
        <Dock itemSize={itemSize} className="flex min-h-0 flex-1 flex-col" style={{ marginLeft: (MAX_ITEM_SIZE - itemSize) / 2 }}>
          <nav aria-label="Main navigation" className="flex min-h-0 flex-1 flex-col justify-center gap-1.5">
            {links.map(({ href, label, icon: Icon }, index) => {
              const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Fragment key={href}>
                  {index === mainLinks.length && <div className="my-1 h-px shrink-0 bg-white/[0.07]" />}
                  <RailLink href={href} label={label} collapsed={collapsed} active={active}>
                    <Icon strokeWidth={active ? 2 : 1.7} className="h-1/2 w-1/2" />
                  </RailLink>
                </Fragment>
              );
            })}
          </nav>

          <RailLink href={user ? "/settings" : "/login"} label={user ? user.name : "Sign in"} collapsed={collapsed}>
            {!user ? (
              <LogIn strokeWidth={1.7} className="h-1/2 w-1/2" />
            ) : user.picture ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={user.picture} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="text-xs font-semibold">{user.name[0]?.toUpperCase()}</span>
            )}
          </RailLink>
        </Dock>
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
