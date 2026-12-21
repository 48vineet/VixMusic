"use client";

import { useEffect, useRef } from "react";

const IMAGE = "/backgrounds/liquid.jpg";

let sharedHost: Promise<HTMLDivElement> | null = null;

/**
 * One WebGL scene for the whole session, moved in and out of the page.
 * The library's dispose() leaves window listeners behind that restart its
 * render loop, so it is never disposed; it pauses itself while off the page.
 */
function getLiquidHost(): Promise<HTMLDivElement> {
  sharedHost ??= createLiquidHost().catch((error) => {
    sharedHost = null;
    throw error;
  });
  return sharedHost;
}

async function createLiquidHost(): Promise<HTMLDivElement> {
  const { default: LiquidBackground } = await import(
    "threejs-components/build/backgrounds/liquid1.min.js"
  );
  const host = document.createElement("div");
  host.className = "h-full w-full";
  const canvas = document.createElement("canvas");
  host.appendChild(canvas);

  const { three, liquidPlane, loadImage, setRain } = LiquidBackground(canvas);
  three.maxPixelRatio = 1.5;
  liquidPlane.material.metalness = 0.75;
  liquidPlane.material.roughness = 0.25;
  liquidPlane.uniforms.displacementScale.value = 5;
  // Only the pointer makes ripples, and they fade soon after it stops (library default: 0.995)
  liquidPlane.attenuation = 0.97;
  setRain(false);

  // While detached the host measures 0x0, which would break the simulation
  const resize = three.resize.bind(three);
  three.resize = () => {
    if (host.offsetWidth && host.offsetHeight) resize();
  };

  await loadImage(IMAGE);
  return host;
}

/** Decorative liquid background. Fills its parent and never takes clicks. */
export function LiquidEffectAnimation({ className = "" }: { className?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let host: HTMLDivElement | null = null;
    let cancelled = false;
    getLiquidHost()
      .then((ready) => {
        if (cancelled) return;
        host = ready;
        container.appendChild(host);
      })
      .catch((error) => console.warn("[VixMusic] Liquid background unavailable:", error));

    return () => {
      cancelled = true;
      host?.remove();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      // Still image until WebGL is ready, or when it is unavailable
      style={{ backgroundImage: `url(${IMAGE})` }}
      className={`pointer-events-none overflow-hidden bg-cover bg-center ${className}`}
    />
  );
}
