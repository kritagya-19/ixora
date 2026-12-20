import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowUp } from "lucide-react";
import {
  DISPLAY_FONT,
  EDITORIAL_IMAGES,
  getLookPhoto,
  INK,
  LOOKS,
  SERIF_FONT,
  STONE,
} from "./looks-data";
import { MagneticLookCursor } from "./magnetic-look-cursor";

gsap.registerPlugin(ScrollTrigger);

export type HelixSpiral3DProps = {
  activeIndex: number;
  onLookChange: (index: number) => void;
  onPourInHero: (index: number) => void;
};

type HelixCardMeta = {
  id: string;
  lookIndex: number;
  src: string;
  kind: "editorial" | "bloom" | "macro";
  label: string;
  angle: number;
  y: number;
};

const TOTAL_CARDS = 12;
const HELIX_RADIUS = 3.55;
const CARD_BEND_RADIUS = 4.6;
const CARD_WIDTH = 2.66;
const CARD_HEIGHT = 1.98;
const Y_STEP = 1.02;
const ANGLE_STEP = 0.92;

// Reusable module-scope math helpers (zero GC inside render loop)
const _bgColor = new THREE.Color();
const _targetBgColor = new THREE.Color();
const _accentColor = new THREE.Color();
const _cardTint = new THREE.Color();
const _dummy = new THREE.Object3D();
const _pointerNdc = new THREE.Vector2(-10, -10);

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") || probe.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

/* Build 12 distinct curved card entries cycling evenly through all 4 looks */
function buildHelixCards(): HelixCardMeta[] {
  const cards: HelixCardMeta[] = [];
  const halfSpan = ((TOTAL_CARDS - 1) * Y_STEP) / 2;

  for (let i = 0; i < TOTAL_CARDS; i++) {
    const lookIndex = i % LOOKS.length;
    const look = LOOKS[lookIndex];
    const cycle = Math.floor(i / LOOKS.length);
    const kind: HelixCardMeta["kind"] =
      cycle === 0 ? "editorial" : cycle === 1 ? "bloom" : "macro";
    const src =
      kind === "editorial"
        ? EDITORIAL_IMAGES[look.key]
        : kind === "bloom"
          ? getLookPhoto(look.key, "bloom", 1200)
          : look.macroImage;

    cards.push({
      id: `${look.key}-${kind}-${i}`,
      lookIndex,
      src,
      kind,
      label: look.name,
      angle: i * ANGLE_STEP,
      y: i * Y_STEP - halfSpan,
    });
  }
  return cards;
}

const HELIX_CARDS = buildHelixCards();

/* Bend a subdivided PlaneGeometry along a smooth outward-convex cylinder arc */
function createCurvedArcGeometry(
  width: number,
  height: number,
  bendRadius: number,
  radialOffset = 0,
  segX = 28,
) {
  const geo = new THREE.PlaneGeometry(width, height, segX, 4);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const r = bendRadius + radialOffset;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const theta = x / bendRadius;
    pos.setX(i, r * Math.sin(theta));
    pos.setZ(i, r * Math.cos(theta) - bendRadius);
  }
  geo.computeVertexNormals();
  return geo;
}

