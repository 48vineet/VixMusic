"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState, useEffect, useRef, useCallback } from "react";
import { Menu } from "lucide-react";
import { useMobileMenu } from "./mobile-menu-context";

export function TopNav() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [isFocused, setIsFocused] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFirstRender = useRef(true);
  const { toggle } = useMobileMenu();

  const doSearch = useCallback(
    (q: string) => {
      if (q.trim()) {
        router.push(`/search?q=${encodeURIComponent(q.trim())}`);
      }
    },
    [router],
  );

  // Sync input with URL when navigating to search page externally
  useEffect(() => {
    const urlQ = searchParams.get("q") ?? "";
    if (pathname === "/search" && urlQ && urlQ !== query) {
      setQuery(urlQ);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams]);

  // Debounced search — fires 600 ms after the user stops typing, min 3 chars.
  // Shorter queries (1–2 chars) only search on explicit Enter/submit.
  useEffect(() => {
    // Skip the initial render
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    if (query.trim().length >= 3) {
      debounceRef.current = setTimeout(() => {
        doSearch(query);
      }, 600);
    }

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [query, doSearch]);

  return (
    <header className="sticky top-0 z-10 px-4 py-3 md:px-6">
      {/* Backdrop blur layer */}
      <div className="pointer-events-none absolute inset-0 bg-[var(--color-background)]/80 backdrop-blur-xl" />
      {/* Subtle bottom border with gradient fade */}
      <div className="pointer-events-none absolute right-6 bottom-0 left-6 h-px bg-gradient-to-r from-transparent via-white/8 to-transparent" />

      <div className="relative mx-auto flex max-w-2xl items-center gap-3">
        {/* Hamburger — mobile only */}
        <button
          type="button"
          onClick={toggle}
          className="shrink-0 rounded-lg p-2 text-white/40 transition-colors duration-150 hover:text-white/70 md:hidden"
          aria-label="Open menu"
        >
          <Menu size={20} strokeWidth={1.5} />
        </button>

        <form
          className="flex flex-1 items-center"
          onSubmit={(event) => {
            event.preventDefault();
            if (debounceRef.current) {
              clearTimeout(debounceRef.current);
            }
            doSearch(query);
          }}
        >
          <div
            className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-2.5 transition-all duration-300 ease-out ${
              isFocused
                ? "border-[var(--color-accent)]/40 bg-white/8 shadow-[0_0_20px_rgba(124,58,237,0.08)]"
                : "border-white/6 bg-white/[0.03] hover:border-white/10 hover:bg-white/5"
            }`}
          >
            {/* Search icon */}
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`shrink-0 transition-colors duration-300 ${
                isFocused ? "text-[var(--color-accent-soft)]" : "text-white/30"
              }`}
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
            </svg>

            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              placeholder="Search songs, albums, artists..."
              className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/25"
            />

            {/* Clear button — only shows when there's text */}
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="shrink-0 rounded-lg p-1 text-white/30 transition-colors hover:text-white/60"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            )}
          </div>
        </form>
      </div>
    </header>
  );
}
