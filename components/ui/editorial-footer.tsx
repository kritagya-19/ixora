import { useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowUp, ArrowUpRight } from "lucide-react";
import {
  DISPLAY_FONT,
  EDITORIAL_IMAGES,
  INK,
  LOOKS,
  PAPER,
  SERIF_FONT,
  STONE,
} from "./looks-data";

gsap.registerPlugin(ScrollTrigger);

export type EditorialFooterProps = {
  activeIndex: number;
  onPourInHero: (index: number) => void;
};

const CHAPTERS: { number: string; label: string; targetId: string | null }[] = [
  { number: "01", label: "Fluid Pour Hero", targetId: null },
  { number: "02", label: "Horizontal Gallery", targetId: "lookbook-gallery" },
  { number: "03", label: "3D Monolith Ring", targetId: "monolith-ring" },
  { number: "04", label: "Pigment Shutter", targetId: "iris-reveal" },
  { number: "05", label: "3D Helix Spiral", targetId: "helix-spiral" },
];

export function EditorialFooter({
  activeIndex,
  onPourInHero,
}: EditorialFooterProps) {
  const footerRef = useRef<HTMLElement>(null);
  const wordmarkRef = useRef<HTMLDivElement>(null);
  const plateRef = useRef<HTMLButtonElement>(null);
  const ruleRef = useRef<HTMLSpanElement>(null);

  const [hoveredLook, setHoveredLook] = useState<number | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const displayIdx = hoveredLook !== null ? hoveredLook : activeIndex;
  const displayLook = LOOKS[displayIdx];
  const activeLook = LOOKS[activeIndex];

  const markFailed = (id: string) => {
    setFailedImages((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  };

  const scrollToChapter = (targetId: string | null) => {
    if (!targetId) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  /* Scroll-linked editorial parallax for the framed print plate & monumental Ixora signature */
  useLayoutEffect(() => {
    const footer = footerRef.current;
    const wordmark = wordmarkRef.current;
    const plate = plateRef.current;
    const rule = ruleRef.current;
    if (!footer || reducedMotion) return;

    const ctx = gsap.context(() => {
      if (plate) {
        gsap.fromTo(
          plate,
          { y: 36 },
          {
            y: -18,
            ease: "none",
            scrollTrigger: {
              trigger: footer,
              start: "top 92%",
              end: "bottom bottom",
              scrub: 0.65,
            },
          },
        );
      }

      if (wordmark) {
        gsap.fromTo(
          wordmark,
          { y: 38, scale: 0.96, opacity: 0.78 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            ease: "none",
            scrollTrigger: {
              trigger: footer,
              start: "top 68%",
              end: "bottom bottom",
              scrub: 0.55,
            },
          },
        );
      }

      if (rule) {
        gsap.fromTo(
          rule,
          { scaleX: 0.12 },
          {
            scaleX: 1,
            ease: "none",
            scrollTrigger: {
              trigger: footer,
              start: "top 60%",
              end: "bottom bottom",
              scrub: 0.5,
            },
          },
        );
      }
    }, footer);

    return () => ctx.revert();
  }, [reducedMotion]);

  return (
    <footer
      ref={footerRef}
      aria-label="Ixora monograph footer and navigation"
      className="relative w-full overflow-hidden border-t border-[#17140f]/10 transition-colors duration-700"
      style={{
        backgroundColor: displayLook.tintBg,
        color: INK,
        fontFamily: DISPLAY_FONT,
      }}
    >
      {/* Delicate four-pigment hairline seam crowning the footer */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{
          background: `linear-gradient(90deg, ${LOOKS[0].swatch} 0%, ${LOOKS[1].swatch} 33%, ${LOOKS[2].swatch} 66%, ${LOOKS[3].swatch} 100%)`,
          opacity: 0.85,
        }}
      />

      <div className="mx-auto max-w-[1380px] px-6 pt-16 pb-8 sm:px-10 md:px-14 md:pt-24 md:pb-10">
        {/* Band 1: Asymmetric Editorial Showcase + Framed Monograph Preview Plate */}
        <div className="grid grid-cols-1 items-end gap-12 border-b border-[#17140f]/12 pb-14 lg:grid-cols-12 lg:gap-12 lg:pb-20">
          {/* Left: Closing Headline + Interactive 4-Thumbnail Look Strip */}
          <div className="flex flex-col gap-10 lg:col-span-7">
            <div>
              <span
                className="mb-3 block text-[12px] font-medium tracking-[0.05em] transition-colors duration-500"
                style={{ color: displayLook.word }}
              >
                Final Monograph · {displayLook.number} / 0{LOOKS.length}
              </span>
              <h2
                className="max-w-[18ch] text-balance text-[clamp(2.4rem,5.1vw,4.5rem)] leading-[0.94] tracking-[-0.03em] text-[#17140f]"
                style={{ fontFamily: SERIF_FONT }}
              >
                Raw botanical pigment, poured from bare skin to full bloom.
              </h2>
            </div>

            {/* Interactive four-look miniature plate selector */}
            <div
              className="grid max-w-[600px] grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4"
              role="group"
              aria-label="Preview and pour looks"
            >
              {LOOKS.map((look, i) => {
                const isSelected = i === displayIdx;
                const thumbId = `footer-thumb-${look.key}`;
                return (
                  <button
                    key={look.key}
                    type="button"
                    onClick={() => onPourInHero(i)}
                    onMouseEnter={() => setHoveredLook(i)}
                    onMouseLeave={() => setHoveredLook(null)}
                    onFocus={() => setHoveredLook(i)}
                    onBlur={() => setHoveredLook(null)}
                    className="group flex flex-col gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f] focus-visible:ring-offset-4"
                  >
                    <div
                      className="relative aspect-[4/3] w-full overflow-hidden p-1 transition-all duration-300"
                      style={{
                        backgroundColor: PAPER,
                        boxShadow: isSelected
                          ? `0 0 0 1.5px ${look.word}`
                          : `0 0 0 1px rgba(23,20,15,0.12)`,
                      }}
                    >
                      <div className="relative h-full w-full overflow-hidden">
                        {failedImages[thumbId] ? (
                          <div
                            className="h-full w-full"
                            style={{
                              background: `linear-gradient(135deg, ${look.palette[0]}45, ${look.palette[2]}25)`,
                            }}
                          />
                        ) : (
                          <img
                            src={look.macroImage}
                            alt={`${look.name} pigment plate`}
                            referrerPolicy="no-referrer"
                            onError={() => markFailed(thumbId)}
                            className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.08]"
                          />
                        )}
                      </div>
                    </div>
                    <span className="flex items-center justify-between gap-1 text-[12px]">
                      <span
                        className="truncate transition-colors duration-200"
                        style={{
                          color: isSelected ? look.word : INK,
                          fontWeight: isSelected ? 600 : 400,
                        }}
                      >
                        {look.name}
                      </span>
                      <span
                        className="shrink-0 tabular-nums text-[11px]"
                        style={{ color: STONE }}
                      >
                        {look.number}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Live Framed Editorial Preview Plate */}
          <div className="lg:col-span-5">
            <button
              ref={plateRef}
              type="button"
              onClick={() => onPourInHero(displayIdx)}
              aria-label={`Pour ${displayLook.name} in hero`}
              className="group relative block w-full bg-[#f6f4f1] p-2.5 text-left shadow-[0_32px_70px_-34px_rgba(23,20,15,0.28)] transition-shadow duration-300 hover:shadow-[0_36px_80px_-30px_rgba(23,20,15,0.34)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f] focus-visible:ring-offset-4 sm:p-3 will-change-transform"
              style={{
                outline: `1px solid ${displayLook.word}28`,
              }}
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#eae3d9]">
                {LOOKS.map((look, i) => {
                  const plateId = `footer-plate-${look.key}`;
                  return failedImages[plateId] ? (
                    <div
                      key={look.key}
                      className="absolute inset-0 transition-opacity duration-500"
                      style={{
                        opacity: i === displayIdx ? 1 : 0,
                        background: `linear-gradient(150deg, ${look.palette[0]}40, ${look.palette[2]}25)`,
                      }}
                    />
                  ) : (
                    <img
                      key={look.key}
                      src={EDITORIAL_IMAGES[look.key]}
                      alt={`${look.name} editorial beauty preview`}
                      referrerPolicy="no-referrer"
                      onError={() => markFailed(plateId)}
                      className="absolute inset-0 h-full w-full object-cover object-[50%_24%] transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
                      style={{
                        opacity: i === displayIdx ? 1 : 0,
                      }}
                    />
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-4 pt-3 pb-0.5 px-1">
                <div className="min-w-0">
                  <span
                    className="block truncate text-[22px] leading-none tracking-[-0.02em] transition-colors duration-300"
                    style={{ fontFamily: SERIF_FONT, color: displayLook.word }}
                  >
                    {displayLook.name}
                  </span>
                  <span
                    className="mt-1 block truncate text-[12px]"
                    style={{ color: STONE }}
                  >
                    {displayLook.botanicalName} · {displayLook.origin.split("·")[1]?.trim() ?? displayLook.origin}
                  </span>
                </div>
                <span
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#17140f]/15 text-[#17140f] transition-all duration-300 group-hover:border-[#17140f] group-hover:bg-[#17140f] group-hover:text-[#f6f4f1]"
                  aria-hidden="true"
                >
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* Band 2: Clean Three-Column Directory & Active Pigment Trio */}
        <div className="grid grid-cols-1 gap-12 border-b border-[#17140f]/12 py-12 md:grid-cols-12 md:gap-10 md:py-16">
          {/* Column 1: Chapter Index */}
          <nav aria-label="Chapters" className="md:col-span-4">
            <h3
              className="mb-4 text-[12px] font-medium tracking-[0.05em]"
              style={{ color: STONE }}
            >
              Chapters
            </h3>
            <ul className="flex flex-col">
              {CHAPTERS.map((ch) => (
                <li key={ch.number} className="border-b border-[#17140f]/10">
                  <button
                    type="button"
                    onClick={() => scrollToChapter(ch.targetId)}
                    className="group flex min-h-[44px] w-full items-center justify-between gap-3 py-2 text-left text-[14px] text-[#17140f] transition-opacity duration-200 hover:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f]"
                  >
                    <span className="flex items-center gap-3 whitespace-nowrap">
                      <span
                        className="text-[11px] tabular-nums"
                        style={{ color: STONE }}
                      >
                        {ch.number}
                      </span>
                      <span className="relative">
                        {ch.label}
                        <span
                          aria-hidden="true"
                          className="absolute bottom-[-2px] left-0 h-[1px] w-full origin-left scale-x-0 transition-transform duration-300 group-hover:scale-x-100"
                          style={{ backgroundColor: displayLook.word }}
                        />
                      </span>
                    </span>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 shrink-0 opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                      style={{ color: displayLook.word }}
                    />
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          {/* Column 2: The Four Looks */}
          <div className="md:col-span-4">
            <h3
              className="mb-4 text-[12px] font-medium tracking-[0.05em]"
              style={{ color: STONE }}
            >
              The Four Looks
            </h3>
            <ul className="flex flex-col">
              {LOOKS.map((look, i) => {
                const isSelected = i === displayIdx;
                return (
                  <li key={look.key} className="border-b border-[#17140f]/10">
                    <button
                      type="button"
                      onClick={() => onPourInHero(i)}
                      onMouseEnter={() => setHoveredLook(i)}
                      onMouseLeave={() => setHoveredLook(null)}
                      className="group flex min-h-[48px] w-full items-center justify-between gap-4 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f]"
                    >
                      <span className="min-w-0">
                        <span
                          className="block truncate text-[15px] transition-colors duration-200"
                          style={{
                            color: isSelected ? look.word : INK,
                            fontWeight: isSelected ? 600 : 400,
                          }}
                        >
                          {look.name}
                        </span>
                        <span
                          className="block truncate text-[11px]"
                          style={{ color: STONE }}
                        >
                          {look.botanicalName}
                        </span>
                      </span>

                      <span className="flex shrink-0 items-center gap-1.5">
                        {look.palette.map((hex) => (
                          <span
                            key={hex}
                            aria-hidden="true"
                            className="h-3 w-3 rounded-full border border-[#17140f]/10 transition-transform duration-300 group-hover:scale-110"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Column 3: Active Look Pigment Notes + Pour CTA */}
          <div className="flex flex-col justify-between gap-8 md:col-span-4">
            <div>
              <h3
                className="mb-4 text-[12px] font-medium tracking-[0.05em]"
                style={{ color: STONE }}
              >
                {displayLook.name} Pigment Trio
              </h3>
              <ul className="flex flex-col">
                {displayLook.pigments.map((pigment) => (
                  <li
                    key={pigment.label}
                    className="flex min-h-[46px] items-center justify-between gap-3 border-b border-[#17140f]/10 py-2"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 rounded-full border border-[#17140f]/12"
                        style={{ backgroundColor: pigment.hex }}
                      />
                      <span className="truncate text-[14px] text-[#17140f]">
                        {pigment.label}
                      </span>
                    </span>
                    <span
                      className="shrink-0 whitespace-nowrap text-[12px]"
                      style={{ color: STONE }}
                    >
                      {pigment.finish}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => onPourInHero(activeIndex)}
              className="group inline-flex min-h-[48px] w-full items-center justify-between gap-3 border border-[#17140f]/22 px-5 py-3 text-[13px] font-medium text-[#17140f] transition-all duration-300 hover:border-[#17140f] hover:bg-[#17140f] hover:text-[#f6f4f1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f] focus-visible:ring-offset-2 sm:w-auto"
            >
              <span className="whitespace-nowrap">
                Pour {activeLook.name} in Hero
              </span>
              <ArrowUpRight className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </div>
        </div>

        {/* Band 3: Monumental Closing Ixora Signature */}
        <div className="relative pt-10 pb-8 md:pt-14 md:pb-10">
          <div
            ref={wordmarkRef}
            className="flex flex-col items-center will-change-transform"
          >
            <span
              className="block w-full select-none text-center text-[clamp(5.4rem,22vw,18.5rem)] leading-[0.78] tracking-[-0.04em] transition-colors duration-700"
              style={{
                fontFamily: SERIF_FONT,
                color: displayLook.word,
              }}
            >
              Ixora
            </span>
          </div>

          <span
            ref={ruleRef}
            aria-hidden="true"
            className="mx-auto mt-6 block h-[1px] w-full origin-center transition-colors duration-500 will-change-transform md:mt-8"
            style={{
              backgroundColor: displayLook.word,
              opacity: 0.45,
            }}
          />
        </div>

        {/* Quiet Bottom Colophon Bar */}
        <div className="flex flex-col items-start justify-between gap-4 pt-2 sm:flex-row sm:items-center">
          <p className="text-[12px] tabular-nums" style={{ color: STONE }}>
            © 2026 Ixora
          </p>

          <p className="text-[12px]" style={{ color: STONE }}>
            Botanical pigment study · Four seasonal pours
          </p>

          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="group inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap text-[12px] font-medium text-[#17140f] transition-opacity duration-200 hover:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f]"
          >
            <span>Back to top</span>
            <ArrowUp
              className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-y-0.5"
              style={{ color: displayLook.word }}
            />
          </button>
        </div>
      </div>
    </footer>
  );
}

export default EditorialFooter;
