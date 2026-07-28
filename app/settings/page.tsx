"use client";

import { useState } from "react";
import {
  DEFAULT_EQ_BANDS,
  EQ_PRESETS,
  getAudioConfig,
  saveAudioConfig,
  type AudioEnhancementsConfig,
  type EQBand,
} from "@/lib/player/audio-fx";

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-white/40">
      {children}
    </h2>
  );
}

export default function SettingsPage() {
  const [config, setConfig] = useState<AudioEnhancementsConfig>(getAudioConfig);

  const updateConfig = (updates: Partial<AudioEnhancementsConfig>) => {
    const newConfig = { ...config, ...updates };
    setConfig(newConfig);
    saveAudioConfig(newConfig);
  };

  const applyPreset = (bands: number[]) => {
    const newBands: EQBand[] = config.eqBands.map((band, i) => ({
      ...band,
      gain: bands[i] ?? 0,
    }));
    updateConfig({ eqBands: newBands });
  };

  const resetEQ = () => {
    updateConfig({ eqBands: DEFAULT_EQ_BANDS });
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-16 px-4 py-8">
      {/* Header — clean, minimal, typographic */}
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/40">Audio</p>
        <h1 className="text-4xl font-semibold tracking-tight text-white">Settings</h1>
      </header>

      {/* EQ Section */}
      <section className="space-y-8">
        <div className="flex items-center justify-between">
          <SectionLabel>Equalizer</SectionLabel>
          <button
            onClick={() => updateConfig({ eqEnabled: !config.eqEnabled })}
            className={`rounded-full px-5 py-1.5 text-xs font-bold uppercase tracking-wider transition-all ${config.eqEnabled
                ? "bg-[var(--color-accent)] text-white"
                : "bg-white/5 text-white/40 hover:text-white/60"
              }`}
          >
            {config.eqEnabled ? "Enabled" : "Disabled"}
          </button>
        </div>

        {/* Presets — Minimal pills */}
        <div className="flex flex-wrap gap-2">
          {EQ_PRESETS.map((preset) => (
            <button
              key={preset.name}
              onClick={() => applyPreset(preset.bands)}
              className="rounded-lg border border-white/5 bg-white/[0.02] px-3 py-1.5 text-[11px] font-medium text-white/50 transition-colors hover:bg-white/5 hover:text-white"
            >
              {preset.name}
            </button>
          ))}
          <button
            onClick={resetEQ}
            className="rounded-lg border border-white/5 bg-white/[0.02] px-3 py-1.5 text-[11px] font-medium text-red-400/40 transition-colors hover:bg-red-400/10 hover:text-red-400"
          >
            Reset
          </button>
        </div>

        {/* EQ Sliders — Professional Fader Look */}
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/[0.03] bg-white/[0.01] p-6">
          {config.eqBands.map((band, i) => (
            <div key={band.frequency} className="flex flex-1 flex-col items-center gap-3">
              <span className="text-[10px] font-bold tabular-nums text-white/20">
                {band.gain > 0 ? "+" : ""}{band.gain}
              </span>
              <div className="relative flex h-32 w-1.5 justify-center rounded-full bg-white/5">
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={band.gain}
                  onChange={(e) => {
                    const newBands = [...config.eqBands];
                    newBands[i] = { ...band, gain: Number(e.target.value) };
                    updateConfig({ eqBands: newBands });
                  }}
                  className="absolute h-32 w-8 cursor-pointer opacity-0"
                  style={{ writingMode: "bt-lr", appearance: "slider-vertical" } as unknown as React.CSSProperties}
                />
                {/* Visual Fader Handle */}
                <div
                  className="absolute w-3 rounded-full bg-[var(--color-accent)] shadow-lg shadow-[var(--color-accent)]/20"
                  style={{
                    height: '12px',
                    bottom: `${((band.gain + 12) / 24) * 100}%`,
                    transform: 'translateY(50%)'
                  }}
                />
              </div>
              <span className="text-[9px] font-bold uppercase tracking-tighter text-white/30">{band.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Playback Settings */}
      <section className="grid gap-12 sm:grid-cols-2">
        {/* Normalization */}
        <div className="space-y-4">
          <SectionLabel>Normalization</SectionLabel>
          <div className="flex items-start justify-between gap-4">
            <p className="text-sm leading-relaxed text-white/40">Keeps volume consistent between different tracks.</p>
            <button
              onClick={() => updateConfig({ normalizationEnabled: !config.normalizationEnabled })}
              className={`shrink-0 rounded-full px-4 py-1.5 text-[10px] font-bold uppercase tracking-widest transition-all ${config.normalizationEnabled
                  ? "bg-[var(--color-accent)] text-white"
                  : "bg-white/5 text-white/40"
                }`}
            >
              {config.normalizationEnabled ? "On" : "Off"}
            </button>
          </div>
        </div>

        {/* Crossfade */}
        <div className="space-y-4">
          <SectionLabel>Crossfade ({config.crossfadeSeconds}s)</SectionLabel>
          <div className="flex flex-col gap-4">
            <input
              type="range"
              min={0}
              max={12}
              step={1}
              value={config.crossfadeSeconds}
              onChange={(e) => updateConfig({ crossfadeSeconds: Number(e.target.value) })}
              className="h-1 w-full cursor-pointer accent-[var(--color-accent)]"
            />
            <p className="text-[10px] font-medium text-white/20 uppercase tracking-widest">
              Smooth transition between songs
            </p>
          </div>
        </div>
      </section>

      {/* Last.fm Scrobbling */}
      <section className="space-y-6">
        <SectionLabel>Last.fm Scrobbling</SectionLabel>
        <div className="rounded-2xl border border-white/[0.03] bg-white/[0.01] p-6">
          <LastFmSettings />
        </div>
      </section>
    </div>
  );
}

function LastFmSettings() {
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [sessionKey, setSessionKey] = useState("");
  const [username, setUsername] = useState("");
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    if (!apiKey || !sessionKey || !username) return;
    localStorage.setItem("at_lastfm", JSON.stringify({ apiKey, apiSecret, sessionKey, username }));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleClear = () => {
    localStorage.removeItem("at_lastfm");
    setApiKey(""); setApiSecret(""); setSessionKey(""); setUsername("");
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Username"
          className="rounded-xl border border-white/5 bg-white/5 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/20 focus:border-white/10"
        />
        <input
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="API Key"
          className="rounded-xl border border-white/5 bg-white/5 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/20 focus:border-white/10"
        />
        <input
          value={apiSecret}
          onChange={(e) => setApiSecret(e.target.value)}
          placeholder="API Secret"
          type="password"
          className="rounded-xl border border-white/5 bg-white/5 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/20 focus:border-white/10"
        />
        <input
          value={sessionKey}
          onChange={(e) => setSessionKey(e.target.value)}
          placeholder="Session Key"
          type="password"
          className="rounded-xl border border-white/5 bg-white/5 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/20 focus:border-white/10"
        />
      </div>
      <div className="flex gap-3 pt-2">
        <button
          onClick={handleSave}
          className="rounded-xl bg-white px-6 py-2 text-sm font-bold text-black transition-transform active:scale-95"
        >
          {saved ? "Saved ✓" : "Connect Account"}
        </button>
        <button
          onClick={handleClear}
          className="rounded-xl border border-white/10 px-6 py-2 text-sm font-medium text-white/40 transition-colors hover:bg-red-500/10 hover:text-red-400"
        >
          Disconnect
        </button>
      </div>
    </div>
  );
}
