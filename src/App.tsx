/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from "react";
import { EditorialFooter } from "@/components/ui/editorial-footer";
import { HelixSpiral3D } from "@/components/ui/helix-spiral-3d";
import { IrisCurtainReveal } from "@/components/ui/iris-curtain-reveal";
import { LOOKS } from "@/components/ui/looks-data";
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
      <HelixSpiral3D
        activeIndex={activeIndex}
        onLookChange={setActiveIndex}
        onPourInHero={handlePourInHero}
      />
      <IrisCurtainReveal
        activeIndex={activeIndex}
        onLookChange={setActiveIndex}
        onPourInHero={handlePourInHero}
      />

      <EditorialFooter
        activeIndex={activeIndex}
        onPourInHero={handlePourInHero}
      />
    </main>
  );
}
