"use client";

import { useEffect, useRef } from "react";
import { usePlayerStore } from "@/lib/player/store";
import { refetchLyricsForTrack } from "@/lib/player/audio";
import { parseDuration } from "@/lib/player/duration";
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
    <div style={{ display: "flex", flexDirection: "column", gap: "28px", padding: "8px 0" }}>
      {widths.map((w, i) => (
        <div
          key={i}
          style={{
            height: "30px",
            width: w,
            borderRadius: "8px",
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
  seek?: (time: number) => void;
}

export function LyricsPanel({ currentTime, audioDuration, seek }: LyricsPanelProps) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const lyricsData = usePlayerStore((s) => s.lyricsData);
  const selectResult = usePlayerStore((s) => s.selectLyricsResult);
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLDivElement>(null);

  const loading = lyricsData?.loading ?? false;
  const results = lyricsData?.results ?? [];
  const selectedIndex = lyricsData?.selectedIndex ?? 0;
  const selected = results[selectedIndex] ?? null;
  const lyricsText = selected?.lyrics ?? null;

  const { lines, isSynced } = lyricsText ? parseLyrics(lyricsText) : { lines: [], isSynced: false };

  const activeIndex = lines.reduce((acc, line, i) => {
    if (line.time <= currentTime) return i;
    return acc;
  }, -1);

  // Centre the newly active line once per lyric change to avoid repeated nudges.
  useEffect(() => {
    const container = scrollRef.current;
    const el = activeRef.current;
    if (!container || !el) return;
    const containerRect = container.getBoundingClientRect();
    const lineRect = el.getBoundingClientRect();
    const containerMid = containerRect.top + containerRect.height / 2;
    const elMid = lineRect.top + lineRect.height / 2;
    const delta = elMid - containerMid;
    container.scrollTo({ top: container.scrollTop + delta, behavior: "smooth" });
  }, [activeIndex, selectedIndex]);

  if (!currentTrack) return null;

  function handleRefresh() {
    if (!currentTrack) return;
    const durationSec = parseDuration(currentTrack.duration) || Math.round(audioDuration);
    const artist = currentTrack.artists
      .map((a) => a.name.replace(/\s*-\s*Topic$/i, "").replace(/\s*-?\s*Vevo$/i, "").trim())
      .filter(Boolean)
      .join(", ");
    refetchLyricsForTrack(currentTrack.videoId, currentTrack.title, artist, durationSec);
  }

  // ── Apple-Music-style line styling: scale + blur depth of field ────────────

  function getLineStyle(i: number): React.CSSProperties {
    const dist = Math.abs(i - activeIndex);

    if (i === activeIndex) {
      return {
        color: "#ffffff",
        opacity: 1,
        fontWeight: 800,
        filter: "blur(0px)",
        transform: "scale(1)",
      };
    }

    // Inactive lines fade AND blur progressively with distance — the signature look
    const opacity = Math.max(0.2, 0.58 - dist * 0.09);
    const blur = Math.min(2.2, 0.45 + dist * 0.32);

    return {
      color: "#ffffff",
      opacity,
      fontWeight: 700,
      filter: `blur(${blur}px)`,
      transform: "scale(0.96)",
    };
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
        overflow: "visible",
      }}
    >
      {/* ── Header ── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "4px 4px 18px",
          flexShrink: 0,
        }}
      >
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

          {results.length > 1 && (
            <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
              {results.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => selectResult(i)}
                  aria-label={`Lyrics option ${i + 1}`}
                  aria-pressed={i === selectedIndex}
                  style={{
                    width: i === selectedIndex ? "18px" : "6px",
                    height: "6px",
                    padding: 0,
                    border: 0,
                    borderRadius: "999px",
                    background: i === selectedIndex ? "var(--color-accent)" : "rgba(255,255,255,.3)",
                    cursor: "pointer",
                    transition: "width .3s ease, background .3s ease",
                  }}
                />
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

      {/* ── Scroll body with transparent edge fades ── */}
      <div style={{ position: "relative", flex: 1, minHeight: 0 }}>
        <div
          ref={scrollRef}
          className="lyrics-scroll"
          style={{
            height: "100%",
            overflowY: "auto",
            padding: "48px clamp(8px, 3vw, 40px) 140px",
            scrollbarWidth: "none",
            scrollBehavior: "smooth",
          }}
        >
          {loading && results.length === 0 && <SkeletonLines />}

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

          {/* Synced lyrics — Apple Music karaoke style */}
          {lyricsText && isSynced && (
            <div style={{ display: "flex", flexDirection: "column", gap: "clamp(20px, 3vh, 30px)", maxWidth: "58rem", margin: "0 auto" }}>
              {lines.map((line, i) => (
                <div
                  key={i}
                  ref={i === activeIndex ? activeRef : undefined}
                  onClick={seek ? () => seek(line.time) : undefined}
                  style={{
                    fontSize: "clamp(1.45rem, 2.4vw, 2.65rem)",
                    lineHeight: 1.16,
                    letterSpacing: "-0.035em",
                    textAlign: "left",
                    transformOrigin: "left center",
                    transition:
                      "opacity 0.5s ease, filter 0.5s ease, transform 0.45s cubic-bezier(0.22, 1, 0.36, 1), color 0.4s ease",
                    cursor: seek ? "pointer" : "default",
                    ...getLineStyle(i),
                  }}
                >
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
                fontSize: "clamp(1.15rem, 1.8vw, 1.6rem)",
                fontWeight: 700,
                lineHeight: 1.6,
                letterSpacing: "-0.01em",
                color: "rgba(255,255,255,0.75)",
              }}
            >
              {lyricsText}
            </div>
          )}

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
