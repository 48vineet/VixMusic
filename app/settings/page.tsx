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
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <section className="rounded-[2rem] bg-[var(--color-surface)] p-6">
        <p className="text-sm text-white/50">Audio</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">Settings</h1>
      </section>

      {/* EQ Section */}
      <section className="rounded-2xl border border-white/10 bg-white/5 p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Equalizer</h2>
          <button
            onClick={() => updateConfig({ eqEnabled: !config.eqEnabled })}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              config.eqEnabled
                ? "bg-[var(--color-accent)] text-white"
                : "bg-white/10 text-white/60"
            }`}
          >
            {config.eqEnabled ? "On" : "Off"}
          </button>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap gap-2">
          {EQ_PRESETS.map((preset) => (
            <button
              key={preset.name}
              onClick={() => applyPreset(preset.bands)}
              className="rounded-full border border-white/10 px-3 py-1 text-xs text-white/60 hover:border-[var(--color-accent)] hover:text-white"
            >
              {preset.name}
            </button>
          ))}
          <button
            onClick={resetEQ}
            className="rounded-full border border-white/10 px-3 py-1 text-xs text-red-400/60 hover:text-red-400"
          >
            Reset
          </button>
        </div>

        {/* EQ Sliders */}
        <div className="flex items-end justify-between gap-1">
          {config.eqBands.map((band, i) => (
            <div key={band.frequency} className="flex flex-col items-center gap-1">
              <span className="text-xs text-white/40">{band.gain > 0 ? "+" : ""}{band.gain}</span>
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
                className="h-24 w-4 accent-[var(--color-accent)]"
                style={{ writingMode: "vertical-lr", direction: "rtl" }}
              />
              <span className="text-[10px] text-white/40">{band.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Loudness Normalization */}
      <section className="rounded-2xl border border-white/10 bg-white/5 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Loudness Normalization</h2>
            <p className="text-sm text-white/50">Keeps volume consistent between tracks</p>
          </div>
          <button
            onClick={() => updateConfig({ normalizationEnabled: !config.normalizationEnabled })}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              config.normalizationEnabled
                ? "bg-[var(--color-accent)] text-white"
                : "bg-white/10 text-white/60"
            }`}
          >
            {config.normalizationEnabled ? "On" : "Off"}
          </button>
        </div>
      </section>

      {/* Crossfade */}
      <section className="rounded-2xl border border-white/10 bg-white/5 p-6 space-y-4">
        <h2 className="text-lg font-semibold text-white">Crossfade</h2>
        <div className="flex items-center gap-4">
          <input
            type="range"
            min={0}
            max={12}
            step={1}
            value={config.crossfadeSeconds}
            onChange={(e) => updateConfig({ crossfadeSeconds: Number(e.target.value) })}
            className="flex-1 accent-[var(--color-accent)]"
          />
          <span className="w-16 text-right text-sm text-white/60">
            {config.crossfadeSeconds === 0 ? "Off" : `${config.crossfadeSeconds}s`}
          </span>
        </div>
      </section>

      {/* Last.fm */}
      <section className="rounded-2xl border border-white/10 bg-white/5 p-6 space-y-4">
        <h2 className="text-lg font-semibold text-white">Last.fm Scrobbling</h2>
        <p className="text-sm text-white/50">
          Connect your Last.fm account to track your listening history. Enter your API credentials below.
        </p>
        <LastFmSettings />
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
    setApiKey("");
    setApiSecret("");
    setSessionKey("");
    setUsername("");
  };

  return (
    <div className="space-y-3">
      <input
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        placeholder="Last.fm username"
        className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-2 text-sm text-white outline-none placeholder:text-white/30"
      />
      <input
        value={apiKey}
        onChange={(e) => setApiKey(e.target.value)}
        placeholder="API Key"
        className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-2 text-sm text-white outline-none placeholder:text-white/30"
      />
      <input
        value={apiSecret}
        onChange={(e) => setApiSecret(e.target.value)}
        placeholder="API Secret"
        type="password"
        className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-2 text-sm text-white outline-none placeholder:text-white/30"
      />
      <input
        value={sessionKey}
        onChange={(e) => setSessionKey(e.target.value)}
        placeholder="Session Key"
        type="password"
        className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-2 text-sm text-white outline-none placeholder:text-white/30"
      />
      <div className="flex gap-3">
        <button
          onClick={handleSave}
          className="rounded-full bg-[var(--color-accent)] px-5 py-2 text-sm font-medium text-white"
        >
          {saved ? "Saved ✓" : "Save"}
        </button>
        <button
          onClick={handleClear}
          className="rounded-full border border-white/20 px-5 py-2 text-sm text-white/60 hover:text-white"
        >
          Clear
        </button>
      </div>
    </div>
  );
}
