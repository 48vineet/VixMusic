"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Reveal } from "@/components/ui/reveal";

type Phase =
  | { type: "idle" }
  | { type: "loading" }
  | { type: "waiting"; userCode: string; verificationUrl: string; deviceCode: string; interval: number }
  | { type: "success"; name: string; picture: string }
  | { type: "error"; message: string };

export default function LoginPage() {
  const [phase, setPhase] = useState<Phase>({ type: "idle" });
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const router = useRouter();

  useEffect(() => {
    startFlow();
    return () => { if (pollTimer.current) clearTimeout(pollTimer.current); };
  }, []);

  async function startFlow() {
    setPhase({ type: "loading" });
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
        const data = await res.json() as { status: string; name?: string; picture?: string; error?: string };
        if (data.status === "ok") {
          setPhase({ type: "success", name: data.name ?? "User", picture: data.picture ?? "" });
          setTimeout(() => router.push("/"), 1500);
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
    await navigator.clipboard.writeText(code).catch(() => { });
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-10 px-2 py-10 lg:relative lg:left-[calc((var(--page-r)-var(--page-l))/2)]">
      {/* Header Section */}
      <Reveal as="header" className="text-center space-y-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-white/60">Authentication</p>
        <h1 className="text-4xl font-bold tracking-tight md:text-5xl text-white">Connect your account</h1>
        <p className="mx-auto max-w-sm text-sm leading-relaxed text-white/65">
          Connect your Google account to sync your library and personal recommendations.
        </p>
      </Reveal>

      {/* Main Flow Area */}
      <Reveal stagger={0} className="w-full min-h-[320px] flex flex-col justify-center">
        {phase.type === "idle" || phase.type === "loading" ? (
          <div className="flex flex-col items-center gap-6 py-12">
            <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-white/5 border-t-[var(--color-accent)]" />
            <p className="text-xs font-semibold uppercase tracking-widest text-white/55">Establishing secure connection</p>
          </div>
        ) : phase.type === "waiting" ? (
          <div className="flex flex-col items-center gap-10">
            {/* Steps — Glass pills */}
            <div className="flex w-full gap-2">
              {["Go to link", "Enter code", "Approve"].map((step, i) => (
                <div key={i} className="flex-1 rounded-lg border border-white/[0.03] bg-white/[0.06] py-2.5 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/55">
                    <span className="mr-1.5 opacity-50">{i + 1}</span> {step}
                  </p>
                </div>
              ))}
            </div>

            {/* Verification Link */}
            <div className="text-center space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-widest text-white/60">Step 1: Open this URL</p>
              <a
                href={phase.verificationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-lg font-medium text-[var(--color-accent)] hover:brightness-110 transition-all underline underline-offset-8 decoration-white/10"
              >
                {phase.verificationUrl.replace(/^https?:\/\//, '')}
              </a>
            </div>

            {/* User Code Hero */}
            <div className="flex flex-col items-center gap-4">
              <p className="text-[10px] font-bold uppercase tracking-widest text-white/60">Step 2: Enter code</p>
              <button
                onClick={() => copyCode(phase.userCode)}
                className="group relative rounded-3xl border border-white/10 bg-white/[0.07] px-6 py-6 sm:px-10 transition-all hover:bg-white/[0.06] hover:border-white/20 active:scale-[0.98]"
                title="Click to copy"
              >
                <span className="font-mono whitespace-nowrap text-3xl font-black tracking-[0.12em] sm:text-4xl text-white">
                  {phase.userCode}
                </span>
                {/* Tooltip-like hint */}
                <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[9px] font-bold uppercase tracking-widest text-white/55 opacity-0 group-hover:opacity-100 transition-opacity">
                  Click to copy
                </span>
              </button>
            </div>

            {/* Status Indicator */}
            <div className="flex items-center gap-3 rounded-full border border-white/5 bg-white/[0.06] px-5 py-2 text-[10px] font-bold uppercase tracking-widest text-white/65">
              <div className="h-2 w-2 animate-pulse rounded-full bg-[var(--color-accent)] shadow-[0_0_8px_var(--color-accent)]" />
              Waiting for approval
            </div>
          </div>
        ) : phase.type === "success" ? (
          <div className="flex flex-col items-center gap-6 py-8">
            <div className="relative">
              <div className="absolute inset-0 animate-ping rounded-full bg-green-500/20" />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-green-500/10 border border-green-500/20">
                <svg className="h-10 w-10 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
            </div>
            <div className="text-center">
              <p className="text-xl font-bold text-white">Welcome back, {phase.name.split(' ')[0]}</p>
              <p className="mt-1 text-xs font-medium text-white/60 uppercase tracking-widest">Redirecting to your library</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-6 py-8">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500/5 border border-red-500/10">
              <svg className="h-8 w-8 text-red-400/60" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <p className="text-sm font-medium text-white/65">{phase.message}</p>
            <button
              onClick={startFlow}
              className="rounded-xl bg-white px-8 py-3 text-sm font-bold text-black transition-transform active:scale-95"
            >
              Try Again
            </button>
          </div>
        )}
      </Reveal>

      {/* Footer Disclaimer */}
      <footer className="mt-8 max-w-xs text-center">
        <p className="text-[10px] leading-relaxed font-medium uppercase tracking-wider text-white/50">
          VixMusic never sees or stores your password.
        </p>
      </footer>
    </div>
  );
}
