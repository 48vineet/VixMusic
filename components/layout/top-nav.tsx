"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState, useEffect, useRef, useCallback } from "react";

export function TopNav() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFirstRender = useRef(true);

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
    <header className="sticky top-0 z-10 border-b border-white/10 bg-black/60 px-4 py-4 backdrop-blur md:px-6">
      <form
        className="mx-auto flex max-w-3xl gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          // Cancel any pending debounce
          if (debounceRef.current) {
            clearTimeout(debounceRef.current);
          }
          doSearch(query);
        }}
      >
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search songs, albums, artists, playlists"
          className="w-full rounded-full border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none placeholder:text-white/40 focus:border-[var(--color-accent)]/50"
        />
        <button
          type="submit"
          className="rounded-full bg-[var(--color-accent)] px-5 py-3 text-sm font-medium text-white hover:opacity-90"
        >
          Search
        </button>
      </form>
    </header>
  );
}
