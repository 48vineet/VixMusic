"use client";

import { useEffect, useRef } from "react";
import { usePlayerStore } from "@/lib/player/store";
import { refetchLyricsForTrack } from "@/lib/player/audio";
import { parseSyncedLyrics, isSyncedLyrics } from "@/lib/lyrics";
import type { LyricLine } from "@/lib/lyrics";

// ── Parsers ───────────────────────────────────────────────────────────────────

function isTtml(lyrics: string): boolean {
  const t = lyrics.trimStart();
  return t.startsWith("<tt") || t.includes("<tt ") || t.includes("www.w3.org/ns/ttml");
}

function parseTtml(ttml: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const pRegex = /<p[^>]*\bbegin="([^"]+)"[^>]*>([\s\S]*?)<\/p>/gi;
  let match: RegExpExecArray | null;
  while ((match = pRegex.exec(ttml)) !== null) {
    const timeStr = match[1];
    const text = match[2].replace(/<[^>]+>/g, "").trim();
    if (!text) continue;
    const parts = timeStr.split(":");
    let seconds = 0;
    if (parts.length === 3) {
      seconds = parseInt(parts[0], 10) * 3600 + parseInt(parts[1], 10) * 60 + parseFloat(parts[2]);
    } else if (parts.length === 2) {
      seconds = parseInt(parts[0], 10) * 60 + parseFloat(parts[1]);
    } else {
      seconds = parseFloat(timeStr);
    }
    lines.push({ time: seconds, text });
  }
  return lines.sort((a, b) => a.time - b.time);
}

function parseLyrics(lyricsText: string): { lines: LyricLine[]; isSynced: boolean } {
  if (isTtml(lyricsText)) {
    return { lines: parseTtml(lyricsText), isSynced: true };
  }
  if (isSyncedLyrics(lyricsText)) {
    return { lines: parseSyncedLyrics(lyricsText), isSynced: true };
  }
  return { lines: [], isSynced: false };
}

// ── Icons ─────────────────────────────────────────────────────────────────────

function IconRefresh({ spinning }: { spinning: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="currentColor"
      aria-hidden="true"
      style={spinning ? { animation: "spin 0.8s linear infinite" } : undefined}
    >
      <path d="M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z" />
    </svg>
  );
}

function IconMusic() {
  return (
    <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor" aria-hidden="true">
      <path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z" />
    </svg>
  );
}

// ── Skeleton shimmer ──────────────────────────────────────────────────────────

