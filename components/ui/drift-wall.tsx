"use client";

/**
 * A tilted wall of tiles whose columns drift past each other. Based on DriftWall from React Bits
 * (reactbits.dev), changed to be used as a menu: tiles have names and open inside the app, the wall can be
 * scrolled and dragged, all of its columns fit the width, and only one copy of each tile can be reached by keyboard.
 */
import Link from "next/link";
import {
  useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore,
  type CSSProperties, type FocusEvent, type PointerEvent, type ReactNode,
} from "react";
import "./drift-wall.css";

export interface DriftWallItem {
  title: string;
  href: string;
  image?: string;
  /** Shown until the image is there. */
  color?: string;
}

interface DriftWallProps {
  items: DriftWallItem[];
  ariaLabel: string;
  /** Tile size and gap in pixels. All shrink together on narrow screens. */
  tileWidth?: number;
  tileHeight?: number;
  gap?: number;
  radius?: number;
  tilt?: number;
  turn?: number;
  roll?: number;
  perspective?: number;
  depth?: number;
  /** Pixels per second. Every other column goes the opposite way. */
  speed?: number;
  /** How much the column speeds differ, 0 to 1. */
  variance?: number;
  /** How much the wall leans toward the pointer; 0 turns it off. */
  parallax?: number;
  lift?: number;
  /** Tint of tiles that are not pointed at. */
  overlayColor?: string;
  /** Stays in place over the wall. Tiles blur away under it: the glass starts
   * `--dw-glass-to` from the top, and they fade from `--dw-fade-to` until they are gone at `--dw-fade-from`.
   * `--dw-inset` is how much of the left side something else covers. Only repeated tiles are shown there. */
  children?: ReactNode;
}

interface Layout {
  /** Columns that hold every tile once. They fit the wall exactly, so each tile and its name can be seen. */
  count: number;
  /** Repeated columns on each side of them, which fill the corners and the covered part. */
  more: number;
  /** Repeated tiles above and below the ones of a column, so it never ends. */
  pad: number;
  /** Size of the tiles before the wall is zoomed. */
  fit: number;
}

const NARROW = 640;
const NARROW_SCALE = 0.76;
/** The columns are kept while they fit at a zoom between these, so opening the sidebar does not mix up the tiles. */
const MIN_ZOOM = 0.8;
const MAX_ZOOM = 1.4;
/**
 * Tiles are laid out this much larger and scaled back down. The browser draws moving layers at their layout
 * size, so the ones that perspective brings closer would look soft otherwise.
 */
const SHARP = 1.3;
/** A press that moves further than this is a drag, not a click. */
const DRAG_PIXELS = 6;

/** Blur of each glass layer in pixels, and how much of the glass it covers from the top. */
const GLASS = [[1.5, 1], [3, 0.85], [6, 0.7], [12, 0.55], [22, 0.42]];

const REDUCED = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const useReducedMotion = () =>
  useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED).matches, () => false);

const wrap = (value: number, length: number) => ((value % length) + length) % length;
/** Each column's own speed, spread evenly without looking regular. */
const speedFactor = (place: number, variance: number) => 1 + variance * (wrap(place * 0.618 + 0.35, 1) * 2 - 1);

const zoomed = (zoom: number) => `scale3d(${zoom / SHARP}, ${zoom / SHARP}, ${1 / SHARP})`;
const tilted = (tilt: number, turn: number, roll: number, depth: number) =>
  `rotateX(${tilt}deg) rotateY(${turn}deg) rotateZ(${roll}deg) translateZ(${-depth * SHARP}px)`;

/**
 * The zoom at which columns that are `columnsWidth` wide together look `width` wide once tilted, and where points
 * of the wall then appear, from its middle. The lower left corner sticks out the most, so it marks the left edge.
 */
function fitPlane(columnsWidth: number, width: number, height: number, tilt: string, perspective: number) {
  const half = columnsWidth / 2;
  const bottom = (height * SHARP) / 2;
  const project = (zoom: number, x: number, y: number) => {
    const point = new DOMMatrix(`${zoomed(zoom)} ${tilt}`).transformPoint({ x, y });
    return point.x / (1 - point.z / perspective);
  };
  let zoom = 1;
  for (let i = 0; i < 8; i++) zoom *= width / (project(zoom, half, 0) - project(zoom, -half, bottom));
  return {
    zoom,
    left: project(zoom, -half, bottom),
    /** Left edge of the wall at the top, with `extra` more width on that side. */
    topLeft: (extra: number) => project(zoom, -half - extra, -bottom),
  };
}

function TileImage({ src }: { src: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- YouTube already serves the size asked for
    <img
      // The image can be ready before React listens
      ref={(image) => { if (image?.complete && image.naturalWidth) setLoaded(true); }}
      src={src}
      alt=""
      decoding="async"
      draggable={false}
      data-loaded={loaded || undefined}
      onLoad={() => setLoaded(true)}
    />
  );
}

