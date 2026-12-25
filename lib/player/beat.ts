/**
 * Knows how the playing song sounds, so visuals can follow its bass, voice and treble.
 *
 * The audio plays in YouTube's cross-origin iframe, which the page cannot hear. Instead this measures
 * Apple's public 30-second sample of the same song and repeats it, in whole bars, on the player's clock.
 * The tempo and sound are the song's own, but the sample is only one part of the song and nothing says
 * where its bars start, so they are assumed to count from 0:00. It is a close match, not a live reading.
 */
import { cleanArtistForLyrics, cleanLyricsTitle, readPlayerClock } from "@/lib/player/audio";
import { parseDuration } from "@/lib/player/duration";
import { usePlayerStore } from "@/lib/player/store";
import type { Song } from "@/lib/models/types";

/** Bands measured in each of the three ranges: bass, middle (voice, melody) and treble. */
export const BANDS_PER_RANGE = 8;
const EDGES = [32, 220, 2400, 14000];
const BAND_COUNT = BANDS_PER_RANGE * 3;

export interface Beat {
  /** Bass bands, then middle, then treble, each from low to high notes. 0 is a band's quiet, 1 its recent peak. */
  bands: Float32Array;
  /** Jumps up on a drum hit, then falls back to 0. */
  kick: number;
}

const RATE = 32000;
const FFT_SIZE = 2048;
const FRAMES_PER_SECOND = 50;
const HOP = RATE / FRAMES_PER_SECOND;
/** Samples fade in and out, so their ends are not used. */
const FADE_SECONDS = 1.5;
const MIN_KICK_GAP = 0.17;
/** Sound this far below the loudest band counts as silence, in dB. */
const RANGE_DB = 55;
const MAX_KEPT = 30;

interface Pattern {
  /** BAND_COUNT values and the kick, for each frame. */
  frames: Float32Array;
  /** The repeated part, in seconds. */
  start: number;
  length: number;
}

const STRIDE = BAND_COUNT + 1;
/** By videoId. Null while loading and for songs without a sample. */
const patterns = new Map<string, Pattern | null>();
const beat: Beat = { bands: new Float32Array(BAND_COUNT), kick: 0 };
let clock = 0;

/** In-place FFT; both arrays hold a power of two values. */
function transform(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    for (let k = 0; k < half; k++) {
      const c = Math.cos((-2 * Math.PI * k) / size);
      const s = Math.sin((-2 * Math.PI * k) / size);
      for (let a = k; a < n; a += size) {
        const b = a + half;
        const x = re[b] * c - im[b] * s;
        const y = re[b] * s + im[b] * c;
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
    }
  }
}

/** Loudness of every band in every frame, in dB. Pauses now and then so the page stays smooth. */
async function measure(sound: Float32Array) {
  const count = Math.floor(sound.length / HOP);
  const levels = new Float32Array(count * BAND_COUNT);
  const re = new Float32Array(FFT_SIZE);
  const im = new Float32Array(FFT_SIZE);
  const power = new Float32Array(FFT_SIZE / 2);
  const hertz = RATE / FFT_SIZE;
  let rested = performance.now();

  for (let frame = 0; frame < count; frame++) {
    if (performance.now() - rested > 6) {
      await new Promise((resolve) => setTimeout(resolve));
      rested = performance.now();
    }
    const from = frame * HOP - FFT_SIZE / 2;
    for (let i = 0; i < FFT_SIZE; i++) {
      re[i] = (sound[from + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FFT_SIZE));
    }
    im.fill(0);
    transform(re, im);
    for (let i = 0; i < power.length; i++) power[i] = (re[i] ** 2 + im[i] ** 2) / FFT_SIZE ** 2;

    for (let band = 0; band < BAND_COUNT; band++) {
      const range = Math.floor(band / BANDS_PER_RANGE);
      const step = band % BANDS_PER_RANGE;
      const ratio = EDGES[range + 1] / EDGES[range];
      const low = EDGES[range] * ratio ** (step / BANDS_PER_RANGE);
      const high = EDGES[range] * ratio ** ((step + 1) / BANDS_PER_RANGE);
      // Blends neighboring bins, so narrow bass bands differ
      const steps = Math.max(2, Math.ceil((high - low) / hertz));
      let sum = 0;
      for (let i = 0; i < steps; i++) {
        const at = (low + ((high - low) * (i + 0.5)) / steps) / hertz;
        const bin = Math.floor(at);
        sum += power[bin] + (power[bin + 1] - power[bin]) * (at - bin);
      }
      levels[frame * BAND_COUNT + band] = 10 * Math.log10(sum / steps + 1e-12);
    }
  }
  return levels;
}

