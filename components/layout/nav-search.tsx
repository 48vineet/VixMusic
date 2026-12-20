"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search, X } from "lucide-react";

interface NavSearchContextValue {
  query: string;
  onQueryChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  mobileOpen: boolean;
  toggleMobile: () => void;
  closeMobile: () => void;
}

const NavSearchContext = createContext<NavSearchContextValue | null>(null);

function useNavSearch() {
  const context = useContext(NavSearchContext);
  if (!context) throw new Error("Nav search controls must be used inside NavSearchProvider.");
  return context;
}

export function NavSearchProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userEdited = useRef(false);

  const doSearch = useCallback((value: string) => {
    const trimmed = value.trim();
    if (trimmed) router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  }, [router]);

  const onQueryChange = useCallback((value: string) => {
    userEdited.current = true;
    setQuery(value);
  }, []);

  const onSubmit = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    userEdited.current = false;
    setMobileOpen(false);
    doSearch(query);
  }, [doSearch, query]);

  useEffect(() => {
    const syncQuery = () => {
      userEdited.current = false;
      const urlQuery = new URLSearchParams(window.location.search).get("q") ?? "";
      setQuery(pathname === "/search" ? urlQuery : "");
    };

    syncQuery();
    window.addEventListener("popstate", syncQuery);
    return () => window.removeEventListener("popstate", syncQuery);
  }, [pathname]);

  useEffect(() => {
    if (!userEdited.current) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (query.trim().length >= 3) {
      debounceRef.current = setTimeout(() => {
        userEdited.current = false;
        doSearch(query);
      }, 600);
    }

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, doSearch]);

  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
  }, []);

  const toggleMobile = useCallback(() => setMobileOpen((open) => !open), []);
  const closeMobile = useCallback(() => setMobileOpen(false), []);

  return (
    <NavSearchContext.Provider value={{ query, onQueryChange, onSubmit, mobileOpen, toggleMobile, closeMobile }}>
      {children}
    </NavSearchContext.Provider>
  );
}

function NavSearchField() {
  const { query, onQueryChange, onSubmit } = useNavSearch();

  return (
    <form
      role="search"
      onSubmit={onSubmit}
      className="hidden h-[72px] w-[190px] shrink-0 items-center gap-3 rounded-[22px] bg-[#101012] px-5 shadow-[0_18px_70px_rgba(0,0,0,0.45)] transition-colors focus-within:bg-[#1a1a1e] md:flex lg:w-[280px]"
    >
      <Search size={16} className="shrink-0 text-white/45" aria-hidden="true" />
      <input
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder="Search music"
        aria-label="Search songs, albums, artists, and playlists"
        className="w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-white/35"
      />
      {query && (
        <button type="button" onClick={() => onQueryChange("")} aria-label="Clear search" className="shrink-0 text-white/45 transition-colors hover:text-white">
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </form>
  );
}

/** Desktop search, as its own pill next to the player. */
export function NavSearchPill() {
  return (
    <NavSearchProvider>
      <NavSearchField />
    </NavSearchProvider>
  );
}

export function NavSearchMobile() {
  const { query, onQueryChange, onSubmit, mobileOpen, toggleMobile, closeMobile } = useNavSearch();

  return (
    <>
      <button
        type="button"
        onClick={toggleMobile}
        aria-label={mobileOpen ? "Close search" : "Search music"}
        aria-expanded={mobileOpen}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/65 transition-colors hover:bg-white/[0.06] hover:text-white md:hidden"
      >
        {mobileOpen ? <X size={19} aria-hidden="true" /> : <Search size={19} aria-hidden="true" />}
      </button>
      {mobileOpen && (
        <form
          role="search"
          onSubmit={onSubmit}
          className="absolute inset-x-0 top-[calc(100%+10px)] z-50 flex md:hidden"
        >
          <div className="flex h-12 w-full min-w-0 items-center gap-3 rounded-2xl bg-[#111]/95 px-4 shadow-[0_16px_48px_rgba(0,0,0,.45)] backdrop-blur-2xl">
            <Search size={17} className="shrink-0 text-white/45" aria-hidden="true" />
            <input
              autoFocus
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") closeMobile();
              }}
              placeholder="Search songs, albums, artists..."
              aria-label="Search songs, albums, artists, and playlists"
              className="w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-white/35"
            />
            {query && (
              <button type="button" onClick={() => onQueryChange("")} aria-label="Clear search" className="shrink-0 text-white/45">
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        </form>
      )}
    </>
  );
}
