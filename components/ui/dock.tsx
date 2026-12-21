"use client";

import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { createContext, useContext, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const SPRING = { mass: 0.1, stiffness: 150, damping: 12 };
const MAGNIFICATION = 1.7;
/** How far from the pointer items still grow, in px. */
const DISTANCE = 130;

interface DockContextValue {
  mouseY: MotionValue<number>;
  itemSize: number;
  magnify: boolean;
}

const DockContext = createContext<DockContextValue | null>(null);

function useDock() {
  const context = useContext(DockContext);
  if (!context) throw new Error("DockItem must be used within a Dock");
  return context;
}

interface DockProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** Resting diameter of an item, in px. */
  itemSize?: number;
  magnify?: boolean;
}

/** Vertical macOS-style dock: items near the pointer grow. Must not clip its overflow. */
export function Dock({ children, className, style, itemSize = 40, magnify = true }: DockProps) {
  const mouseY = useMotionValue(Infinity);
  const reducedMotion = useReducedMotion();

  return (
    <div
      className={className}
      style={style}
      onPointerMove={(event) => {
        if (event.pointerType === "mouse") mouseY.set(event.clientY);
      }}
      onPointerLeave={() => mouseY.set(Infinity)}
    >
      <DockContext.Provider value={{ mouseY, itemSize, magnify: magnify && !reducedMotion }}>
        {children}
      </DockContext.Provider>
    </div>
  );
}

interface DockItemProps {
  /** Fills the circle. Size icons with `h-1/2 w-1/2` so they grow with it. */
  children: ReactNode;
  /** Shown beside the item on hover and keyboard focus. */
  label?: string;
  className?: string;
}

export function DockItem({ children, label, className }: DockItemProps) {
  const { mouseY, itemSize, magnify } = useDock();
  const ref = useRef<HTMLDivElement>(null);
  const [labelVisible, setLabelVisible] = useState(false);

  const distance = useTransform(mouseY, (y) => {
    const rect = ref.current?.getBoundingClientRect();
    return rect ? y - rect.top - rect.height / 2 : Infinity;
  });
  const target = useTransform(
    distance,
    [-DISTANCE, 0, DISTANCE],
    [itemSize, magnify ? itemSize * MAGNIFICATION : itemSize, itemSize],
  );
  const size = useSpring(target, SPRING);

  return (
    <motion.div
      ref={ref}
      style={{ width: size, height: size }}
      onPointerEnter={(event) => setLabelVisible(event.pointerType === "mouse")}
      onPointerLeave={() => setLabelVisible(false)}
      onFocus={(event) => setLabelVisible(event.target.matches(":focus-visible"))}
      onBlur={() => setLabelVisible(false)}
      className={cn("relative shrink-0", className)}
    >
      {children}
      <AnimatePresence>
        {label && labelVisible && (
          <motion.span
            aria-hidden="true"
            initial={{ opacity: 0, x: 0, y: "-50%" }}
            animate={{ opacity: 1, x: 10, y: "-50%" }}
            exit={{ opacity: 0, x: 0, y: "-50%" }}
            transition={{ duration: 0.2 }}
            className="pointer-events-none absolute left-full top-1/2 w-fit whitespace-pre rounded-md bg-neutral-800 px-2 py-0.5 text-xs text-white shadow-lg shadow-black/40 ring-1 ring-white/10"
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
