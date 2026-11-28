"use client";

import { useEffect } from "react";

/**
 * Site-wide scroll motion, driven by data attributes so section components stay
 * server-rendered:
 *
 *   data-hero-bg       hero slideshow layer: parallax on scroll
 *   data-reveal        fades/rises in when scrolled into view (batched)
 *   data-stagger       children rise in one after another
 *   data-split         heading lines slide up from a mask (SplitText)
 *   data-clip          image wipes open from the bottom
 *   data-parallax="n"  drifts n% vertically while scrolling (needs an oversized child)
 *   data-count         number counts up from 0
 *   data-progress      bar that fills as its section scrolls past
 *
 * Performance / robustness rules:
 * - GSAP is not part of the startup bundle. It is imported on demand once the page
 *   has loaded and the browser is idle, so it never competes with first paint.
 * - Nothing is ever hidden waiting for JavaScript. Content is plain visible HTML;
 *   when GSAP arrives it only animates elements that are still below the viewport.
 *   Anything already on screen (or scrolled past) is left exactly as it is.
 * - Nothing runs under prefers-reduced-motion.
 */
export function Animations() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let cancelled = false;
    let teardown: (() => void) | undefined;
    let idleId: number | undefined;

    const start = async () => {
      const [{ default: gsap }, { ScrollTrigger }, { SplitText }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
        import("gsap/SplitText"),
      ]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger, SplitText);

      /** True only for elements entirely below the current viewport: the only ones we animate in. */
      const below = (el: Element) => el.getBoundingClientRect().top > window.innerHeight;
      const splits: { revert: () => void }[] = [];

      const ctx = gsap.context(() => {
        /* Hero background parallax (transform only, never hides anything) */
        gsap.to("[data-hero-bg]", {
          yPercent: 14,
          ease: "none",
          scrollTrigger: { trigger: "#home", start: "top top", end: "bottom top", scrub: true },
        });

        /* Scroll reveals */
        const reveals = gsap.utils.toArray<HTMLElement>("[data-reveal]").filter(below);
        gsap.set(reveals, { autoAlpha: 0, y: 24 });
        ScrollTrigger.batch(reveals, {
          start: "top 96%",
          once: true,
          interval: 0.05,
          onEnter: (els) => {
            // A fast scroll can pass many triggers at once: show the ones already scrolled
            // past instantly so on-screen elements don't queue behind them.
            const past = (el: Element) => el.getBoundingClientRect().bottom < 0;
            gsap.set(els.filter(past), { autoAlpha: 1, y: 0, overwrite: true });
            gsap.to(els.filter((el) => !past(el)), { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.06, ease: "power2.out", overwrite: true });
          },
        });

        gsap.utils.toArray<HTMLElement>("[data-stagger]").filter(below).forEach((group) => {
          gsap.fromTo(
            group.children,
            { autoAlpha: 0, y: 20 },
            { autoAlpha: 1, y: 0, duration: 0.45, stagger: 0.05, ease: "power2.out", scrollTrigger: { trigger: group, start: "top 95%", once: true } },
          );
        });

        /* Headings: lines slide up from behind a mask */
        gsap.utils.toArray<HTMLElement>("[data-split]").filter(below).forEach((el) => {
          splits.push(
            SplitText.create(el, {
              type: "lines",
              mask: "lines",
              autoSplit: true,
              onSplit: (self) =>
                gsap.from(self.lines, {
                  yPercent: 110,
                  duration: 0.6,
                  stagger: 0.06,
                  ease: "power3.out",
                  scrollTrigger: { trigger: el, start: "top 96%", once: true },
                }),
            }),
          );
        });

        /* Image wipes */
        gsap.utils.toArray<HTMLElement>("[data-clip]").filter(below).forEach((el) => {
          const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: "top 95%", once: true } });
          tl.fromTo(el, { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.7, ease: "power3.out" });
          const img = el.querySelector("img");
          if (img) tl.from(img, { scale: 1.15, duration: 0.9, ease: "power2.out" }, 0);
        });

        /* Parallax (transform only) */
        gsap.utils.toArray<HTMLElement>("[data-parallax]").forEach((el) => {
          const amount = Number(el.dataset.parallax) || 10;
          gsap.fromTo(
            el,
            { yPercent: -amount },
            { yPercent: amount, ease: "none", scrollTrigger: { trigger: el.parentElement, start: "top bottom", end: "bottom top", scrub: true } },
          );
        });

        /* Counters */
        gsap.utils.toArray<HTMLElement>("[data-count]").filter(below).forEach((el) => {
          const end = Number(el.dataset.count);
          if (!Number.isFinite(end)) return;
          const counter = { v: 0 };
          el.textContent = "0";
          gsap.to(counter, {
            v: end,
            duration: 1,
            ease: "power2.out",
            onUpdate: () => {
              el.textContent = String(Math.round(counter.v));
            },
            scrollTrigger: { trigger: el, start: "top 95%", once: true },
          });
        });

        /* Progress bars */
        gsap.utils.toArray<HTMLElement>("[data-progress]").forEach((el) => {
          gsap.fromTo(
            el,
            { scaleX: 0 },
            { scaleX: 1, ease: "none", transformOrigin: "left center", scrollTrigger: { trigger: el.parentElement, start: "top 80%", end: "bottom 50%", scrub: 0.6 } },
          );
        });
      });

      // Trigger positions are measured once; anything that changes page height afterwards
      // (floor-plan view switch, FAQ accordion, late images/fonts) would leave triggers
      // below it stale. Re-measure when the page height changes, once scrolling has
      // stopped (refreshing mid-scroll would cancel an in-progress smooth scroll).
      let timer: ReturnType<typeof setTimeout> | undefined;
      let pending = false;
      let lastHeight = document.body.scrollHeight;
      const flush = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          pending = false;
          const h = document.body.scrollHeight;
          if (h !== lastHeight) {
            lastHeight = h;
            ScrollTrigger.refresh();
          }
        }, 150);
      };
      const refresh = () => {
        pending = true;
        flush();
      };
      const onScroll = () => pending && flush();
      const ro = new ResizeObserver(refresh);
      ro.observe(document.body);
      window.addEventListener("scroll", onScroll, { passive: true });

      teardown = () => {
        ro.disconnect();
        clearTimeout(timer);
        window.removeEventListener("scroll", onScroll);
        splits.forEach((s) => s.revert());
        ctx.revert();
      };
    };

    // Start once the page has loaded and the browser is idle, so GSAP never delays first paint.
    const kick = () => {
      if ("requestIdleCallback" in window) idleId = window.requestIdleCallback(() => void start(), { timeout: 2500 });
      else idleId = globalThis.setTimeout(() => void start(), 300) as unknown as number;
    };
    if (document.readyState === "complete") kick();
    else window.addEventListener("load", kick, { once: true });

    return () => {
      cancelled = true;
      window.removeEventListener("load", kick);
      if (idleId !== undefined) {
        if ("cancelIdleCallback" in window) window.cancelIdleCallback(idleId);
        clearTimeout(idleId);
      }
      teardown?.();
    };
  }, []);

  return null;
}
