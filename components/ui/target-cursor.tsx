"use client";

// Target Cursor from React Bits (https://reactbits.dev), ported to TypeScript.
// Changes: it keeps checking what is under a still pointer, since content loads and
// scrolls beneath it, and brackets stop at the edge of scroll areas that cut a target off. The lean is capped too.

import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";
import { createPortal } from "react-dom";

const CORNER_ANGLES = [0, 90, 180, 270];
const QUARTER = Math.PI / 2;
const RECHECK_MS = 120;
const FINE_POINTER = "(hover: hover) and (pointer: fine)";

interface Spring {
  x: number;
  v: number;
}

const still = (): Spring => ({ x: 0, v: 0 });
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

function spring(state: Spring, goal: number, stiffness: number, damping: number, dt: number) {
  const steps = 2;
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    state.v += (stiffness * (goal - state.x) - damping * state.v) * h;
    state.x += state.v * h;
  }
}

/** Ancestors that can cut the element off, such as the page's scroll area or a song row. */
function clippingAncestors(element: Element) {
  const found: Element[] = [];
  for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(node);
    if (overflowX !== "visible" || overflowY !== "visible") found.push(node);
  }
  return found;
}

/** The part of the element that shows, or null when none does. */
function visibleRect(element: Element, clips: Element[]) {
  let { left, top, right, bottom } = element.getBoundingClientRect();
  for (const clip of clips) {
    const box = clip.getBoundingClientRect();
    left = Math.max(left, box.left);
    top = Math.max(top, box.top);
    right = Math.min(right, box.right);
    bottom = Math.min(bottom, box.bottom);
  }
  if (right <= left || bottom <= top) return null;
  return { left, top, width: right - left, height: bottom - top };
}

