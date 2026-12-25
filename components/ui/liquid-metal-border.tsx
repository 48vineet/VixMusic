"use client";

import { liquidMetalFragmentShader, ShaderMount } from "@paper-design/shaders";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const IDLE_SPEED = 0.6;
const HOVER_SPEED = 1;

const UNIFORMS = {
  u_repetition: 4,
  u_softness: 0.5,
  u_shiftRed: 0.3,
  u_shiftBlue: 0.3,
  u_distortion: 0,
  u_contour: 0,
  u_angle: 45,
  u_shape: 1,
  // Unset, these default to 0, which pushes the shape to one side of wide panels
  u_originX: 0.5,
  u_originY: 0.5,
};

/**
 * The shader paints a circle whose diameter is the panel's short side times this
 * scale, and nothing outside it. Size it to reach the corners of any panel.
 */
function coveringScale(width: number, height: number) {
  return (Math.hypot(width, height) / Math.min(width, height)) * 1.15;
}

interface LiquidMetalBorderProps {
  children: ReactNode;
  /** Outer box. Set the corner radius here with a `rounded-*` class. */
  className?: string;
  /** Panel inside the metal rim. */
  innerClassName?: string;
  /** When false the rim fades out and stops rendering. */
  active?: boolean;
  /** Frosted see-through panel instead of a solid one. */
  glass?: boolean;
}

/** Wraps any panel in a 2px animated liquid-metal rim. */
export function LiquidMetalBorder({ children, className, innerClassName, active = true, glass = false }: LiquidMetalBorderProps) {
  const shaderRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<ShaderMount | null>(null);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const element = shaderRef.current;
    if (!element) return;
    try {
      mountRef.current = new ShaderMount(element, liquidMetalFragmentShader, {
        ...UNIFORMS,
        u_scale: coveringScale(element.clientWidth || 1, element.clientHeight || 1),
      });
    } catch (error) {
      // The CSS gradient underneath stays visible
      console.warn("[VixMusic] Liquid metal border unavailable:", error);
    }
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) mountRef.current?.setUniforms({ u_scale: coveringScale(width, height) });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      mountRef.current?.dispose();
      mountRef.current = null;
    };
  }, []);

  useEffect(() => {
    const still = !active || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    mountRef.current?.setSpeed(still ? 0 : hovered ? HOVER_SPEED : IDLE_SPEED);
  }, [active, hovered]);

  return (
    <div
      className={cn("relative rounded-3xl p-[2px] shadow-[0_18px_60px_rgba(0,0,0,0.5)]", className)}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] bg-[linear-gradient(135deg,#f4f4f5,#52525b_30%,#e4e4e7_50%,#3f3f46_70%,#d4d4d8)] transition-opacity duration-300",
          !active && "opacity-0",
          // Cut the middle out, or the metal would show through the glass
          glass && "p-[2px] [mask:linear-gradient(#000_0_0)_content-box_exclude,linear-gradient(#000_0_0)]",
        )}
      >
        <div ref={shaderRef} className="absolute inset-0" />
      </div>
      <div
        className={cn(
          // Same corner as the outer box, less the rim
          "relative overflow-hidden rounded-[22px]",
          glass
            ? "bg-[linear-gradient(180deg,rgba(255,255,255,0.14)_0%,rgba(255,255,255,0.04)_45%,rgba(255,255,255,0.08)_100%),linear-gradient(rgba(12,12,16,0.42),rgba(12,12,16,0.42))] shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),inset_0_-8px_16px_-10px_rgba(255,255,255,0.18)] backdrop-blur-xl backdrop-saturate-[1.8]"
            : "bg-[linear-gradient(180deg,#1b1b1e_0%,#0b0b0d_100%)]",
          innerClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}
