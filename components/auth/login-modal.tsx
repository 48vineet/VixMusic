"use client";

import { useEffect, useRef, useState } from "react";
import { useLoginModal } from "@/components/auth/login-modal-context";

type Phase =
  | { type: "loading" }
  | { type: "waiting"; userCode: string; verificationUrl: string; deviceCode: string; interval: number }
  | { type: "success"; name: string }
  | { type: "error"; message: string };

export function LoginModal() {
  const { isOpen, close } = useLoginModal();
  const [phase, setPhase] = useState<Phase>({ type: "loading" });
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Start the device-code flow whenever the modal opens
  useEffect(() => {
    if (!isOpen) return;
    setPhase({ type: "loading" });
    startFlow();
    return () => {
      if (pollTimer.current) clearTimeout(pollTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  async function startFlow() {
    try {
      const res = await fetch("/api/auth/device-code", { method: "POST" });
      if (!res.ok) throw new Error("Failed to start login");
      const data = await res.json() as {
        device_code: string; user_code: string;
        verification_url: string; expires_in: number; interval: number;
      };
      setPhase({
        type: "waiting",
        userCode: data.user_code,
        verificationUrl: data.verification_url,
        deviceCode: data.device_code,
        interval: Math.max(data.interval ?? 5, 5),
      });
      schedulePoll(data.device_code, Math.max(data.interval ?? 5, 5), Date.now() + data.expires_in * 1000);
    } catch (e) {
      setPhase({ type: "error", message: e instanceof Error ? e.message : "Unknown error" });
    }
  }

  function schedulePoll(deviceCode: string, interval: number, expiresAt: number) {
    pollTimer.current = setTimeout(async () => {
      if (Date.now() > expiresAt) {
        setPhase({ type: "error", message: "Code expired. Please try again." });
        return;
      }
      try {
        const res = await fetch("/api/auth/poll", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ device_code: deviceCode }),
        });
        const data = await res.json() as { status: string; name?: string; error?: string };
        if (data.status === "ok") {
          setPhase({ type: "success", name: data.name ?? "there" });
          // Close after a short success flash, then reload so auth state is fresh
          setTimeout(() => {
            close();
            window.location.reload();
          }, 1500);
        } else if (data.status === "pending") {
          schedulePoll(deviceCode, interval, expiresAt);
        } else {
          setPhase({ type: "error", message: data.error ?? "Login failed" });
        }
      } catch {
        schedulePoll(deviceCode, interval, expiresAt);
      }
    }, interval * 1000);
  }

  async function copyCode(code: string) {
    await navigator.clipboard.writeText(code).catch(() => {});
  }

  if (!isOpen) return null;

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4"
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
    >
      {/* Panel */}
      <div className="relative w-full max-w-sm rounded-2xl border border-white/[0.08] bg-[#111] shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="px-7 pt-7 pb-5 text-center">
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-white/25 mb-2">Sign in required</p>
          <h2 className="text-xl font-bold text-white">Connect YouTube to play music</h2>
          <p className="mt-2 text-sm text-white/40 leading-relaxed">
            Login is required to stream music from this deployment.
          </p>
        </div>

        {/* Divider */}
        <div className="h-px bg-white/[0.06] mx-6" />

        {/* Body */}
        <div className="px-7 py-6 min-h-[220px] flex flex-col items-center justify-center">
          {phase.type === "loading" && (
            <div className="flex flex-col items-center gap-4">
              <div className="h-8 w-8 animate-spin rounded-full border-[2.5px] border-white/5 border-t-[var(--color-accent)]" />
              <p className="text-xs text-white/25 uppercase tracking-widest">Connecting…</p>
            </div>
          )}

          {phase.type === "waiting" && (
            <div className="flex w-full flex-col items-center gap-6">
              {/* URL */}
              <div className="text-center space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-widest text-white/25">1 · Open this URL</p>
                <a
                  href={phase.verificationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-medium text-[var(--color-accent)] hover:brightness-110 transition underline underline-offset-4 decoration-white/10"
                >
                  {phase.verificationUrl.replace(/^https?:\/\//, "")}
                </a>
              </div>

              {/* Code */}
              <div className="flex flex-col items-center gap-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-white/25">2 · Enter this code</p>
                <button
                  onClick={() => copyCode(phase.userCode)}
                  title="Click to copy"
                  className="group rounded-2xl border border-white/10 bg-white/[0.04] px-8 py-4 transition hover:bg-white/[0.08] active:scale-95"
                >
                  <span className="font-mono text-3xl font-black tracking-[0.2em] text-white">
                    {phase.userCode}
                  </span>
                  <p className="mt-1.5 text-[9px] font-bold uppercase tracking-widest text-white/20 opacity-0 group-hover:opacity-100 transition">
                    Click to copy
                  </p>
                </button>
              </div>

              {/* Waiting indicator */}
              <div className="flex items-center gap-2 rounded-full border border-white/[0.06] bg-white/[0.02] px-4 py-1.5 text-[10px] font-bold uppercase tracking-widest text-white/30">
                <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--color-accent)]" />
                Waiting for approval
              </div>
            </div>
          )}

          {phase.type === "success" && (
            <div className="flex flex-col items-center gap-4 py-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-green-500/10 border border-green-500/20">
                <svg className="h-7 w-7 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <p className="text-base font-semibold text-white">Welcome, {phase.name.split(" ")[0]}!</p>
              <p className="text-xs text-white/30 uppercase tracking-widest">Loading your music…</p>
            </div>
          )}

          {phase.type === "error" && (
            <div className="flex flex-col items-center gap-4 py-2">
              <p className="text-sm text-white/40 text-center">{phase.message}</p>
              <button
                onClick={startFlow}
                className="rounded-xl bg-white px-6 py-2.5 text-sm font-bold text-black transition active:scale-95"
              >
                Try Again
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-7 pb-5 text-center">
          <p className="text-[9px] leading-relaxed text-white/10 uppercase tracking-wider">
            ArchiveTune uses official YouTube device authentication. Your password is never seen or stored.
          </p>
        </div>

        {/* Close button */}
        <button
          onClick={close}
          aria-label="Close"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-white/20 transition hover:text-white/50 hover:bg-white/[0.04]"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  );
}