function SkeletonLines() {
  const widths = ["72%", "88%", "60%", "80%", "50%", "78%", "65%", "85%"];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", padding: "8px 0" }}>
      {widths.map((w, i) => (
        <div
          key={i}
          style={{
            height: "20px",
            width: w,
            borderRadius: "6px",
            background: "rgba(255,255,255,0.07)",
            animation: `shimmer 1.4s ease-in-out ${(i * 0.08).toFixed(2)}s infinite`,
          }}
        />
      ))}
      <style>{`
        @keyframes shimmer {
          0%, 100% { opacity: 0.5; }
          50%       { opacity: 1; }
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

interface LyricsPanelProps {
  currentTime: number;
  audioDuration: number;
}

export function LyricsPanel({ currentTime, audioDuration }: LyricsPanelProps) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const lyricsData   = usePlayerStore((s) => s.lyricsData);
  const selectResult = usePlayerStore((s) => s.selectLyricsResult);
  const scrollRef    = useRef<HTMLDivElement>(null);
  const activeRef    = useRef<HTMLDivElement>(null);

  // Auto-scroll active line into view — centre it in the scroll container
  useEffect(() => {
    const container = scrollRef.current;
    const el = activeRef.current;
    if (!container || !el) return;
    const containerMid = container.scrollTop + container.clientHeight / 2;
    const elMid = el.offsetTop + el.offsetHeight / 2;
    const delta = elMid - containerMid;
    container.scrollBy({ top: delta, behavior: "smooth" });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTime]);

  if (!currentTrack) return null;

  const loading       = lyricsData?.loading ?? false;
  const results       = lyricsData?.results ?? [];
  const selectedIndex = lyricsData?.selectedIndex ?? 0;
  const selected      = results[selectedIndex] ?? null;
  const lyricsText    = selected?.lyrics ?? null;

  const { lines, isSynced } = lyricsText ? parseLyrics(lyricsText) : { lines: [], isSynced: false };

  const activeIndex = lines.reduce((acc, line, i) => {
    if (line.time <= currentTime) return i;
    return acc;
  }, -1);

  function handleRefresh() {
    if (!currentTrack) return;
    const durationSec = currentTrack.duration
      ? parseInt(currentTrack.duration, 10) || 0
      : Math.round(audioDuration);
    const artist = currentTrack.artists
      .map((a) => a.name.replace(/\s*-\s*Topic$/i, "").replace(/\s*-?\s*Vevo$/i, "").trim())
      .filter(Boolean)
      .join(", ");
    refetchLyricsForTrack(currentTrack.videoId, currentTrack.title, artist, durationSec);
  }

  // ── Line opacity helpers ──────────────────────────────────────────────────

  function getLineStyle(i: number): React.CSSProperties {
    if (i === activeIndex) {
      return { color: "#ffffff", fontWeight: 700, fontSize: "1.25rem", opacity: 1 };
    }
    const dist = Math.abs(i - activeIndex);
    if (i < activeIndex) {
      // past lines — fade out further back
      const opacity = Math.max(0.12, 0.45 - dist * 0.06);
      return { color: "#ffffff", opacity, fontSize: "1.1rem", fontWeight: 400 };
    }
    // upcoming lines — slightly brighter than past
    const opacity = Math.max(0.2, 0.55 - dist * 0.06);
    return { color: "#ffffff", opacity, fontSize: "1.1rem", fontWeight: 400 };
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
        borderRadius: "1.25rem",
        background: "rgba(255,255,255,0.04)",
        border: "1px solid rgba(255,255,255,0.08)",
        overflow: "hidden",
      }}
    >
      {/* ── Header ── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "18px 24px 12px",
          flexShrink: 0,
          borderBottom: "1px solid rgba(255,255,255,0.06)",
        }}
      >
        {/* Title + provider pills */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
          <span
            style={{
              fontSize: "11px",
              fontWeight: 600,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "rgba(255,255,255,0.35)",
              flexShrink: 0,
            }}
          >
            Lyrics
          </span>

          {/* Provider pills — shown even while loading so there's no layout jump */}
          {results.length > 0 && (
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              {results.map((r, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => selectResult(i)}
                  style={{
                    padding: "2px 10px",
                    borderRadius: "999px",
                    fontSize: "11px",
                    fontWeight: 500,
                    cursor: "pointer",
                    border: "none",
                    transition: "background 0.15s, color 0.15s",
                    background: i === selectedIndex ? "var(--color-accent)" : "rgba(255,255,255,0.1)",
                    color: i === selectedIndex ? "#fff" : "rgba(255,255,255,0.45)",
                  }}
                >
                  {r.provider}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Refresh button */}
        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          title="Re-fetch lyrics from all providers"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "30px",
            height: "30px",
            borderRadius: "8px",
            border: "none",
            background: "transparent",
            color: loading ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.4)",
            cursor: loading ? "not-allowed" : "pointer",
            flexShrink: 0,
            transition: "background 0.15s, color 0.15s",
          }}
          onMouseEnter={(e) => {
            if (!loading) {
              (e.currentTarget as HTMLButtonElement).style.background = "rgba(255,255,255,0.08)";
              (e.currentTarget as HTMLButtonElement).style.color = "rgba(255,255,255,0.7)";
            }
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLButtonElement).style.background = "transparent";
            (e.currentTarget as HTMLButtonElement).style.color = loading ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.4)";
          }}
        >
          <IconRefresh spinning={loading} />
        </button>
      </div>

      {/* ── Scroll body with fade masks ── */}
      <div style={{ position: "relative", flex: 1, minHeight: 0 }}>
        {/* Top fade */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: "60px",
            background: "linear-gradient(to bottom, rgba(18,18,18,0.85) 0%, transparent 100%)",
            pointerEvents: "none",
            zIndex: 1,
          }}
        />
        {/* Bottom fade */}
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: "80px",
            background: "linear-gradient(to top, rgba(18,18,18,0.9) 0%, transparent 100%)",
            pointerEvents: "none",
            zIndex: 1,
          }}
        />

        {/* Scroll container — hidden scrollbar */}
        <div
          ref={scrollRef}
          style={{
            height: "100%",
            overflowY: "auto",
            padding: "24px 28px 80px",
            scrollbarWidth: "none",
          }}
        >
          {/* Loading skeleton */}
          {loading && results.length === 0 && <SkeletonLines />}

          {/* No results */}
          {!loading && results.length === 0 && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                height: "100%",
                gap: "14px",
                color: "rgba(255,255,255,0.25)",
                paddingTop: "40px",
              }}
            >
              <IconMusic />
              <p style={{ fontSize: "14px", margin: 0 }}>No lyrics found</p>
              <button
                type="button"
                onClick={handleRefresh}
                style={{
                  fontSize: "12px",
                  padding: "6px 16px",
                  borderRadius: "999px",
                  border: "1px solid rgba(255,255,255,0.15)",
                  background: "transparent",
                  color: "rgba(255,255,255,0.5)",
                  cursor: "pointer",
                }}
              >
                Try again
              </button>
            </div>
          )}

          {/* Synced lyrics */}
          {lyricsText && isSynced && (
            <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
              {lines.map((line, i) => (
                <div
                  key={i}
                  ref={i === activeIndex ? activeRef : undefined}
                  style={{
                    lineHeight: 1.4,
                    transition: "opacity 0.35s ease, font-size 0.25s ease, font-weight 0.25s ease",
                    cursor: "default",
                    ...getLineStyle(i),
                  }}
                >
                  {/* Active line accent bar */}
                  {i === activeIndex && (
                    <span
                      style={{
                        display: "inline-block",
                        width: "3px",
                        height: "1em",
                        borderRadius: "2px",
                        background: "var(--color-accent)",
                        marginRight: "10px",
                        verticalAlign: "middle",
                        flexShrink: 0,
                      }}
                    />
                  )}
                  {line.text}
                </div>
              ))}
            </div>
          )}

          {/* Plain-text lyrics */}
          {lyricsText && !isSynced && (
            <div
              style={{
                whiteSpace: "pre-wrap",
                fontSize: "15px",
                lineHeight: 1.85,
                color: "rgba(255,255,255,0.65)",
              }}
            >
              {lyricsText}
            </div>
          )}

          {/* Loading but already have a result */}
          {loading && results.length > 0 && !lyricsText && (
            <p style={{ fontSize: "12px", color: "rgba(255,255,255,0.25)" }}>
              Checking more providers…
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
