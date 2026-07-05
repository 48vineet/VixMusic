"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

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

  // Auto-start on mount
  useEffect(() => {
    startFlow();
    return () => { if (pollTimer.current) clearTimeout(pollTimer.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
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
    await navigator.clipboard.writeText(code).catch(() => {});
  }

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-8 py-16">
      <div className="text-center">
        <h1 className="text-3xl font-semibold text-white">Sign in with YouTube</h1>
        <p className="mt-2 text-sm text-white/50">
          Connect your Google account to access liked songs, playlists, and personal recommendations.
        </p>
      </div>

      <div className="w-full rounded-[2rem] border border-white/10 bg-white/5 p-8">
        {phase.type === "idle" || phase.type === "loading" ? (
          <div className="flex flex-col items-center gap-4 py-8">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white" />
            <p className="text-sm text-white/50">Starting login…</p>
          </div>
        ) : phase.type === "waiting" ? (
          <div className="flex flex-col items-center gap-6">
            {/* Step indicator */}
            <div className="flex w-full gap-3">
              {["1. Go to the link", "2. Enter the code", "3. Approve"].map((step, i) => (
                <div key={i} className="flex-1 rounded-xl bg-white/5 p-3 text-center">
                  <p className="text-xs text-white/40">{step}</p>
                </div>
              ))}
            </div>

            {/* Verification URL */}
            <a
              href={phase.verificationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-[var(--color-accent)] underline underline-offset-4"
            >
              {phase.verificationUrl}
            </a>

            {/* User code */}
            <div className="flex flex-col items-center gap-2">
              <p className="text-xs text-white/40">Enter this code</p>
              <button
                onClick={() => copyCode(phase.userCode)}
                className="rounded-2xl border border-white/20 bg-white/10 px-8 py-4 font-mono text-3xl font-bold tracking-[0.3em] text-white hover:bg-white/15"
                title="Click to copy"
              >
                {phase.userCode}
              </button>
              <p className="text-xs text-white/30">Click to copy</p>
            </div>

            {/* Waiting indicator */}
            <div className="flex items-center gap-2 text-sm text-white/40">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-white/60" />
              Waiting for approval…
            </div>
          </div>
        ) : phase.type === "success" ? (
          <div className="flex flex-col items-center gap-4 py-8">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-500/20">
              <svg className="h-8 w-8 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            {phase.picture && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={phase.picture} alt={phase.name} className="h-14 w-14 rounded-full" />
            )}
            <p className="font-semibold text-white">Signed in as {phase.name}</p>
            <p className="text-sm text-white/40">Redirecting…</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 py-8">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-500/20">
              <svg className="h-7 w-7 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <p className="text-sm text-white/60">{phase.message}</p>
            <button
              onClick={startFlow}
              className="rounded-full bg-[var(--color-accent)] px-6 py-2.5 text-sm font-medium text-white"
            >
              Try again
            </button>
          </div>
        )}
      </div>

      <p className="text-center text-xs text-white/30">
        Your credentials are stored encrypted in a secure cookie. ArchiveTune never stores your password.
      </p>
    </div>
  );
}
