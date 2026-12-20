import { useEffect, useRef, useState } from "react";
import gsap from "gsap";

export type MagneticLookCursorProps = {
  containerRef: React.RefObject<HTMLElement | null>;
  accentColor: string;
  swatchColor: string;
};

/**
 * Quiet-luxury editorial optical cursor driven by gsap.quickTo.
 * Zero black fills, zero text, zero arrows — morphs smoothly between a
 * whisper-thin hairline ring, a frosted double-rim portrait lens, and a
 * soft translucent pigment droplet over macro studies.
 */
export function MagneticLookCursor({
  containerRef,
  accentColor,
  swatchColor,
}: MagneticLookCursorProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRingRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);

  const accentRef = useRef(accentColor);
  const swatchRef = useRef(swatchColor);
  accentRef.current = accentColor;
  swatchRef.current = swatchColor;

  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setEnabled(fine.matches && !reduced.matches);
    update();
    fine.addEventListener("change", update);
    reduced.addEventListener("change", update);
    return () => {
      fine.removeEventListener("change", update);
      reduced.removeEventListener("change", update);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const container = containerRef.current;
    const outer = outerRef.current;
    const innerRing = innerRingRef.current;
    const dot = dotRef.current;
    if (!container || !outer || !innerRing || !dot) return;

    let active = false;
    let lastX = -100;
    let lastY = -100;
    let scrollRaf = 0;
    let currentMode: "idle" | "image" | "macro" | "button" = "idle";
    let currentTone = accentRef.current;
    let magneticTarget: HTMLElement | null = null;
    let magX: gsap.QuickToFunc | null = null;
    let magY: gsap.QuickToFunc | null = null;

    gsap.set([outer, innerRing, dot], { xPercent: -50, yPercent: -50, opacity: 0 });
    gsap.set(outer, {
      width: 30,
      height: 30,
      scale: 0.6,
      backgroundColor: "rgba(246, 244, 241, 0)",
      borderColor: swatchRef.current,
    });
    gsap.set(innerRing, {
      width: 52,
      height: 52,
      scale: 0.5,
      borderColor: "rgba(246, 244, 241, 0.72)",
    });
    gsap.set(dot, {
      width: 5,
      height: 5,
      scale: 0.8,
      rotation: 0,
      backgroundColor: swatchRef.current,
    });

    // Subtle layered inertia for a serene optical feel
    const outerX = gsap.quickTo(outer, "x", { duration: 0.4, ease: "power3.out" });
    const outerY = gsap.quickTo(outer, "y", { duration: 0.4, ease: "power3.out" });
    const innerX = gsap.quickTo(innerRing, "x", { duration: 0.28, ease: "power3.out" });
    const innerY = gsap.quickTo(innerRing, "y", { duration: 0.28, ease: "power3.out" });
    const dotX = gsap.quickTo(dot, "x", { duration: 0.12, ease: "power2.out" });
    const dotY = gsap.quickTo(dot, "y", { duration: 0.12, ease: "power2.out" });

    const releaseMagnetic = () => {
      if (magneticTarget) {
        magX?.(0);
        magY?.(0);
        magneticTarget = null;
        magX = null;
        magY = null;
      }
    };

    const hexToRgba = (hex: string, alpha: number) => {
      const clean = hex.replace("#", "");
      if (clean.length !== 6) return `rgba(246, 244, 241, ${alpha})`;
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    };

    const applyMode = (
      mode: "idle" | "image" | "macro" | "button",
      tone: string,
    ) => {
      if (mode === currentMode && tone === currentTone) return;
      currentMode = mode;
      currentTone = tone;

      if (mode === "image") {
        // Frosted optical double-rim lens letting the bloom photo shine through
        gsap.to(outer, {
          width: 82,
          height: 82,
          scale: 1,
          backgroundColor: "rgba(246, 244, 241, 0.14)",
          borderColor: "rgba(246, 244, 241, 0.85)",
          borderWidth: 1,
          backdropFilter: "blur(2.5px) brightness(1.06)",
          boxShadow: `0 8px 30px -12px ${hexToRgba(tone, 0.45)}`,
          duration: 0.42,
          ease: "power3.out",
          overwrite: "auto",
        });
        gsap.to(innerRing, {
          width: 58,
          height: 58,
          scale: 1,
          opacity: 0.85,
          borderColor: hexToRgba(tone, 0.72),
          duration: 0.36,
          ease: "power3.out",
          overwrite: "auto",
        });
        gsap.to(dot, {
          width: 5,
          height: 5,
          scale: 1,
          opacity: 0.95,
          rotation: 45,
          borderRadius: 1,
          backgroundColor: "#f6f4f1",
          duration: 0.28,
          ease: "power3.out",
          overwrite: "auto",
        });
      } else if (mode === "macro") {
        // Translucent pigment nectar droplet tinted softly to the look
        gsap.to(outer, {
          width: 62,
          height: 62,
          scale: 1,
          backgroundColor: hexToRgba(tone, 0.16),
          borderColor: hexToRgba(tone, 0.82),
          borderWidth: 1,
          backdropFilter: "blur(2px) saturate(1.15)",
          boxShadow: `0 10px 26px -10px ${hexToRgba(tone, 0.5)}`,
          duration: 0.36,
          ease: "power3.out",
          overwrite: "auto",
        });
        gsap.to(innerRing, {
          width: 40,
          height: 40,
          scale: 1,
          opacity: 0.55,
          borderColor: "rgba(246, 244, 241, 0.78)",
          duration: 0.3,
          ease: "power3.out",
          overwrite: "auto",
        });
        gsap.to(dot, {
          width: 6,
          height: 6,
          scale: 1,
          opacity: 1,
          rotation: 0,
          borderRadius: 999,
          backgroundColor: tone,
          duration: 0.24,
          ease: "power3.out",
          overwrite: "auto",
        });
      } else if (mode === "button") {
        gsap.to(outer, {
          width: 46,
          height: 46,
          scale: 1,
          backgroundColor: hexToRgba(tone, 0.06),
          borderColor: hexToRgba(tone, 0.78),
          borderWidth: 1,
          backdropFilter: "blur(0px) brightness(1)",
          boxShadow: "0 0 0 0 rgba(0,0,0,0)",
          duration: 0.28,
          ease: "power3.out",
          overwrite: "auto",
        });
        gsap.to(innerRing, {
          scale: 0.4,
          opacity: 0,
          duration: 0.18,
          overwrite: "auto",
        });
        gsap.to(dot, {
          width: 4,
          height: 4,
          scale: 1,
          opacity: 0.9,
          rotation: 0,
          borderRadius: 999,
          backgroundColor: tone,
          duration: 0.2,
          overwrite: "auto",
        });
      } else {
        gsap.to(outer, {
          width: 30,
          height: 30,
          scale: 1,
          backgroundColor: "rgba(246, 244, 241, 0)",
          borderColor: swatchRef.current,
          borderWidth: 1,
          backdropFilter: "blur(0px) brightness(1)",
          boxShadow: "0 0 0 0 rgba(0,0,0,0)",
          duration: 0.3,
          ease: "power3.out",
          overwrite: "auto",
        });
        gsap.to(innerRing, {
          scale: 0.4,
          opacity: 0,
          duration: 0.18,
          overwrite: "auto",
        });
        gsap.to(dot, {
          width: 4,
          height: 4,
          scale: 1,
          opacity: 1,
          rotation: 0,
          borderRadius: 999,
          backgroundColor: swatchRef.current,
          duration: 0.22,
          overwrite: "auto",
        });
      }
    };

    const inspectTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) {
        releaseMagnetic();
        applyMode("idle", accentRef.current);
        return;
      }

      if (!container.contains(target)) {
        if (active) {
          active = false;
          releaseMagnetic();
          gsap.to([outer, innerRing, dot], {
            opacity: 0,
            scale: 0.5,
            duration: 0.22,
            overwrite: "auto",
          });
        }
        return;
      }

      const cursorZone = target.closest<HTMLElement>("[data-cursor-kind]");
      const button = target.closest<HTMLElement>("button, a, [data-magnetic]");

      if (cursorZone) {
        const tone = cursorZone.dataset.cursorTone || accentRef.current;
        const kind = cursorZone.dataset.cursorKind === "macro" ? "macro" : "image";
        releaseMagnetic();
        applyMode(kind, tone);
        return;
      }

      if (button) {
        if (button !== magneticTarget && button.hasAttribute("data-magnetic")) {
          releaseMagnetic();
          magneticTarget = button;
          magX = gsap.quickTo(button, "x", { duration: 0.32, ease: "power3.out" });
          magY = gsap.quickTo(button, "y", { duration: 0.32, ease: "power3.out" });
        }
        applyMode("button", button.dataset.cursorTone || accentRef.current);
        return;
      }

      releaseMagnetic();
      applyMode("idle", accentRef.current);
    };

    const showAt = (x: number, y: number, target: EventTarget | null) => {
      active = true;
      lastX = x;
      lastY = y;
      gsap.set([outer, innerRing, dot], { x, y });
      gsap.to(outer, { opacity: 1, scale: 1, duration: 0.24, ease: "power2.out" });
      gsap.to(dot, { opacity: 1, scale: 1, duration: 0.2, ease: "power2.out" });
      inspectTarget(target);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      lastX = e.clientX;
      lastY = e.clientY;
      if (!active) {
        showAt(e.clientX, e.clientY, e.target);
        return;
      }
      outerX(e.clientX);
      outerY(e.clientY);
      innerX(e.clientX);
      innerY(e.clientY);
      dotX(e.clientX);
      dotY(e.clientY);

      if (magneticTarget && magX && magY) {
        const rect = magneticTarget.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        magX(Math.max(-9, Math.min(9, (e.clientX - cx) * 0.2)));
        magY(Math.max(-7, Math.min(7, (e.clientY - cy) * 0.2)));
      }
      inspectTarget(e.target);
    };

    const onLeave = () => {
      active = false;
      releaseMagnetic();
      gsap.to([outer, innerRing, dot], {
        opacity: 0,
        scale: 0.5,
        duration: 0.22,
        ease: "power2.out",
        overwrite: "auto",
      });
    };

    const onScroll = () => {
      if (!active || lastX < 0 || lastY < 0 || scrollRaf) return;
      scrollRaf = window.requestAnimationFrame(() => {
        scrollRaf = 0;
        inspectTarget(document.elementFromPoint(lastX, lastY));
      });
    };

    container.addEventListener("pointermove", onMove, { passive: true });
    container.addEventListener("pointerleave", onLeave);
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      releaseMagnetic();
      if (scrollRaf) window.cancelAnimationFrame(scrollRaf);
      container.removeEventListener("pointermove", onMove);
      container.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("scroll", onScroll);
    };
  }, [enabled, containerRef]);

  // Smoothly harmonize idle accent color with active look
  useEffect(() => {
    if (!enabled) return;
    if (dotRef.current && outerRef.current) {
      gsap.to(dotRef.current, {
        backgroundColor: swatchColor,
        duration: 0.45,
        ease: "power2.out",
      });
      gsap.to(outerRef.current, {
        borderColor: swatchColor,
        duration: 0.45,
        ease: "power2.out",
      });
    }
  }, [swatchColor, enabled]);

  if (!enabled) return null;

  return (
    <>
      <div
        ref={outerRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-50 h-[30px] w-[30px] rounded-full border will-change-transform"
        style={{ borderColor: swatchColor }}
      />
      <div
        ref={innerRingRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-50 h-[52px] w-[52px] rounded-full border will-change-transform"
        style={{ borderColor: "rgba(246, 244, 241, 0.72)" }}
      />
      <div
        ref={dotRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-50 h-[4px] w-[4px] rounded-full will-change-transform"
        style={{ backgroundColor: swatchColor }}
      />
    </>
  );
}
