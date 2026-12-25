"use client";

import "./sidebar.css";

import { motion, useReducedMotion, useSpring, useTransform, useVelocity } from "framer-motion";
import {
  BarChart3,
  Compass,
  Disc3,
  Download,
  Home,
  Library,
  LogIn,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Settings,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";
import { MetallicPaint } from "@/components/ui/metallic-paint";
import { isSidebarKept, keepSidebar, subscribeToSidebar } from "@/lib/sidebar";
import { useMobileMenu } from "./mobile-menu-context";

const discoverLinks = [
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
];

const pages = [...discoverLinks, ...libraryLinks, { href: "/settings" }, { href: "/login" }];

function pageAt(pathname: string) {
  return pages.find(({ href }) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)))?.href;
}

interface UserInfo {
  name: string;
  picture: string;
  email: string;
}

/** undefined until the session is known, null when signed out. */
function useCurrentUser() {
  const [user, setUser] = useState<UserInfo | null | undefined>(undefined);
  const pathname = usePathname();

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data: { user: UserInfo | null }) => setUser(data.user))
      .catch(() => setUser(null));
  }, [pathname]);

  const signOut = useCallback(() => {
    setUser(null); // clear immediately, no waiting for the network
    void fetch("/api/auth/logout", { method: "POST" });
  }, []);

  return { user, signOut };
}

// The V-note mark cut out of images/Logo.png, without its glow and wordmark
const LOGO_MARK = "/logo-mark.png";

/** The app logo in liquid metal, or the plain image where WebGL is missing. */
function MetalLogo() {
  const [painted, setPainted] = useState(false);

  return (
    <span className="relative flex h-8 w-9 shrink-0 items-center justify-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {!painted && <img src={LOGO_MARK} alt="" className="w-full" />}
      <MetallicPaint
        imageSrc={LOGO_MARK}
        shadeColor="#55555e"
        scale={1}
        density={1.5}
        dispersion={0.15}
        dpr={4}
        crisp
        onPaintedChange={setPainted}
        className="absolute inset-0"
      />
    </span>
  );
}

/** Moves the glass drop to the row of `page`. It stretches with its speed, like a drop being pulled along. */
function useDrop(page: string | undefined) {
  const listRef = useRef<HTMLElement>(null);
  const dropRef = useRef<HTMLSpanElement>(null);
  const shown = useRef(false);
  const still = useReducedMotion();
  const y = useSpring(0, { stiffness: 420, damping: 34, mass: 0.9 });
  const pull = useTransform(useVelocity(y), (speed) => Math.min(Math.abs(speed) / 3500, 0.5));
  const scaleY = useTransform(pull, (amount) => 1 + amount);
  const scaleX = useTransform(pull, (amount) => 1 - amount * 0.3);

  useLayoutEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>("[data-active]");
    dropRef.current?.toggleAttribute("data-on", Boolean(row));
    if (!list || !row) {
      shown.current = false;
      return;
    }
    let top = row.offsetTop;
    if (shown.current && !still) y.set(top);
    else y.jump(top);
    shown.current = true;

    // Rows get smaller in short windows
    const observer = new ResizeObserver(() => {
      if (row.offsetTop === top) return;
      top = row.offsetTop;
      y.jump(top);
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [page, still, y]);

  return { listRef, dropRef, dropStyle: { y, scaleX, scaleY } };
}

interface RowProps {
  href: string;
  label: string;
  /** Place in the list, so names can appear one after another. */
  order: number;
  current: boolean;
  /** The drop is on this row. That is the page being opened, before it becomes the current one. */
  active: boolean;
  onOpen: () => void;
  children: ReactNode;
}

function Row({ href, label, order, current, active, onOpen, children }: RowProps) {
  return (
    <Link
      href={href}
      onNavigate={onOpen}
      aria-current={current ? "page" : undefined}
      data-active={active || undefined}
      className="sidebar__row"
      style={{ "--i": order } as CSSProperties}
    >
      <span className="sidebar__icon">{children}</span>
      <span className="sidebar__label">{label}</span>
    </Link>
  );
}

type Account = ReturnType<typeof useCurrentUser>;

interface SidebarContentProps {
  account: Account;
  logo: ReactNode;
  /** Button at the end of the top row. */
  control: ReactNode;
  toggle?: ReactNode;
  /** Called when the page that is already open is picked. */
  onStay?: () => void;
}

function SidebarContent({ account: { user, signOut }, logo, control, toggle, onStay }: SidebarContentProps) {
  const pathname = usePathname();
  const libraryId = useId();
  // The drop leaves on click, without waiting for the page to load
  const [opening, setOpening] = useState<{ from: string; href: string } | null>(null);
  const here = pageAt(pathname);
  const active = opening?.from === pathname ? opening.href : here;
  const { listRef, dropRef, dropStyle } = useDrop(active);

  const rowProps = (href: string, order: number) => ({
    href,
    order,
    current: here === href,
    active: active === href,
    onOpen: () => (href === here ? onStay?.() : setOpening({ from: pathname, href })),
  });

  return (
    <div className="sidebar__body">
      <div className="sidebar__head">
        <Link href="/" onNavigate={rowProps("/", 0).onOpen} aria-label="VixMusic home" className="sidebar__brand">
          <span className="sidebar__icon">{logo}</span>
          <span className="sidebar__label">VixMusic</span>
        </Link>
        {control}
      </div>

      <nav ref={listRef} aria-label="Main navigation" className="sidebar__list">
        <motion.span
          ref={dropRef}
          aria-hidden="true"
          data-loading={active !== here || undefined}
          className="sidebar__drop"
          style={dropStyle}
        />
        <ul>
          {discoverLinks.map(({ href, label, icon: Icon }, i) => (
            <li key={href}>
              <Row {...rowProps(href, i)} label={label}><Icon strokeWidth={1.75} aria-hidden="true" /></Row>
            </li>
          ))}
        </ul>
        <p id={libraryId} className="sidebar__title"><span>Your music</span></p>
        <ul aria-labelledby={libraryId}>
          {libraryLinks.map(({ href, label, icon: Icon }, i) => (
            <li key={href}>
              <Row {...rowProps(href, discoverLinks.length + i)} label={label}><Icon strokeWidth={1.75} aria-hidden="true" /></Row>
            </li>
          ))}
        </ul>
        <ul>
          {toggle}
          <li>
            <Row {...rowProps("/settings", 8)} label="Settings"><Settings strokeWidth={1.75} aria-hidden="true" /></Row>
          </li>
          <li data-pending={user === undefined || undefined}>
            {user ? (
              <div className="sidebar__row sidebar__row--account">
                <span className="sidebar__icon">
                  {user.picture ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={user.picture} alt="" className="sidebar__avatar" />
                  ) : (
                    <span className="sidebar__avatar" aria-hidden="true">{user.name[0]?.toUpperCase()}</span>
                  )}
                </span>
                <span className="sidebar__label" style={{ "--i": 9 } as CSSProperties}>{user.name}</span>
                <button type="button" onClick={signOut} aria-label="Sign out" title="Sign out" className="sidebar__button">
                  <LogOut aria-hidden="true" />
                </button>
              </div>
            ) : (
              <Row {...rowProps("/login", 9)} label="Sign in"><LogIn strokeWidth={1.75} aria-hidden="true" /></Row>
            )}
          </li>
        </ul>
      </nav>
    </div>
  );
}