/* Build curved brass trim rod tracing either top (+height/2) or bottom (-height/2) edge */
function createCurvedEdgeTrim(
  width: number,
  bendRadius: number,
  yOffset: number,
  tubeRadius = 0.014,
) {
  const pts: THREE.Vector3[] = [];
  const segs = 24;
  for (let i = 0; i <= segs; i++) {
    const x = -width / 2 + (width * i) / segs;
    const theta = x / bendRadius;
    pts.push(
      new THREE.Vector3(
        bendRadius * Math.sin(theta),
        yOffset,
        bendRadius * Math.cos(theta) - bendRadius,
      ),
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 24, tubeRadius, 8, false);
}

/* Build central double-strand helical spine curve */
function createHelixStrandGeometry(
  strandRadius: number,
  yMin: number,
  yMax: number,
  turns: number,
  phase: number,
  tubeRadius = 0.026,
) {
  const pts: THREE.Vector3[] = [];
  const segs = 120;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = t * Math.PI * 2 * turns + phase;
    pts.push(
      new THREE.Vector3(
        Math.cos(a) * strandRadius,
        yMin + (yMax - yMin) * t,
        Math.sin(a) * strandRadius,
      ),
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 120, tubeRadius, 8, false);
}

export function HelixSpiral3D({
  activeIndex,
  onLookChange,
  onPourInHero,
}: HelixSpiral3DProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const scrollWrapRef = useRef<HTMLDivElement>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLSpanElement>(null);
  const stRef = useRef<ScrollTrigger | null>(null);

  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const onLookChangeRef = useRef(onLookChange);
  onLookChangeRef.current = onLookChange;
  const onPourInHeroRef = useRef(onPourInHero);
  onPourInHeroRef.current = onPourInHero;

  const scrollTargetRef = useRef(0);
  const scrollVelocityRef = useRef(0);
  const isProgrammaticJumpRef = useRef(false);
  const jumpTimerRef = useRef<number | null>(null);
  const pointerTargetRef = useRef({ x: 0, y: 0 });
  const hoveredCardRef = useRef<number | null>(null);
  const sectionVisibleRef = useRef(true);

  const [chapterIndex, setChapterIndex] = useState(activeIndex);
  const [fallback, setFallback] = useState(false);
  const [hoveredLookIdx, setHoveredLookIdx] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [failedFallbackImages, setFailedFallbackImages] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    setChapterIndex(activeIndex);
  }, [activeIndex]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const currentLook = LOOKS[chapterIndex];
  const displayLook =
    hoveredLookIdx !== null ? LOOKS[hoveredLookIdx] : currentLook;

  /* Smoothly scroll to the first cycle card matching the chosen look */
  const jumpToLook = useCallback((lookIdx: number) => {
    const clamped = Math.max(0, Math.min(LOOKS.length - 1, lookIdx));
    activeIndexRef.current = clamped;
    setChapterIndex(clamped);
    onLookChangeRef.current(clamped);

    const st = stRef.current;
    if (st) {
      isProgrammaticJumpRef.current = true;
      if (jumpTimerRef.current) window.clearTimeout(jumpTimerRef.current);

      const currentCardFloat = scrollTargetRef.current * (TOTAL_CARDS - 1);
      // Pick the card of this look nearest to the current helix position
      let bestCard = clamped;
      let bestDist = Infinity;
      for (let i = clamped; i < TOTAL_CARDS; i += LOOKS.length) {
        const d = Math.abs(i - currentCardFloat);
        if (d < bestDist) {
          bestDist = d;
          bestCard = i;
        }
      }

      const targetProgress = bestCard / (TOTAL_CARDS - 1);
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

  /* Dedicated sticky GSAP ScrollTrigger driver — zero pin:true DOM mutations */
  useLayoutEffect(() => {
    const scrollWrap = scrollWrapRef.current;
    if (!scrollWrap || reducedMotion || fallback) return;

    const ctx = gsap.context(() => {
      const st = ScrollTrigger.create({
        trigger: scrollWrap,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.65,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const p = Math.max(0, Math.min(1, self.progress));
          scrollTargetRef.current = p;
          scrollVelocityRef.current = Math.max(
            -1,
            Math.min(1, self.getVelocity() / 2600),
          );

          if (progressBarRef.current) {
            progressBarRef.current.style.transform = `scaleX(${p})`;
          }

          const cardIdx = Math.min(
            TOTAL_CARDS - 1,
            Math.max(0, Math.round(p * (TOTAL_CARDS - 1))),
          );
          const lookIdx = cardIdx % LOOKS.length;

          setChapterIndex((prev) => (prev === lookIdx ? prev : lookIdx));

          if (!isProgrammaticJumpRef.current && lookIdx !== activeIndexRef.current) {
            activeIndexRef.current = lookIdx;
            onLookChangeRef.current(lookIdx);
          }
        },
      });

      stRef.current = st;
    }, scrollWrap);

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
  }, [reducedMotion, fallback]);

  /* Three.js WebGL 3D Helix Spiral Scene */
  useEffect(() => {
    const mount = canvasMountRef.current;
    const section = sectionRef.current;
    if (!mount || !section || reducedMotion || fallback) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setFallback(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    renderer.shadowMap.enabled = false;

    const canvas = renderer.domElement;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    canvas.style.cursor = "none";
    mount.appendChild(canvas);

    const scene = new THREE.Scene();
    _bgColor.set(LOOKS[activeIndexRef.current].tintBg);
    scene.background = _bgColor.clone();
    const fog = new THREE.FogExp2(_bgColor.getHex(), 0.068);
    scene.fog = fog;

    const getCameraDistance = (w: number, h: number) => {
      const aspect = w / Math.max(1, h);
      if (aspect < 0.8) return 11.4;
      if (aspect < 1.25) return 9.8;
      return 8.7;
    };

    const initW = mount.clientWidth || window.innerWidth;
    const initH = mount.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 60);
    camera.position.set(0, HELIX_CARDS[0].y, getCameraDistance(initW, initH));
    renderer.setSize(initW, initH, false);

    // Procedural studio environment map (zero external HDR files)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Three-point warm/cool studio lighting rig
    const hemiLight = new THREE.HemisphereLight(0xfefcf8, 0xc7c0b7, 1.35);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e8, 1.85);
    keyLight.position.set(5.5, 8.5, 9.5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xeef2f7, 0.9);
    rimLight.position.set(-7, -3, -6);
    scene.add(rimLight);

    const accentPoint = new THREE.PointLight(
      new THREE.Color(LOOKS[activeIndexRef.current].swatch),
      3.4,
      14,
      1.6,
    );
    accentPoint.position.set(0, HELIX_CARDS[0].y + 0.6, 5.2);
    scene.add(accentPoint);

    // Master rotating helix assembly
    const helixGroup = new THREE.Group();
    scene.add(helixGroup);

    const disposables: { dispose: () => void }[] = [];
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Shared curved card geometries
    const frontGeo = createCurvedArcGeometry(
      CARD_WIDTH,
      CARD_HEIGHT,
      CARD_BEND_RADIUS,
      0.015,
    );
    const backGeo = createCurvedArcGeometry(
      CARD_WIDTH + 0.02,
      CARD_HEIGHT + 0.02,
      CARD_BEND_RADIUS,
      -0.028,
    );
    const hitGeo = createCurvedArcGeometry(
      CARD_WIDTH + 0.08,
      CARD_HEIGHT + 0.08,
      CARD_BEND_RADIUS,
      0.04,
      10,
    );
    const topTrimGeo = createCurvedEdgeTrim(
      CARD_WIDTH + 0.03,
      CARD_BEND_RADIUS,
      CARD_HEIGHT / 2 + 0.01,
      0.013,
    );
    const bottomTrimGeo = createCurvedEdgeTrim(
      CARD_WIDTH + 0.03,
      CARD_BEND_RADIUS,
      -CARD_HEIGHT / 2 - 0.01,
      0.013,
    );
    const capGeo = new THREE.CylinderGeometry(0.016, 0.016, CARD_HEIGHT + 0.04, 8);
    disposables.push(frontGeo, backGeo, hitGeo, topTrimGeo, bottomTrimGeo, capGeo);

    const backMat = new THREE.MeshStandardMaterial({
      color: 0xe9e4dc,
      roughness: 0.86,
      metalness: 0.04,
      side: THREE.BackSide,
    });
    const brassSpineMat = new THREE.MeshStandardMaterial({
      color: 0xbda785,
      metalness: 0.9,
      roughness: 0.24,
    });
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    disposables.push(backMat, brassSpineMat, hitMat);

    // Double-strand central brass helical spine
    const spineYMin = HELIX_CARDS[0].y - 1.7;
    const spineYMax = HELIX_CARDS[TOTAL_CARDS - 1].y + 1.7;
    const strandA = createHelixStrandGeometry(0.92, spineYMin, spineYMax, 2.2, 0);
    const strandB = createHelixStrandGeometry(
      0.92,
      spineYMin,
      spineYMax,
      2.2,
      Math.PI,
    );
    const spineMeshA = new THREE.Mesh(strandA, brassSpineMat);
    const spineMeshB = new THREE.Mesh(strandB, brassSpineMat);
    helixGroup.add(spineMeshA, spineMeshB);
    disposables.push(strandA, strandB);

    // Delicate meridian collar rings at look elevation intervals
    const ringGeo = new THREE.TorusGeometry(HELIX_RADIUS - 0.14, 0.009, 8, 96);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x8d8478,
      metalness: 0.65,
      roughness: 0.4,
      transparent: true,
      opacity: 0.34,
    });
    disposables.push(ringGeo, ringMat);
    for (let r = 0; r < 5; r++) {
      const collar = new THREE.Mesh(ringGeo, ringMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = spineYMin + 1.2 + r * 2.8;
      helixGroup.add(collar);
    }

    // Instanced floating pigment motes around the spiral
    const MOTE_COUNT = 110;
    const moteGeo = new THREE.IcosahedronGeometry(0.036, 0);
    const moteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.25,
    });
    const motes = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_COUNT);
    motes.frustumCulled = false;
    const moteSeeds: {
      angle: number;
      radius: number;
      y: number;
      speed: number;
      scale: number;
    }[] = [];

    for (let i = 0; i < MOTE_COUNT; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 1.6 + Math.random() * 4.4;
      const y = spineYMin + Math.random() * (spineYMax - spineYMin);
      const speed = 0.06 + Math.random() * 0.14;
      const scale = 0.55 + Math.random() * 1.15;
      moteSeeds.push({ angle, radius, y, speed, scale });
      _dummy.position.set(
        Math.cos(angle) * radius,
        y,
        Math.sin(angle) * radius,
      );
      _dummy.scale.setScalar(scale);
      _dummy.updateMatrix();
      motes.setMatrixAt(i, _dummy.matrix);

      const lookPalette = LOOKS[i % LOOKS.length].palette;
      _cardTint.set(lookPalette[i % lookPalette.length]);
      motes.setColorAt(i, _cardTint);
    }
    motes.instanceMatrix.needsUpdate = true;
    if (motes.instanceColor) motes.instanceColor.needsUpdate = true;
    scene.add(motes);
    disposables.push(moteGeo, moteMat);

    // Build all 12 composite curved card groups
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");

    const cardAspect = CARD_WIDTH / CARD_HEIGHT;
    const applyCoverCrop = (tex: THREE.Texture, imgW: number, imgH: number) => {
      if (!imgW || !imgH) return;
      const imgAspect = imgW / imgH;
      if (imgAspect > cardAspect) {
        const rx = cardAspect / imgAspect;
        tex.repeat.set(rx, 1);
        tex.offset.set((1 - rx) / 2, 0);
      } else {
        const ry = imgAspect / cardAspect;
        tex.repeat.set(1, ry);
        // Bias portraits slightly higher so heads/eyes sit gracefully inside the arc
        tex.offset.set(0, (1 - ry) * 0.68);
      }
      tex.needsUpdate = true;
    };

    type CardHandle = {
      meta: HelixCardMeta;
      pivot: THREE.Group;
      cardBody: THREE.Group;
      trimMat: THREE.MeshStandardMaterial;
      hoverOffset: number;
    };

    const cardHandles: CardHandle[] = [];
    const hitMeshes: THREE.Mesh[] = [];

    HELIX_CARDS.forEach((meta, idx) => {
      const look = LOOKS[meta.lookIndex];

      const pivot = new THREE.Group();
      pivot.rotation.y = meta.angle;
      pivot.position.y = meta.y;
      helixGroup.add(pivot);

      const cardBody = new THREE.Group();
      cardBody.position.z = HELIX_RADIUS;
      pivot.add(cardBody);

      const frontMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.36,
        metalness: 0.04,
        side: THREE.FrontSide,
      });

      // Soft tinted placeholder colour until image arrives
      frontMat.color.set(look.tintBg);

      const tex = loader.load(meta.src, (loaded) => {
        const img = loaded.image as { width?: number; height?: number } | undefined;
        if (img?.width && img?.height) {
          applyCoverCrop(loaded, img.width, img.height);
        }
        frontMat.color.setHex(0xffffff);
        frontMat.needsUpdate = true;
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAniso;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      frontMat.map = tex;
      disposables.push(frontMat, tex);

      const trimMat = new THREE.MeshStandardMaterial({
        color: 0xc5b08f,
        metalness: 0.92,
        roughness: 0.22,
        emissive: new THREE.Color(look.swatch),
        emissiveIntensity: 0.04,
      });
      disposables.push(trimMat);

      const frontMesh = new THREE.Mesh(frontGeo, frontMat);
      const backMesh = new THREE.Mesh(backGeo, backMat);
      const topTrim = new THREE.Mesh(topTrimGeo, trimMat);
      const bottomTrim = new THREE.Mesh(bottomTrimGeo, trimMat);

      const capTheta = (CARD_WIDTH + 0.03) / (2 * CARD_BEND_RADIUS);
      const capX = CARD_BEND_RADIUS * Math.sin(capTheta);
      const capZ = CARD_BEND_RADIUS * Math.cos(capTheta) - CARD_BEND_RADIUS;

      const leftCap = new THREE.Mesh(capGeo, trimMat);
      leftCap.position.set(-capX, 0, capZ);
      const rightCap = new THREE.Mesh(capGeo, trimMat);
      rightCap.position.set(capX, 0, capZ);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.userData = { cardIdx: idx };
      hitMeshes.push(hitMesh);

      cardBody.add(
        frontMesh,
        backMesh,
        topTrim,
        bottomTrim,
        leftCap,
        rightCap,
        hitMesh,
      );

      cardHandles.push({
        meta,
        pivot,
        cardBody,
        trimMat,
        hoverOffset: 0,
      });
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycaster & pointer interaction (throttled inside render tick)
    const raycaster = new THREE.Raycaster();
    let pointerDirty = false;

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointerTargetRef.current.x = _pointerNdc.x;
      pointerTargetRef.current.y = _pointerNdc.y;
      pointerDirty = true;
    };

    const onPointerLeave = () => {
      _pointerNdc.set(-10, -10);
      pointerTargetRef.current.x = 0;
      pointerTargetRef.current.y = 0;
      if (hoveredCardRef.current !== null) {
        hoveredCardRef.current = null;
        setHoveredLookIdx(null);
      }
      pointerDirty = false;
    };

    const onClick = () => {
      if (hoveredCardRef.current !== null) {
        const card = HELIX_CARDS[hoveredCardRef.current];
        if (card) onPourInHeroRef.current(card.lookIndex);
      }
    };

    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerleave", onPointerLeave, { passive: true });
    canvas.addEventListener("click", onClick);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
    };
    const onContextRestored = () => {
      setFallback(false);
    };
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

    // ResizeObserver for crisp full-bleed canvas updates (cached outside render loop)
    let viewportW = initW;
    let viewportH = initH;
    const ro = new ResizeObserver(() => {
      const w = mount.clientWidth || window.innerWidth;
      const h = mount.clientHeight || window.innerHeight;
      viewportW = w;
      viewportH = h;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    ro.observe(mount);

    // VisibilityObserver so off-screen GPU work pauses cleanly
    const io = new IntersectionObserver(
      (entries) => {
        sectionVisibleRef.current = entries.some((entry) => entry.isIntersecting);
      },
      { rootMargin: "200px 0px" },
    );
    io.observe(section);

    // Render loop state
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let smoothProgress = scrollTargetRef.current;
    let smoothPointerX = 0;
    let smoothPointerY = 0;
    let smoothVel = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!("fenceSync" in gl)) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    function scheduleNext() {
      if (disposed) return;
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!sectionVisibleRef.current) {
        scheduleNext();
        return;
      }

      const elapsed = now * 0.001;

      smoothProgress = THREE.MathUtils.damp(
        smoothProgress,
        scrollTargetRef.current,
        5.5,
        dt,
      );
      smoothPointerX = THREE.MathUtils.damp(
        smoothPointerX,
        pointerTargetRef.current.x,
        4.2,
        dt,
      );
      smoothPointerY = THREE.MathUtils.damp(
        smoothPointerY,
        pointerTargetRef.current.y,
        4.2,
        dt,
      );
      smoothVel = THREE.MathUtils.damp(smoothVel, scrollVelocityRef.current, 6, dt);
      scrollVelocityRef.current = THREE.MathUtils.damp(
        scrollVelocityRef.current,
        0,
        4.5,
        dt,
      );

      // Helix rotates continuously so the active card faces front-center
      const cardFloat = smoothProgress * (TOTAL_CARDS - 1);
      const targetHelixRot = -(cardFloat * ANGLE_STEP);
      const targetCamY =
        HELIX_CARDS[0].y + cardFloat * Y_STEP;

      helixGroup.rotation.y = targetHelixRot + smoothPointerX * 0.08;
      helixGroup.rotation.z = smoothVel * 0.065;

      const baseDist = getCameraDistance(viewportW, viewportH);
      camera.position.x = smoothPointerX * 0.72;
      camera.position.y = targetCamY + smoothPointerY * 0.42;
      camera.position.z = baseDist - Math.abs(smoothVel) * 0.35;
      camera.lookAt(0, targetCamY, 0);

      // Sync tinted atmosphere & lighting smoothly to active look
      const activeLook = LOOKS[activeIndexRef.current];
      _targetBgColor.set(activeLook.tintBg);
      _bgColor.lerp(_targetBgColor, 1 - Math.exp(-dt * 4.5));
      (scene.background as THREE.Color).copy(_bgColor);
      fog.color.copy(_bgColor);

      _accentColor.set(activeLook.swatch);
      accentPoint.color.lerp(_accentColor, 1 - Math.exp(-dt * 4.5));
      accentPoint.position.y = targetCamY + 0.5;

      // Update floating instanced pigment motes
      for (let i = 0; i < MOTE_COUNT; i++) {
        const s = moteSeeds[i];
        const a = s.angle + elapsed * s.speed;
        const bobY = s.y + Math.sin(elapsed * 0.8 + i) * 0.16;
        _dummy.position.set(Math.cos(a) * s.radius, bobY, Math.sin(a) * s.radius);
        _dummy.rotation.set(elapsed * 0.3 + i, elapsed * 0.25, 0);
        _dummy.scale.setScalar(s.scale);
        _dummy.updateMatrix();
        motes.setMatrixAt(i, _dummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;

      // Throttled pointer raycast
      if (pointerDirty) {
        pointerDirty = false;
        raycaster.setFromCamera(_pointerNdc, camera);
        const hits = raycaster.intersectObjects(hitMeshes, false);
        const nextHover =
          hits.length > 0 ? (hits[0].object.userData.cardIdx as number) : null;
        if (nextHover !== hoveredCardRef.current) {
          hoveredCardRef.current = nextHover;
          setHoveredLookIdx(
            nextHover !== null ? HELIX_CARDS[nextHover].lookIndex : null,
          );
        }
      }

      // Glide hovered curved card outward radially & illuminate its brass trim
      for (let i = 0; i < cardHandles.length; i++) {
        const h = cardHandles[i];
        const isHovered = hoveredCardRef.current === i;
        const distFromFocus = Math.abs(i - cardFloat);
        const focusGlow = Math.max(0, 1 - distFromFocus * 0.75);

        const targetOffset = isHovered ? 0.48 : focusGlow * 0.18;
        h.hoverOffset = THREE.MathUtils.damp(h.hoverOffset, targetOffset, 7.5, dt);
        h.cardBody.position.z = HELIX_RADIUS + h.hoverOffset;
        h.trimMat.emissiveIntensity = THREE.MathUtils.damp(
          h.trimMat.emissiveIntensity,
          isHovered ? 0.65 : focusGlow * 0.18,
          6,
          dt,
        );
      }

      renderer.render(scene, camera);
      scheduleNext();
    }

    scheduleNext();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);

      disposables.forEach((d) => d.dispose());
      envRT.dispose();
      renderer.dispose();
      if (canvas.parentNode === mount) mount.removeChild(canvas);
    };
  }, [reducedMotion, fallback]);

  return (
    <section
      ref={sectionRef}
      id="helix-spiral"
      aria-label="3D helix spiral gallery"
      className="relative w-full transition-colors duration-700"
      style={{
        backgroundColor: currentLook.tintBg,
        color: INK,
        fontFamily: DISPLAY_FONT,
      }}
    >
      {reducedMotion || fallback ? (
        /* Accessible 2D Fallback Grid when WebGL is unavailable or reduced motion is preferred */
        <div className="border-t border-[#17140f]/10 px-6 py-16 sm:px-10 md:px-14">
          <div className="mx-auto max-w-[1320px]">
            <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
              <div>
                <span
                  className="mb-2 block text-[12px] font-medium tabular-nums tracking-[0.04em]"
                  style={{ color: currentLook.word }}
                >
                  {currentLook.number} / 0{LOOKS.length}
                </span>
                <h2
                  className="text-[clamp(2.6rem,5.5vw,4.8rem)] leading-[0.9] tracking-[-0.03em]"
                  style={{ fontFamily: SERIF_FONT, color: currentLook.word }}
                >
                  {currentLook.name}
                </h2>
                <p className="mt-2 text-[13px]" style={{ color: STONE }}>
                  {currentLook.botanicalName} · {currentLook.origin}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onPourInHero(chapterIndex)}
                className="inline-flex min-h-[40px] items-center gap-1.5 text-[13px] font-medium text-[#17140f] hover:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f]"
              >
                <span>Top</span>
                <ArrowUp className="h-3.5 w-3.5" style={{ color: currentLook.word }} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {LOOKS.map((look, i) => {
                const imgId = `helix-fb-${look.key}`;
                return (
                  <button
                    key={look.key}
                    type="button"
                    onClick={() => onPourInHero(i)}
                    className="group flex flex-col gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f]"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#ebe5dc]">
                      {failedFallbackImages[imgId] ? (
                        <div
                          className="h-full w-full"
                          style={{
                            background: `linear-gradient(150deg, ${look.palette[0]}35, ${look.palette[2]}25)`,
                          }}
                        />
                      ) : (
                        <img
                          src={EDITORIAL_IMAGES[look.key]}
                          alt={`${look.name} editorial portrait`}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedFallbackImages((p) => ({ ...p, [imgId]: true }))
                          }
                          className="h-full w-full object-cover object-[50%_24%] transition-transform duration-500 group-hover:scale-[1.05]"
                        />
                      )}
                    </div>
                    <div>
                      <span
                        className="block text-[26px] leading-none"
                        style={{ fontFamily: SERIF_FONT, color: look.word }}
                      >
                        {look.name}
                      </span>
                      <span
                        className="mt-1 block text-[12px]"
                        style={{ color: STONE }}
                      >
                        {look.botanicalName} · {look.origin}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Dedicated CSS sticky scroll driver (zero GSAP pin-spacer mutation) */
        <div ref={scrollWrapRef} className="relative h-[380svh] w-full">
          <div className="sticky top-0 flex h-[100svh] min-h-[580px] w-full flex-col justify-between overflow-hidden border-t border-[#17140f]/10">
            {/* Isolated Full-Bleed Three.js Canvas Mount */}
            <div
              ref={canvasMountRef}
              className="absolute inset-0 z-0"
              data-cursor-kind={hoveredLookIdx !== null ? "image" : undefined}
              data-cursor-tone={displayLook.word}
            />

            {/* Top Minimal Hairline Progress Strip */}
            <div className="pointer-events-none relative z-20 flex items-center justify-between gap-4 px-6 pt-5 sm:px-10 md:px-14 md:pt-7">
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
                    backgroundColor: currentLook.word,
                    transform: "scaleX(0)",
                  }}
                />
              </div>

              <button
                type="button"
                onClick={() => onPourInHero(chapterIndex)}
                data-magnetic
                data-cursor-tone={currentLook.word}
                className="pointer-events-auto inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap text-[12px] font-medium text-[#17140f] transition-opacity hover:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f]"
              >
                <span>Top</span>
                <ArrowUp
                  className="h-3.5 w-3.5"
                  style={{ color: currentLook.word }}
                />
              </button>
            </div>

            {/* Bottom Semantic Overlay: Look Name + Botanical Origin Line + Unified 4-Look Switcher */}
            <div className="pointer-events-none relative z-20 flex flex-col items-center gap-5 px-6 pb-5 sm:px-10 md:pb-7">
              <div className="flex flex-col items-center text-center">
                <h2
                  className="text-[clamp(2.4rem,5.2vw,4.6rem)] leading-[0.88] tracking-[-0.03em] transition-colors duration-500"
                  style={{
                    fontFamily: SERIF_FONT,
                    color: displayLook.word,
                  }}
                >
                  {displayLook.name}
                </h2>
                <p
                  className="mt-1.5 text-[12px] sm:text-[13px] tracking-[0.01em] transition-colors duration-500"
                  style={{ color: STONE }}
                >
                  {displayLook.botanicalName} · {displayLook.origin}
                </p>
              </div>

              <div
                className="pointer-events-auto flex w-[min(420px,78vw)] gap-2"
                role="tablist"
                aria-label="Jump to helix look"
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
                        {look.number}{" "}
                        <span className="hidden sm:inline">{look.name}</span>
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
      )}

      <MagneticLookCursor
        containerRef={sectionRef}
        accentColor={currentLook.word}
        swatchColor={currentLook.swatch}
      />
    </section>
  );
}

export default HelixSpiral3D;
