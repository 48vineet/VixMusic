"use client";

// Liquid Drag from React Bits (https://reactbits.dev), ported to TypeScript and turned into a music canvas.
// The liquid edge and the dragging are theirs. Instead of opaque panels it draws, on a transparent canvas:
// a drifting wash of each cover's colors that fades out at every edge, the title, and glowing sound waves in
// the same colors. The waves are after a CodePen by Filip Zrnzevic (https://x.com/filipz), itself based on
// https://www.shadertoy.com/view/MtVBzG. The title is placed over the child marked `data-liquid-title` and the
// waves run along the one marked `data-liquid-wave`, so the layout is plain CSS. To show other items, remount
// it with a new `key`.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BANDS_PER_RANGE, readBeat } from "@/lib/player/beat";
import { cn } from "@/lib/utils";

const VERTEX = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 fragColor;
uniform sampler2D titleA, moodA, titleB, moodB;
uniform vec4 titleBox;
uniform vec3 linesA[3], linesB[3];
uniform vec3 phase;
uniform vec4 beat;
uniform float bands[24];
uniform float waveY, play;
uniform float aspect, progress, velocity, pointerY, time;

float bell(float x) { return exp(-x * x); }

vec4 layer(sampler2D tex, vec2 p, float split, vec4 base) {
  vec2 dx = dFdx(p), dy = dFdy(p);
  vec4 c = textureGrad(tex, p, dx, dy);
  vec4 r = textureGrad(tex, p - vec2(split, 0.0), dx, dy);
  vec4 b = textureGrad(tex, p + vec2(split, 0.0), dx, dy);
  return vec4(vec3(r.r, c.g, b.b) + base.rgb * (1.0 - vec3(r.a, c.a, b.a)), c.a + base.a * (1.0 - c.a));
}

// Zero at every edge of the canvas, so nothing ever ends in a line
float veil() {
  float side = smoothstep(0.0, 0.3, uv.x) * smoothstep(1.0, 0.78, uv.x);
  return smoothstep(0.0, 0.3, uv.y) * smoothstep(1.0, 0.5, uv.y) * mix(0.35, 1.0, side);
}

vec4 wash(sampler2D mood, vec2 p) {
  vec2 q = 0.5 + (p - 0.5) * 0.62;
  q += 0.13 * vec2(sin(time * 0.31 + p.y * 3.1), cos(time * 0.26 + p.x * 3.7));
  q += 0.06 * vec2(cos(time * 0.43 + p.y * 6.3), sin(time * 0.37 + p.x * 5.2));
  float light = 0.8 + 0.22 * beat.w + 0.2 * sin(p.x * 4.0 + p.y * 3.0 + time * 0.4);
  float a = 0.9 * veil();
  return vec4(textureLod(mood, q, 0.0).rgb * light * a, a);
}

vec4 slide(vec2 p, float offset, sampler2D title, sampler2D mood, float split, vec3 glow) {
  vec4 color = wash(mood, p);
  color.rgb += glow;
  vec2 t = p - vec2(titleBox.x - offset * 0.2422, titleBox.y + 0.06 * abs(offset));
  t.y += 0.07 * offset * t.x * aspect;
  return layer(title, t / titleBox.zw + 0.5, split / titleBox.z, color);
}

// Scales the height, thickness and lights of all three waves
const float WAVE_SIZE = 0.6;

// How loud the sound is at x for one line. Each line spreads its own eight bands along its length,
// low notes on the left and high notes on the right.
float levelAt(int line, float x) {
  float at = clamp((x - 0.12) / 0.82, 0.0, 1.0) * 7.0;
  int band = int(min(floor(at), 6.0));
  return mix(bands[line * 8 + band], bands[line * 8 + band + 1], smoothstep(0.0, 1.0, at - float(band)));
}

