import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowUp } from "lucide-react";
import {
  DISPLAY_FONT,
  EDITORIAL_IMAGES,
  INK,
  LOOKS,
  SERIF_FONT,
  STONE,
} from "./looks-data";
import { MagneticLookCursor } from "./magnetic-look-cursor";

gsap.registerPlugin(ScrollTrigger);

const IRIS_EDITORIAL_IMAGES = EDITORIAL_IMAGES;

export type IrisCurtainRevealProps = {
  activeIndex: number;
  onLookChange: (index: number) => void;
  onPourInHero: (index: number) => void;
};

/* Smooth cubic-like easing matching the radial shutter rhythm */
const smoothStep = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function IrisCurtainReveal({
  activeIndex,
  onLookChange,
  onPourInHero,
}: IrisCurtainRevealProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const scrollWrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLButtonElement>(null);
  const progressBarRef = useRef<HTMLSpanElement>(null);
  const seamLeftRef = useRef<HTMLSpanElement>(null);
  const seamRightRef = useRef<HTMLSpanElement>(null);
  const macroFrameRef = useRef<HTMLDivElement>(null);
  const layerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const stripRefs = useRef<(HTMLDivElement | null)[][]>(
    LOOKS.map(() => [null, null, null]),
  );
  const stripImgRefs = useRef<(HTMLImageElement | null)[][]>(
    LOOKS.map(() => [null, null, null]),
  );
  const bareImgRefs = useRef<(HTMLImageElement | null)[]>([]);
  const macroImgRefs = useRef<(HTMLImageElement | null)[]>([]);
  const stRef = useRef<ScrollTrigger | null>(null);

  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const onLookChangeRef = useRef(onLookChange);
  onLookChangeRef.current = onLookChange;

  const isProgrammaticJumpRef = useRef(false);
  const jumpTimerRef = useRef<number | null>(null);

  const [chapterIndex, setChapterIndex] = useState(activeIndex);
  const [selectedPigmentIndex, setSelectedPigmentIndex] = useState(0);
  const [reducedBloom, setReducedBloom] = useState(true);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );

  // Keep chapter display in sync whenever external state switches look
  useEffect(() => {
    setChapterIndex(activeIndex);
  }, [activeIndex]);

  // Reset highlighted pigment swatch when look changes
  useEffect(() => {
    setSelectedPigmentIndex(0);
  }, [chapterIndex]);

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

  const currentLook = LOOKS[chapterIndex];
  const activePigment =
    currentLook.pigments[selectedPigmentIndex] ?? currentLook.pigments[0];

  /* Scroll straight to the peak-bloom window of any look beat */
  const jumpToLook = useCallback((index: number) => {
    const clamped = Math.max(0, Math.min(LOOKS.length - 1, index));
    activeIndexRef.current = clamped;
    setChapterIndex(clamped);
    onLookChangeRef.current(clamped);

    const st = stRef.current;
    if (st) {
      isProgrammaticJumpRef.current = true;
      if (jumpTimerRef.current) window.clearTimeout(jumpTimerRef.current);

      const seg = 1 / LOOKS.length;
      const targetProgress = Math.min(0.985, clamped * seg + seg * 0.78);
      const targetY = st.start + (st.end - st.start) * targetProgress;

      window.scrollTo({ top: targetY, behavior: "smooth" });
      jumpTimerRef.current = window.setTimeout(() => {
        isProgrammaticJumpRef.current = false;
      }, 950);
    }
  }, []);

  /* Keyboard Left/Right chapter navigation when focused inside this section */
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const onKey = (e: KeyboardEvent) => {
      if (!section.contains(document.activeElement)) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        jumpToLook((chapterIndex + 1) % LOOKS.length);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        jumpToLook((chapterIndex - 1 + LOOKS.length) % LOOKS.length);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chapterIndex, jumpToLook]);

  /* Sticky GSAP ScrollTrigger driver — zero pin:true DOM reparenting */
  useLayoutEffect(() => {
    const section = sectionRef.current;
    const scrollWrap = scrollWrapRef.current;
    if (!section || !scrollWrap || reducedMotion) {
      stRef.current = null;
      return;
    }

    const total = LOOKS.length;
    const seg = 1 / total;
    let lastShownIdx = activeIndexRef.current;

    const applyProgress = (rawP: number) => {
      const p = clamp01(rawP);

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${p})`;
      }

      // Compute which beat owns the viewport
      const activeBeat = Math.min(total - 1, Math.floor(p * total));
      const localP = clamp01((p - activeBeat * seg) / seg);

      let activeSeamOpacity = 0;

      for (let i = 0; i < total; i++) {
        const layer = layerRefs.current[i];
        const strips = stripRefs.current[i];
        const stripImgs = stripImgRefs.current[i];
        const bareImg = bareImgRefs.current[i];
        const macroImg = macroImgRefs.current[i];
        if (!layer || !strips) continue;

        const lp = (p - i * seg) / seg;

        // Layer curtain lift: Look 0 is always present; subsequent looks wipe upward cleanly
        if (i === 0) {
          layer.style.opacity = "1";
          layer.style.clipPath = "inset(0% 0% 0% 0%)";
        } else {
          const enterT = smoothStep(clamp01(lp / 0.22));
          layer.style.opacity = lp <= 0 ? "0" : "1";
          layer.style.clipPath = `inset(${((1 - enterT) * 100).toFixed(2)}% 0% 0% 0%)`;
        }

        // Macro botanical plate crossfades smoothly with the look curtain
        if (macroImg) {
          if (i === 0) {
            macroImg.style.opacity = "1";
          } else {
            const mFade = smoothStep(clamp01(lp / 0.22));
            macroImg.style.opacity = lp <= 0 ? "0" : lp >= 0.22 ? "1" : `${mFade}`;
          }
        }

        // Three staggered vertical editorial shutter strips (with slight overlap to prevent subpixel seams)
        // Look 0 starts mid-choreography so the split shutter is immediately recognizable
        const t0 =
          i === 0
            ? 0.22 + 0.78 * smoothStep(clamp01(lp / 0.54))
            : smoothStep(clamp01((lp - 0.18) / 0.42));
        const t1 =
          i === 0
            ? 0.46 + 0.54 * smoothStep(clamp01(lp / 0.48))
            : smoothStep(clamp01((lp - 0.24) / 0.42));
        const t2 =
          i === 0
            ? 0.1 + 0.9 * smoothStep(clamp01((lp - 0.04) / 0.58))
            : smoothStep(clamp01((lp - 0.3) / 0.42));

        const stripConfigs: Array<{
          t: number;
          clip: string;
          driftY: number;
        }> = [
          {
            t: t0,
            clip: `inset(0% 66.3% ${((1 - t0) * 100).toFixed(2)}% 0%)`,
            driftY: (1 - t0) * -26,
          },
          {
            t: t1,
            clip: `inset(${((1 - t1) * 100).toFixed(2)}% 33.1% 0% 33.1%)`,
            driftY: (1 - t1) * 26,
          },
          {
            t: t2,
            clip: `inset(0% 0% ${((1 - t2) * 100).toFixed(2)}% 66.3%)`,
            driftY: (1 - t2) * -22,
          },
        ];

        for (let s = 0; s < 3; s++) {
          const stripEl = strips[s];
          const stripImg = stripImgs[s];
          const cfg = stripConfigs[s];
          if (stripEl) {
            stripEl.style.clipPath = cfg.clip;
          }
          if (stripImg) {
            const scale = 1.075 - 0.075 * cfg.t;
            stripImg.style.transform = `translate3d(0, ${cfg.driftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
          }
        }

        // Subtle zoom settle on raw monochrome base study
        const settleT = smoothStep(clamp01(i === 0 ? lp / 0.62 : (lp - 0.12) / 0.62));
        if (bareImg) {
          bareImg.style.transform = `scale(${(1.06 - 0.06 * settleT).toFixed(4)})`;
        }

        // Show vertical guide seams strictly while the shutter blades are actively gliding
        if (i === activeBeat) {
          const avgOpen = (t0 + t1 + t2) / 3;
          const midWave = Math.sin(clamp01(avgOpen) * Math.PI);
          activeSeamOpacity = avgOpen > 0.96 ? 0 : Math.max(0.18, midWave * 0.85);
        }
      }

      if (seamLeftRef.current) {
        seamLeftRef.current.style.opacity = activeSeamOpacity.toFixed(3);
      }
      if (seamRightRef.current) {
        seamRightRef.current.style.opacity = activeSeamOpacity.toFixed(3);
      }

      // Macro botanical plate gently drifts opposite the shutter motion
      if (macroFrameRef.current) {
        const driftY = Math.sin(localP * Math.PI) * -22 + (p - 0.5) * -24;
        const driftRot = Math.sin(p * Math.PI * 3) * 1.4;
        macroFrameRef.current.style.transform = `translate3d(0, ${driftY.toFixed(
          2,
        )}px, 0) rotate(${driftRot.toFixed(2)}deg)`;
      }

      if (activeBeat !== lastShownIdx) {
        lastShownIdx = activeBeat;
        setChapterIndex(activeBeat);
      }

      if (!isProgrammaticJumpRef.current && activeBeat !== activeIndexRef.current) {
        activeIndexRef.current = activeBeat;
        onLookChangeRef.current(activeBeat);
      }
    };

    const ctx = gsap.context(() => {
      applyProgress(0);

      const st = ScrollTrigger.create({
        trigger: scrollWrap,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.45,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          applyProgress(self.progress);
        },
        onEnter: (self) => {
          const idx = Math.min(total - 1, Math.floor(clamp01(self.progress) * total));
          lastShownIdx = idx;
          setChapterIndex(idx);
          if (!isProgrammaticJumpRef.current && idx !== activeIndexRef.current) {
            activeIndexRef.current = idx;
            onLookChangeRef.current(idx);
          }
        },
      });

      stRef.current = st;
    }, section);

    // Refresh strictly on real layout resize — never on a mid-scroll timer
    const ro = new ResizeObserver(() => {
      ScrollTrigger.refresh();
    });
    ro.observe(scrollWrap);

    return () => {
      ro.disconnect();
      if (jumpTimerRef.current) window.clearTimeout(jumpTimerRef.current);
      stRef.current = null;
      ctx.revert();
    };
  }, [reducedMotion]);

  return (
    <section
      ref={sectionRef}
      id="iris-reveal"
      aria-label="Iris bare-to-bloom pigment reveal"
      className="relative w-full transition-colors duration-700"
      style={{
        backgroundColor: currentLook.tintBg,
        color: INK,
        fontFamily: DISPLAY_FONT,
      }}
    >
      {/* Dedicated sticky scroll driver (no GSAP pin-spacer mutation) */}
      <div
        ref={scrollWrapRef}
        className={`relative w-full ${reducedMotion ? "h-auto" : "h-[340svh]"}`}
      >
        <div
          className={`${
            reducedMotion ? "min-h-[100svh] py-10" : "sticky top-0 h-[100svh] min-h-[600px]"
          } flex w-full flex-col justify-between overflow-hidden border-t border-[#17140f]/10`}
        >
          {/* Quiet top hairline progress bar matching Chapter 2 grammar */}
          <div className="pointer-events-none relative z-30 flex items-center justify-between gap-4 px-6 pt-5 sm:px-10 md:px-14 md:pt-7">
            <span
              className="text-[12px] font-medium tabular-nums tracking-[0.04em] transition-colors duration-500"
              style={{ color: currentLook.word }}
            >
              {currentLook.number} / 0{LOOKS.length}
            </span>

            <div className="relative h-[1.5px] w-[min(320px,38vw)] overflow-hidden bg-[#17140f]/15">
              <span
                ref={progressBarRef}
                className="absolute inset-0 block origin-left transition-colors duration-500 will-change-transform"
                style={{
                  backgroundColor: activePigment.hex,
                  transform: reducedMotion
                    ? `scaleX(${(chapterIndex + 1) / LOOKS.length})`
                    : "scaleX(0)",
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => onPourInHero(chapterIndex)}
              data-magnetic
              data-cursor-tone={activePigment.hex}
              className="pointer-events-auto inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap text-[12px] font-medium text-[#17140f] transition-opacity hover:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f]"
            >
              <span>Top</span>
              <ArrowUp className="h-3.5 w-3.5" style={{ color: activePigment.hex }} />
            </button>
          </div>

          {/* Center Editorial Stage */}
          <div className="relative z-20 mx-auto flex w-full max-w-[1320px] flex-1 min-h-0 items-center px-6 py-4 sm:px-10 md:px-14">
            <div className="grid w-full grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-12 xl:gap-16">
              {/* Dominant Visual Anchor: Radial Bare-to-Bloom Iris Stage */}
              <div className="relative mx-auto w-full max-w-[700px] lg:max-w-none">
                <button
                  ref={stageRef}
                  type="button"
                  onClick={() => onPourInHero(chapterIndex)}
                  aria-label={`Pour ${currentLook.name} in hero`}
                  data-cursor-kind="image"
                  data-cursor-tone={activePigment.hex}
                  className="group relative block aspect-[4/3] max-h-[42svh] w-full cursor-none overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f] focus-visible:ring-offset-4 sm:aspect-[16/11] lg:aspect-[5/4] lg:max-h-[64svh] [@media(hover:none)]:cursor-pointer"
                  style={{ backgroundColor: currentLook.tintBg }}
                >
                  {LOOKS.map((look, i) => {
                    const bareId = `iris-bare-${look.key}`;
                    const bloomId = `iris-bloom-${look.key}`;
                    const isVisibleReduced = i === chapterIndex;

                    return (
                      <div
                        key={look.key}
                        ref={(el) => {
                          layerRefs.current[i] = el;
                        }}
                        className="absolute inset-0 will-change-[opacity]"
                        style={{
                          zIndex: i + 1,
                          opacity: reducedMotion
                            ? isVisibleReduced
                              ? 1
                              : 0
                            : i === 0
                              ? 1
                              : 0,
                          transition: reducedMotion ? "opacity 500ms ease" : undefined,
                        }}
                      >
                        {/* Raw monochrome base study (100% pixel-aligned with color iris bloom) */}
                        {failedImages[bareId] ? (
                          <div
                            className="absolute inset-0"
                            style={{
                              background: `linear-gradient(150deg, ${look.tintBg}, ${look.palette[1]}25)`,
                            }}
                          />
                        ) : (
                          <img
                            ref={(el) => {
                              bareImgRefs.current[i] = el;
                            }}
                            src={IRIS_EDITORIAL_IMAGES[look.key]}
                            alt={`${look.name} raw monochrome editorial study`}
                            referrerPolicy="no-referrer"
                            onError={() => markFailed(bareId)}
                            className="absolute inset-0 h-full w-full object-cover object-[50%_24%] will-change-transform"
                            style={{
                              filter:
                                "grayscale(0.92) sepia(0.08) contrast(0.94) brightness(1.04)",
                            }}
                          />
                        )}

                        {/* Full-color editorial portrait revealed as 3 staggered vertical shutter strips */}
                        {failedImages[bloomId] ? (
                          <div
                            className="absolute inset-0"
                            style={{
                              background: `linear-gradient(150deg, ${look.palette[0]}45, ${look.palette[2]}30)`,
                            }}
                          />
                        ) : (
                          [0, 1, 2].map((s) => {
                            const initClip = reducedMotion
                              ? reducedBloom
                                ? s === 0
                                  ? "inset(0% 66.3% 0% 0%)"
                                  : s === 1
                                    ? "inset(0% 33.1% 0% 33.1%)"
                                    : "inset(0% 0% 0% 66.3%)"
                                : s === 0
                                  ? "inset(0% 66.3% 100% 0%)"
                                  : s === 1
                                    ? "inset(100% 33.1% 0% 33.1%)"
                                    : "inset(0% 0% 100% 66.3%)"
                              : i === 0
                                ? s === 0
                                  ? "inset(0% 66.3% 78% 0%)"
                                  : s === 1
                                    ? "inset(54% 33.1% 0% 33.1%)"
                                    : "inset(0% 0% 90% 66.3%)"
                                : s === 0
                                  ? "inset(0% 66.3% 100% 0%)"
                                  : s === 1
                                    ? "inset(100% 33.1% 0% 33.1%)"
                                    : "inset(0% 0% 100% 66.3%)";

                            return (
                              <div
                                key={s}
                                ref={(el) => {
                                  if (!stripRefs.current[i]) {
                                    stripRefs.current[i] = [null, null, null];
                                  }
                                  stripRefs.current[i][s] = el;
                                }}
                                className="absolute inset-0 will-change-[clip-path]"
                                style={{
                                  clipPath: initClip,
                                  transition: reducedMotion
                                    ? "clip-path 600ms cubic-bezier(0.22, 1, 0.36, 1)"
                                    : undefined,
                                }}
                              >
                                <img
                                  ref={(el) => {
                                    if (!stripImgRefs.current[i]) {
                                      stripImgRefs.current[i] = [null, null, null];
                                    }
                                    stripImgRefs.current[i][s] = el;
                                  }}
                                  src={IRIS_EDITORIAL_IMAGES[look.key]}
                                  alt={
                                    s === 1
                                      ? `${look.name} full color botanical editorial portrait`
                                      : ""
                                  }
                                  aria-hidden={s !== 1}
                                  referrerPolicy="no-referrer"
                                  onError={() => markFailed(bloomId)}
                                  className="h-full w-full object-cover object-[50%_24%] will-change-transform"
                                />
                              </div>
                            );
                          })
                        )}
                      </div>
                    );
                  })}

                  {/* Two razor-thin shutter seam guides tinted in active pigment */}
                  <span
                    ref={seamLeftRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 top-0 left-[33.33%] z-20 w-[1px] transition-[background-color,opacity] duration-300 will-change-[opacity]"
                    style={{
                      backgroundColor: activePigment.hex,
                      opacity: reducedMotion ? 0 : 0.72,
                    }}
                  />
                  <span
                    ref={seamRightRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 top-0 left-[66.66%] z-20 w-[1px] transition-[background-color,opacity] duration-300 will-change-[opacity]"
                    style={{
                      backgroundColor: activePigment.hex,
                      opacity: reducedMotion ? 0 : 0.72,
                    }}
                  />

                  {/* Subtle top pigment bar highlighting the strip linked to the active swatch */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 z-20 h-[2.5px] w-[33.34%] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{
                      left: `${selectedPigmentIndex * 33.33}%`,
                      backgroundColor: activePigment.hex,
                    }}
                  />
                </button>

                {/* Floating Botanical Macro Plate linked to selected pigment rim */}
                <div
                  ref={macroFrameRef}
                  onClick={() => onPourInHero(chapterIndex)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onPourInHero(chapterIndex);
                    }
                  }}
                  aria-label={`Pour ${currentLook.name} from botanical pigment study`}
                  data-cursor-kind="macro"
                  data-cursor-tone={activePigment.hex}
                  className="group absolute -bottom-5 right-2 z-30 aspect-[4/3] w-[34%] max-w-[200px] cursor-none bg-[#f6f4f1] p-1.5 shadow-[0_24px_60px_-26px_rgba(23,20,15,0.28)] transition-shadow duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f] sm:-bottom-7 sm:right-4 md:-right-6 md:p-2 will-change-transform [@media(hover:none)]:cursor-pointer"
                  style={{
                    outline: `1px solid ${activePigment.hex}38`,
                  }}
                >
                  <div className="relative h-full w-full overflow-hidden">
                    {LOOKS.map((look, i) => {
                      const macroId = `iris-macro-${look.key}`;
                      return failedImages[macroId] ? (
                        <div
                          key={look.key}
                          className="absolute inset-0"
                          style={{
                            opacity: i === chapterIndex ? 1 : 0,
                            background: `linear-gradient(135deg, ${look.palette[0]}40, ${look.palette[2]}25)`,
                          }}
                        />
                      ) : (
                        <img
                          key={look.key}
                          ref={(el) => {
                            macroImgRefs.current[i] = el;
                          }}
                          src={look.macroImage}
                          alt={look.macroAlt}
                          referrerPolicy="no-referrer"
                          onError={() => markFailed(macroId)}
                          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.07] will-change-[opacity,transform]"
                          style={{
                            opacity: reducedMotion
                              ? i === chapterIndex
                                ? 1
                                : 0
                              : i === 0
                                ? 1
                                : 0,
                            transition: reducedMotion ? "opacity 450ms ease" : undefined,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column: Monumental Look Name + Three Pigment Shade Swatches */}
              <div className="flex flex-col pt-3 lg:pt-0">
                <span
                  className="mb-1.5 text-[12px] font-medium tabular-nums tracking-[0.04em] transition-colors duration-500"
                  style={{ color: currentLook.word }}
                >
                  {currentLook.number}
                </span>

                <h2
                  className="text-balance text-[clamp(2.85rem,6.6vw,6.2rem)] leading-[0.88] tracking-[-0.03em] transition-colors duration-500"
                  style={{
                    fontFamily: SERIF_FONT,
                    color: currentLook.word,
                  }}
                >
                  {currentLook.name}
                </h2>

                {reducedMotion && (
                  <div className="mt-4 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setReducedBloom((prev) => !prev)}
                      className="min-h-[40px] border-b border-[#17140f] pb-1 text-[13px] font-medium text-[#17140f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f]"
                    >
                      {reducedBloom ? "Show bare state" : "Reveal full bloom"}
                    </button>
                  </div>
                )}

                {/* Three Interactive Pigment Shade Swatches (unboxed, hairline-separated) */}
                <div
                  className="mt-5 border-t border-[#17140f]/12 lg:mt-8"
                  role="radiogroup"
                  aria-label={`${currentLook.name} pigment shades`}
                >
                  {currentLook.pigments.map((pigment, pIdx) => {
                    const isSelected = pIdx === selectedPigmentIndex;
                    return (
                      <button
                        key={pigment.label}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setSelectedPigmentIndex(pIdx)}
                        data-cursor-tone={pigment.hex}
                        className="group relative flex min-h-[48px] w-full items-center justify-between gap-4 border-b border-[#17140f]/10 py-3 text-left transition-opacity duration-200 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f] lg:min-h-[58px] lg:py-3.5"
                      >
                        <span className="flex min-w-0 items-center gap-3.5">
                          <span
                            className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-transform duration-300 group-hover:scale-105"
                            style={{
                              boxShadow: isSelected
                                ? `0 0 0 1.5px ${pigment.hex}`
                                : `0 0 0 1px rgba(23,20,15,0.14)`,
                            }}
                          >
                            <span
                              className="h-4 w-4 rounded-full transition-transform duration-300"
                              style={{
                                backgroundColor: pigment.hex,
                                transform: isSelected ? "scale(1)" : "scale(0.86)",
                              }}
                            />
                          </span>
                          <span
                            className="truncate text-[15px] transition-colors duration-200 lg:text-[16px]"
                            style={{
                              color: isSelected ? INK : STONE,
                              fontWeight: isSelected ? 500 : 400,
                            }}
                          >
                            {pigment.label}
                          </span>
                        </span>

                        <span
                          className="shrink-0 whitespace-nowrap text-[12px] transition-colors duration-200"
                          style={{
                            color: isSelected ? pigment.hex : STONE,
                          }}
                        >
                          {pigment.finish}
                        </span>

                        {/* Active bottom pigment hairline */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-[-1px] left-0 right-0 h-[1.5px] origin-left transition-transform duration-300"
                          style={{
                            backgroundColor: pigment.hex,
                            transform: isSelected ? "scaleX(1)" : "scaleX(0)",
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Minimal bottom 4-segment look switcher matching the hero & horizontal gallery */}
          <div className="relative z-30 flex items-center justify-center gap-4 px-6 pb-5 sm:px-10 md:pb-7">
            <div
              className="flex w-[min(420px,78vw)] gap-2"
              role="tablist"
              aria-label="Jump to iris look"
            >
              {LOOKS.map((look, i) => {
                const isCurrent = i === chapterIndex;
                return (
                  <button
                    key={look.key}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    onClick={() => jumpToLook(i)}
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
                          transform: i <= chapterIndex ? "scaleX(1)" : "scaleX(0)",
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
        accentColor={activePigment.hex}
        swatchColor={currentLook.swatch}
      />
    </section>
  );
}

export default IrisCurtainReveal;
