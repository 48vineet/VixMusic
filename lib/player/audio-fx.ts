"use client";

/**
 * Web Audio API enhancements: EQ, loudness normalization.
 * 
 * This module creates an AudioContext with a chain:
 * [source] → [preamp] → [EQ bands] → [compressor (normalization)] → [destination]
 */

export interface EQBand {
  frequency: number;
  gain: number; // -12 to +12 dB
  label: string;
}

export const DEFAULT_EQ_BANDS: EQBand[] = [
  { frequency: 32, gain: 0, label: "32Hz" },
  { frequency: 64, gain: 0, label: "64Hz" },
  { frequency: 125, gain: 0, label: "125Hz" },
  { frequency: 250, gain: 0, label: "250Hz" },
  { frequency: 500, gain: 0, label: "500Hz" },
  { frequency: 1000, gain: 0, label: "1kHz" },
  { frequency: 2000, gain: 0, label: "2kHz" },
  { frequency: 4000, gain: 0, label: "4kHz" },
  { frequency: 8000, gain: 0, label: "8kHz" },
  { frequency: 16000, gain: 0, label: "16kHz" },
];

export interface EQPreset {
  name: string;
  bands: number[]; // gains for each band
}

export const EQ_PRESETS: EQPreset[] = [
  { name: "Flat", bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { name: "Bass Boost", bands: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0] },
  { name: "Treble Boost", bands: [0, 0, 0, 0, 0, 0, 2, 4, 5, 6] },
  { name: "Vocal", bands: [-2, -1, 0, 2, 4, 4, 3, 1, 0, -1] },
  { name: "Rock", bands: [4, 3, 1, 0, -1, -1, 0, 2, 3, 4] },
  { name: "Electronic", bands: [4, 3, 1, 0, -2, -1, 0, 2, 4, 5] },
  { name: "Jazz", bands: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3] },
  { name: "Classical", bands: [3, 2, 0, 0, -1, -1, 0, 1, 3, 4] },
];

export interface AudioEnhancementsConfig {
  eqEnabled: boolean;
  eqBands: EQBand[];
  normalizationEnabled: boolean;
  crossfadeSeconds: number; // 0 = off
}

const STORAGE_KEY = "at_audio_fx";

export function getAudioConfig(): AudioEnhancementsConfig {
  if (typeof window === "undefined") {
    return {
      eqEnabled: false,
      eqBands: DEFAULT_EQ_BANDS,
      normalizationEnabled: false,
      crossfadeSeconds: 0,
    };
  }
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return JSON.parse(stored);
  } catch { /* use defaults */ }
  return {
    eqEnabled: false,
    eqBands: DEFAULT_EQ_BANDS,
    normalizationEnabled: false,
    crossfadeSeconds: 0,
  };
}

export function saveAudioConfig(config: AudioEnhancementsConfig) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

/**
 * AudioFX class wraps Web Audio API for EQ + normalization.
 * Connect an HTMLAudioElement to get the full processing chain.
 */
export class AudioFX {
  private ctx: AudioContext | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private preamp: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private connected = false;

  connect(audio: HTMLAudioElement) {
    if (this.connected) return;

    this.ctx = new AudioContext();
    this.source = this.ctx.createMediaElementSource(audio);
    this.preamp = this.ctx.createGain();
    this.compressor = this.ctx.createDynamicsCompressor();

    // Create EQ filters
    const config = getAudioConfig();
    this.filters = config.eqBands.map((band) => {
      const filter = this.ctx!.createBiquadFilter();
      filter.type = "peaking";
      filter.frequency.value = band.frequency;
      filter.Q.value = 1.4;
      filter.gain.value = config.eqEnabled ? band.gain : 0;
      return filter;
    });

    // Chain: source → preamp → filters → compressor → destination
    this.source.connect(this.preamp);
    let lastNode: AudioNode = this.preamp;
    for (const filter of this.filters) {
      lastNode.connect(filter);
      lastNode = filter;
    }
    lastNode.connect(this.compressor);
    this.compressor.connect(this.ctx.destination);

    // Configure compressor for loudness normalization
    if (config.normalizationEnabled) {
      this.compressor.threshold.value = -24;
      this.compressor.knee.value = 30;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.25;
    }

    this.connected = true;
  }

  updateEQ(bands: EQBand[], enabled: boolean) {
    this.filters.forEach((filter, i) => {
      if (bands[i]) {
        filter.gain.value = enabled ? bands[i].gain : 0;
      }
    });
  }

  setNormalization(enabled: boolean) {
    if (!this.compressor) return;
    if (enabled) {
      this.compressor.threshold.value = -24;
      this.compressor.ratio.value = 4;
    } else {
      this.compressor.threshold.value = 0;
      this.compressor.ratio.value = 1;
    }
  }

  setPreampGain(db: number) {
    if (!this.preamp) return;
    this.preamp.gain.value = Math.pow(10, db / 20);
  }

  disconnect() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.source = null;
      this.filters = [];
      this.preamp = null;
      this.compressor = null;
      this.connected = false;
    }
  }
}