/** Turns loudness into movement: each band from 0 to 1, plus the drum hits. */
function follow(levels: Float32Array) {
  const count = levels.length / BAND_COUNT;
  const frames = new Float32Array(count * STRIDE);
  const dt = 1 / FRAMES_PER_SECOND;
  const floors = new Float32Array(BAND_COUNT);
  const ceilings = new Float32Array(BAND_COUNT).fill(-120);
  const values = new Float32Array(BAND_COUNT);
  const bands = new Float32Array(BAND_COUNT);
  const mean = (from: number, to: number) => {
    let sum = 0;
    for (let band = from; band < to; band++) sum += values[band];
    return sum / (to - from);
  };
  let loudest = -120;
  let previousDrums = 0;
  let averageRise = 0;
  let kick = 0;
  let sinceKick = 1;

  // The first round only learns how loud the song is
  for (let step = 0; step < count * 2; step++) {
    const frame = step % count;
    let peak = -120;
    loudest -= dt * 1.5;
    for (let band = 0; band < BAND_COUNT; band++) {
      const level = levels[frame * BAND_COUNT + band];
      peak = Math.max(peak, level);
      // Each band is judged by its own quiet and loud moments, so soft cymbals show as clearly as a loud bass
      ceilings[band] = Math.max(level, ceilings[band] - dt * 4);
      floors[band] = Math.max(Math.min(level, floors[band] + dt * 5), ceilings[band] - 30);
      const span = Math.max(ceilings[band] - floors[band], 9);
      const audible = Math.min(1, Math.max(0, (level - (loudest - RANGE_DB)) / 12));
      values[band] = Math.min(1, Math.max(0, 1 - (ceilings[band] - level) / span)) ** 1.5 * audible;
    }
    loudest = Math.max(loudest, peak);

    // In most songs everything gets louder together. Lifting the range that leads right now, and holding
    // the others back, shows which part of the music is playing.
    const overall = mean(0, BAND_COUNT);
    for (let range = 0; range < 3; range++) {
      const first = range * BANDS_PER_RANGE;
      const lead = Math.min(1.6, Math.max(0.25, 1 + 2.4 * (mean(first, first + BANDS_PER_RANGE) - overall)));
      // Quick to rise; the bass falls slowly and the treble almost at once
      const fall = [8, 11, 17][range];
      for (let band = first; band < first + BANDS_PER_RANGE; band++) {
        const value = Math.min(1, values[band] * lead);
        bands[band] += (value - bands[band]) * (1 - Math.exp(-dt * (value > bands[band] ? 45 : fall)));
      }
    }

    // A hit is a sudden rise in the drum range, compared with how much it usually moves
    const drums = mean(1, 6);
    const rise = Math.max(0, drums - previousDrums);
    previousDrums = drums;
    sinceKick += dt;
    if (rise > 0.14 && rise > averageRise * 2.2 && drums > 0.4 && sinceKick > MIN_KICK_GAP) {
      kick = Math.max(kick, 0.5 + 0.5 * drums);
      sinceKick = 0;
    } else {
      kick *= Math.exp(-dt * 7);
    }
    averageRise += (rise - averageRise) * (1 - Math.exp(-dt * 2));

    frames.set(bands, frame * STRIDE);
    frames[frame * STRIDE + BAND_COUNT] = kick;
  }
  return frames;
}

