import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowUp } from "lucide-react";
import {
  DISPLAY_FONT,
  getLookPhoto,
  INK,
  LOOKS,
  SERIF_FONT,
  STONE,
} from "./looks-data";
import { MagneticLookCursor } from "./magnetic-look-cursor";

gsap.registerPlugin(ScrollTrigger);

export type MinimalParallaxGalleryProps = {
  activeIndex: number;
  onLookChange: (index: number) => void;
  onPourInHero: (index: number) => void;
};

export function MinimalParallaxGallery({
  activeIndex,
  onLookChange,
  onPourInHero,
}: MinimalParallaxGalleryProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const scrollWrapRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLSpanElement>(null);
  const stRef = useRef<ScrollTrigger | null>(null);

  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const onLookChangeRef = useRef(onLookChange);
  onLookChangeRef.current = onLookChange;

  const isProgrammaticJumpRef = useRef(false);
  const jumpTimerRef = useRef<number | null>(null);

  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const activeLook = LOOKS[activeIndex];

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const markFailed = (id: string) => {
    setFailedImages((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  };

  /* Smooth programmatic scroll to a panel along the horizontal scroll span */
  const jumpToPanel = useCallback((index: number) => {
    const clamped = Math.max(0, Math.min(LOOKS.length - 1, index));
    activeIndexRef.current = clamped;
    onLookChangeRef.current(clamped);

    const st = stRef.current;
    if (st) {
      isProgrammaticJumpRef.current = true;
      if (jumpTimerRef.current) window.clearTimeout(jumpTimerRef.current);

      const ratio = LOOKS.length > 1 ? clamped / (LOOKS.length - 1) : 0;
      const targetY = st.start + (st.end - st.start) * ratio;

      window.scrollTo({ top: targetY, behavior: "smooth" });
      jumpTimerRef.current = window.setTimeout(() => {
        isProgrammaticJumpRef.current = false;
      }, 900);
      return;
    }

    const panel = document.getElementById(`gallery-panel-${LOOKS[clamped].key}`);
    panel?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
  }, []);

  /* Forward genuine horizontal trackpad swipes (deltaX) into horizontal progress */
  useEffect(() => {
    if (reducedMotion) return;
    const pin = pinRef.current;
    if (!pin) return;

    const onWheel = (e: WheelEvent) => {
      const st = stRef.current;
      if (!st || !st.isActive) return;
      if (e.ctrlKey) return;

      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 2) {
        const atStart = st.progress <= 0.001 && e.deltaX < 0;
        const atEnd = st.progress >= 0.999 && e.deltaX > 0;
        if (!atStart && !atEnd) {
          e.preventDefault();
          window.scrollBy({ top: e.deltaX, behavior: "instant" as ScrollBehavior });
        }
      }
    };

    pin.addEventListener("wheel", onWheel, { passive: false });
    return () => pin.removeEventListener("wheel", onWheel);
  }, [reducedMotion]);

  /* Keyboard arrow navigation when focused inside the gallery */
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const onKey = (e: KeyboardEvent) => {
      if (!section.contains(document.activeElement)) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        jumpToPanel((activeIndexRef.current + 1) % LOOKS.length);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        jumpToPanel((activeIndexRef.current - 1 + LOOKS.length) % LOOKS.length);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [jumpToPanel]);

  /* Sticky scroll driver — zero GSAP pin-spacer DOM mutations so React
     reconciliation stays rock-solid, with smooth edge-damped start physics. */
  useLayoutEffect(() => {
    const section = sectionRef.current;
    const scrollWrap = scrollWrapRef.current;
    const pin = pinRef.current;
    const track = trackRef.current;
    if (!section || !scrollWrap || !pin || !track) return;

    if (reducedMotion) {
      scrollWrap.style.height = "auto";
      gsap.set(track, { clearProps: "transform" });
      return;
    }

    let lastHeight = -1;
    const syncHeight = () => {
      const distance = Math.max(1, track.scrollWidth - pin.clientWidth);
      const nextHeight = pin.clientHeight + distance;
      if (Math.abs(nextHeight - lastHeight) > 1) {
        lastHeight = nextHeight;
        scrollWrap.style.height = `${nextHeight}px`;
        return true;
      }
      return false;
    };

    syncHeight();

    const ctx = gsap.context(() => {
      const getDistance = () =>
        Math.max(1, track.scrollWidth - pin.clientWidth);

      const skewTo = gsap.quickTo(track, "skewX", {
        duration: 0.48,
        ease: "power3.out",
      });
      let settleTimer: number | null = null;

      /* Master horizontal scroll tween driven by sticky wrapper height */
      const horizontalTween = gsap.to(track, {
        x: () => -getDistance(),
        ease: "none",
        scrollTrigger: {
          trigger: scrollWrap,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.65,
          invalidateOnRefresh: true,
          onRefreshInit: () => {
            syncHeight();
          },
          onUpdate: (self) => {
            if (progressBarRef.current) {
              gsap.set(progressBarRef.current, {
                scaleX: Math.max(0, Math.min(1, self.progress)),
              });
            }

            // Smoothly ramp velocity lean down to 0 at start/end edges so
            // entering or exiting the horizontal section never twitches.
            const edgeFade = Math.min(
              1,
              self.progress * 10,
              (1 - self.progress) * 10,
            );
            const rawSkew = (self.getVelocity() / -1800) * edgeFade;
            const clampedSkew = gsap.utils.clamp(-1.25, 1.25, rawSkew);
            skewTo(clampedSkew);
            if (settleTimer) window.clearTimeout(settleTimer);
            settleTimer = window.setTimeout(() => skewTo(0), 100);

            // Two-way live sync back to active look & hero
            if (!isProgrammaticJumpRef.current) {
              const idx = Math.min(
                LOOKS.length - 1,
                Math.max(0, Math.round(self.progress * (LOOKS.length - 1))),
              );
              if (idx !== activeIndexRef.current) {
                activeIndexRef.current = idx;
                onLookChangeRef.current(idx);
              }
            }
          },
        },
      });

      stRef.current = horizontalTween.scrollTrigger ?? null;

      // Multi-layer horizontal parallax anchored cleanly so Panel 01 rests poised
      const panels = gsap.utils.toArray<HTMLElement>(".mpg-h-panel", track);
      panels.forEach((panel, index) => {
        const isFirst = index === 0;
        const portraitInner = panel.querySelector<HTMLElement>(".mpg-h-portrait-inner");
        const macroPlate = panel.querySelector<HTMLElement>(".mpg-h-macro");
        const title = panel.querySelector<HTMLElement>(".mpg-h-title");
        const numeral = panel.querySelector<HTMLElement>(".mpg-h-numeral");
        const aperture = panel.querySelector<HTMLElement>(".mpg-h-aperture");

        if (aperture && !isFirst) {
          gsap.fromTo(
            aperture,
            { clipPath: "inset(0% 7% 0% 7%)" },
            {
              clipPath: "inset(0% 0% 0% 0%)",
              ease: "none",
              scrollTrigger: {
                trigger: panel,
                containerAnimation: horizontalTween,
                start: "left 96%",
                end: "center 56%",
                scrub: true,
              },
            },
          );
        }

        if (portraitInner) {
          gsap.fromTo(
            portraitInner,
            { xPercent: isFirst ? 0 : -6, scale: 1.14 },
            {
              xPercent: 6,
              scale: 1.14,
              ease: "none",
              scrollTrigger: {
                trigger: panel,
                containerAnimation: horizontalTween,
                start: isFirst ? "center center" : "left right",
                end: "right left",
                scrub: true,
              },
            },
          );
        }

        if (title) {
          gsap.fromTo(
            title,
            { xPercent: isFirst ? 0 : 7 },
            {
              xPercent: -7,
              ease: "none",
              scrollTrigger: {
                trigger: panel,
                containerAnimation: horizontalTween,
                start: isFirst ? "center center" : "left right",
                end: "right left",
                scrub: true,
              },
            },
          );
        }

        if (numeral) {
          gsap.fromTo(
            numeral,
            { x: isFirst ? 0 : -16, y: isFirst ? 0 : 8 },
            {
              x: 16,
              y: -8,
              ease: "none",
              scrollTrigger: {
                trigger: panel,
                containerAnimation: horizontalTween,
                start: isFirst ? "center center" : "left right",
                end: "right left",
                scrub: true,
              },
            },
          );
        }

        if (macroPlate) {
          gsap.fromTo(
            macroPlate,
            { x: isFirst ? 0 : 26, y: isFirst ? 0 : 12, scale: 1.03 },
            {
              x: -26,
              y: -12,
              scale: 1,
              ease: "none",
              scrollTrigger: {
                trigger: panel,
                containerAnimation: horizontalTween,
                start: isFirst ? "center center" : "left right",
                end: "right left",
                scrub: true,
              },
            },
          );
        }
      });

      return () => {
        if (settleTimer) window.clearTimeout(settleTimer);
        stRef.current = null;
      };
    }, section);

    // Only refresh ScrollTrigger when real layout dimensions change (never mid-scroll timer)
    const ro = new ResizeObserver(() => {
      if (syncHeight()) ScrollTrigger.refresh();
    });
    ro.observe(pin);
    ro.observe(track);

    return () => {
      ro.disconnect();
      if (jumpTimerRef.current) window.clearTimeout(jumpTimerRef.current);
      ctx.revert();
    };
  }, [reducedMotion]);

  return (
    <section
      ref={sectionRef}
      id="lookbook-gallery"
      aria-label="Ixora horizontal lookbook gallery"
      className="relative w-full transition-colors duration-700"
      style={{
        backgroundColor: activeLook.tintBg,
        color: INK,
        fontFamily: DISPLAY_FONT,
      }}
    >
      {/* Dedicated Scroll Driver */}
      <div ref={scrollWrapRef} className="relative w-full">
        <div
          ref={pinRef}
          className={`sticky top-0 flex h-[100svh] min-h-[580px] w-full flex-col justify-between overflow-hidden border-t border-[#17140f]/10 ${
            reducedMotion ? "overflow-x-auto snap-x snap-mandatory" : ""
          }`}
        >
          {/* Minimal top hairline progress strip */}
          <div className="pointer-events-none relative z-30 flex items-center justify-between gap-4 px-6 pt-5 sm:px-10 md:px-14 md:pt-7">
            <span
              className="text-[12px] font-medium tabular-nums tracking-[0.04em] transition-colors duration-500"
              style={{ color: activeLook.word }}
            >
              {activeLook.number} / 0{LOOKS.length}
            </span>

            <div className="relative h-[1.5px] w-[min(320px,38vw)] overflow-hidden bg-[#17140f]/15">
              <span
                ref={progressBarRef}
                className="absolute inset-0 block origin-left scale-x-0 transition-colors duration-500 will-change-transform"
                style={{ backgroundColor: activeLook.word }}
              />
            </div>

            <button
              type="button"
              onClick={() => onPourInHero(activeIndex)}
              data-magnetic
              data-cursor-tone={activeLook.word}
              className="pointer-events-auto inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap text-[12px] font-medium text-[#17140f] transition-opacity hover:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f]"
            >
              <span>Top</span>
              <ArrowUp className="h-3.5 w-3.5" style={{ color: activeLook.word }} />
            </button>
          </div>

          {/* Horizontal Panels Track */}
          <div
            ref={trackRef}
            className="flex h-full w-max flex-1 flex-nowrap items-center gap-12 px-[calc(50vw-min(43vw,420px))] will-change-transform sm:gap-16 md:gap-20 lg:gap-24"
          >
            {LOOKS.map((look, index) => {
              const isEven = index % 2 === 1;
              const bareId = `bare-${look.key}`;
              const bloomId = `bloom-${look.key}`;
              const macroId = `macro-${look.key}`;

              return (
                <article
                  key={look.key}
                  id={`gallery-panel-${look.key}`}
                  className={`mpg-h-panel relative flex h-full w-[min(86vw,840px)] shrink-0 items-center justify-center py-6 ${
                    reducedMotion ? "snap-center" : ""
                  }`}
                >
                  <div
                    className={`relative flex h-full max-h-[76svh] w-full flex-col justify-center ${
                      isEven ? "md:translate-y-2" : "md:-translate-y-2"
                    }`}
                  >
                    {/* Giant drifting chapter numeral + monumental look name */}
                    <div
                      className={`pointer-events-none relative z-20 flex flex-col ${
                        isEven ? "items-start md:items-end" : "items-start"
                      }`}
                    >
                      <span
                        className="mpg-h-numeral mb-1 block text-[clamp(0.95rem,1.4vw,1.2rem)] font-medium tabular-nums tracking-[0.05em] will-change-transform"
                        style={{ color: look.word }}
                      >
                        {look.number}
                      </span>
                      <h2
                        className="mpg-h-title select-none whitespace-nowrap text-[clamp(3.2rem,8.8vw,8.4rem)] leading-[0.82] tracking-[-0.035em] will-change-transform"
                        style={{
                          fontFamily: SERIF_FONT,
                          color: look.word,
                        }}
                      >
                        {look.name}
                      </h2>
                    </div>

                    {/* Bare-to-Bloom Portrait + Floating Macro Plate */}
                    <div className="relative z-10 -mt-3 flex w-full flex-col sm:-mt-5 md:-mt-7">
                      <div className="relative w-full">
                        {/* Primary Clickable Bare-to-Bloom Portrait */}
                        <button
                          type="button"
                          onClick={() => onPourInHero(index)}
                          aria-label={`Pour ${look.name} in hero`}
                          data-cursor-label={`Pour ${look.name}`}
                          data-cursor-kind="image"
                          data-cursor-tone={look.word}
                          className="mpg-h-aperture group relative block aspect-[4/3] w-full cursor-none overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f] focus-visible:ring-offset-4 sm:aspect-[16/10] md:h-[52svh] md:aspect-auto [@media(hover:none)]:cursor-pointer"
                          style={{ backgroundColor: look.tintBg }}
                        >
                          <div className="mpg-h-portrait-inner relative h-full w-full will-change-transform">
                            {failedImages[bareId] && failedImages[bloomId] ? (
                              <div
                                className="flex h-full w-full items-end justify-between p-8"
                                style={{
                                  background: `linear-gradient(155deg, ${look.tintBg}, ${look.palette[0]}30)`,
                                }}
                              >
                                <span
                                  className="text-5xl"
                                  style={{ fontFamily: SERIF_FONT, color: look.word }}
                                >
                                  {look.name}
                                </span>
                                <span
                                  className="text-base tabular-nums"
                                  style={{ color: STONE }}
                                >
                                  {look.number}
                                </span>
                              </div>
                            ) : (
                              <>
                                {!failedImages[bareId] && (
                                  <img
                                    src={getLookPhoto(look.key, "bare", 1200)}
                                    alt={`${look.name} bare portrait`}
                                    referrerPolicy="no-referrer"
                                    onError={() => markFailed(bareId)}
                                    className="absolute inset-0 h-full w-full object-cover object-[50%_28%] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
                                  />
                                )}
                                {!failedImages[bloomId] && (
                                  <img
                                    src={getLookPhoto(look.key, "bloom", 1200)}
                                    alt={`${look.name} full bloom look`}
                                    referrerPolicy="no-referrer"
                                    onError={() => markFailed(bloomId)}
                                    className="absolute inset-0 h-full w-full object-cover object-[50%_28%] opacity-0 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06] group-hover:opacity-100"
                                  />
                                )}
                              </>
                            )}
                          </div>
                        </button>

                        {/* Floating Silent Macro Botanical Plate */}
                        <div
                          onClick={() => onPourInHero(index)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onPourInHero(index);
                            }
                          }}
                          aria-label={`View ${look.name} pigment macro in hero`}
                          data-cursor-label={look.name}
                          data-cursor-kind="macro"
                          data-cursor-tone={look.word}
                          className={`mpg-h-macro group absolute bottom-[-1.75rem] z-20 aspect-[4/3] w-[36%] max-w-[250px] cursor-none overflow-hidden bg-[#f6f4f1] p-1.5 shadow-[0_24px_60px_-28px_rgba(23,20,15,0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f] sm:w-[32%] md:bottom-[-2.25rem] md:w-[31%] md:p-2 will-change-transform [@media(hover:none)]:cursor-pointer ${
                            isEven ? "right-[3%] md:right-[-1.5%]" : "left-[3%] md:left-[-1.5%]"
                          }`}
                        >
                          <div className="relative h-full w-full overflow-hidden">
                            {failedImages[macroId] ? (
                              <div
                                className="h-full w-full"
                                style={{
                                  background: `linear-gradient(135deg, ${look.palette[0]}40, ${look.palette[2]}25)`,
                                }}
                              />
                            ) : (
                              <img
                                src={look.macroImage}
                                alt={look.macroAlt}
                                referrerPolicy="no-referrer"
                                onError={() => markFailed(macroId)}
                                className="h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.07]"
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Minimal bottom 4-segment horizontal switcher matching hero bar */}
          <div className="relative z-30 flex items-center justify-center gap-4 px-6 pb-5 sm:px-10 md:pb-7">
            <div
              className="flex w-[min(420px,78vw)] gap-2"
              role="tablist"
              aria-label="Jump to look"
            >
              {LOOKS.map((look, i) => {
                const isCurrent = i === activeIndex;
                return (
                  <button
                    key={look.key}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    onClick={() => jumpToPanel(i)}
                    className="group flex min-h-[40px] flex-1 flex-col items-start justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f]"
                  >
                    <span
                      className="whitespace-nowrap text-[11px] tabular-nums transition-colors duration-300"
                      style={{
                        color: isCurrent ? look.word : STONE,
                        fontWeight: isCurrent ? 600 : 400,
                      }}
                    >
                      {look.number} <span className="hidden sm:inline">{look.name}</span>
                    </span>
                    <span className="relative block h-[2px] w-full overflow-hidden bg-[#17140f]/18">
                      <span
                        className="absolute inset-0 block origin-left transition-transform duration-500"
                        style={{
                          backgroundColor: look.swatch,
                          transform: i <= activeIndex ? "scaleX(1)" : "scaleX(0)",
                        }}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <MagneticLookCursor
        containerRef={sectionRef}
        accentColor={activeLook.word}
        swatchColor={activeLook.swatch}
      />
    </section>
  );
}

export default MinimalParallaxGallery;