export function DriftWall({
  items,
  ariaLabel,
  tileWidth = 200,
  tileHeight = 132,
  gap = 18,
  radius = 14,
  tilt = 16,
  turn = -14,
  roll = 0,
  perspective = 1200,
  depth = 120,
  speed = 42,
  variance = 0.45,
  parallax = 0.6,
  lift = 64,
  overlayColor = "#060010",
  children,
}: DriftWallProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const planeRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(1);
  // By the place of the column: 0 is the first full one, and repeated ones come before and after
  const trackRefs = useRef(new Map<number, HTMLDivElement>());
  const offsetsRef = useRef(new Map<number, number>());
  const pointerRef = useRef({ x: 0, y: 0 });
  const hoveredRef = useRef<number | null>(null);
  /** Movement from the wheel or a finger that the columns have not made yet. */
  const pushRef = useRef(0);
  const dragRef = useRef<{ y: number; moved: number } | null>(null);
  const draggedRef = useRef(false);
  const total = items.length;
  const [layout, setLayout] = useState<Layout | null>(null);
  const { count, more, pad, fit } = layout ?? { count: Math.min(6, total), more: 1, pad: 4, fit: 1 };
  const [activeId, setActiveId] = useState<string | null>(null);
  const reduced = useReducedMotion();

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let current: Layout | null = null;
    const observer = new ResizeObserver(([{ contentRect: { left: inset, width, height } }]) => {
      if (!width || !height) return;
      const fit = inset + width < NARROW ? NARROW_SCALE : 1;
      const column = (tileWidth + gap) * fit;
      const fitColumns = (count: number) =>
        fitPlane(count * column * SHARP, width, height, tilted(tilt, turn, roll, depth), perspective);

      let count = current?.fit === fit ? current.count : 0;
      let plane = count ? fitColumns(count) : null;
      if (!plane || plane.zoom < MIN_ZOOM || plane.zoom > MAX_ZOOM) {
        count = Math.min(total, Math.max(2, Math.round(width / column)));
        plane = fitColumns(count);
      }
      const middle = inset - plane.left;
      let more = 1;
      while (more < 4 && middle + plane.topLeft(more * column * SHARP) > 0) more++;
      const pad = Math.ceil((height / plane.zoom) / ((tileHeight + gap) * fit));

      zoomRef.current = plane.zoom;
      root.style.setProperty("--dw-middle", `${middle}px`);
      const next = { count, more, pad, fit };
      if (current && (Object.keys(next) as (keyof Layout)[]).every((key) => next[key] === current?.[key])) return;
      current = next;
      setLayout(next);
    });
    observer.observe(root);
    // React's own wheel listener cannot stop the browser, which would stretch and bounce the whole page
    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return; // zooming
      event.preventDefault();
      pushRef.current += event.deltaY * (event.deltaMode === 1 ? 30 : 1) * SHARP;
    };
    root.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      observer.disconnect();
      root.removeEventListener("wheel", handleWheel);
    };
  }, [total, tileWidth, tileHeight, gap, tilt, turn, roll, perspective, depth]);

  const scale = fit * SHARP;
  const unit = (tileHeight + gap) * scale;

  const columns = useMemo(() => Array.from({ length: count + 2 * more }, (_, i) => {
    const place = i - more;
    // Past either end the wall goes on with the columns from the other side
    const own = items.filter((_, index) => index % count === wrap(place, count));
    const tiles = Array.from({ length: own.length + 2 * pad }, (_, tile) => {
      const row = tile - pad;
      return { row, item: own[wrap(row, own.length)], repeated: place !== wrap(place, count) || row !== wrap(row, own.length) };
    });
    return { place, tiles, length: own.length * unit };
  }), [items, count, more, pad, unit]);

  useEffect(() => {
    const offsets = offsetsRef.current;
    const velocities = columns.map(() => 0);
    const lean = { x: 0, y: 0 };
    let last: number | null = null;
    let frame = 0;

    const animate = (now: number) => {
      const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;

      const damp = 1 - Math.exp(-dt / 0.12);
      lean.x += (pointerRef.current.x * parallax * 8 - lean.x) * damp;
      lean.y += (-pointerRef.current.y * parallax * 8 - lean.y) * damp;
      if (planeRef.current) {
        planeRef.current.style.transform =
          `translate(-50%, -50%) ${zoomed(zoomRef.current)} ${tilted(tilt + lean.y, turn + lean.x, roll, depth)}`;
      }

      const push = Math.abs(pushRef.current) < 0.5 ? pushRef.current : pushRef.current * (1 - Math.exp(-dt / 0.09));
      pushRef.current -= push;
      columns.forEach(({ place, length }, i) => {
        const still = reduced || dragRef.current || hoveredRef.current === place;
        const target = still ? 0 : speed * scale * speedFactor(place, variance) * (place % 2 ? -1 : 1);
        velocities[i] += (target - velocities[i]) * (1 - Math.exp(-dt / (target ? 0.28 : 0.16)));
        const offset = wrap((offsets.get(place) ?? length * wrap(place * 0.37, 1)) + velocities[i] * dt + push, length);
        offsets.set(place, offset);
        const track = trackRefs.current.get(place);
        // The repeated tiles above and below cover both ends
        if (track) track.style.transform = `translate3d(0, ${length / 2 - offset}px, 0)`;
      });
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [columns, depth, parallax, reduced, roll, scale, speed, tilt, turn, variance]);

  const activate = useCallback((id: string | null, place: number | null) => {
    hoveredRef.current = place;
    setActiveId(id);
  }, []);

  function handlePointerMove(event: PointerEvent) {
    const drag = dragRef.current;
    if (drag) {
      const dy = event.clientY - drag.y;
      drag.y = event.clientY;
      drag.moved += Math.abs(dy);
      pushRef.current -= dy * SHARP;
      return;
    }
    if (event.pointerType === "touch") return;
    const box = event.currentTarget.getBoundingClientRect();
    if (!reduced) {
      pointerRef.current = {
        x: (event.clientX - box.left) / box.width - 0.5,
        y: (event.clientY - box.top) / box.height - 0.5,
      };
    }
    const tile = (event.target as Element).closest<HTMLElement>("[data-tile]");
    if (tile && tile.dataset.tile !== activeId) activate(tile.dataset.tile!, Number(tile.dataset.place));
  }

  function handleLeave() {
    pointerRef.current = { x: 0, y: 0 };
    dragRef.current = null;
    activate(null, null);
  }

  /** Brings a tile reached by keyboard to the center of the wall. */
  function handleFocus(event: FocusEvent<HTMLAnchorElement>, id: string, place: number, row: number) {
    if (!event.currentTarget.matches(":focus-visible")) return;
    offsetsRef.current.set(place, (row + 0.5) * unit);
    activate(id, place);
  }

  const style = {
    "--dw-tile-w": `${tileWidth * scale}px`,
    "--dw-tile-h": `${tileHeight * scale}px`,
    "--dw-gap": `${gap * scale}px`,
    "--dw-radius": `${radius * SHARP}px`,
    "--dw-font": `${(fit < 1 ? 14 : 18) * SHARP}px`,
    "--dw-perspective": `${perspective}px`,
    "--dw-lift": `${lift * SHARP}px`,
    "--dw-overlay": overlayColor,
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={ariaLabel}
      className="drift-wall"
      // Hidden until its size is known and the columns are in place
      data-ready={layout ? "" : undefined}
      style={style}
      onPointerDown={(event) => { 
        if (event.button !== 0) return;
        draggedRef.current = false;
        dragRef.current = { y: event.clientY, moved: 0 };
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={() => {
        draggedRef.current = (dragRef.current?.moved ?? 0) > DRAG_PIXELS;
        dragRef.current = null;
      }}
      onClickCapture={(event) => {
        // Letting go after a drag is not a click. Keyboard clicks have no detail and always count.
        if (draggedRef.current && event.detail > 0) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onPointerCancel={handleLeave}
      onPointerLeave={handleLeave}
    >
      <div className="drift-wall__view"><div ref={planeRef} className="drift-wall__plane">
        {columns.map(({ place, tiles }) => (
          <div key={place} className="drift-wall__col">
            <div
              ref={(element) => {
                if (element) trackRefs.current.set(place, element);
                else trackRefs.current.delete(place);
              }}
              className="drift-wall__track"
            >
              {tiles.map(({ row, item, repeated }) => {
                const id = `${place}/${row}`;
                return (
                  <Link
                    key={row}
                    href={item.href}
                    prefetch={false}
                    draggable={false}
                    aria-hidden={repeated || undefined}
                    tabIndex={repeated ? -1 : undefined}
                    data-tile={id}
                    data-place={place}
                    className={`drift-wall__tile${activeId === id ? " is-active" : ""}`}
                    onFocus={(event) => handleFocus(event, id, place, row)}
                    onBlur={() => { if (activeId === id) activate(null, null); }}
                  >
                    <span className="drift-wall__inner" style={{ background: item.color ?? "#16161c" }}>
                      {item.image && <TileImage src={item.image} />}
                      <span className="drift-wall__overlay" />
                      <span className="drift-wall__title">{item.title}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div></div>
      {GLASS.map(([blur, reach]) => (
        <div key={blur} aria-hidden="true" className="drift-wall__glass" style={{ "--blur": `${blur}px`, "--reach": reach } as CSSProperties} />
      ))}
      {children}
    </div>
  );
}
