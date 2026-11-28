import { useRef, type ReactNode, type MouseEvent } from "react";
import { motion, useMotionTemplate, useMotionValue } from "motion/react";
import { cn } from "../lib/utils";

/**
 * Spotlight card in the Aceternity visual language: a soft radial light
 * follows the pointer across a dark glass surface. Implemented natively
 * here because the registry version of this pattern depends on a three.js
 * reveal effect, which is far too heavy for a hover glow.
 */
export function SpotlightCard({
  children,
  className,
  glow = "rgba(139, 92, 246, 0.22)",
}: {
  children: ReactNode;
  className?: string;
  glow?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const background = useMotionTemplate`radial-gradient(420px circle at ${x}px ${y}px, ${glow}, transparent 70%)`;

  function onMove(e: MouseEvent<HTMLDivElement>) {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    x.set(e.clientX - rect.left);
    y.set(e.clientY - rect.top);
  }

  return (
    <div
      ref={ref}
      onMouseMove={onMove}
      className={cn(
        "group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]",
        className,
      )}
    >
      <motion.div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{ background }}
      />
      <div className="relative">{children}</div>
    </div>
  );
}

/** A field of slowly twinkling points of light, drawn with plain divs. */
export function SparklesField({ count = 42 }: { count?: number }) {
  const dots = Array.from({ length: count }, (_, i) => {
    const seed = (i * 2654435761) % 1000;
    return {
      left: `${(seed * 37) % 100}%`,
      top: `${(seed * 53) % 100}%`,
      size: 1 + (seed % 3),
      delay: (seed % 40) / 6,
      duration: 2.4 + (seed % 30) / 9,
    };
  });
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {dots.map((d, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full bg-violet-200"
          style={{ left: d.left, top: d.top, width: d.size, height: d.size }}
          animate={{ opacity: [0, 0.9, 0], scale: [0.6, 1.25, 0.6] }}
          transition={{ duration: d.duration, delay: d.delay, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
    </div>
  );
}

export function ModeBadge({ mode }: { mode: "on_device" | "cloud" | "demo" | "error" }) {
  const styles: Record<string, string> = {
    on_device: "bg-cyan-400/15 text-cyan-200 border-cyan-300/30",
    cloud: "bg-fuchsia-400/15 text-fuchsia-200 border-fuchsia-300/30",
    demo: "bg-amber-400/15 text-amber-200 border-amber-300/30",
    error: "bg-red-400/15 text-red-200 border-red-300/30",
  };
  const labels: Record<string, string> = {
    on_device: "on device",
    cloud: "cloud",
    demo: "demo",
    error: "error",
  };
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase", styles[mode])}>
      {labels[mode]}
    </span>
  );
}

export function DemoBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-3 py-1 text-xs font-semibold text-amber-200">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
      Demo Mode
    </span>
  );
}

export function LiveBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/40 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-200">
      <span className="pulse-ring h-1.5 w-1.5 rounded-full bg-emerald-300" />
      Live · Firebase AI Logic
    </span>
  );
}
