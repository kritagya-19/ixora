import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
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

export type MonolithRing3DProps = {
  activeIndex: number;
  onLookChange: (index: number) => void;
  onPourInHero: (index: number) => void;
};

// Pre-allocated math helpers (zero GC inside render loop)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _bgColor = new THREE.Color();
const _targetBgColor = new THREE.Color();
const _accentColor = new THREE.Color();
const _dummy = new THREE.Object3D();
const _pointerNdc = new THREE.Vector2(-10, -10);

const WAYPOINT_Z = [0, -7.2, -14.4, -21.6];
const MONOLITH_OFFSETS_X = [-1.45, 1.55, -1.5, 1.35];
const MONOLITH_OFFSETS_Y = [0.22, -0.18, 0.26, -0.12];
const MONOLITH_YAW = [0.24, -0.26, 0.22, -0.2];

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

function createBeveledFrameGeometry(w: number, h: number, depth: number, r: number) {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

export function MonolithRing3D({
  activeIndex,
  onLookChange,
  onPourInHero,
}: MonolithRing3DProps) {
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
  const isProgrammaticJumpRef = useRef(false);
  const jumpTimerRef = useRef<number | null>(null);
  const pointerTargetRef = useRef({ x: 0, y: 0 });
  const hoveredIndexRef = useRef<number | null>(null);

  const [fallback, setFallback] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [failedFallbackImages, setFailedFallbackImages] = useState<Record<string, boolean>>({});

  const activeLook = LOOKS[activeIndex];

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const jumpToMonolith = useCallback((index: number) => {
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
    }
  }, []);

  /* GSAP ScrollTrigger sticky driver — zero pin-spacer DOM mutations */
  useLayoutEffect(() => {
    const scrollWrap = scrollWrapRef.current;
    if (!scrollWrap || reducedMotion || fallback) return;

    const ctx = gsap.context(() => {
      const st = ScrollTrigger.create({
        trigger: scrollWrap,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.7,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const p = Math.max(0, Math.min(1, self.progress));
          scrollTargetRef.current = p;

          if (progressBarRef.current) {
            gsap.set(progressBarRef.current, { scaleX: p });
          }

          if (!isProgrammaticJumpRef.current) {
            const idx = Math.min(
              LOOKS.length - 1,
              Math.max(0, Math.round(p * (LOOKS.length - 1))),
            );
            if (idx !== activeIndexRef.current) {
              activeIndexRef.current = idx;
              onLookChangeRef.current(idx);
            }
          }
        },
      });
      stRef.current = st;
    }, scrollWrap);

    return () => {
      stRef.current = null;
      if (jumpTimerRef.current) window.clearTimeout(jumpTimerRef.current);
      ctx.revert();
    };
  }, [reducedMotion, fallback]);

  /* Three.js Studio Scene — isolated mount, composite monoliths, room reflections,
     Z-depth camera fly-through, instanced motes, raycast hover & click-to-pour. */
  useEffect(() => {
    if (reducedMotion) return;
    const mount = canvasMountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: "high-performance",
        alpha: false,
      });
    } catch {
      setFallback(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = false;

    const canvas = renderer.domElement;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    mount.appendChild(canvas);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
    };
    const onContextRestored = () => {
      setFallback(false);
    };
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

    const scene = new THREE.Scene();
    _bgColor.set(LOOKS[activeIndexRef.current].tintBg);
    scene.background = _bgColor.clone();
    scene.fog = new THREE.FogExp2(_bgColor.getHex(), 0.042);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0.15, 7.6);

    // Studio reflections via procedural RoomEnvironment on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Warm/cool three-point studio rig
    const hemiLight = new THREE.HemisphereLight(0xf6f4f1, 0xd8d1c7, 1.35);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.9);
    keyLight.position.set(5, 8, 9);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xeef2f7, 0.85);
    rimLight.position.set(-6, 3, -12);
    scene.add(rimLight);

    const accentLight = new THREE.PointLight(
      new THREE.Color(LOOKS[activeIndexRef.current].swatch),
      2.2,
      18,
      1.6,
    );
    accentLight.position.set(0, 2.2, 2);
    scene.add(accentLight);

    // Shared disposal registries
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");

    const planeAspect = 2.86 / 3.7;
    const loadTex = (url: string, focusX = 0.5, focusY = 0.3) => {
      const tex = loader.load(url, (loaded) => {
        const img = loaded.image as HTMLImageElement | undefined;
        if (!img || !img.width || !img.height) return;
        const imgAspect = img.width / img.height;
        if (imgAspect > planeAspect) {
          const repeatX = planeAspect / imgAspect;
          loaded.repeat.set(repeatX, 1);
          loaded.offset.set((1 - repeatX) * focusX, 0);
        } else {
          const repeatY = imgAspect / planeAspect;
          loaded.repeat.set(1, repeatY);
          loaded.offset.set(0, (1 - repeatY) * (1 - focusY));
        }
        loaded.needsUpdate = true;
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAniso;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      textures.push(tex);
      return tex;
    };

    // Shared reusable geometries for composite monoliths
    const slabGeo = createBeveledFrameGeometry(3.25, 4.1, 0.16, 0.08);
    const trimGeo = createBeveledFrameGeometry(3.04, 3.88, 0.21, 0.04);
    const photoGeo = new THREE.PlaneGeometry(2.86, 3.7);
    const pinGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.29, 14);
    const haloGeo = new THREE.TorusGeometry(2.65, 0.012, 12, 84);
    const hitGeo = new THREE.PlaneGeometry(3.35, 4.2);
    geometries.push(slabGeo, trimGeo, photoGeo, pinGeo, haloGeo, hitGeo);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xf1ece5,
      roughness: 0.88,
      metalness: 0.02,
    });
    const hitMat = new THREE.MeshBasicMaterial({
      visible: false,
    });
    materials.push(stoneMat, hitMat);

    const orbitalRoot = new THREE.Group();
    scene.add(orbitalRoot);

    type MonolithEntry = {
      group: THREE.Group;
      halo: THREE.Mesh;
      trimMat: THREE.MeshPhysicalMaterial;
      hitMesh: THREE.Mesh;
      basePos: THREE.Vector3;
      baseYaw: number;
      index: number;
      accent: THREE.Color;
    };

    const monoliths: MonolithEntry[] = [];
    const hitMeshes: THREE.Object3D[] = [];

    LOOKS.forEach((look, i) => {
      const group = new THREE.Group();
      const basePos = new THREE.Vector3(
        MONOLITH_OFFSETS_X[i],
        MONOLITH_OFFSETS_Y[i],
        WAYPOINT_Z[i],
      );
      group.position.copy(basePos);
      group.rotation.y = MONOLITH_YAW[i];

      // 1. Primary beveled pale stone architectural slab
      const slab = new THREE.Mesh(slabGeo, stoneMat);
      group.add(slab);

      // 2. Brushed champagne-brass perimeter trim catching studio reflections
      const trimMat = new THREE.MeshPhysicalMaterial({
        color: 0xcab89d,
        metalness: 0.92,
        roughness: 0.24,
        emissive: new THREE.Color(look.word),
        emissiveIntensity: 0.02,
        clearcoat: 0.4,
      });
      materials.push(trimMat);
      const trim = new THREE.Mesh(trimGeo, trimMat);
      group.add(trim);

      // 3. Front high-res bloom portrait face
      const portraitTex = loadTex(getLookPhoto(look.key, "bloom", 1200));
      const frontMat = new THREE.MeshPhysicalMaterial({
        map: portraitTex,
        color: 0xffffff,
        roughness: 0.28,
        metalness: 0.02,
        clearcoat: 0.65,
        clearcoatRoughness: 0.14,
      });
      materials.push(frontMat);
      const frontPlate = new THREE.Mesh(photoGeo, frontMat);
      frontPlate.position.z = 0.155;
      group.add(frontPlate);

      // 4. Reverse botanical macro pigment plate (rewarding fly-past angles)
      const macroTex = loadTex(look.macroImage);
      const backMat = new THREE.MeshPhysicalMaterial({
        map: macroTex,
        color: 0xffffff,
        roughness: 0.34,
        metalness: 0.02,
        clearcoat: 0.45,
        clearcoatRoughness: 0.2,
      });
      materials.push(backMat);
      const backPlate = new THREE.Mesh(photoGeo, backMat);
      backPlate.position.z = -0.155;
      backPlate.rotation.y = Math.PI;
      group.add(backPlate);

      // 5. Four brushed-brass corner standoff pins
      const corners: [number, number][] = [
        [-1.51, 1.93],
        [1.51, 1.93],
        [-1.51, -1.93],
        [1.51, -1.93],
      ];
      for (const [cx, cy] of corners) {
        const pin = new THREE.Mesh(pinGeo, trimMat);
        pin.rotation.x = Math.PI / 2;
        pin.position.set(cx, cy, 0);
        group.add(pin);
      }

      // 6. Delicate orbiting meridian halo framing each monolith
      const haloMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(look.swatch),
        metalness: 0.75,
        roughness: 0.28,
        transparent: true,
        opacity: 0.32,
      });
      materials.push(haloMat);
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.rotation.x = Math.PI * 0.44;
      halo.rotation.y = i % 2 === 0 ? 0.35 : -0.35;
      group.add(halo);

      // Lightweight invisible raycast hit plane
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.z = 0.2;
      hitMesh.userData.lookIndex = i;
      group.add(hitMesh);
      hitMeshes.push(hitMesh);

      orbitalRoot.add(group);
      monoliths.push({
        group,
        halo,
        trimMat,
        hitMesh,
        basePos,
        baseYaw: MONOLITH_YAW[i],
        index: i,
        accent: new THREE.Color(look.word),
      });
    });

    // Sweeping shared corridor meridian rings unifying all 4 monoliths
    const outerArcGeo = new THREE.TorusGeometry(6.8, 0.016, 10, 128);
    const innerArcGeo = new THREE.TorusGeometry(5.1, 0.01, 10, 128);
    geometries.push(outerArcGeo, innerArcGeo);

    const arcMat = new THREE.MeshStandardMaterial({
      color: 0xbba88c,
      metalness: 0.85,
      roughness: 0.32,
      transparent: true,
      opacity: 0.42,
    });
    materials.push(arcMat);

    const corridorRingA = new THREE.Mesh(outerArcGeo, arcMat);
    corridorRingA.position.set(0, 0, -10.8);
    corridorRingA.rotation.x = 0.2;
    orbitalRoot.add(corridorRingA);

    const corridorRingB = new THREE.Mesh(innerArcGeo, arcMat);
    corridorRingB.position.set(0, 0, -17.5);
    corridorRingB.rotation.x = -0.18;
    corridorRingB.rotation.y = 0.45;
    orbitalRoot.add(corridorRingB);

    // Instanced floating botanical pigment motes amplifying forward Z sensation
    const MOTE_COUNT = 150;
    const moteGeo = new THREE.OctahedronGeometry(0.036, 0);
    const moteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.25,
      transparent: true,
      opacity: 0.58,
    });
    geometries.push(moteGeo);
    materials.push(moteMat);

    const motes = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_COUNT);
    motes.frustumCulled = false;
    const moteSeeds: { x: number; y: number; z: number; s: number; p: number }[] = [];
    for (let i = 0; i < MOTE_COUNT; i++) {
      const angle = (i / MOTE_COUNT) * Math.PI * 10 + (i % 7) * 0.4;
      const radius = 2.6 + ((i * 37) % 100) / 14;
      const x = Math.cos(angle) * radius;
      const y = (Math.sin(angle * 1.7) * 3.8) + ((i % 5) - 2) * 0.35;
      const z = 5 - (i / MOTE_COUNT) * 33;
      const s = 0.6 + ((i * 19) % 10) * 0.14;
      moteSeeds.push({ x, y, z, s, p: i * 0.7 });

      _dummy.position.set(x, y, z);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      motes.setMatrixAt(i, _dummy.matrix);

      _accentColor.set(LOOKS[i % LOOKS.length].swatch);
      motes.setColorAt(i, _accentColor);
    }
    motes.instanceMatrix.needsUpdate = true;
    if (motes.instanceColor) motes.instanceColor.needsUpdate = true;
    motes.computeBoundingSphere();
    orbitalRoot.add(motes);

    // Smooth curved camera fly-through spline weaving cleanly between monoliths
    const camPath = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.35, 0.2, 7.6),
      new THREE.Vector3(0.45, 0.05, 0.5),
      new THREE.Vector3(-0.4, 0.18, -6.7),
      new THREE.Vector3(0.35, -0.04, -14.1),
      new THREE.Vector3(-0.15, 0.12, -16.2),
    ]);

    const lookPath = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.35, 0.2, 0),
      new THREE.Vector3(1.4, -0.15, -7.2),
      new THREE.Vector3(-1.35, 0.22, -14.4),
      new THREE.Vector3(1.25, -0.1, -21.6),
    ]);

    const resize = () => {
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    // Pointer tracking + throttled raycast hover / click-to-pour
    const raycaster = new THREE.Raycaster();
    let lastRaycast = 0;

    const updateCursorAttr = (hovered: number | null) => {
      if (hovered !== null) {
        mount.setAttribute("data-cursor-kind", "image");
        mount.setAttribute("data-cursor-tone", LOOKS[hovered].word);
        canvas.style.cursor = "none";
      } else {
        mount.removeAttribute("data-cursor-kind");
        mount.removeAttribute("data-cursor-tone");
        canvas.style.cursor = "";
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointerTargetRef.current.x = nx;
      pointerTargetRef.current.y = ny;

      const now = performance.now();
      if (now - lastRaycast < 45) return;
      lastRaycast = now;

      _pointerNdc.set(nx, ny);
      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      const idx = hits.length > 0 ? (hits[0].object.userData.lookIndex as number) : null;
      if (idx !== hoveredIndexRef.current) {
        hoveredIndexRef.current = idx;
        updateCursorAttr(idx);
      }
    };

    const onPointerLeave = () => {
      pointerTargetRef.current.x = 0;
      pointerTargetRef.current.y = 0;
      hoveredIndexRef.current = null;
      updateCursorAttr(null);
    };

    const onPointerDown = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      _pointerNdc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData.lookIndex as number;
        onPourInHeroRef.current(idx);
      }
    };

    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerleave", onPointerLeave);
    canvas.addEventListener("pointerdown", onPointerDown);

    // Visibility gating so offscreen 3D canvas saves GPU cycles
    let inView = true;
    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
      },
      { rootMargin: "200px 0px" },
    );
    io.observe(mount);

    let frameId = 0;
    let alive = true;
    let smoothProgress = scrollTargetRef.current;
    let smoothPx = 0;
    let smoothPy = 0;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== "function") {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (!alive) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (!alive) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (inView) {
        const elapsed = now * 0.001;

        // Smoothly damp scroll progress & subtle pointer tilt parallax
        smoothProgress = THREE.MathUtils.damp(
          smoothProgress,
          scrollTargetRef.current,
          5.2,
          dt,
        );
        smoothPx = THREE.MathUtils.damp(smoothPx, pointerTargetRef.current.x, 4.0, dt);
        smoothPy = THREE.MathUtils.damp(smoothPy, pointerTargetRef.current.y, 4.0, dt);

        // Fly camera forward along spline path + subtle pointer parallax offset
        camPath.getPointAt(THREE.MathUtils.clamp(smoothProgress, 0, 1), _vA);
        lookPath.getPointAt(THREE.MathUtils.clamp(smoothProgress, 0, 1), _lookTarget);

        camera.position.set(
          _vA.x + smoothPx * 0.72,
          _vA.y + smoothPy * 0.42,
          _vA.z,
        );
        _vB.set(
          _lookTarget.x + smoothPx * 0.25,
          _lookTarget.y + smoothPy * 0.14,
          _lookTarget.z,
        );
        camera.lookAt(_vB);

        // Harmonize studio fog, background wash, and accent light smoothly
        const active = LOOKS[activeIndexRef.current];
        _targetBgColor.set(active.tintBg);
        _bgColor.lerp(_targetBgColor, 1 - Math.exp(-3.2 * dt));
        if (scene.background instanceof THREE.Color) {
          scene.background.copy(_bgColor);
        }
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.copy(_bgColor);
        }

        _accentColor.set(active.swatch);
        accentLight.color.lerp(_accentColor, 1 - Math.exp(-3.5 * dt));
        accentLight.position.set(
          camera.position.x + 1.5,
          camera.position.y + 1.8,
          camera.position.z - 4.2,
        );

        // Gentle orbital rotation & breathing motion across the 4 monoliths
        monoliths.forEach((m, i) => {
          const isCurrent = i === activeIndexRef.current;
          const isHovered = i === hoveredIndexRef.current;
          const floatY = Math.sin(elapsed * 0.75 + i * 1.4) * 0.14;
          m.group.position.y = m.basePos.y + floatY;
          m.group.rotation.y =
            m.baseYaw + Math.sin(elapsed * 0.35 + i) * 0.045 + smoothPx * 0.04;

          const targetScale = isHovered ? 1.045 : isCurrent ? 1.015 : 0.98;
          const s = THREE.MathUtils.damp(m.group.scale.x, targetScale, 6, dt);
          m.group.scale.setScalar(s);

          const targetEmissive = isHovered ? 0.32 : isCurrent ? 0.1 : 0.015;
          m.trimMat.emissiveIntensity = THREE.MathUtils.damp(
            m.trimMat.emissiveIntensity,
            targetEmissive,
            6,
            dt,
          );

          m.halo.rotation.z = elapsed * (i % 2 === 0 ? 0.18 : -0.15) + smoothProgress * 2.2;
          const hMat = m.halo.material as THREE.MeshStandardMaterial;
          hMat.opacity = THREE.MathUtils.damp(
            hMat.opacity,
            isHovered ? 0.72 : isCurrent ? 0.48 : 0.2,
            5,
            dt,
          );
        });

        corridorRingA.rotation.z = elapsed * 0.04 + smoothProgress * 1.1;
        corridorRingB.rotation.z = -elapsed * 0.05 - smoothProgress * 1.3;

        // Gentle drift on instanced pigment motes
        for (let i = 0; i < MOTE_COUNT; i++) {
          const m = moteSeeds[i];
          _dummy.position.set(
            m.x + Math.sin(elapsed * 0.35 + m.p) * 0.16,
            m.y + Math.cos(elapsed * 0.4 + m.p * 1.2) * 0.18,
            m.z,
          );
          _dummy.rotation.set(elapsed * 0.3 + m.p, elapsed * 0.25, 0);
          _dummy.scale.setScalar(m.s);
          _dummy.updateMatrix();
          motes.setMatrixAt(i, _dummy.matrix);
        }
        motes.instanceMatrix.needsUpdate = true;

        renderer.render(scene, camera);
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      envTarget.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer.dispose();
      if (canvas.parentElement === mount) {
        mount.removeChild(canvas);
      }
    };
  }, [reducedMotion]);

  // Graceful 2D fallback if WebGL is unavailable or reduced motion is preferred
  if (reducedMotion || fallback) {
    return (
      <section
        id="monolith-ring"
        aria-label="Ixora spatial gallery"
        className="w-full border-t border-[#17140f]/10 px-6 py-20 sm:px-10 md:px-14"
        style={{
          backgroundColor: activeLook.tintBg,
          color: INK,
          fontFamily: DISPLAY_FONT,
        }}
      >
        <div className="mx-auto grid max-w-[1380px] grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {LOOKS.map((look, i) => (
            <button
              key={look.key}
              type="button"
              onClick={() => onPourInHero(i)}
              className="group flex flex-col items-start text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f]"
            >
              <div
                className="relative aspect-[3/4] w-full overflow-hidden border border-[#17140f]/12"
                style={{ backgroundColor: look.tintBg }}
              >
                {failedFallbackImages[look.key] ? (
                  <div
                    className="flex h-full w-full items-end p-5"
                    style={{
                      background: `linear-gradient(155deg, ${look.tintBg}, ${look.palette[0]}30)`,
                    }}
                  />
                ) : (
                  <img
                    src={getLookPhoto(look.key, "bloom", 1200)}
                    alt={`${look.name} look portrait`}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedFallbackImages((p) => ({ ...p, [look.key]: true }))
                    }
                    className="h-full w-full object-cover object-[50%_28%] transition-transform duration-700 group-hover:scale-[1.04]"
                  />
                )}
              </div>
              <div className="mt-3 flex items-baseline gap-2.5">
                <span className="text-[12px] tabular-nums" style={{ color: STONE }}>
                  {look.number}
                </span>
                <span
                  className="text-[32px] leading-none tracking-[-0.025em]"
                  style={{ fontFamily: SERIF_FONT, color: look.word }}
                >
                  {look.name}
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      ref={sectionRef}
      id="monolith-ring"
      aria-label="Ixora 3D monolith ring"
      className="relative w-full transition-colors duration-700"
      style={{
        backgroundColor: activeLook.tintBg,
        color: INK,
        fontFamily: DISPLAY_FONT,
      }}
    >
      {/* Dedicated tall scroll driver (CSS sticky avoids GSAP pin-spacer mutation) */}
      <div ref={scrollWrapRef} className="relative h-[380svh] w-full">
        <div className="sticky top-0 flex h-[100svh] min-h-[580px] w-full flex-col justify-between overflow-hidden border-t border-[#17140f]/10">
          {/* Isolated WebGL canvas container (zero sibling React churn inside) */}
          <div
            ref={canvasMountRef}
            className="absolute inset-0 z-0 h-full w-full"
          />

          {/* Top whisper-minimal hairline progress bar */}
          <div className="pointer-events-none relative z-10 flex items-center justify-between gap-4 px-6 pt-5 sm:px-10 md:px-14 md:pt-7">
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

          {/* Minimal semantic bottom overlay: chapter numeral + look name + 4-part rail */}
          <div className="pointer-events-none relative z-10 flex flex-col justify-between gap-5 px-6 pb-6 sm:px-10 md:flex-row md:items-end md:px-14 md:pb-8">
            <div className="flex items-baseline gap-3.5">
              <span
                className="text-[clamp(1rem,1.5vw,1.3rem)] font-medium tabular-nums tracking-[0.04em] transition-colors duration-500"
                style={{ color: activeLook.word }}
              >
                {activeLook.number}
              </span>
              <h2
                key={activeLook.key}
                className="text-[clamp(2.85rem,7vw,6.25rem)] leading-[0.86] tracking-[-0.03em] transition-colors duration-500"
                style={{
                  fontFamily: SERIF_FONT,
                  color: activeLook.word,
                }}
              >
                {activeLook.name}
              </h2>
            </div>

            <div
              className="pointer-events-auto flex w-[min(360px,78vw)] gap-2"
              role="tablist"
              aria-label="Focus 3D monolith"
            >
              {LOOKS.map((look, i) => {
                const isCurrent = i === activeIndex;
                return (
                  <button
                    key={look.key}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    aria-label={`Fly to ${look.name}`}
                    onClick={() => jumpToMonolith(i)}
                    className="flex min-h-[40px] flex-1 flex-col items-start justify-end gap-1.5 pb-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17140f]"
                  >
                    <span
                      className="whitespace-nowrap text-[11px] tabular-nums transition-colors duration-300"
                      style={{
                        color: isCurrent ? look.word : STONE,
                        fontWeight: isCurrent ? 600 : 400,
                      }}
                    >
                      {look.number}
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

export default MonolithRing3D;
