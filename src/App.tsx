/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from "react";
import { LOOKS, PAPER, SERIF_FONT, STONE } from "@/components/ui/looks-data";
import { HelixSpiral3D } from "@/components/ui/helix-spiral-3d";
import { IrisCurtainReveal } from "@/components/ui/iris-curtain-reveal";
import { MinimalParallaxGallery } from "@/components/ui/minimal-parallax-gallery";
import { MonolithRing3D } from "@/components/ui/monolith-ring-3d";
import { PetalPourHero } from "@/components/ui/petal-pour-hero";

export default function App() {
  const [activeIndex, setActiveIndex] = useState(0);

  /* Keep root CSS custom properties synced to the active look across
     the WebGL hero, horizontal parallax gallery, and 3D monolith ring. */
  useEffect(() => {
    const look = LOOKS[activeIndex];
    const root = document.documentElement.style;
    root.setProperty("--ixora-accent", look.word);
    root.setProperty("--ixora-swatch", look.swatch);
    root.setProperty("--ixora-tint", look.tintBg);
  }, [activeIndex]);

  const handlePourInHero = useCallback((index: number) => {
    setActiveIndex(index);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  return (
    <main className="min-h-screen w-full bg-[#f6f4f1] text-[#17140f]">
      <PetalPourHero
        activeIndex={activeIndex}
        onLookChange={setActiveIndex}
      />
      <MinimalParallaxGallery
        activeIndex={activeIndex}
        onLookChange={setActiveIndex}
        onPourInHero={handlePourInHero}
      />
      <MonolithRing3D
        activeIndex={activeIndex}
        onLookChange={setActiveIndex}
        onPourInHero={handlePourInHero}
      />
      <IrisCurtainReveal
        activeIndex={activeIndex}
        onLookChange={setActiveIndex}
        onPourInHero={handlePourInHero}
      />
      <HelixSpiral3D
        activeIndex={activeIndex}
        onLookChange={setActiveIndex}
        onPourInHero={handlePourInHero}
      />

      <footer
        className="border-t border-[#17140f]/10 px-6 py-8 sm:px-10 md:px-14"
        style={{ backgroundColor: PAPER }}
      >
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4">
          <span
            className="text-[26px] leading-none tracking-[-0.02em] text-[#17140f]"
            style={{ fontFamily: SERIF_FONT }}
          >
            Ixora
          </span>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            {LOOKS.map((look, i) => (
              <button
                key={look.key}
                type="button"
                onClick={() => handlePourInHero(i)}
                className="min-h-[40px] whitespace-nowrap text-[13px] transition-colors hover:text-[#17140f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f]"
                style={{
                  color: i === activeIndex ? look.word : STONE,
                  fontWeight: i === activeIndex ? 500 : 400,
                }}
              >
                {look.name}
              </button>
            ))}
          </div>
        </div>
      </footer>
    </main>
  );
}