// Height of a line at x: 0 is the bass, 1 the voice and melody, 2 the treble
float lineAt(int line, float x) {
  // Counted in heights, so narrow screens show fewer waves instead of squeezed ones
  float u = x * aspect * 0.5;
  // Calmer behind the text on the left
  float room = mix(mix(0.3, 1.0, step(aspect, 1.0)), 1.0, smoothstep(0.1, 0.5, x));
  float level = levelAt(line, x);
  float drift = 0.012 * sin(6.25 * u + time * 0.5);
  float y;
  if (line == 0) {
    // Big heavy swells, shoved by every drum hit
    y = (0.008 + 0.13 * level + 0.05 * beat.w) * sin(9.0 * u - phase.x);
  } else if (line == 1) {
    y = (0.005 + 0.10 * level) * sin(27.0 * u + phase.y) * (0.7 + 0.3 * sin(7.0 * u - phase.y * 0.4));
  } else {
    // Fine and fast
    y = (0.002 + 0.06 * level) * sin(95.0 * u - phase.z) * (0.65 + 0.35 * sin(31.0 * u + phase.z * 0.3));
  }
  return waveY + (drift + y) * WAVE_SIZE * room;
}

float glowOf(float d) {
  float t = clamp(1.0 - 0.01 / max(d, 0.0001), 0.0, 1.0);
  return 1.0 - t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

vec3 waves(vec2 p, vec3 colors[3]) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float loud = i == 0 ? max(beat.x, beat.w) : i == 1 ? beat.y : beat.z;
    float size = (i == 0 ? 1.25 : i == 1 ? 0.8 : 0.45) * WAVE_SIZE;
    float here = levelAt(i, p.x);
    // Steep waves would look thin if only the height difference counted
    float slope = (lineAt(i, p.x + 0.001) - lineAt(i, p.x - 0.001)) / (0.002 * aspect);
    float away = abs(p.y - lineAt(i, p.x)) / sqrt(1.0 + slope * slope);
    float line = glowOf(away * 2.0 / (size * (0.6 + 0.9 * here + 0.4 * (i == 0 ? beat.w : 0.0))));
    // A light that rides the line and swells with its own range
    float x = (i == 0 ? 0.56 : i == 1 ? 0.73 : 0.88) + 0.02 * sin(time * 0.3 + float(i) * 2.1);
    float d = length((p - vec2(x, lineAt(i, x))) * vec2(aspect, 1.0));
    float ball = glowOf(d * 0.5 / ((0.45 + 1.6 * loud) * WAVE_SIZE));
    float light = line * (0.6 + 0.6 * here) + ball * 0.9;
    sum += colors[i] * colors[i] * light + colors[i] * 0.2 * pow(min(light, 1.0), 6.0);
  }
  float ends = smoothstep(0.0, 0.12, p.x) * smoothstep(1.0, 0.9, p.x);
  float behindText = mix(mix(0.2, 1.0, step(aspect, 1.0)), 1.0, smoothstep(0.2, 0.6, p.x));
  return (1.0 - exp(-1.35 * sum)) * ends * behindText * mix(0.65, 1.0, play);
}

