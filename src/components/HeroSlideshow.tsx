"use client";

import Image, { type StaticImageData } from "next/image";
import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon } from "./icons";

type Slide = { src: StaticImageData; alt: string; position: string };

const INTERVAL_MS = 3000;

/**
 * Hero background slideshow: crossfade + slow Ken Burns zoom, autoplay every 3s.
 * - Slides are mounted one ahead of the current one, so phones don't download every render up front.
 * - No autoplay or zoom under prefers-reduced-motion; pauses while the tab is hidden.
 * - Swipe left/right anywhere on the hero to change slide.
 */
export function HeroSlideshow({ slides }: { slides: Slide[] }) {
  const [index, setIndex] = useState(0);
  // Only the first slide loads up front; the next one is fetched once the page has finished loading.
  const [mounted, setMounted] = useState(() => new Set([0]));
  const [hidden, setHidden] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const n = slides.length;

  const go = (i: number) => {
    const next = (i + n) % n;
    setIndex(next);
    setMounted((m) => (m.has(next) && m.has((next + 1) % n) ? m : new Set([...m, next, (next + 1) % n])));
  };

  // Autoplay (restarts after every manual change, since it depends on `index`).
  useEffect(() => {
    if (hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => go(index + 1), INTERVAL_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, hidden]);

  useEffect(() => {
    const preloadNext = () => setMounted((m) => (m.has(1) ? m : new Set([...m, 1])));
    if (document.readyState === "complete") {
      const t = setTimeout(preloadNext, 1200);
      return () => clearTimeout(t);
    }
    window.addEventListener("load", preloadNext, { once: true });
    return () => window.removeEventListener("load", preloadNext);
  }, []);

  useEffect(() => {
    const onVis = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Swipe on the whole hero section (the copy sits on top of this background).
  useEffect(() => {
    const section = root.current?.closest("section");
    if (!section) return;
    let start: { x: number; y: number } | null = null;
    const onStart = (e: TouchEvent) => (start = { x: e.touches[0].clientX, y: e.touches[0].clientY });
    const onEnd = (e: TouchEvent) => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      start = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) setIndex((i) => {
        const next = (i + (dx < 0 ? 1 : -1) + n) % n;
        setMounted((m) => new Set([...m, next, (next + 1) % n]));
        return next;
      });
    };
    section.addEventListener("touchstart", onStart, { passive: true });
    section.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      section.removeEventListener("touchstart", onStart);
      section.removeEventListener("touchend", onEnd);
    };
  }, [n]);

  return (
    <>
      <div ref={root} className="absolute inset-0" aria-roledescription="carousel" aria-label="Renders of the development">
        {slides.map((s, i) =>
          mounted.has(i) ? (
            <div
              key={i}
              data-slide={i}
              aria-hidden={i !== index}
              className={`absolute inset-0 overflow-hidden transition-opacity duration-500 ease-out ${i === index ? "opacity-100" : "opacity-0"}`}
            >
              <Image
                src={s.src}
                alt={s.alt}
                fill
                preload={i === 0}
                // First slide is the LCP element: fetch it ahead of everything else.
                fetchPriority={i === 0 ? "high" : undefined}
                placeholder="blur"
                sizes="100vw"
                quality={90}
                // Ken Burns: plain CSS (globals.css), restarts whenever a slide becomes active.
                className={`object-cover ${i === index ? "hero-kenburns" : ""}`}
                style={{ objectPosition: s.position }}
              />
            </div>
          ) : null,
        )}
      </div>

      {/* Controls: top-right, clear of the copy and pricing card. */}
      <div className="absolute right-4 top-4 z-10 flex items-center gap-1 rounded-full bg-black/25 p-1 text-white backdrop-blur sm:right-6 sm:top-6">
        <button type="button" onClick={() => go(index - 1)} className="rounded-full p-1.5 hover:bg-white/15" aria-label="Previous image">
          <ChevronDownIcon width={16} height={16} className="rotate-90" />
        </button>
        <div className="flex items-center">
          {slides.map((s, i) => (
            // 24px tap area around a small dot (touch-target guidance), dot itself unchanged.
            <button
              key={i}
              type="button"
              onClick={() => go(i)}
              aria-label={`Show image ${i + 1} of ${n}`}
              aria-current={i === index}
              className="group flex h-6 min-w-6 items-center justify-center px-0.5"
            >
              <span
                className={`block h-1.5 rounded-full transition-all ${i === index ? "w-5 bg-white" : "w-1.5 bg-white/50 group-hover:bg-white/80"}`}
              />
            </button>
          ))}
        </div>
        <button type="button" onClick={() => go(index + 1)} className="rounded-full p-1.5 hover:bg-white/15" aria-label="Next image">
          <ChevronDownIcon width={16} height={16} className="-rotate-90" />
        </button>
      </div>
    </>
  );
}