/** Finds the tempo and a beat, and from them the longest part that repeats in whole bars. */
function findLoop(levels: Float32Array) {
  const count = levels.length / BAND_COUNT;
  const first = Math.round(FADE_SECONDS * FRAMES_PER_SECOND);
  const last = count - first;
  // How suddenly the sound gets louder: everything for the tempo, the bass for where the beat is
  const all = new Float32Array(count);
  const bass = new Float32Array(count);
  for (let frame = first; frame < last; frame++) {
    for (let band = 0; band < BAND_COUNT; band++) {
      const at = frame * BAND_COUNT + band;
      const rise = Math.min(20, Math.max(0, Math.max(levels[at], -70) - Math.max(levels[at - BAND_COUNT], -70)));
      all[frame] += rise;
      if (band < 6) bass[frame] += rise;
    }
  }
  const average = all.reduce((sum, value) => sum + value, 0) / Math.max(1, last - first);
  /** How well hits repeat at this many per second, and where in the cycle they fall. */
  const rhythm = (hits: Float32Array, perSecond: number, base = 0) => {
    let x = 0;
    let y = 0;
    const turn = (2 * Math.PI * perSecond) / FRAMES_PER_SECOND;
    for (let frame = first; frame < last; frame++) {
      x += (hits[frame] - base) * Math.cos(turn * frame);
      y += (hits[frame] - base) * Math.sin(turn * frame);
    }
    return { strength: Math.hypot(x, y), angle: Math.atan2(y, x) };
  };
  const score = (bpm: number) =>
    (rhythm(all, bpm / 60, average).strength + 0.6 * rhythm(all, bpm / 30, average).strength) *
    Math.exp(-0.5 * (Math.log2(bpm / 112) / 0.6) ** 2);

  let bpm = 112;
  let best = 0;
  const search = (from: number, to: number, step: number) => {
    for (let candidate = from; candidate <= to; candidate += step) {
      const found = score(candidate);
      if (found > best) {
        best = found;
        bpm = candidate;
      }
    }
  };
  search(65, 180, 0.5);
  search(bpm - 0.5, bpm + 0.5, 0.05);
  // Produced music mostly has a whole number of beats per minute, and a tiny error adds up over a song
  if (Math.abs(bpm - Math.round(bpm)) <= 0.3 && score(Math.round(bpm)) > best * 0.95) bpm = Math.round(bpm);

  const period = 60 / bpm;
  const offset = ((rhythm(bass, bpm / 60).angle / (2 * Math.PI)) * period + period) % period;
  const start = offset + Math.ceil((FADE_SECONDS - offset) / period) * period;
  const bars = Math.floor((last / FRAMES_PER_SECOND - start) / (period * 4));
  if (bars < 1) return null;
  // Four bars belong together in most songs
  return { start, length: (bars >= 4 ? bars - (bars % 4) : bars) * 4 * period };
}

/** Finds and measures the song's sample, once per session. Until then, and without one, `readBeat` gives null. */
export async function loadBeat(song: Song) {
  const { videoId } = song;
  if (patterns.has(videoId)) return;
  patterns.set(videoId, null);
  const [oldest] = patterns.keys();
  if (patterns.size > MAX_KEPT) patterns.delete(oldest);

  try {
    const query = new URLSearchParams({
      title: cleanLyricsTitle(song.title),
      artist: cleanArtistForLyrics(song.artists.map(({ name }) => name).join(", ")),
      duration: String(Math.round(parseDuration(song.duration) || 0)),
    });
    const found = await fetch(`/api/beat?${query}`);
    if (!found.ok) throw new Error("Song search failed");
    const { preview } = (await found.json()) as { preview: string | null };
    if (!preview) return;
    const sample = await fetch(preview);
    if (!sample.ok) throw new Error("No sample");
    // Only decodes; nothing is played
    const decoder = new OfflineAudioContext(1, 1, RATE);
    const audio = await decoder.decodeAudioData(await sample.arrayBuffer());
    const levels = await measure(audio.getChannelData(0));
    const loop = findLoop(levels);
    if (loop) patterns.set(videoId, { frames: follow(levels), ...loop });
  } catch {
    // Offline or refused: try again the next time it plays
    patterns.delete(videoId);
  }
}

/** The playing song's beat, or null when it is not known. Call once per frame with the seconds since the last call. */
export function readBeat(dt: number): Beat | null {
  const { currentTrack } = usePlayerStore.getState();
  const pattern = currentTrack && patterns.get(currentTrack.videoId);
  const player = readPlayerClock();
  if (!pattern || !player) return null;

  // The player reports its time in steps, so run a smooth clock and pull it gently toward the reports
  if (player.running) clock += dt;
  const behind = player.time - clock;
  clock = Math.abs(behind) > 0.35 ? player.time : clock + behind * (1 - Math.exp(-dt * 2));

  const { frames, start, length } = pattern;
  const at = (start + (Math.max(0, clock) % length)) * FRAMES_PER_SECOND;
  const frame = Math.min(Math.floor(at), frames.length / STRIDE - 2);
  const mix = Math.min(1, at - frame);
  const value = (i: number) => {
    const now = frames[frame * STRIDE + i];
    return now + (frames[(frame + 1) * STRIDE + i] - now) * mix;
  };
  for (let band = 0; band < BAND_COUNT; band++) beat.bands[band] = value(band);
  beat.kick = value(BAND_COUNT);
  return beat;
}