function subscribeToPointer(onChange: () => void) {
  const query = window.matchMedia(FINE_POINTER);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

interface TargetCursorProps {
  /** Elements the brackets lock onto. */
  targetSelector?: string;
  cursorColor?: string;
  cursorColorOnTarget?: string;
  /** Seconds per turn while roaming; 0 stops the spin. */
  spinDuration?: number;
  /** Seconds the brackets take to snap onto a target. */
  hoverDuration?: number;
  parallaxOn?: boolean;
  hideDefaultCursor?: boolean;
  size?: number;
  cornerSize?: number;
  thickness?: number;
  /** Gap between a target and the brackets, in px. */
  padding?: number;
  matchRadius?: boolean;
  dotSize?: number;
  blendMode?: "difference" | "normal" | "exclusion" | "screen";
  /** Shows a locked target's `data-cursor-label` above the brackets. */
  showLabel?: boolean;
  clickEffect?: boolean;
  /** Limits the cursor to one element. */
  container?: RefObject<HTMLElement | null>;
}

/** Replaces the mouse cursor with brackets that snap around targets. Does nothing on touch screens. */
export function TargetCursor({
  targetSelector = ".cursor-target",
  cursorColor = "#ffffff",
  cursorColorOnTarget,
  spinDuration = 2,
  hoverDuration = 0.2,
  parallaxOn = true,
  hideDefaultCursor = true,
  size = 36,
  cornerSize = 12,
  thickness = 3,
  padding = 6,
  matchRadius = true,
  dotSize = 4,
  blendMode = "difference",
  showLabel = true,
  clickEffect = true,
  container,
}: TargetCursorProps) {
  const enabled = useSyncExternalStore(subscribeToPointer, () => window.matchMedia(FINE_POINTER).matches, () => false);
  const rootRef = useRef<HTMLDivElement>(null);
  const cornerRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const dotRef = useRef<HTMLSpanElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const wakeRef = useRef<(() => void) | null>(null);
  const settings = {
    targetSelector,
    cursorColor,
    cursorColorOnTarget,
    spinDuration,
    hoverDuration: Math.max(0.05, hoverDuration),
    parallaxOn,
    hideDefaultCursor,
    size: Math.max(4, size),
    cornerSize: Math.max(2, cornerSize),
    padding,
    matchRadius,
    showLabel,
    clickEffect,
    container,
  };
  const settingsRef = useRef(settings);

  useEffect(() => {
    settingsRef.current = settings;
    wakeRef.current?.();
  });

  useEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const style = document.createElement("style");
    document.head.appendChild(style);

    const pointer = { x: 0, y: 0, inside: false, seen: false, pressed: false };
    const centerX = still();
    const centerY = still();
    const halfW = still();
    const halfH = still();
    const radius = still();
    const turn = still();
    const lock = still();
    const press = still();
    const presence = still();
    let target: Element | null = null;
    let clips: Element[] = [];
    let targetRadius = 0;
    let quarter = 0;
    let spinSpeed = 0;
    let raf = 0;
    let last = 0;
    let checked = 0;
    let lastLabel = "";
    let lastColor = "";
    let lastScope: HTMLElement | null = null;

    const scopeOf = () => settingsRef.current.container?.current ?? null;

    const hideCursor = () => {
      const scope = scopeOf();
      if (scope !== lastScope) {
        lastScope?.removeAttribute("data-target-cursor-scope");
        scope?.setAttribute("data-target-cursor-scope", "");
        lastScope = scope;
      }
      const selector = scope ? "[data-target-cursor-scope]" : "html";
      const rule = settingsRef.current.hideDefaultCursor && pointer.inside
        ? `${selector}, ${selector} * { cursor: none !important; }`
        : "";
      if (style.textContent !== rule) style.textContent = rule;
    };

    const findTarget = (element: Element | null) => {
      const found = element?.closest(settingsRef.current.targetSelector) ?? null;
      const scope = scopeOf();
      return found && scope && !scope.contains(found) ? null : found;
    };

    const lockOn = (next: Element | null) => {
      if (next === target) return;
      target = next;
      clips = next ? clippingAncestors(next) : [];
      if (!next) return;
      quarter = Math.round(turn.x / QUARTER);
      targetRadius = parseFloat(getComputedStyle(next).borderTopLeftRadius) || 0;
      spinSpeed = 0;
    };

    const frame = (now: number) => {
      raf = 0;
      const s = settingsRef.current;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;

      if (target && !target.isConnected) lockOn(null);
      if (pointer.inside && now - checked > RECHECK_MS) {
        checked = now;
        lockOn(findTarget(document.elementFromPoint(pointer.x, pointer.y)));
      }
      const rect = target && pointer.inside ? visibleRect(target, clips) : null;
      const snapW = 4.6 / s.hoverDuration;
      const snapK = snapW * snapW;
      const snapC = 2 * 0.62 * snapW;

      spring(presence, pointer.inside ? 1 : 0, 260, 32, dt);
      spring(lock, rect ? 1 : 0, snapK, 2 * snapW, dt);
      spring(press, pointer.pressed && s.clickEffect ? 1 : 0, 900, 40, dt);

      let goalX = pointer.x;
      let goalY = pointer.y;
      let goalW = s.size / 2;
      let goalH = s.size / 2;
      let goalR = Math.min(2, s.cornerSize / 4);
      if (rect) {
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        // At most half the padding, or the brackets would cut into wide targets
        const reach = s.parallaxOn ? s.padding / 2 : 0;
        const lean = (distance: number) => Math.max(-reach, Math.min(reach, distance * 0.08));
        goalX = cx + lean(pointer.x - cx);
        goalY = cy + lean(pointer.y - cy);
        const odd = Math.abs(quarter) % 2 === 1;
        const w = rect.width / 2 + s.padding;
        const h = rect.height / 2 + s.padding;
        goalW = odd ? h : w;
        goalH = odd ? w : h;
        goalR = s.matchRadius ? Math.min(targetRadius + Math.max(0, s.padding), s.cornerSize) : 0;
      }

      if (!pointer.inside && presence.x < 0.01) pointer.seen = false;
      if (!pointer.seen) {
        centerX.x = goalX;
        centerY.x = goalY;
        halfW.x = goalW;
        halfH.x = goalH;
        pointer.seen = pointer.inside;
      }

      const follow = rect ? snapK : 2200;
      const followC = rect ? snapC : 2 * Math.sqrt(2200);
      spring(centerX, goalX, follow, followC, dt);
      spring(centerY, goalY, follow, followC, dt);
      spring(halfW, goalW, snapK, snapC, dt);
      spring(halfH, goalH, snapK, snapC, dt);
      spring(radius, goalR, snapK, 2 * snapW, dt);

      if (rect) {
        spring(turn, quarter * QUARTER, snapK, snapC, dt);
      } else {
        const speed = s.spinDuration > 0 && !reduce ? (Math.PI * 2) / s.spinDuration : 0;
        spinSpeed += (speed - spinSpeed) * (1 - Math.exp(-dt * 3));
        turn.v = spinSpeed;
        turn.x += spinSpeed * dt;
      }

      const squeeze = 1 - press.x * 0.14;
      const cos = Math.cos(turn.x);
      const sin = Math.sin(turn.x);
      const w = Math.max(0, halfW.x) * squeeze;
      const h = Math.max(0, halfH.x) * squeeze;
      const local = [[-w, -h], [w, -h], [w, h], [-w, h]];
      const r = Math.max(0, Math.min(radius.x, s.cornerSize));
      const degrees = (turn.x * 180) / Math.PI;
      let left = Infinity;
      let top = Infinity;
      cornerRefs.current.forEach((corner, i) => {
        if (!corner) return;
        const [lx, ly] = local[i];
        const x = centerX.x + lx * cos - ly * sin;
        const y = centerY.x + lx * sin + ly * cos;
        left = Math.min(left, x);
        top = Math.min(top, y);
        corner.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${(CORNER_ANGLES[i] + degrees).toFixed(2)}deg)`;
        corner.style.borderTopLeftRadius = `${r.toFixed(2)}px`;
      });

      if (dotRef.current) {
        const scale = (1 - press.x * 0.35).toFixed(3);
        dotRef.current.style.transform = `translate3d(${pointer.x}px, ${pointer.y}px, 0) translate(-50%, -50%) scale(${scale})`;
      }

      const label = labelRef.current;
      if (label) {
        const text = (s.showLabel && target?.getAttribute("data-cursor-label")) || "";
        if (text && text !== lastLabel) {
          label.textContent = text;
          lastLabel = text;
        }
        const shown = text ? clamp01(lock.x) : 0;
        label.style.transform = `translate3d(${left.toFixed(2)}px, ${(top - 8).toFixed(2)}px, 0) translateY(-100%) translateY(${((1 - shown) * 4).toFixed(2)}px)`;
        label.style.opacity = shown.toFixed(3);
      }

      const mix = s.cursorColorOnTarget ? Math.round(clamp01(lock.x) * 100) : 0;
      const color = mix ? `color-mix(in oklab, ${s.cursorColorOnTarget} ${mix}%, ${s.cursorColor})` : s.cursorColor;
      if (color !== lastColor) {
        root.style.setProperty("--target-cursor-color", color);
        lastColor = color;
      }
      root.style.opacity = clamp01(presence.x).toFixed(3);

      const resting =
        !pointer.inside &&
        presence.x < 0.002 &&
        Math.abs(presence.v) < 0.002 &&
        Math.abs(lock.x) < 0.002 &&
        Math.abs(press.x) < 0.002;
      // While the pointer is on the page this keeps running, to notice content moving under it
      if (resting) last = 0;
      else raf = requestAnimationFrame(frame);
    };

    const wake = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    wakeRef.current = () => {
      hideCursor();
      wake();
    };

    const insideScope = (x: number, y: number, element: Element | null) => {
      const scope = scopeOf();
      if (!scope || (element && scope.contains(element))) return true;
      const box = scope.getBoundingClientRect();
      return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const element = event.target instanceof Element ? event.target : null;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      const inside = insideScope(pointer.x, pointer.y, element);
      if (inside !== pointer.inside) {
        pointer.inside = inside;
        hideCursor();
      }
      lockOn(inside ? findTarget(element) : null);
      wake();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.pressed = true;
      wake();
    };
    const onPointerUp = () => {
      pointer.pressed = false;
      wake();
    };
    const onLeave = () => {
      pointer.inside = false;
      pointer.pressed = false;
      lockOn(null);
      hideCursor();
      wake();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);

    return () => {
      cancelAnimationFrame(raf);
      wakeRef.current = null;
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
      lastScope?.removeAttribute("data-target-cursor-scope");
      style.remove();
    };
  }, [enabled]);

  if (!enabled) return null;

  return createPortal(
    <div
      ref={rootRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[2147483647]"
      style={{ mixBlendMode: blendMode, opacity: 0 }}
    >
      {CORNER_ANGLES.map((angle, i) => (
        <span
          key={angle}
          ref={(element) => {
            cornerRefs.current[i] = element;
          }}
          // Important, because globals.css removes the border from every element
          className="absolute left-0 top-0 origin-top-left will-change-transform [border-color:var(--target-cursor-color,#fff)]! [border-style:solid]! [border-width:var(--bracket)_0_0_var(--bracket)]!"
          style={{ width: settings.cornerSize, height: settings.cornerSize, ["--bracket" as string]: `${Math.max(0.5, thickness)}px` }}
        />
      ))}
      <span
        ref={dotRef}
        className="absolute left-0 top-0 rounded-full bg-[var(--target-cursor-color,#fff)] will-change-transform"
        style={{ width: Math.max(0, dotSize), height: Math.max(0, dotSize) }}
      />
      <span
        ref={labelRef}
        className="absolute left-0 top-0 whitespace-nowrap text-xs font-medium leading-none text-[var(--target-cursor-color,#fff)] opacity-0"
      />
    </div>,
    document.body,
  );
}