void main() {
  float amount = smoothstep(0.0, 0.18, min(progress, 1.0 - progress));
  float speed = clamp(velocity, -3.0, 3.0);
  float y = uv.y - pointerY;
  float bow = bell(y * 3.45);
  float curl = cos(uv.y * 6.28 - 0.45) * 0.017;
  float edge = 1.125 - 1.25 * progress + amount * (curl + 0.035 * speed - 0.185 * tanh(speed * 0.62) * bow);
  float d = uv.x - edge;
  float w = 1.0 + 0.08 * sin(uv.y * 5.4 - progress * 4.0) - 0.16 * bow;
  float x = d / w;
  float lens = bell(x * (14.0 + 2.0 * bow));
  float band = bell(x * 6.2);
  vec2 p = uv;
  p.x += (x * 1.22 * lens - 0.004 * sin(x * 48.0) * band + 0.012 * speed * band) * amount;
  p.y += (y * 0.023 * lens + 0.013 * sin(uv.y * 7.5 + x * 21.0) * band) * amount;
  float split = (0.006 * lens + 0.0018 * band) * amount;
  float mixEdge = smoothstep(-0.014, 0.014, d);
  vec4 color = vec4(0.0);
  // The waves run on through the liquid edge and only change color there
  if (mixEdge < 1.0) color += (1.0 - mixEdge) * slide(p, progress, titleA, moodA, split, waves(p, linesA));
  if (mixEdge > 0.0) color += mixEdge * slide(p, progress - 1.0, titleB, moodB, split, waves(p, linesB));
  float ridge = x + 0.023 * cos(uv.y * 6.28) + 0.008 + 0.008 * sin(uv.y * 14.0);
  float glint = smoothstep(-1.25, 1.25, speed);
  float gleam = 0.19 * bell(ridge * 63.0) + 0.095 * bell(ridge * 34.0);
  gleam += mix(0.23, 0.035, glint) * bell((ridge + 0.083) * 90.0);
  gleam += mix(0.052, 0.223, glint) * bell((ridge - 0.134) * 92.0);
  gleam += 0.075 * bell((ridge - 0.207) * 52.0) + 0.061 * bell((ridge + 0.174) * 44.0);
  color.rgb += amount * veil() * gleam * (1.0 - color.rgb * 0.62);
  // A little noise hides banding in the soft gradients
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  color.rgb = max(color.rgb + grain * color.a / 160.0, 0.0);
  fragColor = vec4(color.rgb, max(color.a, max(color.r, max(color.g, color.b))));
}`;

export interface LiquidDragItem {
  title: string;
  /** Must allow cross-origin use. */
  image: string;
  /** Tried when `image` fails. */
  fallbackImage?: string;
}

interface Slide {
  title: WebGLTexture;
  mood: WebGLTexture;
  /** Colors of the three waves, nine numbers in all. */
  lines: number[];
  image: HTMLImageElement;
  ready: boolean;
}

/** What moves the waves in one frame. */
interface Motion {
  time: number;
  /** 0 at rest, 1 while music plays. */
  play: number;
  /** Loudness of the 24 bands, see `Beat`. */
  bands: Float32Array;
  kick: number;
  /** Colors of the playing song, which take over from the slide's by `own`, 0 to 1. */
  colors: number[];
  own: number;
  /** Grows with the music instead of being multiplied by it, so the waves never jump. */
  phase: [number, number, number];
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where things go, in CSS pixels from the canvas corner. */
interface Layout {
  title: Box;
  /** Height the waves run along. */
  waveY: number;
  fontSize: number;
  lineHeight: number;
  centered: boolean;
}

const DURATION_MS = 850;
const MAX_DPR = 2;
/** At rest the colors only drift, so half the frames are enough. */
const REST_FRAME_MS = 30;
/** Room around the title, so letters don't touch the texture's edge. */
const TITLE_PAD = 24;
const MOOD_SIZE = 6;
const DEFAULT_LINES = [0.77, 0.71, 0.99, 0.55, 0.36, 0.96, 0.98, 0.6, 0.85];

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** The largest centered square of an image, without the black bars of YouTube's 4:3 stills. */
function squareCrop(image: HTMLImageElement) {
  const { naturalWidth: width, naturalHeight: height } = image;
  const barred = Math.abs(width / height - 4 / 3) < 0.02 && image.src.includes("ytimg.com");
  const side = Math.min(width, barred ? height * 0.75 : height);
  return [(width - side) / 2, (height - side) / 2, side, side] as const;
}

/** The cover reduced to a few color patches, richer but dark enough for white text. */
function moodOf(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = MOOD_SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, ...squareCrop(image), 0, 0, MOOD_SIZE, MOOD_SIZE);
  const pixels = context.getImageData(0, 0, MOOD_SIZE, MOOD_SIZE);
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    const luminance = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    const scale = Math.min(1.5, 88 / Math.max(luminance, 1));
    for (let k = 0; k < 3; k++) {
      data[i + k] = clamp((luminance + (data[i + k] - luminance) * 1.45) * scale, 0, 200);
    }
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}

/** The cover's three strongest colors for the waves: bass, voice, treble. */
function linesOf(image: HTMLImageElement) {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return DEFAULT_LINES;
  context.drawImage(image, ...squareCrop(image), 0, 0, size, size);
  const { data } = context.getImageData(0, 0, size, size);

  // Sort the colorful pixels by hue, then take the hues that cover the most
  const HUES = 18;
  const groups = Array.from({ length: HUES }, () => ({ weight: 0, sum: [0, 0, 0] }));
  for (let i = 0; i < data.length; i += 4) {
    const [red, green, blue] = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
    const top = Math.max(red, green, blue);
    const spread = top - Math.min(red, green, blue);
    if (spread < 0.05 || top < 0.15) continue;
    const sector = top === red ? ((green - blue) / spread + 6) % 6 : top === green ? (blue - red) / spread + 2 : (red - green) / spread + 4;
    const group = groups[Math.floor((sector / 6) * HUES) % HUES];
    const weight = spread * top;
    group.weight += weight;
    [red, green, blue].forEach((value, k) => {
      group.sum[k] += value * weight;
    });
  }
  const total = groups.reduce((sum, { weight }) => sum + weight, 0);
  // Black and white covers get silver waves
  if (total < size * size * 0.004) return [0.92, 0.94, 1, 0.68, 0.71, 0.8, 1, 1, 1];

  const picked: { hue: number; color: number[] }[] = [];
  const ranked = groups.map((group, hue) => ({ ...group, hue })).sort((a, b) => b.weight - a.weight);
  for (const { hue, weight, sum } of ranked) {
    if (picked.length === 3 || weight < total * 0.03) break;
    const apart = (other: number) => Math.min(Math.abs(hue - other), HUES - Math.abs(hue - other));
    if (picked.some((other) => apart(other.hue) < 2)) continue;
    // The same hue at full brightness, and rich enough not to glow white
    const top = Math.max(...sum);
    const pale = 1 - Math.min(...sum) / top;
    const richer = Math.min(5, Math.max(1, 0.72 / Math.max(pale, 0.01)));
    picked.push({ hue, color: sum.map((value) => Math.max(0, 1 - (1 - value / top) * richer)) });
  }
  // Covers with one or two colors reuse them, lighter
  const lighter = (color: number[], amount: number) => color.map((value) => value + (1 - value) * amount);
  const first = picked[0].color;
  const second = picked[1]?.color ?? lighter(first, 0.25);
  const third = picked[2]?.color ?? lighter(first, 0.45);
  return [...first, ...second, ...third];
}

/** Breaks text into lines no wider than `width`. */
function wrap(context: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length && context.measureText(joined).width <= width) lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  return lines;
}

function makeProgram(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  return program;
}

function createRenderer(canvas: HTMLCanvasElement, items: LiquidDragItem[], font: string, refresh: () => void) {
  const context = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
  if (!context) return null;
  const gl = context;
  const program = makeProgram(gl);
  const buffer = document.createElement("canvas");
  const bufferContext = buffer.getContext("2d");
  if (!program || !bufferContext) return null;
  const ctx = bufferContext;

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const uniforms = {
    aspect: uniform("aspect"),
    progress: uniform("progress"),
    velocity: uniform("velocity"),
    pointerY: uniform("pointerY"),
    time: uniform("time"),
    titleBox: uniform("titleBox"),
    linesA: uniform("linesA"),
    linesB: uniform("linesB"),
    phase: uniform("phase"),
    beat: uniform("beat"),
    bands: uniform("bands"),
    waveY: uniform("waveY"),
    play: uniform("play"),
  };
  ["titleA", "moodA", "titleB", "moodB"].forEach((name, i) => gl.uniform1i(uniform(name), i));
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  const cache = new Map<number, Slide>();
  let layout: Layout | null = null;

  function upload(texture: WebGLTexture) {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  /** At most two lines, as large as fits, sitting on the bottom of the title box. */
  function paintTitle(index: number, slide: Slide) {
    if (!layout) return;
    const { title: box, lineHeight, centered } = layout;
    buffer.width = Math.max(1, Math.round((box.width + TITLE_PAD * 2) * MAX_DPR));
    buffer.height = Math.max(1, Math.round((box.height + TITLE_PAD * 2) * MAX_DPR));
    ctx.scale(MAX_DPR, MAX_DPR);
    let { fontSize } = layout;
    let lines: string[];
    for (;;) {
      ctx.font = `700 ${fontSize}px ${font}`;
      ctx.letterSpacing = `${-0.035 * fontSize}px`;
      lines = wrap(ctx, items[index].title, box.width);
      const fits = lines.length <= 2 && lines.every((line) => ctx.measureText(line).width <= box.width);
      if (fits || fontSize <= 16) break;
      fontSize *= 0.94;
    }
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = centered ? "center" : "left";
    const x = TITLE_PAD + (centered ? box.width / 2 : 0);
    const step = fontSize * lineHeight;
    lines.forEach((line, i) => {
      ctx.fillText(line, x, TITLE_PAD + box.height - fontSize * 0.24 - (lines.length - 1 - i) * step);
    });
    upload(slide.title);
  }

  function paintMood(slide: Slide, image: HTMLImageElement | null) {
    const mood = image && moodOf(image);
    buffer.width = buffer.height = 96;
    ctx.fillStyle = "#2b2540";
    ctx.fillRect(0, 0, 96, 96);
    if (image) slide.lines = linesOf(image);
    if (mood) {
      ctx.imageSmoothingQuality = "high";
      // Overscan: the outer half-pixel of an enlarged image is flat
      ctx.drawImage(mood, -8, -8, 112, 112);
    }
    upload(slide.mood);
  }

  function load(index: number) {
    const cached = cache.get(index);
    if (cached) return cached;
    const { image: src, fallbackImage } = items[index];
    const image = new Image();
    const slide: Slide = {
      title: gl.createTexture(),
      mood: gl.createTexture(),
      lines: DEFAULT_LINES,
      image,
      ready: false,
    };
    cache.set(index, slide);
    paintTitle(index, slide);
    const finish = (loaded: HTMLImageElement | null) => {
      paintMood(slide, loaded);
      slide.ready = true;
      refresh();
    };
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => finish(image);
    image.onerror = () => {
      if (fallbackImage && image.src !== fallbackImage) image.src = fallbackImage;
      else finish(null);
    };
    image.src = src;
    return slide;
  }

  function remove(slide: Slide, index: number) {
    slide.image.onload = slide.image.onerror = null;
    gl.deleteTexture(slide.title);
    gl.deleteTexture(slide.mood);
    cache.delete(index);
  }

  function bind(slide: Slide, unit: number) {
    [slide.title, slide.mood].forEach((texture, i) => {
      gl.activeTexture(gl.TEXTURE0 + unit + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
  }

  return {
    setLayout(next: Layout) {
      layout = next;
      cache.forEach((slide, index) => paintTitle(index, slide));
    },
    /** False while a needed cover is still loading. */
    draw(position: number, speed: number, pointerY: number, motion: Motion, width: number, height: number, at: (n: number) => number) {
      if (!layout) return false;
      const base = Math.floor(position);
      const progress = position - base;
      const current = at(base);
      const next = at(base + 1);
      const previous = at(base - 1);
      const a = load(current);
      const b = progress ? load(next) : a;
      if (!progress) {
        if (a.ready) {
          load(next);
          load(previous);
        }
        cache.forEach((slide, index) => {
          if (index !== current && index !== next && index !== previous) remove(slide, index);
        });
      }
      if (!a.ready || !b.ready) return false;
      bind(a, 0);
      bind(b, 2);
      const { title, waveY } = layout;
      gl.uniform4f(
        uniforms.titleBox,
        (title.x + title.width / 2) / width,
        (title.y + title.height / 2) / height,
        (title.width + TITLE_PAD * 2) / width,
        (title.height + TITLE_PAD * 2) / height,
      );
      const { bands, kick, phase, colors, own } = motion;
      const blend = (lines: number[]) => lines.map((value, i) => value + (colors[i] - value) * own);
      const average = (range: number) => {
        let sum = 0;
        for (let i = 0; i < BANDS_PER_RANGE; i++) sum += bands[range * BANDS_PER_RANGE + i];
        return sum / BANDS_PER_RANGE;
      };
      gl.uniform3fv(uniforms.linesA, blend(a.lines));
      gl.uniform3fv(uniforms.linesB, blend(b.lines));
      gl.uniform3f(uniforms.phase, ...phase);
      gl.uniform1fv(uniforms.bands, bands);
      gl.uniform4f(uniforms.beat, average(0), average(1), average(2), kick);
      gl.uniform1f(uniforms.waveY, waveY / height);
      gl.uniform1f(uniforms.play, motion.play);
      gl.uniform1f(uniforms.aspect, width / height);
      gl.uniform1f(uniforms.progress, progress);
      gl.uniform1f(uniforms.velocity, speed);
      gl.uniform1f(uniforms.pointerY, pointerY);
      gl.uniform1f(uniforms.time, motion.time);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },
    dispose() {
      cache.forEach(remove);
      gl.deleteProgram(program);
    },
  };
}

interface LiquidDragProps {
  items: LiquidDragItem[];
  ariaLabel: string;
  /** Whether music plays. The waves then follow its beat, if `startBeatSync` was allowed, or stay calm. */
  playing?: boolean;
  /** Cover of the playing song, which gives the waves their colors. */
  playingImage?: string;
  playingFallbackImage?: string;
  onIndexChange?: (index: number) => void;
  /**
   * Everything laid out over the canvas. Needs a `data-liquid-title`, which should hide with
   * `group-data-[painted=true]/liquid:opacity-0`, and a `data-liquid-wave` where the waves run. Buttons with `data-liquid-step="1"` or
   * `"-1"` change slides.
   */
  children: ReactNode;
  className?: string;
  /** Lets the canvas reach past the content, for example `-bottom-24`. */
  canvasClassName?: string;
}

/** Slides that melt into each other. Drag, swipe or use the arrow keys. */
export function LiquidDrag({ items, ariaLabel, playing = false, playingImage, playingFallbackImage, onIndexChange, children, className, canvasClassName }: LiquidDragProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const goRef = useRef<((step: number) => void) | null>(null);
  const itemsRef = useRef(items);
  const latestRef = useRef({ playing, onIndexChange });
  const playingColorsRef = useRef<number[] | null>(null);
  const [index, setIndex] = useState(0);
  const [painted, setPainted] = useState(false);
  const count = items.length;

  useEffect(() => {
    latestRef.current = { playing, onIndexChange };
  });

  useEffect(() => {
    if (!playingImage) {
      playingColorsRef.current = null;
      return;
    }
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      playingColorsRef.current = linesOf(image);
    };
    image.onerror = () => {
      if (playingFallbackImage && image.src !== playingFallbackImage) image.src = playingFallbackImage;
    };
    image.src = playingImage;
    return () => {
      image.onload = image.onerror = null;
    };
  }, [playingImage, playingFallbackImage]);

  useEffect(() => {
    const host = rootRef.current;
    const canvas = canvasRef.current;
    const titleElement = host?.querySelector<HTMLElement>("[data-liquid-title]");
    const waveElement = host?.querySelector<HTMLElement>("[data-liquid-wave]");
    if (!host || !canvas || !titleElement || !waveElement || !count) return;

    const fontFamily = getComputedStyle(host).fontFamily;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const at = (n: number) => ((n % count) + count) % count;
    let frame = 0;
    let last = 0;
    let selected = 0;
    let position = 0;
    let target = 0;
    let velocity = 0;
    let pointerY = 0.5;
    const motion: Motion = { time: 0, play: 0, bands: new Float32Array(BANDS_PER_RANGE * 3), kick: 0, colors: DEFAULT_LINES, own: 0, phase: [0, 0, 0] };
    let visible = true;
    let measured = false;
    let drag: { id: number; x: number; origin: number; time: number; speed: number; bounds: DOMRect } | null = null;
    let tween: { from: number; to: number; start: number; length: number; momentum: number | null } | null = null;

    const refresh = () => {
      if (!frame && visible) frame = requestAnimationFrame(tick);
    };

    const measure = () => {
      const origin = canvas.getBoundingClientRect();
      const boxOf = (element: HTMLElement): Box => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return { x: left - origin.left, y: top - origin.top, width, height };
      };
      const style = getComputedStyle(titleElement);
      const fontSize = parseFloat(style.fontSize);
      renderer?.setLayout({
        title: boxOf(titleElement),
        waveY: boxOf(waveElement).y,
        fontSize,
        lineHeight: parseFloat(style.lineHeight) / fontSize || 1.05,
        centered: style.textAlign === "center",
      });
      measured = true;
    };

    let renderer = createRenderer(canvas, itemsRef.current, fontFamily, refresh);

    /** Follows the captured sound, or only drifts when there is none. */
    const move = (dt: number) => {
      const { bands, phase, time } = motion;
      const { playing: active } = latestRef.current;
      motion.time += dt;
      motion.play += ((active ? 1 : 0) - motion.play) * (1 - Math.exp(-dt * 3));

      const colors = playingColorsRef.current;
      if (colors) {
        // Eased, unless none show yet
        const ease = motion.own < 0.02 ? 1 : 1 - Math.exp(-dt * 3);
        motion.colors = motion.colors.map((value, i) => value + (colors[i] - value) * ease);
      }
      motion.own += ((active && colors ? 1 : 0) - motion.own) * (1 - Math.exp(-dt * 3));

      const heard = readBeat(dt);
      for (let i = 0; i < bands.length; i++) {
        bands[i] = (heard ? heard.bands[i] : 0.12 + 0.05 * Math.sin(time * 0.6 + i * 0.7)) * motion.play;
      }
      motion.kick = (heard?.kick ?? 0) * motion.play;
      const loudnessOf = (range: number) =>
        bands.subarray(range * BANDS_PER_RANGE, (range + 1) * BANDS_PER_RANGE).reduce((sum, value) => sum + value, 0) / BANDS_PER_RANGE;
      const speed = 0.3 + 0.7 * motion.play;
      phase[0] += dt * speed * (0.8 + 3 * loudnessOf(0) + 3 * motion.kick);
      phase[1] += dt * speed * (1.2 + 6 * loudnessOf(1));
      phase[2] += dt * speed * (2 + 14 * loudnessOf(2));
    };

    function tick(now: number) {
      frame = 0;
      if (!drag && !tween && !latestRef.current.playing && now - last < REST_FRAME_MS) {
        refresh();
        return;
      }
      const dt = clamp((now - last) / 1000, 0.001, 0.05);
      last = now;
      const before = position;
      if (drag && renderer && !reducedMotion.matches) {
        const offset = position - target;
        const decay = Math.exp(-20 * dt);
        const travel = (velocity + 20 * offset) * dt;
        position = target + (offset + travel) * decay;
        velocity = (velocity - 20 * travel) * decay;
        if (Math.abs(target - position) < 0.0001 && Math.abs(velocity) < 0.001) {
          position = target;
          velocity = 0;
        }
      } else if (tween) {
        const t = !renderer || reducedMotion.matches || tween.length <= 0 ? 1 : clamp((now - tween.start) / tween.length, 0, 1);
        let ease = t * t * (3 - 2 * t);
        if (tween.momentum !== null) {
          const slope = 1 - tween.momentum;
          ease = (1 - (1 + 7 * t * slope) * Math.exp(-7 * t)) / (1 - (1 + 7 * slope) * Math.exp(-7));
        }
        position = tween.from + (tween.to - tween.from) * ease;
        velocity += ((position - before) / dt - velocity) * (1 - Math.exp(-dt / 0.035));
        if (t === 1) {
          selected = position = target = at(tween.to);
          tween = null;
          velocity = 0;
        }
      }

      const width = canvas!.clientWidth;
      const height = canvas!.clientHeight;
      if (width && height && renderer) {
        const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR, Math.sqrt(2400000 / (width * height)));
        const w = Math.round(width * dpr);
        const h = Math.round(height * dpr);
        if (canvas!.width !== w || canvas!.height !== h) {
          canvas!.width = w;
          canvas!.height = h;
        }
        if (!measured) measure();
        if (!reducedMotion.matches) move(dt);
        const ready = renderer.draw(position, velocity, pointerY, motion, width, height, at);
        if (!tween && !drag) setPainted(ready);
      }
      if (renderer && (tween || !reducedMotion.matches)) refresh();
    }

    const animate = (to: number, release: boolean) => {
      const lead = target - position;
      target = to;
      const next = at(target);
      const distance = Math.min(1, Math.abs(target - position));
      const length = DURATION_MS * (release ? 0.8 : Math.sqrt(distance));
      tween = {
        from: position,
        to: target,
        start: performance.now(),
        length: position === target ? 0 : length,
        momentum: release && distance > 0 ? clamp((1.38 * lead) / (target - position), 0, 1) : null,
      };
      if (next !== selected) {
        selected = next;
        setIndex(next);
        latestRef.current.onIndexChange?.(next);
      }
      refresh();
    };

    goRef.current = (step) => {
      if (count < 2 || drag) return;
      pointerY = 0.5;
      const next = (tween?.to ?? selected) + step;
      if (Math.abs(next - position) > 2) return;
      animate(next, false);
    };

    const onDown = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0 || count < 2) return;
      if (event.target instanceof Element && event.target.closest("button, a")) return;
      const bounds = host.getBoundingClientRect();
      host.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, origin: position, time: event.timeStamp, speed: 0, bounds };
      tween = null;
      velocity = 0;
      target = position;
      pointerY = clamp((event.clientY - bounds.top) / bounds.height, 0, 1);
    };

    const onMove = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      const { bounds, origin, x } = drag;
      const delta = (x - event.clientX) / bounds.width;
      const next = clamp(origin + delta, Math.ceil(origin) - 1, Math.floor(origin) + 1);
      const speed = ((next - target) * 1000) / Math.max(8, event.timeStamp - drag.time);
      drag.speed = 0.4 * drag.speed + 0.6 * speed;
      drag.time = event.timeStamp;
      pointerY = clamp((event.clientY - bounds.top) / bounds.height, 0, 1);
      target = next;
      refresh();
    };

    const onUp = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      const { origin, speed, time } = drag;
      const delta = target - origin;
      const flick = event.timeStamp - time < 100 && Math.abs(speed) > 0.55 && Math.abs(delta) > 0.025;
      const advance = event.type === "pointerup" && (Math.abs(delta) > 0.15 || flick);
      drag = null;
      animate(advance ? (delta > 0 ? Math.floor(origin) + 1 : Math.ceil(origin) - 1) : Math.round(origin), true);
    };

    const onResize = () => {
      measured = false;
      refresh();
    };
    const onLost = (event: Event) => {
      event.preventDefault();
      renderer?.dispose();
      renderer = null;
      setPainted(false);
    };
    const onRestored = () => {
      renderer = createRenderer(canvas, itemsRef.current, fontFamily, refresh);
      onResize();
    };

    const observer = new ResizeObserver(onResize);
    [host, titleElement, waveElement].forEach((element) => observer.observe(element));
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    visibility.observe(canvas);
    document.fonts.addEventListener("loadingdone", onResize);
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerup", onUp);
    host.addEventListener("pointercancel", onUp);
    host.addEventListener("lostpointercapture", onUp);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    refresh();

    return () => {
      goRef.current = null;
      observer.disconnect();
      visibility.disconnect();
      document.fonts.removeEventListener("loadingdone", onResize);
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onUp);
      host.removeEventListener("lostpointercapture", onUp);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      cancelAnimationFrame(frame);
      renderer?.dispose();
    };
  }, [count]);

  if (!count) return null;

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label={ariaLabel}
      aria-roledescription="carousel"
      tabIndex={count > 1 ? 0 : undefined}
      data-painted={painted}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        event.preventDefault();
        goRef.current?.(event.key === "ArrowRight" ? 1 : -1);
      }}
      onClick={(event) => {
        const button = event.target instanceof Element && event.target.closest("[data-liquid-step]");
        if (button) goRef.current?.(Number(button.getAttribute("data-liquid-step")));
      }}
      className={cn("group/liquid relative select-none outline-none", count > 1 && "cursor-grab touch-pan-y active:cursor-grabbing", className)}
    >
      {/* A box, because a canvas with only insets keeps its own size */}
      <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0", canvasClassName)}>
        <canvas ref={canvasRef} className={cn("h-full w-full transition-opacity duration-1000", !painted && "opacity-0")} />
      </div>
      {children}
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {index + 1} of {count}. {items[index].title}
      </span>
    </div>
  );
}