/** Opens the sidebar while the pointer rests on it, or while the keyboard is in it. */
function usePeek() {
  const [peeking, setPeeking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const peek = useCallback((open: boolean, delay = 0) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPeeking(open), delay);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!peeking) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") peek(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [peeking, peek]);

  return { peeking, peek };
}

function DesktopSidebar({ account }: { account: Account }) {
  const ref = useRef<HTMLElement>(null);
  const kept = useSyncExternalStore(subscribeToSidebar, isSidebarKept, () => false);
  const { peeking, peek } = usePeek();

  // After a reload the pointer may already rest here, and then it never enters
  useEffect(() => {
    if (ref.current?.matches(":hover")) peek(true, 110);
  }, [peek]);

  const toggleKept = (event: MouseEvent<HTMLButtonElement>) => {
    keepSidebar(!kept);
    // Closes at once, but not over the button while the keyboard is on it
    if (kept) peek(event.currentTarget.matches(":focus-visible"));
  };

  return (
    <aside
      ref={ref}
      data-open={kept || peeking || undefined}
      // A moment's wait, so a pointer that only passes by does not open it
      onPointerEnter={(event) => event.pointerType === "mouse" && peek(true, 110)}
      onPointerLeave={(event) => event.pointerType === "mouse" && peek(false, 160)}
      onFocus={(event) => event.target.matches(":focus-visible") && peek(true)}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && peek(false)}
      className="sidebar max-md:hidden"
    >
      <SidebarContent
        account={account}
        logo={<MetalLogo />}
        control={
          <button
            type="button"
            aria-pressed={kept}
            aria-label="Keep sidebar open"
            title={kept ? "Close when not in use" : "Keep open"}
            onClick={toggleKept}
            className="sidebar__button"
          >
            <Pin aria-hidden="true" />
          </button>
        }
        toggle={
          <li className="sidebar__toggle">
            <button type="button" onClick={toggleKept} aria-expanded={kept} className="sidebar__row">
              <span className="sidebar__icon">
                {kept ? <PanelLeftClose strokeWidth={1.75} aria-hidden="true" /> : <PanelLeftOpen strokeWidth={1.75} aria-hidden="true" />}
              </span>
              <span className="sidebar__label">{kept ? "Close sidebar" : "Open sidebar"}</span>
            </button>
          </li>
        }
      />
    </aside>
  );
}

/** On phones the sidebar slides in from the menu button in the top bar. */
function MobileSidebar({ account }: { account: Account }) {
  const { isOpen, close } = useMobileMenu();
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Built when first opened, then kept so it can slide out with its content
  const [built, setBuilt] = useState(false);
  if (isOpen && !built) setBuilt(true);

  useEffect(() => {
    if (isOpen) dialogRef.current?.showModal();
    else dialogRef.current?.close();
  }, [isOpen]);

  // It stays until the page that was picked has arrived
  useEffect(() => {
    close();
  }, [pathname, close]);

  return (
    <dialog
      ref={dialogRef}
      aria-label="Menu"
      onClose={close}
      // Clicks on the dimmed page count as clicks on the dialog itself
      onClick={(event) => event.target === event.currentTarget && close()}
      className="sidebar sidebar--drawer"
    >
      {built && (
        <SidebarContent
          account={account}
          onStay={close}
          // eslint-disable-next-line @next/next/no-img-element
          logo={<img src={LOGO_MARK} alt="" className="w-9" />}
          control={
            <button type="button" onClick={close} aria-label="Close menu" className="sidebar__button">
              <X aria-hidden="true" />
            </button>
          }
        />
      )}
    </dialog>
  );
}

export function Sidebar() {
  const account = useCurrentUser();

  return (
    <>
      <DesktopSidebar account={account} />
      <MobileSidebar account={account} />
    </>
  );
}
